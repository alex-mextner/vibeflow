import { HuggingFaceInference } from '@langchain/community/llms/hf';
import { Node } from '../../base/index.ts';
import type {
  INodeTypeDescription,
  ISupplyDataFunctions,
  SupplyData,
} from '../../../../src/types/index.ts';
import { LangfuseTracing } from '../utils/LangfuseTracing.ts';

interface HuggingFaceCredentials {
  apiKey: string;
}

/**
 * HuggingFace LLM Node
 * Connects to HuggingFace Inference API
 */
export class HuggingFaceLlm extends Node {
  description: INodeTypeDescription = {
    displayName: 'HuggingFace Inference Model',
    name: 'huggingFaceLlm',
    icon: 'file:huggingface.svg',
    iconColor: 'yellow',
    group: ['transform'],
    version: [1],
    description: 'Language model via HuggingFace Inference API',
    defaults: {
      name: 'HuggingFace',
    },
    inputs: [],
    outputs: ['ai_languageModel'],
    credentials: [
      {
        name: 'huggingFaceApi',
        required: true,
      },
    ],
    properties: [
      {
        displayName: 'Model',
        name: 'model',
        type: 'string',
        default: 'mistralai/Mistral-Nemo-Base-2407',
        description: 'Model ID on HuggingFace (e.g., mistralai/Mistral-7B-v0.1)',
      },
      {
        displayName: 'Options',
        name: 'options',
        type: 'collection',
        default: {},
        placeholder: 'Add Option',
        options: [
          {
            displayName: 'Custom Inference Endpoint',
            name: 'endpointUrl',
            type: 'string',
            default: '',
            description: 'Custom endpoint URL for dedicated endpoints',
          },
          {
            displayName: 'Temperature',
            name: 'temperature',
            type: 'number',
            default: 1,
            typeOptions: {
              minValue: 0,
              maxValue: 1,
              numberPrecision: 1,
            },
            description: 'Sampling temperature',
          },
          {
            displayName: 'Max Tokens',
            name: 'maxTokens',
            type: 'number',
            default: 128,
            description: 'Maximum tokens in response',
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
            displayName: 'Top K',
            name: 'topK',
            type: 'number',
            default: 1,
            typeOptions: {
              minValue: 0,
              maxValue: 100,
            },
            description: 'Top-k sampling parameter',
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
        ],
      },
    ],
  };

  async supplyData(context: ISupplyDataFunctions, itemIndex: number): Promise<SupplyData> {
    const credentials = await context.getCredentials('huggingFaceApi') as HuggingFaceCredentials;
    const modelName = context.getNodeParameter('model', itemIndex) as string;
    const options = context.getNodeParameter('options', itemIndex, {}) as {
      endpointUrl?: string;
      temperature?: number;
      maxTokens?: number;
      topP?: number;
      topK?: number;
      frequencyPenalty?: number;
      presencePenalty?: number;
    };

    // Initialize Langfuse tracing
    const tracing = new LangfuseTracing(context, {
      metadata: {
        node: 'HuggingFaceLlm',
        model: modelName,
      },
    });

    const model = new HuggingFaceInference({
      model: modelName,
      apiKey: credentials.apiKey,
      endpointUrl: options.endpointUrl,
      temperature: options.temperature,
      maxTokens: options.maxTokens,
      topP: options.topP,
      topK: options.topK,
      frequencyPenalty: options.frequencyPenalty,
      presencePenalty: options.presencePenalty,
      callbacks: [tracing],
    });

    return {
      response: model,
    };
  }
}
