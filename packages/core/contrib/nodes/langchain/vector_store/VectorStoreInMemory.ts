import { MemoryVectorStore } from 'langchain/vectorstores/memory';
import type { Embeddings } from '@langchain/core/embeddings';
import { Node } from '../../base/index.ts';
import type {
  INodeTypeDescription,
  ISupplyDataFunctions,
  SupplyData,
} from '../../../../src/types/index.ts';

/**
 * In-Memory Vector Store Node
 * Stores embeddings in memory for quick retrieval
 */
export class VectorStoreInMemory extends Node {
  description: INodeTypeDescription = {
    displayName: 'Simple Vector Store',
    name: '@n8n/n8n-nodes-langchain.vectorStoreInMemory',
    icon: 'fa:database',
    iconColor: 'black',
    group: ['transform'],
    version: [1, 1.1, 1.2, 1.3],
    description: 'Store and retrieve embeddings in memory',
    defaults: {
      name: 'Simple Vector Store',
    },
    inputs: ['ai_embedding'],
    outputs: ['ai_vectorStore'],
    properties: [
      {
        displayName: 'Mode',
        name: 'mode',
        type: 'options',
        default: 'load',
        options: [
          {
            name: 'Get Documents',
            value: 'load',
          },
          {
            name: 'Insert Documents',
            value: 'insert',
          },
          {
            name: 'Retrieve Documents (as Tool)',
            value: 'retrieve',
          },
        ],
      },
      {
        displayName: 'Memory Key',
        name: 'memoryKey',
        type: 'resourceLocator',
        default: { mode: 'id', value: 'vector_store_key' },
        description: 'Key to identify the vector store in memory',
        modes: [
          {
            displayName: 'Manual',
            name: 'id',
            type: 'string',
            placeholder: 'vector_store_key',
          },
        ],
      },
      {
        displayName: 'Clear Store',
        name: 'clearStore',
        type: 'boolean',
        default: false,
        displayOptions: {
          show: {
            mode: ['insert'],
          },
        },
        description: 'Whether to clear the store before inserting',
      },
      {
        displayName: 'Top K',
        name: 'topK',
        type: 'number',
        default: 4,
        displayOptions: {
          show: {
            mode: ['load', 'retrieve'],
          },
        },
        description: 'Number of top results to return',
      },
    ],
  };

  // In-memory storage for vector stores across workflow runs
  private static vectorStores = new Map<string, MemoryVectorStore>();

  async supplyData(context: ISupplyDataFunctions, itemIndex: number): Promise<SupplyData> {
    const mode = context.getNodeParameter('mode', itemIndex, 'load') as string;
    const memoryKeyParam = context.getNodeParameter('memoryKey', itemIndex, {
      mode: 'id',
      value: 'vector_store_key'
    }) as { mode: string; value: string } | string;

    const memoryKey = typeof memoryKeyParam === 'string'
      ? memoryKeyParam
      : memoryKeyParam.value;

    // Get embeddings from input connection
    const embeddings = await context.getInputConnectionData('ai_embedding', itemIndex) as Embeddings;

    // Get or create vector store
    let vectorStore = VectorStoreInMemory.vectorStores.get(memoryKey);

    if (!vectorStore && embeddings) {
      // Create new empty vector store
      vectorStore = await MemoryVectorStore.fromTexts(
        [],
        [],
        embeddings
      );
      VectorStoreInMemory.vectorStores.set(memoryKey, vectorStore);
    }

    if (!vectorStore) {
      throw new Error(`Could not create or find vector store with key: ${memoryKey}`);
    }

    // Return the vector store instance
    return {
      response: vectorStore,
    };
  }
}
