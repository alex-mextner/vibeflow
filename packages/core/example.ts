/**
 * Example: Running a Wait workflow with auto-loaded external nodes
 */

import {
  Code,
  HttpRequest,
  If,
  Markdown,
  SplitInBatches,
  SplitOut,
  Switch,
  Telegram,
  VibeflowServer,
  Wait,
  Webhook,
} from "./index.ts";

// Create server with builtin node registry
const server = new VibeflowServer(
  {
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
  },
  {
    port: 3000,
    baseUrl: "http://localhost:3000",
    autoLoadExternalNodes: true, // This will auto-load nodes from node_modules
  }
);

// Initialize and start server
await server.init();
server.start();

// Example workflow with Wait node
const exampleWorkflow = {
  nodes: [
    {
      id: "wait-for-user-input-01",
      name: "Wait for User Input 01",
      type: "n8n-nodes-base.wait",
      typeVersion: 1,
      position: [3392, -1376] as [number, number],
      parameters: {
        resume: "webhook",
        httpMethod: "POST",
        options: {
          webhookSuffix: "/step1",
        },
      },
      webhookId: "wait-questions-webhook",
    },
  ],
  connections: {},
  meta: {
    instanceId:
      "18767d44b6de750afd3d979380a185df2bdf4f8a557b5a389b149f9156389ea8",
  },
};

// To test:
// 1. Run this file: bun run example.ts
// 2. Execute workflow: curl -X POST http://localhost:3000/execute -H "Content-Type: application/json" -d '{"workflow": <paste-workflow-json>}'
// 3. Check response for executionId and webhook URL
// 4. Resume workflow: curl -X POST http://localhost:3000/webhook/{executionId}/step1 -H "Content-Type: application/json" -d '{"answer": "yes"}'

console.log("\n📋 Example workflow:");
console.log(JSON.stringify(exampleWorkflow, null, 2));
console.log("\n🔧 To execute workflow, run:");
console.log(
  `curl -X POST http://localhost:3000/execute -H "Content-Type: application/json" -d '${JSON.stringify(
    { workflow: exampleWorkflow }
  )}'`
);
