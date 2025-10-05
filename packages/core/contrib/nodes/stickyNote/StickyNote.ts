/**
 * Sticky Note Node - visual annotation (no execution logic)
 */

import { Node } from '../base/index.ts';
import type {
  INodeTypeDescription,
  IExecuteFunctions,
  INodeExecutionData,
} from '../../../src/types/index.ts';

export class StickyNote extends Node {
  description: INodeTypeDescription = {
    displayName: 'Sticky Note',
    name: 'n8n-nodes-base.stickyNote',
    icon: 'fa:sticky-note',
    iconColor: 'yellow',
    group: ['organization'],
    version: [1],
    description: 'Add a note or annotation to your workflow',
    defaults: {
      name: 'Sticky Note',
      color: '#FFD700',
    },
    inputs: [],
    outputs: [],
    properties: [
      {
        displayName: 'Content',
        name: 'content',
        type: 'string',
        default: '',
        description: 'The content of the sticky note',
      },
      {
        displayName: 'Height',
        name: 'height',
        type: 'number',
        default: 160,
        description: 'Height of the sticky note',
      },
      {
        displayName: 'Width',
        name: 'width',
        type: 'number',
        default: 240,
        description: 'Width of the sticky note',
      },
    ],
  };

  async execute(context: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    // Sticky notes don't execute - they're just UI annotations
    // Return empty result
    return [[]];
  }
}
