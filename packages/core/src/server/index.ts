/**
 * Bun HTTP Server with webhook routes and WebSocket execution status
 */

import type { ServerWebSocket } from "bun";
import { DatabaseService } from "../database/database-service.ts";
import { ExecutionStore } from "../engine/execution-store.ts";
import { NodeLoader } from "../engine/node-loader.ts";
import { WebhookRegistry } from "../engine/webhook-registry.ts";
import {
  type NodeRegistry,
  WorkflowExecutor,
} from "../engine/workflow-executor.ts";
import type { ExecutionStatusMessage } from "../types/execution-status.ts";
import type { StructuredChunk } from "../types/functions.ts";
import { NpmRegistryClient } from "../registry/npm-registry.ts";
import { join } from "node:path";

export interface ServerConfig {
  port?: number;
  hostname?: string;
  baseUrl?: string;
  /**
   * Automatically load external n8n nodes from node_modules
   * @default true
   */
  autoLoadExternalNodes?: boolean;
  /**
   * Project root path for node loading
   * @default process.cwd()
   */
  projectRoot?: string;
  /**
   * Database path for SQLite persistence
   * @default "packages/core/data/vibeflow.db"
   */
  databasePath?: string;
  /**
   * Config server URL for loading workflows
   * @default "http://localhost:7575"
   */
  configServerUrl?: string;
}

export class VibeflowServer {
  private executor: WorkflowExecutor | undefined;
  private database: DatabaseService;
  private executionStore: ExecutionStore;
  private webhookRegistry = new WebhookRegistry();
  private nodeRegistry: NodeRegistry;
  private loadedNodes: string[] = [];
  private wsClients = new Set<ServerWebSocket<unknown>>();
  // SSE (Server-Sent Events) clients for streaming agent iterations
  private sseClients = new Map<string, Set<ReadableStreamDefaultController>>();
  // Config server WebSocket for workflow updates
  private configWs: WebSocket | null = null;
  // Map of active workflows (workflow_id -> workflow)
  private activeWorkflows = new Map<string, any>();
  // NPM registry client for node package discovery
  private npmRegistry = new NpmRegistryClient();

  constructor(
    builtinNodeRegistry: NodeRegistry,
    private config: ServerConfig = {}
  ) {
    this.nodeRegistry = builtinNodeRegistry;

    // Initialize database
    this.database = new DatabaseService(config.databasePath);

    // Initialize execution store with database
    this.executionStore = new ExecutionStore(this.database);
  }

  /**
   * Initialize server and load external nodes if enabled
   */
  async init(): Promise<void> {
    if (this.config.autoLoadExternalNodes !== false) {
      await this.loadExternalNodes();
    }

    this.executor = new WorkflowExecutor(
      this.executionStore,
      this.webhookRegistry,
      this.nodeRegistry,
      // Pass broadcast function to executor
      (message) => this.broadcastExecutionStatus(message),
      // Pass chunk handler to executor for SSE streaming
      (chunk) => this.sendChunkToSSE(chunk)
    );

    // Connect to config server for workflow updates
    await this.connectToConfigServer();
  }

  /**
   * Connect to config server WebSocket to receive workflow updates
   */
  private async connectToConfigServer(): Promise<void> {
    const configUrl = this.config.configServerUrl || "http://localhost:7575";
    const wsUrl = configUrl.replace('http://', 'ws://').replace('https://', 'wss://') + '/ws';

    console.log(`🔌 Connecting to config server: ${wsUrl}`);

    try {
      this.configWs = new WebSocket(wsUrl);

      this.configWs.onopen = async () => {
        console.log('✓ Connected to config server');

        // Load initial workflows
        await this.loadWorkflowsFromConfigServer();
      };

      this.configWs.onmessage = async (event) => {
        try {
          const message = JSON.parse(event.data.toString());

          if (message.type === 'initial') {
            // Initial list of workflows
            console.log(`📋 Received ${message.data.length} workflows from config server`);
            await this.syncWorkflows(message.data);
          } else if (message.type === 'config-updated') {
            // Workflow was updated
            const workflow = message.data;
            console.log(`🔄 Workflow updated: ${workflow.name} (${workflow.id})`);
            await this.handleWorkflowUpdate(workflow);
          }
        } catch (error) {
          console.error('Error processing config server message:', error);
        }
      };

      this.configWs.onerror = (error) => {
        console.error('Config server WebSocket error:', error);
      };

      this.configWs.onclose = () => {
        console.log('⚠️  Disconnected from config server');
        // Try to reconnect after 5 seconds
        setTimeout(() => this.connectToConfigServer(), 5000);
      };
    } catch (error) {
      console.error('Failed to connect to config server:', error);
    }
  }

  /**
   * Load all workflows from config server
   */
  private async loadWorkflowsFromConfigServer(): Promise<void> {
    const configUrl = this.config.configServerUrl || "http://localhost:7575";

    try {
      const response = await fetch(`${configUrl}/configs`);
      if (!response.ok) {
        throw new Error(`Failed to fetch workflows: ${response.statusText}`);
      }

      const workflows = await response.json();
      await this.syncWorkflows(workflows);

      // Subscribe to updates for all workflows
      if (this.configWs && this.configWs.readyState === WebSocket.OPEN) {
        for (const workflow of workflows) {
          this.configWs.send(JSON.stringify({
            type: 'subscribe',
            workflowId: workflow.id
          }));
        }
      }
    } catch (error) {
      console.error('Failed to load workflows from config server:', error);
    }
  }

