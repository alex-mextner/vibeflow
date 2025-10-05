/**
 * AI Agent Node - simplified implementation
 * Based on n8n's AI Agent
 */

import { Node } from '../../base/Node.ts';
import type {
  INodeTypeDescription,
  IExecuteFunctions,
  INodeExecutionData,
} from '../../../../src/types/index.ts';

export class Agent extends Node {
  description: INodeTypeDescription = {
    displayName: 'AI Agent',
    name: '@n8n/n8n-nodes-langchain.agent',
    icon: 'fa:robot',
    iconColor: 'black',
    group: ['transform'],
    version: [1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 2, 2.1, 2.2, 3],
    description: 'Generates an action plan and executes it. Can use external tools.',
    defaults: {
      name: 'AI Agent',
    },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Prompt Type',
        name: 'promptType',
        type: 'options',
        default: 'define',
        options: [
          { name: 'Define Below', value: 'define' },
          { name: 'Take from Previous Node', value: 'auto' },
        ],
      },
      {
        displayName: 'Text',
        name: 'text',
        type: 'string',
        default: '',
        description: 'The prompt text for the agent',
      },
      {
        displayName: 'Require Specific Output Format',
        name: 'hasOutputParser',
        type: 'boolean',
        default: false,
      },
      {
        displayName: 'Enable Fallback Model',
        name: 'needsFallback',
        type: 'boolean',
        default: false,
      },
      {
        displayName: 'Options',
        name: 'options',
        type: 'collection',
        default: {},
        options: [
          {
            name: 'Max Iterations',
            value: 'maxIterations',
            description: 'Maximum number of iterations',
          },
          {
            name: 'System Message',
            value: 'systemMessage',
            description: 'System message for the agent',
          },
        ],
      },
    ],
  };

  async execute(context: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = context.getInputData();
    const returnData: INodeExecutionData[] = [];

    for (let i = 0; i < items.length; i++) {
      const promptType = context.getNodeParameter('promptType', i, 'define') as string;
      const text = context.getNodeParameter('text', i, '') as string;
      const options = context.getNodeParameter('options', i, {}) as any;

      // Get connected LLM model
      const model = context.getInputConnectionData
        ? await context.getInputConnectionData('ai_languageModel', i)
        : null;

      if (!model) {
        throw new Error('AI Agent requires a connected Language Model. Please connect an LLM node to the ai_languageModel input.');
      }

      // Prepare input prompt
      const prompt = promptType === 'define' ? text : JSON.stringify(items[i].json);

      // Simple LLM invocation without tools/parsers for now
      // TODO: Add createToolCallingAgent, tools, output parsers, memory
      const response = await model.invoke(prompt);

      const item: INodeExecutionData = {
        json: {
          output: response.content,
          prompt,
          metadata: {
            model: model.constructor?.name || 'Unknown',
            maxIterations: options?.maxIterations || 10,
          },
        },
      };

      returnData.push(item);
    }

    return [returnData];
  }
}
