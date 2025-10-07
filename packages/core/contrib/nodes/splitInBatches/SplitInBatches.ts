/**
 * Split In Batches Node - split items into batches for processing
 */

import { Node } from '../base/index.ts';
import type {
  INodeTypeDescription,
  IExecuteFunctions,
  INodeExecutionData,
} from '../../../src/types/index.ts';

export class SplitInBatches extends Node {
  description: INodeTypeDescription = {
    displayName: 'Split In Batches',
    name: 'n8n-nodes-base.splitInBatches',
    icon: 'fa:th-large',
    iconColor: 'orange',
    group: ['organization'],
    version: [1, 2, 3],
    description: 'Split items into batches and iterate over them',
    defaults: {
      name: 'Split In Batches',
      color: '#007755',
    },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Batch Size',
        name: 'batchSize',
        type: 'number',
        default: 10,
        required: true,
        description: 'Number of items per batch',
      },
      {
        displayName: 'Options',
        name: 'options',
        type: 'collection',
        default: {},
        options: [
          {
            name: 'Reset',
            value: 'reset',
            type: 'boolean',
            default: false,
            description: 'If set to true, the node will reset and start from the first batch',
          },
        ],
      },
    ],
  };

  async execute(context: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = context.getInputData();
    const returnData: INodeExecutionData[] = [];

    // Get batch size with fallback to default (10)
    const batchSize = context.getNodeParameter('batchSize', 0, 10) as number;
    const options = context.getNodeParameter('options', 0, {}) as any;

    if (batchSize <= 0) {
      throw new Error('Batch size must be greater than 0');
    }

    // Check if we should reset
    const reset = options.reset === true;

    // Get or initialize batch tracking from node context
    // In a real implementation, this would use workflow context
    // For now, we'll process all batches in sequence
    const totalItems = items.length;
    const totalBatches = Math.ceil(totalItems / batchSize);

    // Get current batch index (would normally come from workflow state)
    let currentBatchIndex = 0;

    // In a real n8n implementation, this node would:
    // 1. Store state between executions
    // 2. Loop back to itself for each batch
    // 3. Continue until all batches are processed

    // For this simplified version, we'll return the first batch
    // and add metadata about the batching process
    if (reset) {
      currentBatchIndex = 0;
    }

    const startIndex = currentBatchIndex * batchSize;
    const endIndex = Math.min(startIndex + batchSize, totalItems);
    const currentBatch = items.slice(startIndex, endIndex);

    // Add metadata to items
    for (let i = 0; i < currentBatch.length; i++) {
      const item = currentBatch[i]!;
      returnData.push({
        json: {
          ...item.json,
          _batchInfo: {
            currentBatch: currentBatchIndex + 1,
            totalBatches,
            itemIndex: startIndex + i,
            totalItems,
            isFirstBatch: currentBatchIndex === 0,
            isLastBatch: currentBatchIndex === totalBatches - 1,
          },
        },
        pairedItem: item.pairedItem || { item: startIndex + i },
      });
    }

    return [returnData];
  }
}