  /**
   * Sync workflows - activate active ones, deactivate inactive ones
   */
  private async syncWorkflows(workflows: any[]): Promise<void> {
    for (const workflow of workflows) {
      await this.handleWorkflowUpdate(workflow);
    }
  }

  /**
   * Handle workflow update from config server
   */
  private async handleWorkflowUpdate(workflow: any): Promise<void> {
    const wasActive = this.activeWorkflows.has(workflow.id);
    const isActive = workflow.active === true;

    if (isActive && !wasActive) {
      // Activate workflow
      console.log(`  ✓ Activating: ${workflow.name}`);
      await this.activateWorkflow(workflow);
      this.activeWorkflows.set(workflow.id, workflow);
    } else if (!isActive && wasActive) {
      // Deactivate workflow
      console.log(`  ✗ Deactivating: ${workflow.name}`);
      this.deactivateWorkflow(workflow.id);
      this.activeWorkflows.delete(workflow.id);
    } else if (isActive && wasActive) {
      // Update active workflow (might have changed configuration)
      console.log(`  🔄 Updating: ${workflow.name}`);
      this.deactivateWorkflow(workflow.id);
      await this.activateWorkflow(workflow);
      this.activeWorkflows.set(workflow.id, workflow);
    }
  }

  /**
   * Load external nodes from node_modules
   */
  private async loadExternalNodes(): Promise<void> {
    const loader = new NodeLoader(this.config.projectRoot);
    const result = await loader.loadExternalNodes(this.nodeRegistry);

    this.nodeRegistry = result.registry;
    this.loadedNodes = result.loaded;

    if (result.loaded.length > 0) {
      console.log(`✓ Loaded ${result.loaded.length} external node package(s):`);
      result.loaded.forEach((pkg) => console.log(`  - ${pkg}`));
    }

    if (result.failed.length > 0) {
      console.warn(`⚠ Failed to load ${result.failed.length} package(s):`);
      result.failed.forEach(({ package: pkg, error }) => {
        console.warn(`  - ${pkg}: ${error}`);
      });
    }
  }

  /**
   * Get list of loaded external node packages
   */
  getLoadedNodes(): string[] {
    return this.loadedNodes;
  }

  /**
   * Activate workflow - register webhooks from Webhook nodes
   */
  async activateWorkflow(workflow: any): Promise<void> {
    if (!this.executor) {
      throw new Error(
        "Server not initialized. Call await server.init() before activateWorkflow()"
      );
    }

    // Find all Webhook nodes in the workflow
    const webhookNodes = workflow.nodes?.filter(
      (node: any) => node.type === "n8n-nodes-base.webhook"
    ) || [];

    // Check if workflow has executeWorkflowTrigger (subflow)
    const hasExecuteWorkflowTrigger = workflow.nodes?.some(
      (node: any) => node.type === "n8n-nodes-base.executeWorkflowTrigger"
    );

    // Skip activation if no webhooks and no executeWorkflowTrigger
    if (webhookNodes.length === 0) {
      if (!hasExecuteWorkflowTrigger) {
        console.warn(`No webhook nodes or executeWorkflowTrigger found in workflow: ${workflow.name || 'unnamed'}`);
      }
      return;
    }

    // Register each webhook node
    for (const webhookNode of webhookNodes) {
      const path = webhookNode.parameters?.path || '/';
      const httpMethod = webhookNode.parameters?.httpMethod || 'POST';

      // Clean path (remove leading slash)
      const cleanPath = path.startsWith('/') ? path.slice(1) : path;

      this.webhookRegistry.registerActivation(cleanPath, {
        workflow,
        webhookNodeName: webhookNode.name,
        path: cleanPath,
        httpMethod,
      });

      const baseUrl = this.config.baseUrl || `http://${this.config.hostname || 'localhost'}:${this.config.port || 3000}`;
      console.log(`  → ${httpMethod} ${baseUrl}/webhook/${cleanPath}`);
    }
  }

  /**
   * Deactivate workflow - unregister webhooks
   */
  deactivateWorkflow(workflowId: string): void {
    // Get all activation webhooks and find ones for this workflow
    const allWebhooks = this.webhookRegistry.getAllActivationWebhooks();
    const pathsToRemove: string[] = [];

    for (const [path, info] of allWebhooks.entries()) {
      if (info.workflow.id === workflowId) {
        pathsToRemove.push(path);
      }
    }

    // Unregister each webhook path
    for (const path of pathsToRemove) {
      this.webhookRegistry.unregisterActivation(path);
      console.log(`  ✗ Unregistered webhook: ${path}`);
    }

    if (pathsToRemove.length === 0) {
      console.log(`  No webhooks to unregister for workflow: ${workflowId}`);
    }
  }

  /**
   * Broadcast execution status to all connected WebSocket clients
   */
  private broadcastExecutionStatus(message: ExecutionStatusMessage): void {
    const data = JSON.stringify(message);
    for (const ws of this.wsClients) {
      ws.send(data);
    }
  }

