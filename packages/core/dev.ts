/**
 * Development server - activates all workflows from config server
 */

import { readFile } from "node:fs/promises";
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
  ExecuteWorkflow,
  ExecuteWorkflowTrigger,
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
const hostname = "127.0.0.1";
const port = parseInt(process.env.PORT || "7576", 10);
const baseUrl = process.env.BASE_URL || `http://${hostname}:${port}`;
const configServerUrl = process.env.CONFIG_SERVER_URL || `http://${hostname}:7575`;
process.env.CONFIG_SERVER_URL ||= configServerUrl;
process.env.CONFIG_API ||= configServerUrl;
process.env.CONFIG_API_URL ||= configServerUrl;
process.env.CORE_API_URL ||= `http://${hostname}:${port}`;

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
    "n8n-nodes-base.executeWorkflow": ExecuteWorkflow,
    "n8n-nodes-base.executeWorkflowTrigger": ExecuteWorkflowTrigger,
    "@n8n/n8n-nodes-langchain.lmChatOpenRouter": OpenRouterLlm,
    "@n8n/n8n-nodes-langchain.agent": Agent,
    "@n8n/n8n-nodes-langchain.outputParserStructured": OutputParserStructured,
    "@n8n/n8n-nodes-langchain.documentDefaultDataLoader": DocumentDefaultDataLoader,
    "@n8n/n8n-nodes-langchain.vectorStoreInMemory": VectorStoreInMemory,
    "@n8n/n8n-nodes-langchain.embeddingsHuggingFaceInference": EmbeddingsHuggingFaceInference,
    "@n8n/n8n-nodes-langchain.textSplitterCharacterTextSplitter": TextSplitterCharacterTextSplitter,
  },
  {
    hostname,
    port,
    baseUrl,
    autoLoadExternalNodes: true,
    configServerUrl,
  },
);

console.log("\n🚀 Initializing Vibeflow server...\n");

// Initialize (loads external nodes)
await server.init();

// Start server
server.start();

console.log(`\n🌐 Server running at ${baseUrl}`);
console.log(`📡 Connected to config server at ${configServerUrl}`);
console.log("   Workflows will be activated/deactivated automatically based on config changes\n");

