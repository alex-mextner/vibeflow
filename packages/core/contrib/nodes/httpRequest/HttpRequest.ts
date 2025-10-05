/**
 * HTTP Request Node - make HTTP requests
 * Simplified version using Bun's fetch
 */

import { Node } from '../base/index.ts';
import type {
  INodeTypeDescription,
  IExecuteFunctions,
  INodeExecutionData,
} from '../../../src/types/index.ts';

export class HttpRequest extends Node {
  description: INodeTypeDescription = {
    displayName: 'HTTP Request',
    name: 'n8n-nodes-base.httpRequest',
    icon: 'file:httprequest.svg',
    iconColor: 'blue',
    group: ['output'],
    version: [1, 2, 3, 4, 4.1, 4.2],
    description: 'Makes an HTTP request and returns the response data',
    defaults: {
      name: 'HTTP Request',
    },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Method',
        name: 'method',
        type: 'options',
        default: 'GET',
        options: [
          { name: 'DELETE', value: 'DELETE' },
          { name: 'GET', value: 'GET' },
          { name: 'HEAD', value: 'HEAD' },
          { name: 'OPTIONS', value: 'OPTIONS' },
          { name: 'PATCH', value: 'PATCH' },
          { name: 'POST', value: 'POST' },
          { name: 'PUT', value: 'PUT' },
        ],
      },
      {
        displayName: 'URL',
        name: 'url',
        type: 'string',
        default: '',
        required: true,
        description: 'The URL to make the request to',
      },
      {
        displayName: 'Authentication',
        name: 'authentication',
        type: 'options',
        default: 'none',
        options: [
          { name: 'None', value: 'none' },
          { name: 'Basic Auth', value: 'basicAuth' },
          { name: 'Header Auth', value: 'headerAuth' },
        ],
      },
      {
        displayName: 'Send Query Parameters',
        name: 'sendQuery',
        type: 'boolean',
        default: false,
      },
      {
        displayName: 'Query Parameters',
        name: 'queryParameters',
        type: 'fixedCollection',
        displayOptions: {
          show: {
            sendQuery: [true],
          },
        },
        default: {},
      },
      {
        displayName: 'Send Headers',
        name: 'sendHeaders',
        type: 'boolean',
        default: false,
      },
      {
        displayName: 'Header Parameters',
        name: 'headerParameters',
        type: 'fixedCollection',
        displayOptions: {
          show: {
            sendHeaders: [true],
          },
        },
        default: {},
      },
      {
        displayName: 'Send Body',
        name: 'sendBody',
        type: 'boolean',
        default: false,
        displayOptions: {
          hide: {
            method: ['GET', 'HEAD'],
          },
        },
      },
      {
        displayName: 'Body Parameters',
        name: 'bodyParameters',
        type: 'fixedCollection',
        displayOptions: {
          show: {
            sendBody: [true],
          },
        },
        default: {},
      },
      {
        displayName: 'Response Format',
        name: 'responseFormat',
        type: 'options',
        default: 'autodetect',
        options: [
          { name: 'Autodetect', value: 'autodetect' },
          { name: 'JSON', value: 'json' },
          { name: 'Text', value: 'text' },
        ],
      },
      {
        displayName: 'Options',
        name: 'options',
        type: 'collection',
        default: {},
        options: [
          {
            name: 'Timeout',
            value: 'timeout',
            description: 'Request timeout in ms',
          },
        ],
      },
    ],
  };

  async execute(context: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = context.getInputData();
    const returnData: INodeExecutionData[] = [];

    for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
      try {
        const method = context.getNodeParameter('method', itemIndex, 'GET') as string;
        const url = context.getNodeParameter('url', itemIndex) as string;
        const responseFormat = context.getNodeParameter('responseFormat', itemIndex, 'autodetect') as string;

        // Build request options
        const fetchOptions: RequestInit = {
          method,
          headers: {},
        };

        // Add headers
        const sendHeaders = context.getNodeParameter('sendHeaders', itemIndex, false) as boolean;
        if (sendHeaders) {
          const headerParameters = context.getNodeParameter('headerParameters', itemIndex, {}) as any;
          if (headerParameters.parameters) {
            headerParameters.parameters.forEach((param: any) => {
              (fetchOptions.headers as Record<string, string>)[param.name] = param.value;
            });
          }
        }

        // Add query parameters to URL
        const sendQuery = context.getNodeParameter('sendQuery', itemIndex, false) as boolean;
        let finalUrl = url;
        if (sendQuery) {
          const queryParameters = context.getNodeParameter('queryParameters', itemIndex, {}) as any;
          if (queryParameters.parameters) {
            const urlObj = new URL(url);
            queryParameters.parameters.forEach((param: any) => {
              urlObj.searchParams.append(param.name, param.value);
            });
            finalUrl = urlObj.toString();
          }
        }

        // Add body
        const sendBody = context.getNodeParameter('sendBody', itemIndex, false) as boolean;
        if (sendBody && !['GET', 'HEAD'].includes(method)) {
          const specifyBody = context.getNodeParameter('specifyBody', itemIndex, 'keypair') as string;

          if (specifyBody === 'json') {
            // JSON body mode - get jsonBody parameter (can be expression)
            const jsonBody = context.getNodeParameter('jsonBody', itemIndex, '') as any;
            if (jsonBody) {
              fetchOptions.body = typeof jsonBody === 'string' ? jsonBody : JSON.stringify(jsonBody);
              (fetchOptions.headers as Record<string, string>)['Content-Type'] = 'application/json';
            }
          } else {
            // Key-value pairs mode
            const bodyParameters = context.getNodeParameter('bodyParameters', itemIndex, {}) as any;
            if (bodyParameters.parameters) {
              const bodyData: Record<string, any> = {};
              bodyParameters.parameters.forEach((param: any) => {
                bodyData[param.name] = param.value;
              });
              fetchOptions.body = JSON.stringify(bodyData);
              (fetchOptions.headers as Record<string, string>)['Content-Type'] = 'application/json';
            }
          }
        }

        // Replace host.docker.internal with localhost if REPLACE_DOCKER_HOST is set
        if (process.env.REPLACE_DOCKER_HOST === 'true') {
          finalUrl = finalUrl.replace(/host\.docker\.internal/g, 'localhost');
        }

        // Make request
        const response = await fetch(finalUrl, fetchOptions);

        // Parse response
        let responseData: any;
        const contentType = response.headers.get('content-type') || '';

        if (responseFormat === 'json' || (responseFormat === 'autodetect' && contentType.includes('application/json'))) {
          responseData = await response.json();
        } else {
          responseData = await response.text();
        }

        console.log('[httpRequest] URL:', finalUrl);
        console.log('[httpRequest] Response:', JSON.stringify(responseData).slice(0, 200));

        // Check if full response is requested (default: false in n8n v3+)
        const fullResponse = context.getNodeParameter('options.fullResponse', itemIndex, false) as boolean;

        returnData.push({
          json: fullResponse
            ? {
                statusCode: response.status,
                statusMessage: response.statusText,
                headers: Object.fromEntries(response.headers.entries()),
                body: responseData,
              }
            : responseData,
          pairedItem: { item: itemIndex },
        });
      } catch (error) {
        console.error('HTTP Request error:', error);
        returnData.push({
          json: {
            error: error instanceof Error ? error.message : String(error),
          },
          pairedItem: { item: itemIndex },
        });
      }
    }

    return [returnData];
  }
}