  /**
   * Send chunk to all SSE clients listening for this execution
   */
  private sendChunkToSSE(chunk: StructuredChunk): void {
    const executionId = chunk.metadata.executionId;

    if (!executionId) {
      return;
    }

    // 1. Save chunk to database
    this.database.saveChunk(chunk);

    // 2. Send to active SSE clients
    const clients = this.sseClients.get(executionId);
    if (!clients || clients.size === 0) {
      return;
    }

    const data = `event: chunk\ndata: ${JSON.stringify(chunk)}\n\n`;
    const encoder = new TextEncoder();
    const encoded = encoder.encode(data);

    for (const controller of clients) {
      try {
        controller.enqueue(encoded);
      } catch (error) {
        // Client disconnected, remove from list
        clients.delete(controller);
      }
    }
  }

  /**
   * Register SSE client for an execution
   */
  private registerSSEClient(executionId: string, controller: ReadableStreamDefaultController): void {
    if (!this.sseClients.has(executionId)) {
      this.sseClients.set(executionId, new Set());
    }
    this.sseClients.get(executionId)!.add(controller);
  }

  /**
   * Unregister SSE client
   */
  private unregisterSSEClient(executionId: string, controller: ReadableStreamDefaultController): void {
    const clients = this.sseClients.get(executionId);
    if (clients) {
      clients.delete(controller);
      if (clients.size === 0) {
        this.sseClients.delete(executionId);
      }
    }
  }

  /**
   * Send execution state snapshots to a specific WebSocket client
   */
  private sendExecutionStateSnapshot(ws: ServerWebSocket<unknown>): void {
    // Send snapshots for all active executions
    const activeExecutions = this.executionStore.getAllActiveExecutions();

    for (const execution of activeExecutions) {
      const nodeStates = Array.from(execution.nodeStates.values()).map(state => ({
        nodeId: state.nodeId,
        nodeName: state.nodeName,
        status: state.status,
        input: state.input,
        output: state.output,
        startTime: state.startTime,
        endTime: state.endTime,
        error: state.error,
      }));

      const snapshot: ExecutionStatusMessage = {
        type: "execution.state.snapshot",
        executionId: execution.id,
        workflowId: execution.workflowId,
        nodeStates,
        timestamp: Date.now(),
      };

      ws.send(JSON.stringify(snapshot));
    }

    // Also send snapshots for paused/waiting executions
    const storedExecutions = this.executionStore.getAllExecutions();

    for (const execution of storedExecutions) {
      const nodeStates = Array.from(execution.nodeStates.values()).map(state => ({
        nodeId: state.nodeId,
        nodeName: state.nodeName,
        status: state.status,
        input: state.input,
        output: state.output,
        startTime: state.startTime,
        endTime: state.endTime,
        error: state.error,
      }));

      const snapshot: ExecutionStatusMessage = {
        type: "execution.state.snapshot",
        executionId: execution.id,
        workflowId: execution.workflow.id,
        nodeStates,
        timestamp: Date.now(),
      };

      ws.send(JSON.stringify(snapshot));
    }
  }

  start() {
    if (!this.executor) {
      throw new Error(
        "Server not initialized. Call await server.init() before start()"
      );
    }

    const port = this.config.port || 3000;
    const hostname = this.config.hostname || "localhost";

    // CORS headers helper
    const corsHeaders = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
    };

