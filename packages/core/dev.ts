/**
 * Development server - activates all workflows from WORKFLOWS_DIR
 */

import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  Agent,
  DocumentDefaultDataLoader,
  EmbeddingsHuggingFaceInference,
  OpenRouterLlm,
  OutputParserStructured,
  TextSplitterCharacterTextSplitter,
  VectorStoreInMemory,
} from "./contrib/nodes/langchain/index.ts";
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

// Load environment variables
const envPath = join(process.cwd(), ".env");
try {
  const envContent = await readFile(envPath, "utf-8");
  envContent.split("\n").forEach((line) => {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith("#")) {
      const [key, ...valueParts] = trimmed.split("=");
      if (key && valueParts.length > 0) {
        process.env[key.trim()] = valueParts.join("=").trim();
      }
    }
  });
  console.log("✓ Loaded environment variables from .env");
} catch (error) {
  console.warn("⚠ Could not load .env file:", error);
}

// Get configuration from environment
const port = parseInt(process.env.PORT || "7576", 10);
const baseUrl = process.env.BASE_URL || `http://localhost:${port}`;
const workflowsDir = process.env.WORKFLOWS_DIR || "workflows";

// Create server with builtin nodes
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
    "@n8n/n8n-nodes-langchain.lmChatOpenRouter": OpenRouterLlm,
    "@n8n/n8n-nodes-langchain.agent": Agent,
    "@n8n/n8n-nodes-langchain.outputParserStructured": OutputParserStructured,
    "@n8n/n8n-nodes-langchain.documentDefaultDataLoader": DocumentDefaultDataLoader,
    "@n8n/n8n-nodes-langchain.vectorStoreInMemory": VectorStoreInMemory,
    "@n8n/n8n-nodes-langchain.embeddingsHuggingFaceInference": EmbeddingsHuggingFaceInference,
    "@n8n/n8n-nodes-langchain.textSplitterCharacterTextSplitter": TextSplitterCharacterTextSplitter,
  },
  {
    port,
    baseUrl,
    autoLoadExternalNodes: true,
  },
);

console.log("\n🚀 Initializing Vibeflow server...\n");

// Initialize (loads external nodes)
await server.init();

// Start server
server.start();

// Load and activate all workflows from directory
console.log(`\n📂 Loading workflows from: ${workflowsDir}\n`);

try {
  const workflowPath = join(process.cwd(), workflowsDir);
  const files = await readdir(workflowPath);
  const jsonFiles = files.filter((f) => f.endsWith(".json"));

  if (jsonFiles.length === 0) {
    console.log("⚠ No workflow files (.json) found in directory");
  } else {
    for (const file of jsonFiles) {
      try {
        const content = await readFile(join(workflowPath, file), "utf-8");
        const workflow = JSON.parse(content);

        // Activate workflow
        await server.activateWorkflow(workflow);

        console.log(`✓ Activated: ${workflow.name || file} (${workflow.nodes?.length || 0} nodes)`);
      } catch (error) {
        console.error(`✗ Failed to activate ${file}:`, error instanceof Error ? error.message : error);
      }
    }

    console.log(`\n✅ ${jsonFiles.length} workflow(s) activated!`);
  }
} catch (error) {
  console.error("\n❌ Failed to load workflows:", error);
}

console.log(`\n🌐 Server running at ${baseUrl}`);
console.log("   Webhooks are active and ready to receive requests\n");
