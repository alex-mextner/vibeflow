/**
 * Base Webhook Node class - simplified version of n8n Webhook
 */

import { Node } from './Node.ts';
import type {
  IWebhookFunctions,
  IWebhookResponseData,
  INodeTypeDescription,
  INodeExecutionData,
} from '../../../src/types/index.ts';

export abstract class WebhookNode extends Node {
  async webhook(context: IWebhookFunctions): Promise<IWebhookResponseData> {
    const bodyData = context.getBodyData();
    const headerData = context.getHeaderData();
    const paramsData = context.getParamsData();
    const queryData = context.getQueryData();

    const returnItem: INodeExecutionData = {
      json: {
        headers: headerData,
        params: paramsData,
        query: queryData,
        body: bodyData,
      },
    };

    return {
      workflowData: [[returnItem]],
    };
  }
}
