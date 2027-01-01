import { ConfigManager } from "./config-manager";
import { GitService } from "./git-service";
import { ConfigDatabase } from "./database";
import { NpmRegistryClient } from "./npm-registry";
import { WorkflowHistoryWatcher } from "./workflow-history-watcher";
import type { ServerWebSocket } from "bun";
import type { N8nWorkflow } from "./types";
import { join, resolve, relative } from 'node:path';
import { existsSync } from 'node:fs';

const CONFIGS_DIR = process.env.CONFIGS_DIR || "./configs";
const PORT = parseInt(process.env.PORT || "3000");
const DB_PATH = process.env.DB_PATH || "./data/database.db";
const devHostname = Bun.argv.includes("--loopback") ? "127.0.0.1" : undefined;
const CORE_API_URL = process.env.CORE_API_URL || `http://${devHostname ?? "localhost"}:7576`;

// Store WorkflowHistoryWatcher instances per workflow
const historyWatchers = new Map<string, WorkflowHistoryWatcher>();

/**
 * Deep merge objects with array merging by 'id' field
 * Arrays are merged by id - items with same id are merged, new items are added
 */
function deepMerge(target: any, source: any): any {
  if (!source || typeof source !== 'object') {
    return source;
  }

  if (Array.isArray(source)) {
    // If source is array and target is array with items having 'id'
    if (Array.isArray(target) && target.length > 0 && 'id' in target[0]) {
      // Merge arrays by id, preserving target order
      const result = target.map((targetItem: any) => {
        // Find matching source item by id
        const sourceItem = source.find((s: any) => 'id' in s && s.id === targetItem.id);

        if (sourceItem) {
          // Merge: target fields + source fields (source overrides)
          return { ...targetItem, ...sourceItem };
        }

        // No match, keep target item as is
        return targetItem;
      });

      // Add new items from source that don't exist in target
      for (const sourceItem of source) {
        if ('id' in sourceItem && !result.find((r: any) => r.id === sourceItem.id)) {
          result.push(sourceItem);
        }
      }

      return result;
    }

    // Otherwise just replace array
    return source;
  }

  // Merge objects recursively
  const result = { ...target };
  for (const key in source) {
    if (Array.isArray(source[key])) {
      // Handle array merging
      result[key] = deepMerge(result[key], source[key]);
    } else if (typeof source[key] === 'object' && source[key] !== null) {
      // Handle object merging
      result[key] = deepMerge(result[key] || {}, source[key]);
    } else {
      // Primitive value - just replace
      result[key] = source[key];
    }
  }

  return result;
}

// Initialize database service
const dbService = new ConfigDatabase(DB_PATH);
console.log(`💾 Config database initialized: ${DB_PATH}`);

// Initialize NPM registry client with cache
const npmRegistry = new NpmRegistryClient(DB_PATH);
console.log(`📦 NPM registry initialized with cache`);

/**
 * Get or create WorkflowHistoryWatcher for a workflow
 */
function getHistoryWatcher(workflowId: string): WorkflowHistoryWatcher {
  if (!historyWatchers.has(workflowId)) {
    const workflow = manager.getWorkflow(workflowId);
    const watcher = new WorkflowHistoryWatcher(workflowId, dbService, workflow);
    historyWatchers.set(workflowId, watcher);
  }
  return historyWatchers.get(workflowId)!;
}

/**
 * Determine change source from request headers
 * X-Change-Source: 'ai' | 'local' (default: 'local')
 */
function getChangeSource(req: Request): 'local' | 'ai' {
  const sourceHeader = req.headers.get('X-Change-Source');
  if (sourceHeader === 'ai') {
    return 'ai';
  }
  return 'local'; // Default to UI changes
}

// Find git repository root
const findGitRoot = async (startPath: string): Promise<string> => {
  let currentPath = resolve(startPath);
  while (currentPath !== '/') {
    const gitPath = join(currentPath, '.git');
    if (existsSync(gitPath)) {
      return currentPath;
    }
    currentPath = join(currentPath, '..');
  }
  throw new Error('Git repository not found');
};

const gitRoot = await findGitRoot(process.cwd());
console.log(`📂 Git root: ${gitRoot}`);

const manager = new ConfigManager(CONFIGS_DIR);
const gitService = new GitService(gitRoot);

// Load all configs on startup
await manager.loadAll();

// WebSocket clients with their subscribed workflow IDs
const clients = new Map<ServerWebSocket, Set<string>>();

// Cache previous workflow states to detect drawing-only changes
const previousWorkflows = new Map<string, any>();

// Track which workflows already have watchers set up (to avoid duplicate callbacks)
const activeWatchers = new Set<string>();

