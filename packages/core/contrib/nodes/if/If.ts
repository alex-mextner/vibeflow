/**
 * IF Node - conditional routing
 * Routes items to true/false outputs based on condition
 */

import { Node } from '../base/index.ts';
import type {
  INodeTypeDescription,
  IExecuteFunctions,
  INodeExecutionData,
} from '../../../src/types/index.ts';

export class If extends Node {
  description: INodeTypeDescription = {
    displayName: 'IF',
    name: 'n8n-nodes-base.if',
    icon: 'fa:map-signs',
    iconColor: 'green',
    group: ['transform'],
    version: [2, 2.1, 2.2],
    description: 'Route items to different branches (true/false)',
    defaults: {
      name: 'IF',
      color: '#408000',
    },
    inputs: ['main'],
    outputs: ['main', 'main'],
    properties: [
      {
        displayName: 'Conditions',
        name: 'conditions',
        type: 'filter',
        default: {},
        description: 'Conditions to evaluate',
      },
      {
        displayName: 'Options',
        name: 'options',
        type: 'collection',
        default: {},
        options: [
          {
            name: 'Ignore Case',
            value: 'ignoreCase',
            description: 'Whether to ignore letter case when evaluating conditions',
          },
        ],
      },
    ],
  };

  async execute(context: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const trueItems: INodeExecutionData[] = [];
    const falseItems: INodeExecutionData[] = [];

    const items = context.getInputData();

    items.forEach((item, itemIndex) => {
      try {
        // Get condition result - for now we'll use a simple approach
        let pass = false;

        try {
          const conditions = context.getNodeParameter('conditions', itemIndex, {});
          // TODO: Implement proper filter condition evaluation
          // For now, accept boolean or truthy value
          pass = Boolean(conditions);
        } catch (error) {
          // If condition evaluation fails, route to false
          pass = false;
        }

        // Preserve pairedItem for tracking
        if (item.pairedItem === undefined) {
          item.pairedItem = { item: itemIndex };
        }

        if (pass) {
          trueItems.push(item);
        } else {
          falseItems.push(item);
        }
      } catch (error) {
        // On error, route to false unless continueOnFail is enabled
        falseItems.push(item);
      }
    });

    return [trueItems, falseItems];
  }
}
