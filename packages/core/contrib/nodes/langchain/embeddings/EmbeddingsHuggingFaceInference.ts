import { HuggingFaceInferenceEmbeddings } from '@langchain/community/embeddings/hf';
import { Node } from '../../base/index.ts';
import type {
  INodeTypeDescription,
  ISupplyDataFunctions,
  SupplyData,
} from '../../../../src/types/index.ts';

interface HuggingFaceCredentials {
  apiKey: string;
}

/**
 * HuggingFace Inference Embeddings Node
 * Uses HuggingFace Inference API to generate embeddings
 */
export class EmbeddingsHuggingFaceInference extends Node {
  description: INodeTypeDescription = {
    displayName: 'Embeddings Hugging Face Inference',
    name: '@n8n/n8n-nodes-langchain.embeddingsHuggingFaceInference',
    icon: 'file:huggingface.svg',
    iconColor: 'orange',
    group: ['transform'],
    version: [1],
    description: 'Use HuggingFace Inference Embeddings',
    defaults: {
      name: 'Embeddings HuggingFace Inference',
    },
    inputs: [],
    outputs: ['ai_embedding'],
    credentials: [
      {
        name: 'huggingFaceApi',
        required: true,
      },
    ],
    properties: [
      {
        displayName: 'Model Name',
        name: 'modelName',
        type: 'string',
        default: 'sentence-transformers/distilbert-base-nli-mean-tokens',
        description: 'The model name to use from HuggingFace library',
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
            description: 'Custom endpoint URL',
          },
        ],
      },
    ],
  };

  async supplyData(context: ISupplyDataFunctions, itemIndex: number): Promise<SupplyData> {
    const credentials = await context.getCredentials('huggingFaceApi') as HuggingFaceCredentials;
    const modelName = context.getNodeParameter('modelName', itemIndex) as string;
    const options = context.getNodeParameter('options', itemIndex, {}) as {
      endpointUrl?: string;
    };

    const embeddings = new HuggingFaceInferenceEmbeddings({
      apiKey: credentials.apiKey,
      model: modelName,
      ...options,
    });

    return {
      response: embeddings,
    };
  }
}
