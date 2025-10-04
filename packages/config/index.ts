import { ConfigManager } from "./config-manager";
import type { ServerWebSocket } from "bun";

const CONFIGS_DIR = process.env.CONFIGS_DIR || "./configs";
const PORT = parseInt(process.env.PORT || "3000");

const manager = new ConfigManager(CONFIGS_DIR);

// Load all configs on startup
await manager.loadAll();

// WebSocket clients with their subscribed workflow IDs
const clients = new Map<ServerWebSocket, Set<string>>();

const server = Bun.serve({
  port: PORT,

  async fetch(req, server) {
    const url = new URL(req.url);
    const method = req.method;

    // Upgrade to WebSocket
    if (url.pathname === "/ws") {
      const upgraded = server.upgrade(req);
      if (!upgraded) {
        return new Response("WebSocket upgrade failed", { status: 400 });
      }
      return undefined;
    }

    // GET /configs - list all workflows
    if (url.pathname === "/configs" && method === "GET") {
      const workflows = manager.list();
      return Response.json(workflows);
    }

    // GET /configs/:id - read specific workflow
    const configMatch = url.pathname.match(/^\/configs\/([^/]+)$/);
    if (configMatch && method === "GET") {
      const id = configMatch[1];
      const workflow = await manager.read(id);
      if (!workflow) return new Response("Not found", { status: 404 });
      return Response.json(workflow);
    }

    // PATCH /configs/:id - write workflow
    if (configMatch && method === "PATCH") {
      const id = configMatch[1];
      const workflow = await req.json();
      await manager.write(id, workflow);
      return Response.json({ success: true });
    }

    // POST /validate - validate workflow
    if (url.pathname === "/validate" && method === "POST") {
      const body = await req.json();
      const result = manager.validate(body);
      return Response.json(result);
    }

    // Node operations: /configs/:workflowId/nodes/:nodeId
    const nodeMatch = url.pathname.match(/^\/configs\/([^/]+)\/nodes\/([^/]+)$/);
    if (nodeMatch) {
      const [, workflowId, nodeId] = nodeMatch;

      if (method === "GET") {
        const node = manager.getNode(workflowId, nodeId);
        if (!node) return new Response("Not found", { status: 404 });
        return Response.json(node);
      }

      if (method === "PATCH") {
        const updates = await req.json();
        const node = await manager.updateNode(workflowId, nodeId, updates);
        return Response.json(node);
      }

      if (method === "DELETE") {
        await manager.deleteNode(workflowId, nodeId);
        return Response.json({ success: true });
      }
    }

    // POST /configs/:workflowId/nodes - create node
    const createNodeMatch = url.pathname.match(/^\/configs\/([^/]+)\/nodes$/);
    if (createNodeMatch && method === "POST") {
      const workflowId = createNodeMatch[1];
      const nodeData = await req.json();
      const node = await manager.addNode(workflowId, nodeData);
      return Response.json(node);
    }

    // Edge operations: /configs/:workflowId/edges/:fromNode/:toNode
    const edgeMatch = url.pathname.match(/^\/configs\/([^/]+)\/edges\/([^/]+)\/([^/]+)$/);
    if (edgeMatch) {
      const [, workflowId, fromNode, toNode] = edgeMatch;

      if (method === "POST") {
        const { outputIndex, inputIndex } = await req.json();
        await manager.addEdge(workflowId, fromNode, toNode, outputIndex, inputIndex);
        return Response.json({ success: true });
      }

      if (method === "DELETE") {
        await manager.deleteEdge(workflowId, fromNode, toNode);
        return Response.json({ success: true });
      }

      if (method === "GET") {
        const edges = manager.getEdges(workflowId, fromNode);
        return Response.json(edges);
      }
    }

    return new Response("Not found", { status: 404 });
  },

  websocket: {
    async open(ws) {
      clients.set(ws, new Set());
      // Send list of all configs on connect
      const workflows = manager.list();
      ws.send(JSON.stringify({ type: "initial", data: workflows }));
    },
    message(ws, message) {
      const data = JSON.parse(message as string);

      if (data.type === "subscribe" && data.workflowId) {
        const subscriptions = clients.get(ws);
        if (subscriptions) {
          subscriptions.add(data.workflowId);

          // Set up watcher for this workflow if not already watching
          manager.watch(data.workflowId, () => {
            const workflow = manager.getWorkflow(data.workflowId);
            // Notify all clients subscribed to this workflow
            clients.forEach((subs, client) => {
              if (subs.has(data.workflowId)) {
                client.send(JSON.stringify({
                  type: "config-updated",
                  workflowId: data.workflowId,
                  data: workflow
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
