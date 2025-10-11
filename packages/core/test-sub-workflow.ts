/**
 * Test ExecuteWorkflow node with a simple sub-workflow
 */

import {
  Code,
  ExecuteWorkflow,
  ExecuteWorkflowTrigger,
  VibeflowServer,
} from "./index.ts";

// Sub-workflow: receives data and multiplies by 2
const subWorkflow = {
  id: "sub-workflow-1",
  name: "Multiply by 2",
  nodes: [
    {
      id: "trigger-1",
      name: "When called",
      type: "n8n-nodes-base.executeWorkflowTrigger",
      typeVersion: 1,
      position: [250, 300],
      parameters: {
        mode: "acceptAll",
      },
    },
    {
      id: "code-1",
      name: "Multiply",
      type: "n8n-nodes-base.code",
      typeVersion: 1,
      position: [450, 300],
      parameters: {
        mode: "runOnceForAllItems",
        language: "javaScript",
        jsCode: `
const inputItems = $input.all();
return inputItems.map(item => ({
  json: {
    input: item.json.value,
    output: item.json.value * 2
  }
}));
        `,
      },
    },
  ],
  connections: {
    "When called": {
      main: [[{ node: "Multiply", type: "main", index: 0 }]],
    },
  },
};

// Main workflow: calls sub-workflow
const mainWorkflow = {
  id: "main-workflow-1",
  name: "Call Sub-workflow",
  nodes: [
    {
      id: "code-start",
      name: "Generate Data",
      type: "n8n-nodes-base.code",
      typeVersion: 1,
      position: [250, 300],
      parameters: {
        mode: "runOnceForAllItems",
        language: "javaScript",
        jsCode: `
return [
  { json: { value: 5 } },
  { json: { value: 10 } },
  { json: { value: 15 } }
];
        `,
      },
    },
    {
      id: "execute-workflow",
      name: "Call Sub-workflow",
      type: "n8n-nodes-base.executeWorkflow",
      typeVersion: 1,
      position: [450, 300],
      parameters: {
        source: "parameter",
        workflowJson: JSON.stringify(subWorkflow),
        mode: "once",
        options: {
          waitForSubWorkflow: true,
        },
      },
    },
  ],
  connections: {
    "Generate Data": {
      main: [[{ node: "Call Sub-workflow", type: "main", index: 0 }]],
    },
  },
};

// Create server
const server = new VibeflowServer(
  {
    "n8n-nodes-base.code": Code,
    "n8n-nodes-base.executeWorkflow": ExecuteWorkflow,
    "n8n-nodes-base.executeWorkflowTrigger": ExecuteWorkflowTrigger,
  },
  {
    port: 7577,
    baseUrl: "http://localhost:7577",
    autoLoadExternalNodes: false,
  },
);

console.log("\n🧪 Testing ExecuteWorkflow node...\n");

// Initialize server
await server.init();

// Execute workflow
console.log("▶️  Executing main workflow...\n");
const result = await server.executeWorkflow(mainWorkflow, {
  // Don't specify executionId - let it generate automatically
});

console.log("\n✅ Result:");
console.log(JSON.stringify(result, null, 2));

console.log("\n📊 Expected output:");
console.log(`[
  { json: { input: 5, output: 10 } },
  { json: { input: 10, output: 20 } },
  { json: { input: 15, output: 30 } }
]`);

// Verify results
const expected = [
  { input: 5, output: 10 },
  { input: 10, output: 20 },
  { input: 15, output: 30 },
];

const actual = result[0].map((item: any) => item.json);

let success = true;
for (let i = 0; i < expected.length; i++) {
  if (
    actual[i].input !== expected[i].input ||
    actual[i].output !== expected[i].output
  ) {
    console.error(`\n❌ Test failed at index ${i}`);
    console.error(`   Expected: ${JSON.stringify(expected[i])}`);
    console.error(`   Got: ${JSON.stringify(actual[i])}`);
    success = false;
  }
}

if (success) {
  console.log("\n✅ All tests passed!");
} else {
  console.log("\n❌ Some tests failed");
  process.exit(1);
}

process.exit(0);
