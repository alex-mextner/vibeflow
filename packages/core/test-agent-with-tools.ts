/**
 * Test Agent with Brave Search tool
 */

import { VibeflowServer } from './index.ts';
import {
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
} from './index.ts';
import {
  Agent,
  DocumentDefaultDataLoader,
  EmbeddingsHuggingFaceInference,
  OpenRouterLlm,
  OutputParserStructured,
  TextSplitterCharacterTextSplitter,
  VectorStoreInMemory,
} from './contrib/nodes/langchain/index.ts';

// Simple test workflow: Webhook -> Agent (with Brave Search tool) -> Output
const testWorkflow = {
  id: 'test-agent-tools',
  name: 'Test Agent with Tools',
  nodes: [
    {
      id: 'webhook-1',
      name: 'Start',
      type: 'n8n-nodes-base.webhook',
      typeVersion: 1,
      position: [250, 300] as [number, number],
      webhookId: 'test-agent-webhook',
      parameters: {
        path: 'test-agent',
        httpMethod: 'POST',
        responseMode: 'lastNode',
      },
    },
    {
      id: 'llm-1',
      name: 'OpenRouter Chat Model',
      type: '@n8n/n8n-nodes-langchain.lmChatOpenRouter',
      typeVersion: 1,
      position: [450, 300] as [number, number],
      parameters: {
        model: 'qwen/qwq-32b-preview:free',
        options: {
          temperature: 0.7,
          maxTokens: 1000,
        },
      },
      credentials: {
        openRouterApi: {
          name: 'OpenRouter account',
        },
      },
    },
    {
      id: 'brave-1',
      name: 'Brave Search',
      type: '@brave/n8n-nodes-brave-search.braveSearchTool',
      typeVersion: 1,
      position: [450, 450] as [number, number],
      parameters: {
        query: '{{ $fromAI("Query", "Search query", "string") }}',
        count: 5,
      },
      credentials: {
        braveSearchApi: {
          name: 'Brave Search account',
        },
      },
    },
    {
      id: 'agent-1',
      name: 'AI Agent',
      type: '@n8n/n8n-nodes-langchain.agent',
      typeVersion: 2.2,
      position: [650, 300] as [number, number],
      parameters: {
        promptType: 'define',
        text: 'Search for information about {{ $json.topic }} and summarize key findings in 2-3 sentences.',
        options: {
          maxIterations: 5,
          systemMessage: 'You are a helpful research assistant.',
        },
      },
    },
  ],
  connections: {
    'Start': {
      main: [
        [
          {
            node: 'AI Agent',
            type: 'main' as const,
            index: 0,
          },
        ],
      ],
    },
    'OpenRouter Chat Model': {
      ai_languageModel: [
        [
          {
            node: 'AI Agent',
            type: 'ai_languageModel' as const,
            index: 0,
          },
        ],
      ],
    },
    'Brave Search': {
      ai_tool: [
        [
          {
            node: 'AI Agent',
            type: 'ai_tool' as const,
            index: 0,
          },
        ],
      ],
    },
  },
  active: true,
  settings: {},
};

console.log('\n🧪 Testing Agent with Brave Search Tool\n');
console.log('Setting up server...');

// Create server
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
    port: 7577,
    baseUrl: 'http://localhost:7577',
    autoLoadExternalNodes: true, // Load Brave Search from npm
  }
);

// Initialize
await server.init();

// Activate workflow
console.log('Activating test workflow...');
server.activateWorkflow(testWorkflow as any);

// Start server
server.start();

console.log('\n✓ Server started on http://localhost:7577');
console.log('\nTest the agent with:\n');
console.log('curl -X POST http://localhost:7577/webhook/test-agent \\');
console.log('  -H "Content-Type: application/json" \\');
console.log('  -d \'{"topic": "artificial intelligence"}\'');
console.log('\n');
