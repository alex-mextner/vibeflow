import { ChatOpenAI, type ClientOptions } from '@langchain/openai';
import { Node } from '../../base/index.ts';
import type {
  INodeTypeDescription,
  ISupplyDataFunctions,
  SupplyData,
} from '../../../../src/types/index.ts';
import { LangfuseTracing } from '../utils/LangfuseTracing.ts';

interface OpenRouterCredentials {
  apiKey: string;
  url: string;
}

/**
 * OpenRouter LLM Node
 * Connects to OpenRouter API for LLM access
 */
export class OpenRouterLlm extends Node {
  description: INodeTypeDescription = {
    displayName: 'OpenRouter Chat Model',
    name: '@n8n/n8n-nodes-langchain.lmChatOpenRouter',
    icon: 'file:openrouter.svg',
    iconColor: 'orange',
    group: ['transform'],
    version: [1],
    description: 'Chat model via OpenRouter API',
    defaults: {
      name: 'OpenRouter Chat Model',
    },
    inputs: [],
    outputs: ['ai_languageModel'],
    credentials: [
      {
        name: 'openRouterApi',
        required: true,
      },
    ],
    properties: [
      {
        displayName: 'Model',
        name: 'model',
        type: 'string',
        default: 'openai/gpt-4-turbo-preview',
        description: 'Model to use (e.g., openai/gpt-4-turbo-preview, anthropic/claude-3-opus)',
      },
      {
        displayName: 'Options',
        name: 'options',
        type: 'collection',
        default: {},
        placeholder: 'Add Option',
        options: [
          {
            displayName: 'Temperature',
            name: 'temperature',
            type: 'number',
            default: 0.7,
            typeOptions: {
              minValue: 0,
              maxValue: 2,
              numberPrecision: 1,
            },
            description: 'Sampling temperature (0 = deterministic, 2 = very random)',
          },
          {
            displayName: 'Max Tokens',
            name: 'maxTokens',
            type: 'number',
            default: -1,
            description: 'Maximum tokens in response (-1 = unlimited)',
          },
          {
            displayName: 'Top P',
            name: 'topP',
            type: 'number',
            default: 1,
            typeOptions: {
              minValue: 0,
              maxValue: 1,
              numberPrecision: 2,
            },
            description: 'Nucleus sampling threshold',
          },
          {
            displayName: 'Frequency Penalty',
            name: 'frequencyPenalty',
            type: 'number',
            default: 0,
            typeOptions: {
              minValue: -2,
              maxValue: 2,
              numberPrecision: 1,
            },
            description: 'Penalize repeated tokens',
          },
          {
            displayName: 'Presence Penalty',
            name: 'presencePenalty',
            type: 'number',
            default: 0,
            typeOptions: {
              minValue: -2,
              maxValue: 2,
              numberPrecision: 1,
            },
            description: 'Penalize tokens based on presence',
          },
          {
            displayName: 'Response Format',
            name: 'responseFormat',
            type: 'options',
            default: 'text',
            options: [
              {
                name: 'Text',
                value: 'text',
              },
              {
                name: 'JSON',
                value: 'json_object',
              },
            ],
          },
          {
            displayName: 'Timeout',
            name: 'timeout',
            type: 'number',
            default: 60000,
            description: 'Request timeout in milliseconds',
          },
          {
            displayName: 'Max Retries',
            name: 'maxRetries',
            type: 'number',
            default: 2,
            description: 'Maximum retry attempts',
          },
        ],
      },
    ],
  };

  async supplyData(context: ISupplyDataFunctions, itemIndex: number): Promise<SupplyData> {
    const credentials = await context.getCredentials('openRouterApi') as OpenRouterCredentials;
    const modelName = context.getNodeParameter('model', itemIndex) as string;
    const options = context.getNodeParameter('options', itemIndex, {}) as {
      temperature?: number;
      maxTokens?: number;
      topP?: number;
      frequencyPenalty?: number;
      presencePenalty?: number;
      responseFormat?: 'text' | 'json_object';
      timeout?: number;
      maxRetries?: number;
    };

    const configuration: ClientOptions = {
      baseURL: credentials.url,
    };

    // Initialize Langfuse tracing
    const tracing = new LangfuseTracing(context, {
      metadata: {
        node: 'OpenRouterLlm',
        model: modelName,
      },
    });

    const model = new ChatOpenAI({
      apiKey: credentials.apiKey,
      model: modelName,
      temperature: options.temperature,
      maxTokens: options.maxTokens && options.maxTokens > 0 ? options.maxTokens : undefined,
      topP: options.topP,
      frequencyPenalty: options.frequencyPenalty,
      presencePenalty: options.presencePenalty,
      timeout: options.timeout ?? 60000,
      maxRetries: options.maxRetries ?? 2,
      configuration,
      callbacks: [tracing],
      modelKwargs: options.responseFormat
        ? {
            response_format: { type: options.responseFormat },
          }
        : undefined,
    });

    return {
      response: model,
    };
  }
}
