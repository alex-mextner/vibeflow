/**
 * Example: Using LangChain nodes in Vibeflow
 *
 * This demonstrates how to:
 * 1. Create an OpenRouter LLM node
 * 2. Create a Chain LLM node
 * 3. Connect them together
 * 4. Execute with Langfuse tracing
 */

import { OpenRouterLlm } from './llm/OpenRouterLlm.ts';
import { ChainLlm } from './chain/ChainLlm.ts';

// Example workflow structure
const workflow = {
  nodes: [
    {
      id: '1',
      name: 'Input',
      type: 'n8n-nodes-base.manualTrigger',
      typeVersion: 1,
      position: [250, 300] as [number, number],
      parameters: {},
    },
    {
      id: '2',
      name: 'OpenRouter LLM',
      type: 'openRouterLlm',
      typeVersion: 1,
      position: [450, 300] as [number, number],
      parameters: {
        model: 'openai/gpt-4-turbo-preview',
        options: {
          temperature: 0.7,
          maxTokens: 500,
        },
      },
      credentials: {
        openRouterApi: {
          id: 'openrouter-1',
          name: 'OpenRouter Account',
        },
      },
    },
    {
      id: '3',
      name: 'LLM Chain',
      type: 'chainLlm',
      typeVersion: 1,
      position: [650, 300] as [number, number],
      parameters: {
        prompt: 'Summarize this text: {{$json.text}}',
        options: {
          systemMessage: 'You are a helpful AI assistant that summarizes text.',
        },
      },
    },
  ],
  connections: {
    'Input': {
      main: [
        [
          {
            node: 'LLM Chain',
            type: 'main' as const,
            index: 0,
          },
        ],
      ],
    },
    'OpenRouter LLM': {
      ai_languageModel: [
        [
          {
            node: 'LLM Chain',
            type: 'ai_languageModel' as const,
            index: 0,
          },
        ],
      ],
    },
  },
};

// Example input data
const inputData = [
  {
    json: {
      text: 'LangChain is a framework for building applications powered by large language models. It provides tools for prompt management, chains, agents, and more.',
    },
  },
];

console.log('Example LangChain workflow structure:');
console.log(JSON.stringify(workflow, null, 2));
console.log('\nInput data:', inputData);

/**
 * Usage in code:
 *
 * // 1. Initialize nodes
 * const llmNode = new OpenRouterLlm();
 * const chainNode = new ChainLlm();
 *
 * // 2. Supply LLM data (happens automatically via workflow engine)
 * const llmData = await llmNode.supplyData(contextWithCredentials, 0);
 *
 * // 3. Execute chain with LLM connection
 * const result = await chainNode.execute(contextWithLlmConnection);
 *
 * // Result will contain:
 * // [
 * //   {
 * //     json: {
 * //       response: "LangChain is a framework for creating LLM-powered applications with features like prompt management, chains, and agents.",
 * //       prompt: "Summarize this text: LangChain is a framework..."
 * //     }
 * //   }
 * // ]
 */

/**
 * Environment variables needed:
 *
 * LANGFUSE_PUBLIC_KEY=pk-lf-...
 * LANGFUSE_SECRET_KEY=sk-lf-...
 * LANGFUSE_HOST=https://cloud.langfuse.com (optional)
 *
 * OpenRouter API key stored in credentials
 */
