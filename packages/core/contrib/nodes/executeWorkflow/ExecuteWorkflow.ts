/**
 * ExecuteWorkflow Node - execute another workflow as sub-workflow
 */

import { Node } from '../base/index.ts';
import type {
  INodeTypeDescription,
  IExecuteFunctions,
  INodeExecutionData,
  IExecuteWorkflowInfo,
  ExecuteWorkflowData,
} from '../../../src/types/index.ts';

export class ExecuteWorkflow extends Node {
  description: INodeTypeDescription = {
    displayName: 'Execute Workflow',
    name: 'n8n-nodes-base.executeWorkflow',
    icon: 'fa:sign-in-alt',
    iconColor: 'orange-red',
    group: ['transform'],
    version: 1,
    description: 'Execute another workflow',
    defaults: {
      name: 'Execute Workflow',
      color: '#ff6d5a',
    },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName:
          'Any data you pass into this node will be output by the Execute Workflow Trigger. <a href="https://docs.n8n.io/integrations/builtin/core-nodes/n8n-nodes-base.executeworkflow/" target="_blank">More info</a>',
        name: 'executeWorkflowNotice',
        type: 'notice',
        default: '',
      },
      {
        displayName: 'Source',
        name: 'source',
        type: 'options',
        default: 'database',
        noDataExpression: true,
        options: [
          {
            name: 'Database',
            value: 'database',
            description: 'Load the workflow from the database by ID',
          },
          {
            name: 'Define Below',
            value: 'parameter',
            description: 'Pass the JSON code of a workflow',
          },
        ],
        description: 'Where to get the workflow to execute from',
      },
      {
        displayName: 'Workflow ID',
        name: 'workflowId',
        type: 'string',
        default: '',
        required: true,
        displayOptions: {
          show: {
            source: ['database'],
          },
        },
        typeOptions: {
          loadWorkflowOptions: true, // Enable workflow dropdown selector in UI
        },
        description: 'The ID of the workflow to execute',
      },
      {
        displayName: 'Workflow JSON',
        name: 'workflowJson',
        type: 'string',
        default: '',
        required: true,
        displayOptions: {
          show: {
            source: ['parameter'],
          },
        },
        description: 'The workflow JSON code to execute',
      },
      {
        displayName: 'Mode',
        name: 'mode',
        type: 'options',
        default: 'once',
        options: [
          {
            name: 'Run once with all items',
            value: 'once',
            description: 'Pass all items into a single execution of the sub-workflow',
          },
          {
            name: 'Run once for each item',
            value: 'each',
            description: 'Call the sub-workflow individually for each item',
          },
        ],
      },
      {
        displayName: 'Options',
        name: 'options',
        type: 'collection',
        default: {},
        placeholder: 'Add option',
        options: [
          {
            displayName: 'Wait For Sub-Workflow Completion',
            name: 'waitForSubWorkflow',
            type: 'boolean',
            default: true,
            description:
              'Whether the main workflow should wait for the sub-workflow to complete its execution before proceeding',
          },
        ],
      },
    ],
  };

  async execute(context: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const source = context.getNodeParameter('source', 0) as string;
    const mode = context.getNodeParameter('mode', 0) as string;
    const items = context.getInputData();

    console.log('[ExecuteWorkflow] Starting execution:', { source, mode, itemCount: items.length });

    // Build workflowInfo
    const workflowInfo: IExecuteWorkflowInfo = {};

    if (source === 'database') {
      workflowInfo.id = context.getNodeParameter('workflowId', 0) as string;
      console.log('[ExecuteWorkflow] Loading workflow from database:', workflowInfo.id);
    } else if (source === 'parameter') {
      const workflowJson = context.getNodeParameter('workflowJson', 0) as string;
      workflowInfo.code = JSON.parse(workflowJson);
      console.log('[ExecuteWorkflow] Using inline workflow:', workflowInfo.code.name);
    }

    if (mode === 'each') {
      // Execute for each item
      const returnData: INodeExecutionData[][] = [];

      for (let i = 0; i < items.length; i++) {
        try {
          const waitForSubWorkflow = context.getNodeParameter(
            'options.waitForSubWorkflow',
            i,
            true,
          ) as boolean;

          const executionResult: ExecuteWorkflowData = await context.executeWorkflow(
            workflowInfo,
            [items[i]],
            undefined,
            {
              doNotWaitToFinish: !waitForSubWorkflow,
            },
          );

          if (waitForSubWorkflow) {
            const workflowResult = executionResult.data as INodeExecutionData[][];

            // Merge outputs
            for (const [outputIndex, outputData] of workflowResult.entries()) {
              if (returnData[outputIndex] === undefined) {
                returnData[outputIndex] = [];
              }
              returnData[outputIndex].push(...outputData);
            }
          } else {
            // Return original item if not waiting
            if (returnData.length === 0) {
              returnData.push([]);
            }
            returnData[0].push(items[i]);
          }
        } catch (error) {
          if (context.continueOnFail()) {
            returnData[0] ??= [];
            returnData[0].push({
              json: { error: (error as Error).message },
            });
            continue;
          }
          throw error;
        }
      }

      return returnData;
    } else {
      // Execute once with all items
      try {
        const waitForSubWorkflow = context.getNodeParameter(
          'options.waitForSubWorkflow',
          0,
          true,
        ) as boolean;

        console.log('[ExecuteWorkflow] Calling executeWorkflow with', items.length, 'items');

        const executionResult: ExecuteWorkflowData = await context.executeWorkflow(
          workflowInfo,
          items,
          undefined,
          {
            doNotWaitToFinish: !waitForSubWorkflow,
          },
        );

        console.log('[ExecuteWorkflow] Execution result:', {
          executionId: executionResult.executionId,
          finished: executionResult.finished,
          dataLength: executionResult.data?.length,
        });

        if (!waitForSubWorkflow) {
          return [items];
        }

        const workflowResult = executionResult.data as INodeExecutionData[][];
        console.log('[ExecuteWorkflow] Returning result:', JSON.stringify(workflowResult).substring(0, 200));
        return workflowResult;
      } catch (error) {
        console.error('[ExecuteWorkflow] Error:', error);
        if (context.continueOnFail()) {
          return [
            [
              {
                json: { error: (error as Error).message },
              },
            ],
          ];
        }
        throw error;
      }
    }
  }
}
