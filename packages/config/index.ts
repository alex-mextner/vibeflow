import { ConfigManager } from "./config-manager";
import { GitService } from "./git-service";
import { ConfigDatabase } from "./database";
import type { ServerWebSocket } from "bun";

const CONFIGS_DIR = process.env.CONFIGS_DIR || "./configs";
const PORT = parseInt(process.env.PORT || "3000");
const DB_PATH = process.env.DB_PATH || "./data/database.db";

// Initialize database service
const dbService = new ConfigDatabase(DB_PATH);
console.log(`💾 Config database initialized: ${DB_PATH}`);

// Find git repository root
const findGitRoot = async (startPath: string): Promise<string> => {
  const { join } = await import('node:path');
  const { existsSync } = await import('node:fs');
  const { resolve } = await import('node:path');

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

// Load node descriptions for providing defaults
// Import NodeLoader and builtin nodes from core package
const { NodeLoader } = await import('../core/src/engine/node-loader.ts');
const {
  Code,
  HttpRequest,
  If,
  Markdown,
  SplitInBatches,
  SplitOut,
  Switch,
  Telegram,
  Wait,
  Webhook,
} = await import('../core/src/index.ts');

// Import LangChain nodes
const {
  Agent,
  DocumentDefaultDataLoader,
  EmbeddingsHuggingFaceInference,
  OpenRouterLlm,
  OutputParserStructured,
  TextSplitterCharacterTextSplitter,
  VectorStoreInMemory,
} = await import('../core/contrib/nodes/langchain/index.ts');

// Build builtin node registry
const builtinNodes = {
  "n8n-nodes-base.wait": Wait,
  "n8n-nodes-base.if": If,
  "n8n-nodes-base.code": Code,
  "n8n-nodes-base.httpRequest": HttpRequest,
  "n8n-nodes-base.switch": Switch,
  "n8n-nodes-base.splitOut": SplitOut,
  "n8n-nodes-base.webhook": Webhook,
  "n8n-nodes-base.telegram": Telegram,
  "n8n-nodes-base.markdown": Markdown,
  "n8n-nodes-base.splitInBatches": SplitInBatches,
  "@n8n/n8n-nodes-langchain.lmChatOpenRouter": OpenRouterLlm,
  "@n8n/n8n-nodes-langchain.agent": Agent,
  "@n8n/n8n-nodes-langchain.outputParserStructured": OutputParserStructured,
  "@n8n/n8n-nodes-langchain.documentDefaultDataLoader": DocumentDefaultDataLoader,
  "@n8n/n8n-nodes-langchain.vectorStoreInMemory": VectorStoreInMemory,
  "@n8n/n8n-nodes-langchain.embeddingsHuggingFaceInference": EmbeddingsHuggingFaceInference,
  "@n8n/n8n-nodes-langchain.textSplitterCharacterTextSplitter": TextSplitterCharacterTextSplitter,
};

const nodeLoader = new NodeLoader(gitRoot);
const { registry: nodeRegistry } = await nodeLoader.loadExternalNodes(builtinNodes);

console.log(`📦 Loaded ${Object.keys(nodeRegistry).length} node types for defaults`);

// WebSocket clients with their subscribed workflow IDs
const clients = new Map<ServerWebSocket, Set<string>>();

// Cache previous workflow states to detect drawing-only changes
const previousWorkflows = new Map<string, any>();

// Debounce git status checks per workflow (avoid spamming git)
const gitStatusTimeouts = new Map<string, NodeJS.Timeout>();

const server = Bun.serve({
  port: PORT,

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
      const body = await req.json() as { name?: string };
      if (!body.name) {
        return jsonResponse({ error: "Name is required" }, 400);
      }
      const result = await manager.create(body.name);
      
      // Sync metadata to database
      dbService.upsertWorkflow(result.id, body.name, false);
      
      return jsonResponse(result);
    }

    // GET /configs - list all workflows
    if (url.pathname === "/configs" && method === "GET") {
      const workflows = manager.list();
      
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

    // GET /configs/:id - read specific workflow
    const configMatch = url.pathname.match(/^\/configs\/([^/]+)$/);
    if (configMatch && method === "GET") {
      const id = configMatch[1];
      const workflow = await manager.read(id);
      if (!workflow) return new Response("Not found", { status: 404, headers: corsHeaders });
      return jsonResponse(workflow);
    }

    // PATCH /configs/:id - write workflow
    if (configMatch && method === "PATCH") {
      const id = configMatch[1];
      const workflow = await req.json() as { id: string; name: string; active: boolean; nodes: any[]; connections: Record<string, any> };
      await manager.write(id, workflow);
      
      // Sync metadata to database
      dbService.upsertWorkflow(id, workflow.name, workflow.active);
      
      return jsonResponse({ success: true });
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
        const updates = await req.json();
        const node = await manager.updateNode(workflowId, nodeId, updates);
        return jsonResponse(node);
      }

      if (method === "DELETE") {
        try {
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
      const nodeData = await req.json();
      const node = await manager.addNode(workflowId, nodeData);
      return jsonResponse(node);
    }

    // Edge operations: /configs/:workflowId/edges/:fromNode/:toNode
    const edgeMatch = url.pathname.match(/^\/configs\/([^/]+)\/edges\/([^/]+)\/([^/]+)$/);
    if (edgeMatch) {
      const [, workflowId, fromNode, toNode] = edgeMatch;

      if (method === "POST") {
        try {
          const { outputIndex, inputIndex } = await req.json();
          await manager.addEdge(workflowId, fromNode, toNode, outputIndex, inputIndex);
          return jsonResponse({ success: true });
        } catch (error) {
          return jsonResponse({ error: error instanceof Error ? error.message : String(error) }, 400);
        }
      }

      if (method === "DELETE") {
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

    // GET /nodes/:nodeType/defaults - get default parameters for a node type
    const nodeDefaultsMatch = url.pathname.match(/^\/nodes\/([^/]+)\/defaults$/);
    if (nodeDefaultsMatch && method === "GET") {
      const nodeType = decodeURIComponent(nodeDefaultsMatch[1] || '');
      const NodeClass = nodeRegistry[nodeType];

      if (!NodeClass) {
        return jsonResponse({ error: `Node type '${nodeType}' not found` }, 404);
      }

      try {
        const instance = new NodeClass();
        const description = instance.description;

        // Extract default values from properties
        const defaults: Record<string, any> = {};

        if (description?.properties) {
          for (const prop of description.properties) {
            if (prop.default !== undefined) {
              defaults[prop.name] = prop.default;
            }
          }
        }

        return jsonResponse({
          nodeType,
          defaults,
          properties: description?.properties || [],
        });
      } catch (error) {
        return jsonResponse({
          error: `Failed to get defaults: ${error instanceof Error ? error.message : String(error)}`
        }, 500);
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

          // Set up watcher for this workflow if not already watching
          manager.watch(data.workflowId, async () => {
            const workflow = manager.getWorkflow(data.workflowId);
            const previousWorkflow = previousWorkflows.get(data.workflowId);

            // Check if only drawings changed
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

            // Update cache
            previousWorkflows.set(data.workflowId, workflow);

            // Skip WS broadcast if only drawings changed
            if (isDrawingsOnlyChange) {
              // Still update git status (debounced) even for drawing-only changes
              const existingTimeout = gitStatusTimeouts.get(data.workflowId);
              if (existingTimeout) clearTimeout(existingTimeout);

              const timeout = setTimeout(async () => {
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
              }, 1000); // Check git status 1s after last drawing change

              gitStatusTimeouts.set(data.workflowId, timeout);
              return;
            }

            // Check if this specific file has git changes
            const filepath = `packages/config/configs/${data.workflowId}.json`;
            const hasChanges = await gitService.hasFileChanges(filepath);

            // Notify all clients subscribed to this workflow
            clients.forEach((subs, client) => {
              if (subs.has(data.workflowId)) {
                client.send(JSON.stringify({
                  type: "config-updated",
                  workflowId: data.workflowId,
                  data: workflow
                }));

                // Also send git status for this specific file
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

console.log(`🚀 Config server running on http://localhost:${PORT}`);
console.log(`📁 Configs directory: ${CONFIGS_DIR}`);
console.log(`📄 Loaded workflows: ${manager.list().map(w => w.id).join(', ')}`);
console.log(`🔌 WebSocket: ws://localhost:${PORT}/ws`);