const server = Bun.serve({
  hostname: devHostname,
  port: PORT,
  idleTimeout: 30, // 30 seconds timeout for long-running requests

  async fetch(req, server) {
    const url = new URL(req.url);
    const method = req.method;

    // CORS headers
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, PATCH, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    };

    const jsonResponse = (data: any, status = 200) => {
      return new Response(JSON.stringify(data), {
        status,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    };

    // Handle preflight
    if (method === "OPTIONS") {
      return new Response(null, { headers: corsHeaders });
    }

    // Upgrade to WebSocket
    if (url.pathname === "/ws") {
      const upgraded = server.upgrade(req);
      if (!upgraded) {
        return new Response("WebSocket upgrade failed", { status: 400 });
      }
      return undefined;
    }

    // POST /configs - create new workflow
    if (url.pathname === "/configs" && method === "POST") {
      const body = await req.json() as Partial<N8nWorkflow> & { name?: string };
      if (!body.name) {
        return jsonResponse({ error: "Name is required" }, 400);
      }

      // Create empty workflow first
      const result = await manager.create(body.name);

      // If full workflow data provided, merge it in
      if (body.nodes || body.connections || body.settings) {
        const workflow = await manager.read(result.id);
        if (workflow) {
          const updated = {
            ...workflow,
            ...(body.nodes && { nodes: body.nodes }),
            ...(body.connections && { connections: body.connections }),
            ...(body.settings && { settings: body.settings }),
            ...(body.active !== undefined && { active: body.active }),
          };
          await manager.write(result.id, updated);
        }
      }

      // Sync metadata to database
      dbService.upsertWorkflow(result.id, body.name, body.active ?? false);

      return jsonResponse(result);
    }

    // GET /configs - list all workflows
    if (url.pathname === "/configs" && method === "GET") {
      let workflows = manager.list();

      // Filter by belongsTo if query parameter is provided
      const belongsToParam = url.searchParams.get("belongsTo");
      if (belongsToParam !== null) {
        if (belongsToParam === "" || belongsToParam === "null") {
          // Filter for root workflows (no parent)
          workflows = workflows.filter(w => !w.belongsTo);
        } else {
          // Filter for specific parent
          workflows = workflows.filter(w => w.belongsTo === belongsToParam);
        }
      }

      // Enrich with metadata from database
      const workflowsWithMetadata = workflows.map(workflow => {
        const metadata = dbService.getWorkflow(workflow.id);
        if (metadata) {
          return {
            ...workflow,
            createdAt: metadata.created_at,
            updatedAt: metadata.updated_at,
          };
        }
        return workflow;
      });

      return jsonResponse(workflowsWithMetadata);
    }

    // GET /triggers - list all webhooks from all workflows
    if (url.pathname === "/triggers" && method === "GET") {
      const workflows = manager.list();
      const triggers: Array<{
        id: string;
        name: string;
        path: string;
        httpMethod: string;
        workflowId: string;
        workflowName: string;
        active: boolean;
      }> = [];

      for (const workflow of workflows) {
        // Find all webhook nodes in this workflow
        const webhookNodes = (workflow.nodes || []).filter(
          (node: any) => node.type === "n8n-nodes-base.webhook"
        );

        for (const webhookNode of webhookNodes) {
          const path = webhookNode.parameters?.path;

          // Skip webhooks without path configured
          if (!path || path.trim() === '') {
            continue;
          }

          const cleanPath = path.startsWith("/") ? path.slice(1) : path;
          const httpMethod = webhookNode.parameters?.httpMethod || "POST";

          triggers.push({
            id: `${workflow.id}-${webhookNode.id}`,
            name: webhookNode.name || "Webhook",
            path: cleanPath,
            httpMethod,
            workflowId: workflow.id,
            workflowName: workflow.name || workflow.id,
            active: workflow.active === true,
          });
        }
      }

      return jsonResponse(triggers);
    }

    // GET /configs/:id - read specific workflow
    const configMatch = url.pathname.match(/^\/configs\/([^/]+)$/);
    if (configMatch && method === "GET") {
      const id = configMatch[1];
      const workflow = await manager.read(id);
      if (!workflow) return new Response("Not found", { status: 404, headers: corsHeaders });
      return jsonResponse(workflow);
    }

    // PATCH /configs/:id - write workflow (supports partial update with ?partial=true)
    if (configMatch && method === "PATCH") {
      const id = configMatch[1];
      if (!id) {
        return jsonResponse({ error: "Workflow ID is required" }, 400);
      }

      const isPartial = url.searchParams.get("partial") === "true";
      const updates = await req.json() as Record<string, unknown>;

      console.log(`[Config API] PATCH /configs/${id}?partial=${isPartial}`);
      console.log(`[Config API] Updates:`, JSON.stringify(updates, null, 2));

      if (isPartial) {
        // Partial update - merge with existing workflow
        const existing = await manager.read(id);
        if (!existing) {
          return jsonResponse({ error: "Workflow not found" }, 404);
        }

        console.log(`[Config API] Existing nodes count: ${existing.nodes?.length || 0}`);
        console.log(`[Config API] Update nodes count: ${(updates.nodes as any[])?.length || 0}`);

        // Validate partial update (only validates present fields, checks for unexpected fields)
        const partialValidation = manager.validatePartial(updates);
        if (!partialValidation.valid) {
          console.error(`[Config API] Validation failed:`, partialValidation.errors);
          return jsonResponse({
            error: "Partial validation failed",
            details: partialValidation.errors
          }, 400);
        }

        // Deep merge with array merging by id
        const workflow = deepMerge(existing, updates);
        console.log(`[Config API] Merged workflow nodes count: ${workflow.nodes?.length || 0}`);
        console.log(`[Config API] Node positions after merge:`, workflow.nodes?.map((n: any) => ({ id: n.id, name: n.name, position: n.position })));

        await manager.write(id, workflow);
        console.log(`[Config API] Workflow written to disk`);

        // Sync metadata to database if name or active changed
        if ('name' in updates || 'active' in updates) {
          dbService.upsertWorkflow(id, workflow.name, workflow.active ?? false);
        }

        return jsonResponse({ success: true, workflow });
      } else {
        // Full update - replace entire workflow
        // Trust that the client sends valid N8nWorkflow structure
        await manager.write(id, updates as any);

        // Sync metadata to database
        const name = (updates as any).name;
        const active = (updates as any).active ?? false;
        dbService.upsertWorkflow(id, name, active);

        return jsonResponse({ success: true });
      }
    }

    // DELETE /configs/:id - delete workflow
    if (configMatch && method === "DELETE") {
      const id = configMatch[1];
      try {
        await manager.delete(id);
        
        // Delete from database
        dbService.deleteWorkflow(id);
        
        return jsonResponse({ success: true });
      } catch (error) {
        return jsonResponse({ error: error instanceof Error ? error.message : String(error) }, 400);
      }
    }

    // POST /configs/:id/validate - validate specific workflow or provided data
    const validateMatch = url.pathname.match(/^\/configs\/([^/]+)\/validate$/);
    if (validateMatch && method === "POST") {
      const id = validateMatch[1];
      const text = await req.text();

      let workflow;
      if (!text) {
        // If body is empty, validate current config from file
        workflow = await manager.read(id);
        if (!workflow) {
          return new Response("Workflow not found", { status: 404 });
        }
      } else {
        workflow = JSON.parse(text);
      }

      const result = manager.validate(workflow);
      return jsonResponse(result);
    }

    // POST /validate - validate workflow (deprecated, use /configs/:id/validate)
    if (url.pathname === "/validate" && method === "POST") {
      const text = await req.text();

      if (!text) {
        return jsonResponse({
          valid: false,
          errors: [{ field: "body", message: "Request body is required" }]
        });
      }

      const body = JSON.parse(text);
      const result = manager.validate(body);
      return jsonResponse(result);
    }

    // Name validation: /configs/:workflowId/nodes/validate-name?name=X&excludeId=Y
    const validateNameMatch = url.pathname.match(/^\/configs\/([^/]+)\/nodes\/validate-name$/);
    if (validateNameMatch && method === "GET") {
      const workflowId = validateNameMatch[1];
      const name = url.searchParams.get("name");
      const excludeId = url.searchParams.get("excludeId") || undefined;

      if (!name) {
        return jsonResponse({ valid: false, error: "Name is required" }, 400);
      }

      const workflow = manager.getWorkflow(workflowId);
      if (!workflow) {
        return jsonResponse({ valid: false, error: `Workflow ${workflowId} not found` }, 404);
      }

      const existingNode = workflow.nodes.find((n) => n.name === name && n.id !== excludeId);
      if (existingNode) {
        return jsonResponse({ valid: false, error: `Node with name "${name}" already exists` });
      }

      return jsonResponse({ valid: true });
    }

    // Node operations: /configs/:workflowId/nodes/:nodeId
    const nodeMatch = url.pathname.match(/^\/configs\/([^/]+)\/nodes\/([^/]+)$/);
    if (nodeMatch) {
      const [, workflowId, nodeId] = nodeMatch;

      if (method === "GET") {
        const node = manager.getNode(workflowId, nodeId);
        if (!node) return new Response("Not found", { status: 404, headers: corsHeaders });
        return jsonResponse(node);
      }

      if (method === "PATCH") {
        try {
          const updates = await req.json() as any;

          // Generate description for this change
          if (workflowId && nodeId) {
            const workflow = manager.getWorkflow(workflowId);
            const node = workflow?.nodes.find((n) => n.id === nodeId);

            if (node) {
              let description = `Modified "${node.name}"`;

              // Detect specific changes
              if ('position' in updates) {
                description = `Moved "${node.name}"`;
              } else if ('name' in updates) {
                description = `Renamed "${node.name}" → "${updates.name}"`;
              } else if ('parameters' in updates) {
                // Check which parameter changed
                if (updates.parameters?.jsCode !== undefined) {
                  description = `Updated code in "${node.name}"`;
                } else if (updates.parameters?.content !== undefined) {
                  description = `Updated content in "${node.name}"`;
                } else if (updates.parameters?.url !== undefined) {
                  description = `Changed URL in "${node.name}"`;
                }
              }

              // Set description BEFORE updating node
              const watcher = getHistoryWatcher(workflowId);
              const source = getChangeSource(req);
              watcher.setPendingDescription(description, source);
            }
          }

          const updatedNode = await manager.updateNode(workflowId!, nodeId!, updates);
          return jsonResponse(updatedNode);
        } catch (error) {
          return jsonResponse({ error: error instanceof Error ? error.message : String(error) }, 400);
        }
      }

      if (method === "DELETE") {
        try {
          if (!workflowId || !nodeId) {
            return jsonResponse({ error: 'Invalid workflow or node ID' }, 400);
          }

          // Get node name BEFORE deletion for description
          const workflow = manager.getWorkflow(workflowId);
          const node = workflow?.nodes.find((n) => n.id === nodeId);
          if (node) {
            const watcher = getHistoryWatcher(workflowId);
            const source = getChangeSource(req);
            watcher.setPendingDescription(`Deleted "${node.name}"`, source);
          }

          await manager.deleteNode(workflowId, nodeId);
          return jsonResponse({ success: true });
        } catch (error) {
          return jsonResponse({ error: error instanceof Error ? error.message : String(error) }, 400);
        }
      }
    }

    // POST /configs/:workflowId/nodes - create node
    const createNodeMatch = url.pathname.match(/^\/configs\/([^/]+)\/nodes$/);
    if (createNodeMatch && method === "POST") {
      const workflowId = createNodeMatch[1];
      if (!workflowId) {
        return jsonResponse({ error: 'Invalid workflow ID' }, 400);
      }

      const nodeData = await req.json() as any;

      // Set description BEFORE adding node (so watcher can read it)
      if (nodeData?.name) {
        const watcher = getHistoryWatcher(workflowId);
        const source = getChangeSource(req);
        watcher.setPendingDescription(`Added "${nodeData.name}"`, source);
      }

      const node = await manager.addNode(workflowId, nodeData);
      return jsonResponse(node);
    }

    // Edge operations: /configs/:workflowId/edges/:fromNode/:toNode
    const edgeMatch = url.pathname.match(/^\/configs\/([^/]+)\/edges\/([^/]+)\/([^/]+)$/);
    if (edgeMatch) {
      const [, workflowId, fromNode, toNode] = edgeMatch.map(decodeURIComponent);

      if (!workflowId || !fromNode || !toNode) {
        return jsonResponse({ error: 'Invalid workflow or node names' }, 400);
      }

      if (method === "POST") {
        try {
          const { outputIndex, inputIndex } = await req.json() as any;

          // Set description BEFORE adding edge
          const watcher = getHistoryWatcher(workflowId);
          const source = getChangeSource(req);
          watcher.setPendingDescription(`Connected ${fromNode} → ${toNode}`, source);

          await manager.addEdge(workflowId, fromNode, toNode, outputIndex, inputIndex);
          return jsonResponse({ success: true });
        } catch (error) {
          return jsonResponse({ error: error instanceof Error ? error.message : String(error) }, 400);
        }
      }

      if (method === "DELETE") {
        // Set description BEFORE deleting edge
        const watcher = getHistoryWatcher(workflowId);
        const source = getChangeSource(req);
        watcher.setPendingDescription(`Disconnected ${fromNode} → ${toNode}`, source);

        await manager.deleteEdge(workflowId, fromNode, toNode);
        return jsonResponse({ success: true });
      }

      if (method === "GET") {
        const edges = manager.getEdges(workflowId, fromNode);
        return jsonResponse(edges);
      }
    }

    // GET /status - get git status (check if there are changes)
    if (url.pathname === "/status" && method === "GET") {
      try {
        const status = await gitService.getStatus();
        const hasChanges = status.trim().length > 0;

        return jsonResponse({
          status,
          hasChanges,
        });
      } catch (error) {
        return jsonResponse({
          error: error instanceof Error ? error.message : String(error)
        }, 500);
      }
    }

    // GET /status/:workflowId - check if specific workflow has changes
    const statusMatch = url.pathname.match(/^\/status\/([^/]+)$/);
    if (statusMatch && method === "GET") {
      const workflowId = statusMatch[1];
      try {
        const filepath = `packages/config/configs/${workflowId}.json`;
        const hasChanges = await gitService.hasFileChanges(filepath);

        return jsonResponse({
          workflowId,
          hasChanges,
        });
      } catch (error) {
        return jsonResponse({
          error: error instanceof Error ? error.message : String(error)
        }, 500);
      }
    }

    // POST /commit - generate commit message from diff
    if (url.pathname === "/commit" && method === "POST") {
      try {
        const diff = await gitService.getDiff();

        if (!diff.trim()) {
          return jsonResponse({ error: "No changes to commit" }, 400);
        }

        const message = await gitService.generateCommitMessage(diff);
        gitService.setPendingCommit(message);

        return jsonResponse({
          message,
          diff,
          status: await gitService.getStatus(),
        });
      } catch (error) {
        return jsonResponse({
          error: error instanceof Error ? error.message : String(error)
        }, 500);
      }
    }

    // POST /approve-commit - approve and execute commit
    if (url.pathname === "/approve-commit" && method === "POST") {
      try {
        const body = await req.json();
        const message = body.message || gitService.getPendingCommit();

        if (!message) {
          return jsonResponse({ error: "No commit message provided" }, 400);
        }

        await gitService.commit(message);

        // After commit, broadcast updated git status to all connected clients
        // Check all workflows that clients are subscribed to
        const subscribedWorkflows = new Set<string>();
        clients.forEach((subs) => {
          subs.forEach(workflowId => subscribedWorkflows.add(workflowId));
        });

        // Send updated git status for each subscribed workflow
        for (const workflowId of subscribedWorkflows) {
          const filepath = `packages/config/configs/${workflowId}.json`;
          const hasChanges = await gitService.hasFileChanges(filepath);

          const message = JSON.stringify({
            type: "git-status",
            data: {
              workflowId,
              hasChanges
            }
          });

          clients.forEach((subs, client) => {
            if (subs.has(workflowId)) {
              client.send(message);
            }
          });
        }

        return jsonResponse({
          success: true,
          message: "Commit created successfully"
        });
      } catch (error) {
        return jsonResponse({
          error: error instanceof Error ? error.message : String(error)
        }, 500);
      }
    }

    // POST /cancel-commit - cancel pending commit
    if (url.pathname === "/cancel-commit" && method === "POST") {
      gitService.clearPendingCommit();
      return jsonResponse({ success: true });
    }

    // ============================================================
    // WORKFLOW HISTORY ENDPOINTS (UNDO/REDO)
    // ============================================================

    // GET /history/:workflowId - get workflow history list
    const historyListMatch = url.pathname.match(/^\/history\/([^/]+)$/);
    if (historyListMatch && method === "GET") {
      const workflowId = historyListMatch[1];
      if (!workflowId) {
        return jsonResponse({ error: 'Invalid workflow ID' }, 400);
      }

      try {
        // Get all history entries from database
        const stmt = dbService['db'].prepare(`
          SELECT id, hash, created_at, source, commit_message
          FROM workflow_history
          WHERE workflow_id = ?
          ORDER BY created_at ASC
        `);
        const entries = stmt.all(workflowId) as Array<{
          id: number;
          hash: string;
          created_at: number;
          source: string;
          commit_message: string | null;
        }>;

        // Get git commits for this workflow file
        const absoluteWorkflowPath = resolve(CONFIGS_DIR, `${workflowId}.json`);
        const relativeWorkflowPath = relative(gitRoot, absoluteWorkflowPath);

        const gitCommits: Array<{
          hash: string;
          timestamp: number;
          message: string;
          author: string;
        }> = [];

        try {
          console.log(`[History/List] Fetching git commits for ${relativeWorkflowPath} from ${gitRoot}`);
          const proc = Bun.spawn(
            ['git', 'log', '--format=%H|%at|%s|%an', '--follow', relativeWorkflowPath],
            { cwd: gitRoot, stdout: 'pipe', stderr: 'pipe' }
          );
          const output = await new Response(proc.stdout).text();
          const errorOutput = await new Response(proc.stderr).text();

          if (errorOutput) {
            console.warn('[History/List] Git stderr:', errorOutput);
          }

          const lines = output.trim().split('\n').filter(Boolean);
          console.log(`[History/List] Found ${lines.length} git commits`);

          for (const line of lines) {
            const [hash, timestamp, message, author] = line.split('|');
            if (hash && timestamp) {
              gitCommits.push({
                hash,
                timestamp: parseInt(timestamp),
                message: message || 'commit',
                author: author || 'unknown',
              });
            }
          }
        } catch (gitError) {
          console.warn('[History/List] Could not fetch git commits:', gitError);
        }

        // Get current history position
        const currentHistoryId = dbService.getCurrentHistoryPosition(workflowId);

        // Transform database entries to frontend format
        const dbHistory = entries.map((entry) => {
          // Get workflow content for this entry
          const contentStmt = dbService['db'].prepare(`
            SELECT content_json FROM workflow_history WHERE id = ?
          `);
          const contentRow = contentStmt.get(entry.id) as { content_json: string } | undefined;
          const workflow = contentRow ? JSON.parse(contentRow.content_json) : { nodes: [], connections: {} };

          return {
            id: entry.id.toString(),
            timestamp: entry.created_at * 1000, // Convert to milliseconds
            description: entry.commit_message || (entry.source === 'local' ? 'editor change' : `${entry.source} change`),
            source: entry.source,
            snapshot: {
              nodes: workflow.nodes || [],
              connections: workflow.connections || {},
            },
          };
        });

        // Transform git commits to frontend format
        const gitHistory = gitCommits.map((commit) => ({
          id: `git-${commit.hash}`,
          timestamp: commit.timestamp * 1000,
          description: commit.message,
          source: 'git',
          author: commit.author,
          snapshot: null, // Git commits don't have snapshots (can't restore)
        }));

        // Merge and sort by timestamp
        const allHistory = [...dbHistory, ...gitHistory].sort((a, b) => a.timestamp - b.timestamp);

        // Calculate canUndo/canRedo (only for DB entries)
        const currentIndex = currentHistoryId
          ? entries.findIndex((e) => e.id === currentHistoryId)
          : entries.length - 1;

        return jsonResponse({
          history: allHistory,
          currentHistoryId: currentHistoryId?.toString() || entries[entries.length - 1]?.id.toString(),
          canUndo: currentIndex > 0,
          canRedo: currentIndex < entries.length - 1,
        });
      } catch (error) {
        console.error('[History/List] Error:', error);
        return jsonResponse({ error: 'Failed to fetch history' }, 500);
      }
    }

    // GET /history/:workflowId/undo - undo to previous version
    const undoMatch = url.pathname.match(/^\/history\/([^/]+)\/undo$/);
    if (undoMatch && method === "GET") {
      const workflowId = undoMatch[1];
      if (!workflowId) {
        return jsonResponse({ error: 'Invalid workflow ID' }, 400);
      }

      try {
        // Get current history position (cursor-based navigation)
        let currentHistoryId = dbService.getCurrentHistoryPosition(workflowId);

        // If no cursor set, find current version by hash (fallback)
        if (!currentHistoryId) {
          const currentWorkflow = manager.getWorkflow(workflowId);
          if (!currentWorkflow) {
            return jsonResponse({ error: 'Workflow not found' }, 404);
          }

          const currentHash = dbService.calculateHash(currentWorkflow);

          const stmt = dbService['db'].prepare(`
            SELECT id FROM workflow_history
            WHERE workflow_id = ? AND hash = ?
            ORDER BY created_at DESC
            LIMIT 1
          `);
          const currentVersion = stmt.get(workflowId, currentHash) as { id: number } | undefined;

          if (!currentVersion) {
            return jsonResponse({ error: 'Current version not found in history' }, 404);
          }

          currentHistoryId = currentVersion.id;
          // Set cursor for future operations
          dbService.setCurrentHistoryPosition(workflowId, currentHistoryId);
        }

        // Get previous version
        const prevStmt = dbService['db'].prepare(`
          SELECT id, hash, content_json, created_at, source, commit_message
          FROM workflow_history
          WHERE workflow_id = ? AND id < ?
          ORDER BY id DESC
          LIMIT 1
        `);
        const prevVersion = prevStmt.get(workflowId, currentHistoryId) as any;

        if (!prevVersion) {
          return jsonResponse({ error: 'No previous version available', canUndo: false }, 404);
        }

        const workflow = JSON.parse(prevVersion.content_json);

        // Write workflow to file
        await manager.write(workflowId, workflow);

        // Skip history saving for 500ms (undo shouldn't create new history entry)
        const watcher = getHistoryWatcher(workflowId);
        watcher.skipHistoryUntil(Date.now() + 500);

        // Update cursor to point to previous version
        dbService.setCurrentHistoryPosition(workflowId, prevVersion.id);

        console.log(`[History/Undo] ⬅️  Restored version ${prevVersion.id} for ${workflowId}`);

        // Check if there are more versions before this one (for canUndo)
        const checkUndoStmt = dbService['db'].prepare(`
          SELECT COUNT(*) as count FROM workflow_history
          WHERE workflow_id = ? AND id < ?
        `);
        const undoCount = checkUndoStmt.get(workflowId, prevVersion.id) as { count: number };

        // Check if there are versions after this one (for canRedo)
        const checkRedoStmt = dbService['db'].prepare(`
          SELECT COUNT(*) as count FROM workflow_history
          WHERE workflow_id = ? AND id > ?
        `);
        const redoCount = checkRedoStmt.get(workflowId, prevVersion.id) as { count: number };

        // File watcher will broadcast to all clients
        return jsonResponse({
          success: true,
          versionId: prevVersion.id,
          canUndo: undoCount.count > 0,
          canRedo: redoCount.count > 0
        });
      } catch (error) {
        console.error('[History/Undo] Error:', error);
        return jsonResponse({ error: 'Failed to undo' }, 500);
      }
    }

    // GET /history/:workflowId/redo - redo to next version
    const redoMatch = url.pathname.match(/^\/history\/([^/]+)\/redo$/);
    if (redoMatch && method === "GET") {
      const workflowId = redoMatch[1];
      if (!workflowId) {
        return jsonResponse({ error: 'Invalid workflow ID' }, 400);
      }

      try {
        // Get current history position (cursor-based navigation)
        let currentHistoryId = dbService.getCurrentHistoryPosition(workflowId);

        // If no cursor set, find current version by hash (fallback)
        if (!currentHistoryId) {
          const currentWorkflow = manager.getWorkflow(workflowId);
          if (!currentWorkflow) {
            return jsonResponse({ error: 'Workflow not found' }, 404);
          }

          const currentHash = dbService.calculateHash(currentWorkflow);

          const stmt = dbService['db'].prepare(`
            SELECT id FROM workflow_history
            WHERE workflow_id = ? AND hash = ?
            ORDER BY created_at DESC
            LIMIT 1
          `);
          const currentVersion = stmt.get(workflowId, currentHash) as { id: number } | undefined;

          if (!currentVersion) {
            return jsonResponse({ error: 'Current version not found in history' }, 404);
          }

          currentHistoryId = currentVersion.id;
          dbService.setCurrentHistoryPosition(workflowId, currentHistoryId);
        }

        // Get next version
        const nextStmt = dbService['db'].prepare(`
          SELECT id, hash, content_json, created_at, source, commit_message
          FROM workflow_history
          WHERE workflow_id = ? AND id > ?
          ORDER BY id ASC
          LIMIT 1
        `);
        const nextVersion = nextStmt.get(workflowId, currentHistoryId) as any;

        if (!nextVersion) {
          return jsonResponse({ error: 'No next version available', canRedo: false }, 404);
        }

        const workflow = JSON.parse(nextVersion.content_json);

        // Write workflow to file
        await manager.write(workflowId, workflow);

        // Skip history saving for 500ms (redo shouldn't create new history entry)
        const watcher = getHistoryWatcher(workflowId);
        watcher.skipHistoryUntil(Date.now() + 500);

        // Update cursor to point to next version
        dbService.setCurrentHistoryPosition(workflowId, nextVersion.id);

        console.log(`[History/Redo] ➡️  Restored version ${nextVersion.id} for ${workflowId}`);

        // Check if there are versions before this one (for canUndo)
        const checkUndoStmt = dbService['db'].prepare(`
          SELECT COUNT(*) as count FROM workflow_history
          WHERE workflow_id = ? AND id < ?
        `);
        const undoCount = checkUndoStmt.get(workflowId, nextVersion.id) as { count: number };

        // Check if there are more versions after this one (for canRedo)
        const checkRedoStmt = dbService['db'].prepare(`
          SELECT COUNT(*) as count FROM workflow_history
          WHERE workflow_id = ? AND id > ?
        `);
        const redoCount = checkRedoStmt.get(workflowId, nextVersion.id) as { count: number };

        // File watcher will broadcast to all clients
        return jsonResponse({
          success: true,
          versionId: nextVersion.id,
          canUndo: undoCount.count > 0,
          canRedo: redoCount.count > 0
        });
      } catch (error) {
        console.error('[History/Redo] Error:', error);
        return jsonResponse({ error: 'Failed to redo' }, 500);
      }
    }

    // POST /history/:workflowId/restore/:entryId - restore specific history version
    const restoreMatch = url.pathname.match(/^\/history\/([^/]+)\/restore\/([^/]+)$/);
    if (restoreMatch && method === "POST") {
      const workflowId = restoreMatch[1];
      const entryId = restoreMatch[2];

      if (!workflowId || !entryId) {
        return jsonResponse({ error: 'Invalid workflow or entry ID' }, 400);
      }

      try {
        // Get the history entry
        const stmt = dbService['db'].prepare(`
          SELECT id, content_json FROM workflow_history
          WHERE id = ? AND workflow_id = ?
        `);
        const entry = stmt.get(Number(entryId), workflowId) as { id: number; content_json: string } | undefined;

        if (!entry) {
          return jsonResponse({ error: 'History entry not found' }, 404);
        }

        // Restore this version
        const workflow = JSON.parse(entry.content_json);

        // Skip history saving for 500ms (restore shouldn't create new history entry)
        const watcher = getHistoryWatcher(workflowId);
        watcher.skipHistoryUntil(Date.now() + 500);

        // Write workflow using manager (this will trigger file watcher and broadcast)
        await manager.write(workflowId, workflow);

        // Update history position
        dbService.setCurrentHistoryPosition(workflowId, entry.id);

        console.log(`[History/Restore] Restored version ${entry.id} for ${workflowId}`);

        return jsonResponse({ success: true, versionId: entry.id });
      } catch (error) {
        console.error('[History/Restore] Error:', error);
        return jsonResponse({ error: 'Failed to restore history entry' }, 500);
      }
    }

    // GET /nodes/:nodeType/defaults - proxy to Core API for node defaults
    const nodeDefaultsMatch = url.pathname.match(/^\/nodes\/([^/]+)\/defaults$/);
    if (nodeDefaultsMatch && method === "GET") {
      try {
        const nodeType = decodeURIComponent(nodeDefaultsMatch[1] || '');
        const response = await fetch(`${CORE_API_URL}/nodes/${encodeURIComponent(nodeType)}/defaults`);

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({ error: response.statusText }));
          return jsonResponse(errorData, response.status);
        }

        const data = await response.json();
        return jsonResponse(data);
      } catch (error) {
        return jsonResponse({
          error: `Failed to get node defaults from Core: ${error instanceof Error ? error.message : String(error)}`
        }, 500);
      }
    }

    // Node Store API: GET /api/nodes/installed - List installed n8n packages
    if (url.pathname === "/api/nodes/installed" && method === "GET") {
      try {
        const packageJsonPath = join(gitRoot, "packages", "core", "package.json");
        const file = Bun.file(packageJsonPath);
        const packageJson = await file.json();
        const dependencies = packageJson.dependencies || {};

        const installedPackages = [];
        for (const [name, version] of Object.entries(dependencies)) {
          try {
            const pkgPath = join(gitRoot, "packages", "core", "node_modules", name, "package.json");
            const pkgFile = Bun.file(pkgPath);
            const pkgJson = await pkgFile.json();

            if (pkgJson.n8n?.nodes && pkgJson.n8n.nodes.length > 0) {
              const enriched = await npmRegistry.getEnrichedPackageInfo(name, version as string);
              installedPackages.push(enriched);
            }
          } catch {
            // Skip packages that can't be read
          }
        }

        return jsonResponse(installedPackages);
      } catch (error) {
        return jsonResponse(
          { error: `Failed to get installed nodes: ${error instanceof Error ? error.message : "Unknown error"}` },
          500
        );
      }
    }

    // Node Store API: GET /api/nodes/search - Search n8n packages on npm
    if (url.pathname === "/api/nodes/search" && method === "GET") {
      try {
        const userQuery = url.searchParams.get("q") || "";
        const size = parseInt(url.searchParams.get("size") || "50");

        // Always apply keywords filter on backend
        const finalQuery = userQuery
          ? `${userQuery} keywords:n8n-community-node-package`
          : "keywords:n8n-community-node-package";

        const packages = await npmRegistry.searchN8nPackages(finalQuery, size);
        return jsonResponse(packages);
      } catch (error) {
        return jsonResponse(
          { error: `Failed to search nodes: ${error instanceof Error ? error.message : "Unknown error"}` },
          500
        );
      }
    }

    // Node Store API: POST /api/nodes/install - Install npm package
    if (url.pathname === "/api/nodes/install" && method === "POST") {
      try {
        const body = await req.json();
        const { packageName } = body;

        if (!packageName) {
          return jsonResponse({ error: "Missing packageName" }, 400);
        }

        const coreDir = join(gitRoot, "packages", "core");

        const proc = Bun.spawn(["bun", "add", packageName], {
          cwd: coreDir,
          stdout: "pipe",
          stderr: "pipe",
        });

        const exitCode = await proc.exited;

        if (exitCode !== 0) {
          const error = await new Response(proc.stderr).text();
          throw new Error(`Installation failed: ${error}`);
        }

        return jsonResponse({
          success: true,
          message: `Package ${packageName} installed successfully`,
          packageName,
        });
      } catch (error) {
        return jsonResponse(
          { error: `Failed to install node: ${error instanceof Error ? error.message : "Unknown error"}` },
          500
        );
      }
    }

    // Node Store API: POST /api/nodes/uninstall - Uninstall npm package
    if (url.pathname === "/api/nodes/uninstall" && method === "POST") {
      try {
        const body = await req.json();
        const { packageName } = body;

        if (!packageName) {
          return jsonResponse({ error: "Missing packageName" }, 400);
        }

        const coreDir = join(gitRoot, "packages", "core");

        const proc = Bun.spawn(["bun", "remove", packageName], {
          cwd: coreDir,
          stdout: "pipe",
          stderr: "pipe",
        });

        const exitCode = await proc.exited;

        if (exitCode !== 0) {
          const error = await new Response(proc.stderr).text();
          throw new Error(`Uninstallation failed: ${error}`);
        }

        return jsonResponse({
          success: true,
          message: `Package ${packageName} uninstalled successfully`,
          packageName,
        });
      } catch (error) {
        return jsonResponse(
          { error: `Failed to uninstall node: ${error instanceof Error ? error.message : "Unknown error"}` },
          500
        );
      }
    }

    // Node Store API: POST /api/nodes/update - Update npm package
    if (url.pathname === "/api/nodes/update" && method === "POST") {
      try {
        const body = await req.json();
        const { packageName } = body;

        if (!packageName) {
          return jsonResponse({ error: "Missing packageName" }, 400);
        }

        const coreDir = join(gitRoot, "packages", "core");

        // Remove and add to update
        const removeProc = Bun.spawn(["bun", "remove", packageName], {
          cwd: coreDir,
          stdout: "pipe",
          stderr: "pipe",
        });
        await removeProc.exited;

        const addProc = Bun.spawn(["bun", "add", packageName], {
          cwd: coreDir,
          stdout: "pipe",
          stderr: "pipe",
        });

        const exitCode = await addProc.exited;

        if (exitCode !== 0) {
          const error = await new Response(addProc.stderr).text();
          throw new Error(`Update failed: ${error}`);
        }

        return jsonResponse({
          success: true,
          message: `Package ${packageName} updated successfully`,
          packageName,
        });
      } catch (error) {
        return jsonResponse(
          { error: `Failed to update node: ${error instanceof Error ? error.message : "Unknown error"}` },
          500
        );
      }
    }

    return new Response("Not found", { status: 404, headers: corsHeaders });
  },

  websocket: {
    async open(ws) {
      clients.set(ws, new Set());
      // Send list of all configs on connect
      const workflows = manager.list();
      ws.send(JSON.stringify({ type: "initial", data: workflows }));
    },
    async message(ws, message) {
      const data = JSON.parse(message as string);

      if (data.type === "subscribe" && data.workflowId) {
        const subscriptions = clients.get(ws);
        if (subscriptions) {
          subscriptions.add(data.workflowId);

          // Initialize previous workflow state if not exists
          if (!previousWorkflows.has(data.workflowId)) {
            previousWorkflows.set(data.workflowId, manager.getWorkflow(data.workflowId));
          }

          // Set up watcher for this workflow ONLY ONCE (not per client)
          if (!activeWatchers.has(data.workflowId)) {
            activeWatchers.add(data.workflowId);

            manager.watch(data.workflowId, async () => {
            console.log(`[Watcher] Callback triggered for ${data.workflowId}`);

            const workflow = manager.getWorkflow(data.workflowId);
            const previousWorkflow = previousWorkflows.get(data.workflowId);

            // 1. SAVE TO HISTORY using WorkflowHistoryWatcher
            const watcher = getHistoryWatcher(data.workflowId);
            await watcher.handleWorkflowChange(workflow);

            // 2. UPDATE CACHE
            previousWorkflows.set(data.workflowId, workflow);

            // 3. CHECK IF ONLY DRAWINGS CHANGED
            const isDrawingsOnlyChange = (() => {
              if (!previousWorkflow || !workflow) return false;

              // Create copies without drawings for comparison
              const { drawings: _prevDrawings, ...prevWithoutDrawings } = previousWorkflow;
              const { drawings: _currDrawings, ...currWithoutDrawings } = workflow;

              // Deep compare everything except drawings
              const prevJson = JSON.stringify(prevWithoutDrawings);
              const currJson = JSON.stringify(currWithoutDrawings);
              const drawingsChanged = JSON.stringify(_prevDrawings) !== JSON.stringify(_currDrawings);

              return prevJson === currJson && drawingsChanged;
            })();

            // 4. WEBSOCKET BROADCAST
            if (isDrawingsOnlyChange) {
              // Only send git status for drawing-only changes
              const filepath = `packages/config/configs/${data.workflowId}.json`;
              const hasChanges = await gitService.hasFileChanges(filepath);

              clients.forEach((subs, client) => {
                if (subs.has(data.workflowId)) {
                  client.send(JSON.stringify({
                    type: "git-status",
                    data: {
                      workflowId: data.workflowId,
                      hasChanges
                    }
                  }));
                }
              });
              return;
            }

            // Send full config update
            const filepath = `packages/config/configs/${data.workflowId}.json`;
            const hasChanges = await gitService.hasFileChanges(filepath);

            clients.forEach((subs, client) => {
              if (subs.has(data.workflowId)) {
                client.send(JSON.stringify({
                  type: "config-updated",
                  workflowId: data.workflowId,
                  data: workflow
                }));

                client.send(JSON.stringify({
                  type: "git-status",
                  data: {
                    workflowId: data.workflowId,
                    hasChanges
                  }
                }));
              }
            });
            });
          }

          // Send current workflow state
          const workflow = manager.getWorkflow(data.workflowId);
          ws.send(JSON.stringify({
            type: "config",
            workflowId: data.workflowId,
            data: workflow
          }));

          // Send initial git status for this workflow
          try {
            const filepath = `packages/config/configs/${data.workflowId}.json`;
            const hasChanges = await gitService.hasFileChanges(filepath);
            ws.send(JSON.stringify({
              type: "git-status",
              data: {
                workflowId: data.workflowId,
                hasChanges
              }
            }));
          } catch (error) {
            console.error(`Failed to check git status for ${data.workflowId}:`, error);
          }
        }
      }

      if (data.type === "unsubscribe" && data.workflowId) {
        const subscriptions = clients.get(ws);
        subscriptions?.delete(data.workflowId);
      }
    },
    close(ws) {
      clients.delete(ws);
    },
  },
});

console.log(`🚀 Config server listening on ${devHostname ?? '0.0.0.0'}:${PORT}${devHostname ? ' (loopback only)' : ' (all interfaces)'}`);
console.log(`   Local URL: ${server.url}`);
console.log(`📁 Configs directory: ${CONFIGS_DIR}`);
console.log(`📄 Loaded workflows: ${manager.list().map(w => w.id).join(', ')}`);
console.log(`🔌 WebSocket: ws://${server.url.host}/ws`);
