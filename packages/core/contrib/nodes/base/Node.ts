/**
 * Base Node class - compatible with n8n structure
 */

import type {
  IExecuteFunctions,
  INodeTypeDescription,
  INodeExecutionData,
  IWebhookFunctions,
  IWebhookResponseData,
  ISupplyDataFunctions,
  SupplyData,
} from '../../../src/types/index.ts';

export abstract class Node {
  abstract description: INodeTypeDescription;

  async execute?(context: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    throw new Error(`Node ${this.description.name} does not implement execute method`);
  }

  async webhook?(context: IWebhookFunctions): Promise<IWebhookResponseData> {
    throw new Error(`Node ${this.description.name} does not implement webhook method`);
  }

  async supplyData?(context: ISupplyDataFunctions, itemIndex: number): Promise<SupplyData> {
    throw new Error(`Node ${this.description.name} does not implement supplyData method`);
  }
}
