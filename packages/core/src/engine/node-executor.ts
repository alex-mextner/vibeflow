/**
 * Node Executor - executes a single node
 */

import type { Node } from '../../contrib/nodes/base/index.ts';
import type {
  INode,
  INodeExecutionData,
  IRunExecutionData,
  IWorkflowExecuteAdditionalData,
  WorkflowExecuteMode,
  IWebhookResponseData,
} from '../types/index.ts';
import { ExecutionContext } from './execution-context.ts';

export class NodeExecutor {
  async executeNode(
    nodeInstance: Node,
    nodeConfig: INode,
    inputData: INodeExecutionData[],
    runExecutionData: IRunExecutionData,
    additionalData: IWorkflowExecuteAdditionalData,
    mode: WorkflowExecuteMode,
    aiConnectionData?: Map<string, any>
  ): Promise<INodeExecutionData[][]> {
    const context = new ExecutionContext(
      nodeConfig,
      inputData,
      runExecutionData,
      additionalData,
      mode,
      undefined,
      aiConnectionData
    );

    if (nodeInstance.execute) {
      return await nodeInstance.execute(context);
    }

    throw new Error(`Node ${nodeConfig.name} has no execute method`);
  }

  async executeWebhook(
    nodeInstance: Node,
    nodeConfig: INode,
    inputData: INodeExecutionData[],
    runExecutionData: IRunExecutionData,
    additionalData: IWorkflowExecuteAdditionalData,
    mode: WorkflowExecuteMode,
    webhookData: {
      body: any;
      headers: Record<string, string>;
      params: Record<string, string>;
      query: Record<string, string>;
      request: Request;
    }
  ): Promise<IWebhookResponseData> {
    const context = new ExecutionContext(
      nodeConfig,
      inputData,
      runExecutionData,
      additionalData,
      mode,
      webhookData
    );

    if (nodeInstance.webhook) {
      return await nodeInstance.webhook(context);
    }

    throw new Error(`Node ${nodeConfig.name} has no webhook method`);
  }
}
