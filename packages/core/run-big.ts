/**
 * Run big.json workflow
 */

import { readFile } from 'node:fs/promises';
import {
  VibeflowServer,
  Wait,
  If,
  Code,
  HttpRequest,
  Switch,
  SplitOut,
  Webhook,
  Telegram,
  Markdown,
  SplitInBatches,
} from './index.ts';
import {
  OpenRouterLlm,
  Agent,
  OutputParserStructured,
  DocumentDefaultDataLoader,
  VectorStoreInMemory,
  EmbeddingsHuggingFaceInference,
  TextSplitterCharacterTextSplitter,
} from './contrib/nodes/langchain/index.ts';

// Load environment variables
const envPath = '/Users/ultra/xp/vibeflow/.env';
try {
  const envContent = await readFile(envPath, 'utf-8');
  envContent.split('\n').forEach((line) => {
    const trimmed = line.trim();
    if (trimmed && !trimmed.startsWith('#')) {
      const [key, ...valueParts] = trimmed.split('=');
      if (key && valueParts.length > 0) {
        process.env[key.trim()] = valueParts.join('=').trim();
      }
    }
  });
  console.log('✓ Loaded environment variables from .env');
} catch (error) {
  console.warn('⚠ Could not load .env file:', error);
}

// Get port from environment or use default
const port = parseInt(process.env.PORT || '7576', 10);
const baseUrl = process.env.BASE_URL || `http://localhost:${port}`;

// Create server with builtin nodes
const server = new VibeflowServer(
  {
    'n8n-nodes-base.wait': Wait,
    'n8n-nodes-base.if': If,
    'n8n-nodes-base.code': Code,
    'n8n-nodes-base.httpRequest': HttpRequest,
    'n8n-nodes-base.switch': Switch,
    'n8n-nodes-base.splitOut': SplitOut,
    'n8n-nodes-base.webhook': Webhook,
    'n8n-nodes-base.telegram': Telegram,
    'n8n-nodes-base.markdown': Markdown,
    'n8n-nodes-base.splitInBatches': SplitInBatches,
    '@n8n/n8n-nodes-langchain.lmChatOpenRouter': OpenRouterLlm,
    '@n8n/n8n-nodes-langchain.agent': Agent,
    '@n8n/n8n-nodes-langchain.outputParserStructured': OutputParserStructured,
    '@n8n/n8n-nodes-langchain.documentDefaultDataLoader': DocumentDefaultDataLoader,
    '@n8n/n8n-nodes-langchain.vectorStoreInMemory': VectorStoreInMemory,
    '@n8n/n8n-nodes-langchain.embeddingsHuggingFaceInference': EmbeddingsHuggingFaceInference,
    '@n8n/n8n-nodes-langchain.textSplitterCharacterTextSplitter': TextSplitterCharacterTextSplitter,
  },
  {
    port,
    baseUrl,
    autoLoadExternalNodes: true,
  }
);

console.log('\n🚀 Initializing Vibeflow server...\n');

// Initialize (loads external nodes)
await server.init();

// Start server
server.start();

// Load big.json workflow
const bigJsonPath = '/Users/ultra/xp/vibeflow/packages/config/configs/big.json';
try {
  const workflowContent = await readFile(bigJsonPath, 'utf-8');
  const workflow = JSON.parse(workflowContent);

  console.log(`\n📋 Loaded workflow: ${workflow.name || 'big.json'}`);
  console.log(`   Nodes: ${workflow.nodes?.length || 0}`);
  console.log(`   Node types used:`);

  const nodeTypes = new Set(workflow.nodes?.map((n: any) => n.type) || []);
  nodeTypes.forEach((type) => console.log(`     - ${type}`));

  console.log('\n🔧 To execute workflow:');
  console.log(`   curl -X POST ${baseUrl}/execute -H "Content-Type: application/json" -d @packages/config/configs/big.json`);
  console.log('\n✅ Server ready!');
} catch (error) {
  console.error('\n❌ Failed to load big.json:', error);
}