    const jsonResponse = (data: any, status = 200) => {
      return new Response(JSON.stringify(data), {
        status,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    };

    const server = Bun.serve({
      port,
      hostname,
      // Increase idle timeout for SSE connections (default 10s, max 255s)
      idleTimeout: 255, // ~4 minutes for long-running agent streams

      fetch: async (req, server) => {
        const url = new URL(req.url);
        const path = url.pathname;

        // Handle CORS preflight
        if (req.method === "OPTIONS") {
          return new Response(null, {
            status: 204,
            headers: corsHeaders,
          });
        }

        // WebSocket upgrade for execution status
        if (path === "/ws/execution") {
          const upgraded = server.upgrade(req);
          if (upgraded) {
            return undefined;
          }
          return new Response("WebSocket upgrade failed", { status: 400 });
        }

        // SSE endpoint for streaming agent iterations: GET /sse/execution/:executionId
        if (req.method === "GET" && path.startsWith("/sse/execution/")) {
          const executionId = path.slice("/sse/execution/".length);

          if (!executionId) {
            return jsonResponse({ error: "Missing execution ID" }, 400);
          }

          // Create SSE stream
          const stream = new ReadableStream({
            start: (controller) => {
              // Register this client
              this.registerSSEClient(executionId, controller);
              const encoder = new TextEncoder();

              // Send initial comment to keep connection alive
              controller.enqueue(encoder.encode(`: SSE stream started for ${executionId}\n\n`));

              // Load and send historical chunks from database
              const historicalChunks = this.database.getChunks(executionId);
              for (const chunk of historicalChunks) {
                const data = `event: chunk\ndata: ${JSON.stringify(chunk)}\n\n`;
                controller.enqueue(encoder.encode(data));
              }
            },
            cancel: () => {
              // Client disconnected - cleanup happens in sendChunkToSSE
            },
          });

          return new Response(stream, {
            headers: {
              "Content-Type": "text/event-stream",
              "Cache-Control": "no-cache",
              "Connection": "keep-alive",
              ...corsHeaders,
            },
          });
        }

        // Test webhook route: POST/GET /webhook-test/{path} (uses pinData if available)
        if (path.startsWith("/webhook-test/")) {
          const webhookPath = path.slice("/webhook-test/".length);

          if (!webhookPath) {
            return jsonResponse({ error: "Missing webhook path" }, 400);
          }

          try {
            const body = await req.json().catch(() => ({}));
            const headers: Record<string, string> = {};
            req.headers.forEach((value, key) => {
              headers[key] = value;
            });

            const query: Record<string, string> = {};
            url.searchParams.forEach((value, key) => {
              query[key] = value;
            });

            // Check if this is an activation webhook
            const activationWebhook = this.webhookRegistry.getActivation(webhookPath);
            if (activationWebhook) {
              try {
                // Verify HTTP method matches
                if (req.method !== activationWebhook.httpMethod) {
                  return new Response(
                    JSON.stringify({
                      error: `Method not allowed. Expected ${activationWebhook.httpMethod}`
                    }),
                    {
                      status: 405,
                      headers: { ...corsHeaders, "Content-Type": "application/json" },
                    }
                  );
                }

                // Execute workflow from webhook node WITH testMode enabled
                const result = await this.executor?.executeFromWebhook(
                  activationWebhook.workflow,
                  activationWebhook.webhookNodeName,
                  {
                    body,
                    headers,
                    params: {},
                    query,
                    request: req,
                  },
                  true // testMode = true (use pinData)
                );

                // Handle webhook response
                if (result && typeof result === 'object' && 'status' in result) {
                  return new Response(
                    JSON.stringify(result.body || result),
                    {
                      status: result.status || 200,
                      headers: { ...corsHeaders, "Content-Type": "application/json" },
                    }
                  );
                }

                return new Response(JSON.stringify(result), {
                  headers: { ...corsHeaders, "Content-Type": "application/json" },
                });
              } catch (error) {
                console.error("Test webhook error:", error);
                return new Response(
                  JSON.stringify({
                    error: error instanceof Error ? error.message : "Unknown error",
                  }),
                  {
                    status: 500,
                    headers: { ...corsHeaders, "Content-Type": "application/json" },
                  }
                );
              }
            }

            return new Response(
              JSON.stringify({ error: `Test webhook not found: ${webhookPath}` }),
              {
                status: 404,
                headers: { ...corsHeaders, "Content-Type": "application/json" },
              }
            );
          } catch (error) {
            console.error("Test webhook error:", error);
            return new Response(
              JSON.stringify({
                error: error instanceof Error ? error.message : "Unknown error",
              }),
              {
                status: 500,
                headers: { ...corsHeaders, "Content-Type": "application/json" },
              }
            );
          }
        }

        // Webhook route: POST /webhook/{path} or POST /webhook/{executionId}/{suffix}
        if (path.startsWith("/webhook/")) {
          const webhookPath = path.slice("/webhook/".length);

          if (!webhookPath) {
            return jsonResponse({ error: "Missing webhook path" }, 400);
          }

          try {
            const body = await req.json().catch(() => ({}));
            const headers: Record<string, string> = {};
            req.headers.forEach((value, key) => {
              headers[key] = value;
            });

            const query: Record<string, string> = {};
            url.searchParams.forEach((value, key) => {
              query[key] = value;
            });

            // Check if this is an activation webhook first
            const activationWebhook = this.webhookRegistry.getActivation(webhookPath);
            if (activationWebhook) {
              try {
                // Verify HTTP method matches
                if (req.method !== activationWebhook.httpMethod) {
                  return new Response(
                    JSON.stringify({
                      error: `Method not allowed. Expected ${activationWebhook.httpMethod}`
                    }),
                    {
                      status: 405,
                      headers: { ...corsHeaders, "Content-Type": "application/json" },
                    }
                  );
                }

                // Execute workflow from webhook node
                const result = await this.executor?.executeFromWebhook(
                  activationWebhook.workflow,
                  activationWebhook.webhookNodeName,
                  {
                    body,
                    headers,
                    params: {},
                    query,
                    request: req,
                  }
                );

                // Handle webhook response
                if (result && typeof result === 'object' && 'status' in result) {
                  return new Response(
                    JSON.stringify(result.body || result),
                    {
                      status: result.status || 200,
                      headers: { ...corsHeaders, "Content-Type": "application/json" },
                    }
                  );
                }

                return new Response(JSON.stringify(result), {
                  headers: { ...corsHeaders, "Content-Type": "application/json" },
                });
              } catch (error) {
                console.error("Activation webhook error:", error);
                return new Response(
                  JSON.stringify({
                    error: error instanceof Error ? error.message : "Unknown error",
                  }),
                  {
                    status: 500,
                    headers: { ...corsHeaders, "Content-Type": "application/json" },
                  }
                );
              }
            }

            // If not activation webhook, try Wait webhook pattern (executionId/suffix)
            const parts = webhookPath.split("/");
            const executionId = parts[0];
            const suffix = parts.slice(1).join("/") || "";

            const waitWebhookPath = suffix ? `${executionId}/${suffix}` : executionId;
            const waitWebhook = this.webhookRegistry.get(waitWebhookPath);

            if (!waitWebhook) {
              return new Response(
                JSON.stringify({ error: `Webhook not found: ${webhookPath}` }),
                {
                  status: 404,
                  headers: { ...corsHeaders, "Content-Type": "application/json" },
                }
              );
            }

            // Parse params for Wait webhook
            const params: Record<string, string> = { executionId };
            if (suffix) params.suffix = suffix;

            // Execute workflow continuation in background (don't await)
            // This allows us to return HTTP response immediately
            this.executor?.resumeFromWebhook(
              executionId,
              waitWebhookPath,
              {
                body,
                headers,
                params,
                query,
                request: req,
              }
            ).catch(error => {
              console.error("Background workflow execution error:", error);
            });

            // Return immediate response
            return new Response(JSON.stringify({
              status: "ok",
              message: "Workflow resumed in background",
              executionId
            }), {
              headers: { ...corsHeaders, "Content-Type": "application/json" },
            });
          } catch (error) {
            console.error("Webhook error:", error);
            return new Response(
              JSON.stringify({
                error: error instanceof Error ? error.message : "Unknown error",
              }),
              {
                status: 500,
                headers: { ...corsHeaders, "Content-Type": "application/json" },
              }
            );
          }
        }

        // API: GET /api/executions - List all executions with pagination
        if (req.method === "GET" && path === "/api/executions") {
          const limit = parseInt(url.searchParams.get("limit") || "50");
          const offset = parseInt(url.searchParams.get("offset") || "0");
          const executions = this.database.getAllExecutions(limit, offset);

          // Add workflow name from workflow_data
          const enrichedExecutions = executions.map((exec) => {
            let workflowName = "Unnamed Workflow";
            if (exec.workflow_data) {
              try {
                const workflow = JSON.parse(exec.workflow_data);
                workflowName = workflow.name || workflow.id || "Unnamed Workflow";
              } catch (e) {
                // Ignore parse errors
              }
            }
            return {
              ...exec,
              workflow_name: workflowName,
            };
          });

          return jsonResponse(enrichedExecutions);
        }

        // API: GET /api/executions/:id - Get execution details with chunks and node states
        if (req.method === "GET" && path.startsWith("/api/executions/") && !path.endsWith("/chunks")) {
          const executionId = path.slice("/api/executions/".length);

          if (!executionId) {
            return jsonResponse({ error: "Missing execution ID" }, 400);
          }

          const execution = this.database.getExecution(executionId);

          if (!execution) {
            return jsonResponse({ error: "Execution not found" }, 404);
          }

          const chunks = this.database.getChunks(executionId);
          const nodeStates = this.database.getNodeStates(executionId);

          // Add workflow name from workflow_data
          let workflowName = "Unnamed Workflow";
          if (execution.workflow_data) {
            try {
              const workflow = JSON.parse(execution.workflow_data);
              workflowName = workflow.name || workflow.id || "Unnamed Workflow";
            } catch (e) {
              // Ignore parse errors
            }
          }

          return jsonResponse({
            ...execution,
            workflow_name: workflowName,
            chunks,
            nodeStates,
          });
        }

        // API: GET /api/executions/:id/chunks - Get chunks for execution
        if (req.method === "GET" && path.startsWith("/api/executions/") && path.endsWith("/chunks")) {
          const executionId = path.slice("/api/executions/".length, -"/chunks".length);

          if (!executionId) {
            return jsonResponse({ error: "Missing execution ID" }, 400);
          }

          const chunks = this.database.getChunks(executionId);
          return jsonResponse(chunks);
        }

        // API: POST /api/executions/:id/stop - Stop running execution
        if (req.method === "POST" && path.startsWith("/api/executions/") && path.endsWith("/stop")) {
          const executionId = path.slice("/api/executions/".length, -"/stop".length);

          if (!executionId) {
            return jsonResponse({ error: "Missing execution ID" }, 400);
          }

          const execution = this.database.getExecution(executionId);

          if (!execution) {
            return jsonResponse({ error: "Execution not found" }, 404);
          }

          if (execution.status !== "running") {
            return jsonResponse({ error: "Execution is not running" }, 400);
          }

          // Update execution status to error (stopped)
          this.database.updateExecutionStatus(executionId, "error", Date.now());

          // Delete from active executions
          this.executionStore.deleteActiveExecution(executionId);

          return jsonResponse({
            success: true,
            message: "Execution stopped",
            executionId
          });
        }

        // API: DELETE /api/executions/:id - Delete execution
        if (req.method === "DELETE" && path.startsWith("/api/executions/")) {
          const executionId = path.slice("/api/executions/".length);

          if (!executionId || executionId.includes("/")) {
            return jsonResponse({ error: "Missing execution ID" }, 400);
          }

          const execution = this.database.getExecution(executionId);

          if (!execution) {
            return jsonResponse({ error: "Execution not found" }, 404);
          }

          // Delete execution (cascades to chunks and node states)
          this.database.deleteExecution(executionId);

          return jsonResponse({
            success: true,
            message: "Execution deleted",
            executionId
          });
        }

        // API: POST /api/executions/:id/pin-node - Pin node output from execution
        if (req.method === "POST" && path.match(/^\/api\/executions\/[^\/]+\/pin-node$/)) {
          const executionId = path.slice("/api/executions/".length, -"/pin-node".length);

          if (!executionId) {
            return jsonResponse({ error: "Missing execution ID" }, 400);
          }

          const body = await req.json();
          const { nodeName, workflowId } = body;

          if (!nodeName) {
            return jsonResponse({ error: "Missing nodeName" }, 400);
          }

          if (!workflowId) {
            return jsonResponse({ error: "Missing workflowId" }, 400);
          }

          // Get execution data
          const execution = this.database.getExecution(executionId);

          if (!execution) {
            return jsonResponse({ error: "Execution not found" }, 404);
          }

          // Get node states to find output data
          const nodeStates = this.database.getNodeStates(executionId);
          const nodeState = nodeStates.find(
            (state) => state.node_name === nodeName
          );

          if (!nodeState || !nodeState.output_data) {
            return jsonResponse({ error: "Node output not found" }, 404);
          }

          // Parse output data
          let outputData;
          try {
            outputData = JSON.parse(nodeState.output_data);
          } catch (e) {
            return jsonResponse({ error: "Failed to parse output data" }, 500);
          }

          // Update workflow pinData in config server
          const configApiUrl = process.env.CONFIG_API || "http://localhost:7575";
          const configResponse = await fetch(
            `${configApiUrl}/configs/${workflowId}?partial=true`,
            {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                pinData: {
                  [nodeName]: outputData,
                },
              }),
            }
          );

          if (!configResponse.ok) {
            return jsonResponse(
              { error: "Failed to update workflow pinData" },
              500
            );
          }

          return jsonResponse({
            success: true,
            message: `Pinned output for node "${nodeName}"`,
            nodeName,
            workflowId,
          });
        }

        // Triggers route: GET /triggers - List activation webhooks
        if (req.method === "GET" && path === "/triggers") {
          const activationWebhooks = Array.from(
            this.webhookRegistry.getAllActivationWebhooks().entries()
          ).map(([path, info]) => ({
            path,
            httpMethod: info.httpMethod,
            workflow: info.workflow.id || 'unnamed',
            webhookNode: info.webhookNodeName,
          }));

          return jsonResponse(activationWebhooks);
        }

        // Status route: GET /status
        if (req.method === "GET" && path === "/status") {
          const activationWebhooks = Array.from(
            this.webhookRegistry.getAllActivationWebhooks().entries()
          ).map(([path, info]) => ({
            path,
            httpMethod: info.httpMethod,
            workflow: info.workflow.id || 'unnamed',
            webhookNode: info.webhookNodeName,
          }));

          return new Response(
            JSON.stringify({
              status: "running",
              executions: this.executionStore.getAllExecutions().length,
              webhooks: {
                wait: this.webhookRegistry.getAllWebhooks().size,
                activation: this.webhookRegistry.getAllActivationWebhooks().size,
              },
              activationWebhooks,
              nodes: {
                total: Object.keys(this.nodeRegistry).length,
                external: this.loadedNodes,
              },
            }),
            {
              headers: { "Content-Type": "application/json" },
            }
          );
        }

        // AI Chat route: POST /api/chat
        // Streams chat response using Claude SDK with MCP tools
        if (req.method === "POST" && path === "/api/chat") {
          try {
            const body = await req.json() as {
              messages?: Array<{ role: 'user' | 'assistant'; content: string }>;
              workflowId?: string;
              workflowName?: string;
              selectedNodeId?: string;
              selectedNodeName?: string;
              selectedNodeType?: string;
              enableMcpTools?: boolean;
              mcpToolsConfig?: 'vibeflow' | 'flow-editor' | 'node-editor' | 'executor';
            };
            const {
              messages,
              workflowId,
              workflowName,
              selectedNodeId,
              selectedNodeName,
              selectedNodeType,
              enableMcpTools = true,
              mcpToolsConfig = 'vibeflow'
            } = body;

            if (!messages || !Array.isArray(messages)) {
              return jsonResponse({ error: "Missing 'messages' field (array)" }, 400);
            }

            // Import AI Chat service
            const { AIChatService } = await import('../services/ai-chat.ts');
            const chatService = new AIChatService();

            // Create SSE stream
            const stream = new ReadableStream({
              async start(controller) {
                try {
                  // Stream chat response
                  for await (const chunk of chatService.chat(messages, {
                    workflowId,
                    workflowName,
                    selectedNodeId,
                    selectedNodeName,
                    selectedNodeType,
                    enableMcpTools,
                    mcpToolsConfig,
                  })) {
                    const data = `data: ${JSON.stringify(chunk)}\n\n`;
                    controller.enqueue(new TextEncoder().encode(data));
                  }

                  controller.close();
                } catch (error) {
                  console.error('[AI Chat] Stream error:', error);
                  const errorData = `data: ${JSON.stringify({
                    type: 'error',
                    data: { error: error instanceof Error ? error.message : String(error) }
                  })}\n\n`;
                  controller.enqueue(new TextEncoder().encode(errorData));
                  controller.close();
                }
              },
            });

            return new Response(stream, {
              headers: {
                "Content-Type": "text/event-stream",
                "Cache-Control": "no-cache",
                "Connection": "keep-alive",
                ...corsHeaders,
              },
            });

          } catch (error) {
            console.error('[AI Chat] Error:', error);
            return jsonResponse({
              error: error instanceof Error ? error.message : String(error)
            }, 500);
          }
        }

        // Nodes route: GET /nodes
        if (req.method === "GET" && path === "/nodes") {
          return new Response(
            JSON.stringify({
              nodes: Object.keys(this.nodeRegistry).sort(),
              externalPackages: this.loadedNodes,
            }),
            {
              headers: {
                "Content-Type": "application/json",
                "Access-Control-Allow-Origin": "*",
                "Access-Control-Allow-Methods": "GET, OPTIONS",
                "Access-Control-Allow-Headers": "Content-Type",
              },
            }
          );
        }

        // Node defaults route: GET /nodes/{type}/defaults
        if (req.method === "GET" && path.startsWith("/nodes/") && path.endsWith("/defaults")) {
          const nodeType = decodeURIComponent(
            path.slice("/nodes/".length, -"/defaults".length)
          );

          const nodeClass = this.nodeRegistry[nodeType];

          if (!nodeClass) {
            return jsonResponse({ error: `Node type '${nodeType}' not found` }, 404);
          }

          try {
            const nodeInstance = new nodeClass();
            const description = nodeInstance.description;

            return jsonResponse({
              defaults: description.defaults || {},
              properties: description.properties || [],
              inputs: description.inputs || [],
              outputs: description.outputs || [],
              displayName: description.displayName,
              icon: description.icon,
              iconColor: description.iconColor,
            });
          } catch (error) {
            console.error(`Failed to get node description for ${nodeType}:`, error);
            return jsonResponse(
              {
                error: `Failed to load node description: ${
                  error instanceof Error ? error.message : "Unknown error"
                }`,
              },
              500
            );
          }
        }

        // Node Store API: GET /api/nodes/installed - List installed n8n packages
        if (req.method === "GET" && path === "/api/nodes/installed") {
          try {
            const packageJsonPath = join(this.config.projectRoot || process.cwd(), "package.json");
            const file = Bun.file(packageJsonPath);
            const packageJson = await file.json();
            const dependencies = packageJson.dependencies || {};

            // Get installed n8n packages
            const installedPackages = [];
            for (const [name, version] of Object.entries(dependencies)) {
              try {
                // Check if package has n8n nodes
                const pkgPath = join(this.config.projectRoot || process.cwd(), "node_modules", name, "package.json");
                const pkgFile = Bun.file(pkgPath);
                const pkgJson = await pkgFile.json();

                if (pkgJson.n8n?.nodes && pkgJson.n8n.nodes.length > 0) {
                  // Get enriched info
                  const enriched = await this.npmRegistry.getEnrichedPackageInfo(name, version as string);
                  installedPackages.push(enriched);
                }
              } catch (error) {
                // Skip packages that can't be read
                console.warn(`Failed to read package ${name}:`, error);
              }
            }

            return jsonResponse(installedPackages);
          } catch (error) {
            console.error("Failed to get installed nodes:", error);
            return jsonResponse(
              {
                error: `Failed to get installed nodes: ${
                  error instanceof Error ? error.message : "Unknown error"
                }`,
              },
              500
            );
          }
        }

        // Node Store API: GET /api/nodes/search - Search n8n packages on npm
        if (req.method === "GET" && path === "/api/nodes/search") {
          try {
            const userQuery = url.searchParams.get("q") || "";
            const size = parseInt(url.searchParams.get("size") || "50");

            // Always apply keywords filter on backend
            const finalQuery = userQuery
              ? `${userQuery} keywords:n8n-community-node-package`
              : "keywords:n8n-community-node-package";

            const packages = await this.npmRegistry.searchN8nPackages(finalQuery, size);
            return jsonResponse(packages);
          } catch (error) {
            console.error("Failed to search nodes:", error);
            return jsonResponse(
              {
                error: `Failed to search nodes: ${
                  error instanceof Error ? error.message : "Unknown error"
                }`,
              },
              500
            );
          }
        }

        // Node Store API: POST /api/nodes/install - Install npm package
        if (req.method === "POST" && path === "/api/nodes/install") {
          try {
            const body = await req.json();
            const { packageName } = body;

            if (!packageName) {
              return jsonResponse({ error: "Missing packageName" }, 400);
            }

            // Install package using bun
            const proc = Bun.spawn(["bun", "add", packageName], {
              cwd: this.config.projectRoot || process.cwd(),
              stdout: "pipe",
              stderr: "pipe",
            });

            const output = await new Response(proc.stdout).text();
            const exitCode = await proc.exited;

            if (exitCode !== 0) {
              const error = await new Response(proc.stderr).text();
              throw new Error(`Installation failed: ${error}`);
            }

            console.log(`✓ Installed package: ${packageName}`);

            // Reload nodes
            await this.loadExternalNodes();

            return jsonResponse({
              success: true,
              message: `Package ${packageName} installed successfully`,
              packageName,
            });
          } catch (error) {
            console.error("Failed to install node:", error);
            return jsonResponse(
              {
                error: `Failed to install node: ${
                  error instanceof Error ? error.message : "Unknown error"
                }`,
              },
              500
            );
          }
        }

        // Node Store API: POST /api/nodes/uninstall - Uninstall npm package
        if (req.method === "POST" && path === "/api/nodes/uninstall") {
          try {
            const body = await req.json();
            const { packageName } = body;

            if (!packageName) {
              return jsonResponse({ error: "Missing packageName" }, 400);
            }

            // Uninstall package using bun
            const proc = Bun.spawn(["bun", "remove", packageName], {
              cwd: this.config.projectRoot || process.cwd(),
              stdout: "pipe",
              stderr: "pipe",
            });

            const output = await new Response(proc.stdout).text();
            const exitCode = await proc.exited;

            if (exitCode !== 0) {
              const error = await new Response(proc.stderr).text();
              throw new Error(`Uninstallation failed: ${error}`);
            }

            console.log(`✓ Uninstalled package: ${packageName}`);

            // Reload nodes
            await this.loadExternalNodes();

            return jsonResponse({
              success: true,
              message: `Package ${packageName} uninstalled successfully`,
              packageName,
            });
          } catch (error) {
            console.error("Failed to uninstall node:", error);
            return jsonResponse(
              {
                error: `Failed to uninstall node: ${
                  error instanceof Error ? error.message : "Unknown error"
                }`,
              },
              500
            );
          }
        }

        // Node Store API: POST /api/nodes/update - Update npm package
        if (req.method === "POST" && path === "/api/nodes/update") {
          try {
            const body = await req.json();
            const { packageName } = body;

            if (!packageName) {
              return jsonResponse({ error: "Missing packageName" }, 400);
            }

            // Update package using bun (remove + add latest)
            const removeProc = Bun.spawn(["bun", "remove", packageName], {
              cwd: this.config.projectRoot || process.cwd(),
              stdout: "pipe",
              stderr: "pipe",
            });
            await removeProc.exited;

            const addProc = Bun.spawn(["bun", "add", packageName], {
              cwd: this.config.projectRoot || process.cwd(),
              stdout: "pipe",
              stderr: "pipe",
            });

            const exitCode = await addProc.exited;

            if (exitCode !== 0) {
              const error = await new Response(addProc.stderr).text();
              throw new Error(`Update failed: ${error}`);
            }

            console.log(`✓ Updated package: ${packageName}`);

            // Reload nodes
            await this.loadExternalNodes();

            return jsonResponse({
              success: true,
              message: `Package ${packageName} updated successfully`,
              packageName,
            });
          } catch (error) {
            console.error("Failed to update node:", error);
            return jsonResponse(
              {
                error: `Failed to update node: ${
                  error instanceof Error ? error.message : "Unknown error"
                }`,
              },
              500
            );
          }
        }

        return new Response("Not Found", { status: 404 });
      },

      // WebSocket handlers
      websocket: {
        open: (ws) => {
          this.wsClients.add(ws);
          console.log(`WebSocket client connected (total: ${this.wsClients.size})`);

          // Send current execution state snapshots to the new client
          this.sendExecutionStateSnapshot(ws);
        },

        close: (ws) => {
          this.wsClients.delete(ws);
          console.log(`WebSocket client disconnected (total: ${this.wsClients.size})`);
        },

        message: (ws, message) => {
          // Handle incoming messages if needed in the future
          // For now, this is server->client only
        },
      },
    });

