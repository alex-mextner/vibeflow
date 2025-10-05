/**
 * Split Out Node - split arrays in items into separate items
 */

import { Node } from '../base/index.ts';
import type {
  INodeTypeDescription,
  IExecuteFunctions,
  INodeExecutionData,
} from '../../../src/types/index.ts';

export class SplitOut extends Node {
  description: INodeTypeDescription = {
    displayName: 'Split Out',
    name: 'n8n-nodes-base.splitOut',
    icon: 'fa:th',
    iconColor: 'purple',
    group: ['transform'],
    version: [1],
    description: 'Split out items from arrays into separate items',
    defaults: {
      name: 'Split Out',
    },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Field to Split Out',
        name: 'fieldToSplitOut',
        type: 'string',
        default: '',
        required: true,
        description: 'The name of the field containing an array to split',
      },
      {
        displayName: 'Options',
        name: 'options',
        type: 'collection',
        default: {},
        options: [
          {
            name: 'Include Other Fields',
            value: 'includeOtherFields',
            description: 'Include other fields from parent item',
          },
        ],
      },
    ],
  };

  async execute(context: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = context.getInputData();
    const returnData: INodeExecutionData[] = [];

    for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
      const fieldToSplitOut = context.getNodeParameter('fieldToSplitOut', itemIndex) as string;
      const item = items[itemIndex]!;

      const fieldValue = item.json[fieldToSplitOut];

      if (Array.isArray(fieldValue)) {
        fieldValue.forEach((value) => {
          returnData.push({
            json: value && typeof value === 'object' ? value : { [fieldToSplitOut]: value },
            pairedItem: { item: itemIndex },
          });
        });
      } else {
        // If not an array, pass through as-is
        returnData.push(item);
      }
    }

    return [returnData];
  }
}
