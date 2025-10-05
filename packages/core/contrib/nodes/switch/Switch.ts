/**
 * Switch Node - route items to different outputs based on rules
 */

import { Node } from '../base/index.ts';
import type {
  INodeTypeDescription,
  IExecuteFunctions,
  INodeExecutionData,
} from '../../../src/types/index.ts';

export class Switch extends Node {
  description: INodeTypeDescription = {
    displayName: 'Switch',
    name: 'n8n-nodes-base.switch',
    icon: 'fa:map-signs',
    iconColor: 'orange',
    group: ['transform'],
    version: [1, 2, 3],
    description: 'Route items to different branches based on defined rules',
    defaults: {
      name: 'Switch',
      color: '#506000',
    },
    inputs: ['main'],
    outputs: ['main', 'main', 'main', 'main'], // Default 4 outputs
    properties: [
      {
        displayName: 'Mode',
        name: 'mode',
        type: 'options',
        default: 'rules',
        options: [
          { name: 'Rules', value: 'rules' },
          { name: 'Expression', value: 'expression' },
        ],
      },
      {
        displayName: 'Rules',
        name: 'rules',
        type: 'fixedCollection',
        default: {},
      },
      {
        displayName: 'Fallback Output',
        name: 'fallbackOutput',
        type: 'options',
        default: 3,
        options: [
          { name: 'Output 1', value: 0 },
          { name: 'Output 2', value: 1 },
          { name: 'Output 3', value: 2 },
          { name: 'Output 4', value: 3 },
        ],
      },
    ],
  };

  async execute(context: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = context.getInputData();
    const fallbackOutput = context.getNodeParameter('fallbackOutput', 0, 3) as number;

    // Initialize outputs (4 by default)
    const outputs: INodeExecutionData[][] = [[], [], [], []];

    // For now, simple implementation: route all items to first output
    // TODO: Implement proper rule evaluation
    items.forEach((item, itemIndex) => {
      if (item.pairedItem === undefined) {
        item.pairedItem = { item: itemIndex };
      }
      outputs[0]!.push(item);
    });

    return outputs;
  }
}