    const baseUrl = this.config.baseUrl || `http://${hostname}:${port}`;
    const wsUrl = `ws://${hostname}:${port}`;
    console.log(`🚀 Vibeflow server running at ${baseUrl}`);
    console.log(`   POST/GET ${baseUrl}/webhook/{path} - Activation webhooks`);
    console.log(
      `   POST ${baseUrl}/webhook/{executionId}/{suffix} - Wait webhooks`
    );
    console.log(`   GET  ${baseUrl}/status - Server status`);
    console.log(`   GET  ${baseUrl}/nodes - List all available nodes`);
    console.log(`   GET  ${baseUrl}/api/executions - List all executions`);
    console.log(`   GET  ${baseUrl}/api/executions/:id - Get execution details`);
    console.log(`   GET  ${baseUrl}/api/executions/:id/chunks - Get execution chunks`);
    console.log(`   GET  ${baseUrl}/sse/execution/:id - SSE stream for execution`);
    console.log(`   WS   ${wsUrl}/ws/execution - Execution status updates`);

    return server;
  }

  getExecutor(): WorkflowExecutor | undefined {
    return this.executor;
  }

  getExecutionStore(): ExecutionStore {
    return this.executionStore;
  }

  getWebhookRegistry(): WebhookRegistry {
    return this.webhookRegistry;
  }

  /**
   * Execute a workflow programmatically (for testing)
   */
  async executeWorkflow(
    workflow: any,
    additionalData: any = {}
  ): Promise<any> {
    if (!this.executor) {
      throw new Error("Server not initialized. Call init() first.");
    }

    return await this.executor.execute(workflow, additionalData, "integrated");
  }
}
