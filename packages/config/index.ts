import { ConfigManager } from "./config-manager";
import type { ServerWebSocket } from "bun";

const CONFIG_PATH = process.env.CONFIG_PATH || "./sample.json";
const PORT = parseInt(process.env.PORT || "3000");

const manager = new ConfigManager(CONFIG_PATH);

// Load config on start
await manager.read();

// WebSocket clients
const clients = new Set<ServerWebSocket>();

// Watch for config changes and notify WS clients
manager.watch(() => {
  const workflow = manager.getWorkflow();
  clients.forEach((ws) => {
    ws.send(JSON.stringify({ type: "config-updated", data: workflow }));
  });
});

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

    // GET /config - read workflow
    if (url.pathname === "/config" && method === "GET") {
      const workflow = manager.getWorkflow();
      return Response.json(workflow);
    }

    // PATCH /config - write workflow
    if (url.pathname === "/config" && method === "PATCH") {
      const workflow = await req.json();
      await manager.write(workflow);
      return Response.json({ success: true });
    }

    // POST /validate - validate workflow
    if (url.pathname === "/validate" && method === "POST") {
      const text = await req.text();
      let workflow;

      if (!text) {
        // If body is empty, validate current config from file
        workflow = manager.getWorkflow();
        if (!workflow) {
          return Response.json(
            {
              valid: false,
              errors: [{ field: "workflow", message: "No workflow loaded" }],
            },
            { status: 400 }
          );
        }
      } else {
        workflow = JSON.parse(text);
      }

      const result = manager.validate(workflow);
      return Response.json(result);
    }

    // Node operations
    const nodeMatch = url.pathname.match(/^\/nodes\/([^/]+)$/);
    if (nodeMatch) {
      const nodeId = nodeMatch[1];

      if (method === "GET") {
        const node = manager.getNode(nodeId);
        if (!node) return new Response("Not found", { status: 404 });
        return Response.json(node);
      }

      if (method === "PATCH") {
        const updates = await req.json();
        const node = await manager.updateNode(nodeId, updates);
        return Response.json(node);
      }

      if (method === "DELETE") {
        await manager.deleteNode(nodeId);
        return Response.json({ success: true });
      }
    }

    // POST /nodes - create node
    if (url.pathname === "/nodes" && method === "POST") {
      const nodeData = await req.json();
      const node = await manager.addNode(nodeData);
      return Response.json(node);
    }

    // Edge operations
    const edgeMatch = url.pathname.match(/^\/edges\/([^/]+)\/([^/]+)$/);
    if (edgeMatch) {
      const [, fromNode, toNode] = edgeMatch;

      if (method === "POST") {
        const { outputIndex, inputIndex } = await req.json();
        await manager.addEdge(fromNode, toNode, outputIndex, inputIndex);
        return Response.json({ success: true });
      }

      if (method === "DELETE") {
        await manager.deleteEdge(fromNode, toNode);
        return Response.json({ success: true });
      }

      if (method === "GET") {
        const edges = manager.getEdges(fromNode);
        return Response.json(edges);
      }
    }

    return new Response("Not found", { status: 404 });
  },

  websocket: {
    open(ws) {
      clients.add(ws);
      // Send current config on connect
      const workflow = manager.getWorkflow();
      ws.send(JSON.stringify({ type: "initial", data: workflow }));
    },
    message(ws, message) {
      // Echo for now, можно добавить команды
      ws.send(message);
    },
    close(ws) {
      clients.delete(ws);
    },
  },
});

console.log(`🚀 Config server running on http://localhost:${PORT}`);
console.log(`📄 Config file: ${CONFIG_PATH}`);
console.log(`🔌 WebSocket: ws://localhost:${PORT}/ws`);
