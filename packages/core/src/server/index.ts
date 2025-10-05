/**
 * Bun HTTP Server with webhook routes
 */

import { ExecutionStore } from "../engine/execution-store.ts";
import { NodeLoader } from "../engine/node-loader.ts";
import { WebhookRegistry } from "../engine/webhook-registry.ts";
import {
  type NodeRegistry,
  WorkflowExecutor,
} from "../engine/workflow-executor.ts";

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
}

export class VibeflowServer {
  private executor: WorkflowExecutor | undefined;
  private executionStore = new ExecutionStore();
  private webhookRegistry = new WebhookRegistry();
  private nodeRegistry: NodeRegistry;
  private loadedNodes: string[] = [];

  constructor(
    builtinNodeRegistry: NodeRegistry,
    private config: ServerConfig = {}
  ) {
    this.nodeRegistry = builtinNodeRegistry;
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
      this.nodeRegistry
    );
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

  start() {
    if (!this.executor) {
      throw new Error(
        "Server not initialized. Call await server.init() before start()"
      );
    }

    const port = this.config.port || 3000;
    const hostname = this.config.hostname || "localhost";

    const server = Bun.serve({
      port,
      hostname,

      fetch: async (req) => {
        const url = new URL(req.url);
        const path = url.pathname;

        // Webhook route: POST /webhook/:executionId/:suffix
        if (req.method === "POST" && path.startsWith("/webhook/")) {
          const parts = path.slice("/webhook/".length).split("/");
          const executionId = parts[0];
          const suffix = parts.slice(1).join("/") || "";

          if (!executionId) {
            return new Response(
              JSON.stringify({ error: "Missing execution ID" }),
              {
                status: 400,
                headers: { "Content-Type": "application/json" },
              }
            );
          }

          const webhookPath = suffix ? `${executionId}/${suffix}` : executionId;

          try {
            const body = await req.json().catch(() => ({}));
            const headers: Record<string, string> = {};
            req.headers.forEach((value, key) => {
              headers[key] = value;
            });

            // Parse params and query from URL
            const params: Record<string, string> = { executionId };
            if (suffix) params.suffix = suffix;

            const query: Record<string, string> = {};
            url.searchParams.forEach((value, key) => {
              query[key] = value;
            });

            const result = await this.executor?.resumeFromWebhook(
              executionId,
              webhookPath,
              {
                body,
                headers,
                params,
                query,
                request: req,
              }
            );

            return new Response(JSON.stringify(result), {
              headers: { "Content-Type": "application/json" },
            });
          } catch (error) {
            console.error("Webhook error:", error);
            return new Response(
              JSON.stringify({
                error: error instanceof Error ? error.message : "Unknown error",
              }),
              {
                status: 500,
                headers: { "Content-Type": "application/json" },
              }
            );
          }
        }

        // Execute workflow route: POST /execute
        if (req.method === "POST" && path === "/execute") {
          try {
            const body = (await req.json()) as any;

            // Support both formats:
            // 1. {"workflow": {...}} - wrapped format
            // 2. {...} - direct n8n workflow format
            const workflow = body.workflow || (body.nodes ? body : null);

            if (!workflow) {
              return new Response(
                JSON.stringify({ error: "Missing workflow" }),
                {
                  status: 400,
                  headers: { "Content-Type": "application/json" },
                }
              );
            }

            const baseUrl = this.config.baseUrl || `http://${hostname}:${port}`;
            const executionId = `exec_${Date.now()}_${Math.random()
              .toString(36)
              .substr(2, 9)}`;

            const result = await this.executor?.execute(workflow, {
              executionId,
              webhookWaitingBaseUrl: baseUrl,
            });

            // Get webhook info if execution is waiting
            const webhooks = Array.from(
              this.webhookRegistry.getAllWebhooks().entries()
            )
              .filter(([path]) => path.startsWith(executionId))
              .map(([path, info]) => ({
                path,
                url: `${baseUrl}/webhook/${path}`,
                info,
              }));

            return new Response(
              JSON.stringify({
                executionId,
                result,
                webhooks: webhooks.length > 0 ? webhooks : undefined,
              }),
              {
                headers: { "Content-Type": "application/json" },
              }
            );
          } catch (error) {
            console.error("Execution error:", error);
            return new Response(
              JSON.stringify({
                error: error instanceof Error ? error.message : "Unknown error",
              }),
              {
                status: 500,
                headers: { "Content-Type": "application/json" },
              }
            );
          }
        }

        // Status route: GET /status
        if (req.method === "GET" && path === "/status") {
          return new Response(
            JSON.stringify({
              status: "running",
              executions: this.executionStore.getAllExecutions().length,
              webhooks: this.webhookRegistry.getAllWebhooks().size,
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

        // Nodes route: GET /nodes
        if (req.method === "GET" && path === "/nodes") {
          return new Response(
            JSON.stringify({
              nodes: Object.keys(this.nodeRegistry).sort(),
              externalPackages: this.loadedNodes,
            }),
            {
              headers: { "Content-Type": "application/json" },
            }
          );
        }

        return new Response("Not Found", { status: 404 });
      },
    });

    const baseUrl = this.config.baseUrl || `http://${hostname}:${port}`;
    console.log(`🚀 Vibeflow server running at ${baseUrl}`);
    console.log(`   POST ${baseUrl}/execute - Execute workflow`);
    console.log(
      `   POST ${baseUrl}/webhook/:executionId/:suffix - Resume webhook`
    );
    console.log(`   GET  ${baseUrl}/status - Server status`);
    console.log(`   GET  ${baseUrl}/nodes - List all available nodes`);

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
}
