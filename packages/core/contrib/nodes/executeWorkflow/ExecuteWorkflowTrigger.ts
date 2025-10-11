/**
 * ExecuteWorkflowTrigger Node - receives data from parent workflow
 * This is a special trigger node that is used as the entry point in sub-workflows
 */

import { Node } from '../base/index.ts';
import type {
  INodeTypeDescription,
  IExecuteFunctions,
  INodeExecutionData,
} from '../../../src/types/index.ts';

export class ExecuteWorkflowTrigger extends Node {
  description: INodeTypeDescription = {
    displayName: 'Execute Workflow Trigger',
    name: 'n8n-nodes-base.executeWorkflowTrigger',
    icon: 'fa:sign-out-alt',
    iconColor: 'orange-red',
    group: ['trigger'],
    version: 1,
    description: 'Helpers for calling other n8n workflows. Used for designing modular, microservice-like workflows.',
    eventTriggerDescription: '',
    maxNodes: 1,
    defaults: {
      name: 'When Called by Another Workflow',
      color: '#ff6d5a',
    },
    inputs: [],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Events',
        name: 'events',
        type: 'hidden',
        noDataExpression: true,
        default: 'workflow_call',
        options: [
          {
            name: 'Workflow Call',
            value: 'workflow_call',
            description: 'When executed by another workflow using Execute Workflow Trigger',
            action: 'When executed by Another Workflow',
          },
        ],
      },
      {
        displayName:
          "When an 'execute workflow' node calls this workflow, the execution starts here. Any data passed into the 'execute workflow' node will be output by this node.",
        name: 'notice',
        type: 'notice',
        default: '',
      },
      {
        displayName: 'Mode',
        name: 'mode',
        type: 'options',
        default: 'acceptAll',
        options: [
          {
            name: 'Accept All Data',
            value: 'acceptAll',
            description: 'Pass through all data from parent workflow',
          },
          {
            name: 'Define Schema',
            value: 'defineSchema',
            description: 'Define expected input schema (validation)',
          },
        ],
        description: 'How to handle incoming data from parent workflow',
      },
      {
        displayName: 'Schema',
        name: 'schema',
        type: 'string',
        default: '{\n  "field1": "string",\n  "field2": "number"\n}',
        displayOptions: {
          show: {
            mode: ['defineSchema'],
          },
        },
        description: 'JSON schema for input validation',
      },
    ],
  };

  async execute(context: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    // This node receives data from the parent workflow via inputData
    const items = context.getInputData();
    const mode = context.getNodeParameter('mode', 0, 'acceptAll') as string;

    if (mode === 'acceptAll') {
      // Pass through all data
      return [items];
    }

    if (mode === 'defineSchema') {
      // Validate against schema
      const schemaStr = context.getNodeParameter('schema', 0, '{}') as string;
      const schema = JSON.parse(schemaStr);

      // Simple validation - check if all required fields exist
      const validatedItems: INodeExecutionData[] = [];

      for (const item of items) {
        const validated: Record<string, any> = {};
        let isValid = true;

        for (const [key, type] of Object.entries(schema)) {
          if (!(key in item.json)) {
            console.warn(`[ExecuteWorkflowTrigger] Missing field: ${key}`);
            isValid = false;
            break;
          }

          // Simple type check
          const actualType = typeof item.json[key];
          if (actualType !== type) {
            console.warn(
              `[ExecuteWorkflowTrigger] Type mismatch for ${key}: expected ${type}, got ${actualType}`,
            );
            isValid = false;
            break;
          }

          validated[key] = item.json[key];
        }

        if (isValid) {
          validatedItems.push({ json: validated });
        } else {
          // Skip invalid items or throw error
          if (!context.continueOnFail()) {
            throw new Error(`Input validation failed for item: ${JSON.stringify(item.json)}`);
          }
        }
      }

      return [validatedItems];
    }

    return [items];
  }
}
