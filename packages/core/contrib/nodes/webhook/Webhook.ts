/**
 * Webhook Node - full version for receiving webhook calls
 */

import { WebhookNode } from '../base/index.ts';
import type {
  INodeTypeDescription,
  IWebhookFunctions,
  IWebhookResponseData,
  IExecuteFunctions,
  INodeExecutionData,
} from '../../../src/types/index.ts';

export class Webhook extends WebhookNode {
  description: INodeTypeDescription = {
    displayName: 'Webhook',
    name: 'n8n-nodes-base.webhook',
    icon: 'file:webhook.svg',
    iconColor: 'blue',
    group: ['trigger'],
    version: [1, 1.1, 2],
    description: 'Starts the workflow when a webhook is called',
    defaults: {
      name: 'Webhook',
    },
    inputs: [],
    outputs: ['main'],
    webhooks: [
      {
        name: 'default',
        httpMethod: 'POST',
        responseMode: 'onReceived',
        path: '/',
      },
    ],
    properties: [
      {
        displayName: 'HTTP Method',
        name: 'httpMethod',
        type: 'options',
        default: 'POST',
        options: [
          { name: 'DELETE', value: 'DELETE' },
          { name: 'GET', value: 'GET' },
          { name: 'HEAD', value: 'HEAD' },
          { name: 'PATCH', value: 'PATCH' },
          { name: 'POST', value: 'POST' },
          { name: 'PUT', value: 'PUT' },
        ],
      },
      {
        displayName: 'Path',
        name: 'path',
        type: 'string',
        default: '/',
        description: 'The path to listen to',
      },
      {
        displayName: 'Response Mode',
        name: 'responseMode',
        type: 'options',
        default: 'onReceived',
        options: [
          {
            name: 'On Received',
            value: 'onReceived',
            description: 'Respond immediately when webhook is received',
          },
          {
            name: 'Last Node',
            value: 'lastNode',
            description: 'Respond with data from last node',
          },
        ],
      },
      {
        displayName: 'Response Code',
        name: 'responseCode',
        type: 'number',
        default: 200,
        description: 'The HTTP status code to return',
      },
      {
        displayName: 'Response Data',
        name: 'responseData',
        type: 'string',
        default: 'allEntries',
        displayOptions: {
          show: {
            responseMode: ['onReceived'],
          },
        },
        options: [
          {
            name: 'All Entries',
            value: 'allEntries',
          },
          {
            name: 'First Entry JSON',
            value: 'firstEntryJson',
          },
        ],
      },
      {
        displayName: 'Options',
        name: 'options',
        type: 'collection',
        default: {},
        options: [
          {
            name: 'Response Headers',
            value: 'responseHeaders',
            description: 'Headers to include in response',
          },
        ],
      },
    ],
  };

  async webhook(context: IWebhookFunctions): Promise<IWebhookResponseData> {
    const responseMode = context.getNodeParameter('responseMode', 0, 'onReceived') as string;
    const responseCode = context.getNodeParameter('responseCode', 0, 200) as number;

    // Call parent to get webhook data
    const result = await super.webhook(context);

    // Customize response based on mode
    if (responseMode === 'onReceived') {
      const responseData = context.getNodeParameter('responseData', 0, 'allEntries') as string;

      let webhookResponse: any = { status: 'success' };

      if (result.workflowData && result.workflowData[0]) {
        if (responseData === 'firstEntryJson') {
          webhookResponse = result.workflowData[0][0]?.json || {};
        } else {
          webhookResponse = result.workflowData[0].map(item => item.json);
        }
      }

      return {
        ...result,
        webhookResponse: {
          status: responseCode,
          body: webhookResponse,
        },
      };
    }

    return result;
  }

  // Webhook nodes are triggers - when executed manually (not via webhook)
  // Return mock/test data or data from input
  async execute(context: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const inputData = context.getInputData();

    // If there's input data, pass it through
    if (inputData && inputData.length > 0) {
      return [inputData];
    }

    // Otherwise return a single item with webhook metadata
    // This happens when webhook is the first node and manually executed
    return [[{
      json: {
        headers: {},
        params: {},
        query: {},
        body: {},
      },
    }]];
  }
}
