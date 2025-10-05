/**
 * Workflow Executor - main orchestrator for workflow execution
 */

import type { Node } from '../../contrib/nodes/base/index.ts';
import type {
  IWorkflowBase,
  INode,
  INodeExecutionData,
  IRunExecutionData,
  IWorkflowExecuteAdditionalData,
  WorkflowExecuteMode,
} from '../types/index.ts';
import { WAIT_INDEFINITELY } from '../types/index.ts';
import { NodeExecutor } from './node-executor.ts';
import { ExecutionStore, type StoredExecution } from './execution-store.ts';
import { WebhookRegistry } from './webhook-registry.ts';

export interface NodeRegistry {
  [nodeType: string]: new () => Node;
}

export class WorkflowExecutor {
  private nodeExecutor = new NodeExecutor();

  constructor(
    private executionStore: ExecutionStore,
    private webhookRegistry: WebhookRegistry,
    private nodeRegistry: NodeRegistry
  ) {}

  /**
   * Execute workflow from start
   */
  async execute(
    workflow: IWorkflowBase,
    additionalData: IWorkflowExecuteAdditionalData,
    mode: WorkflowExecuteMode = 'integrated'
  ): Promise<INodeExecutionData[][]> {
    const executionId = additionalData.executionId || this.generateExecutionId();
    additionalData.executionId = executionId;

    const runExecutionData: IRunExecutionData = {
      resultData: {
        runData: {},
      },
      executionData: {
        contextData: {},
        nodeExecutionStack: [],
        waitingExecution: {},
      },
    };

    // Find start node (first node or trigger)
    const startNode = this.findStartNode(workflow);
    if (!startNode) {
      throw new Error('No start node found in workflow');
    }

    return await this.executeFromNode(
      workflow,
      startNode,
      [],
      runExecutionData,
      additionalData,
      mode
    );
  }

  /**
   * Execute workflow from a specific node (for resuming)
   */
  async executeFromNode(
    workflow: IWorkflowBase,
    node: INode,
    inputData: INodeExecutionData[],
    runExecutionData: IRunExecutionData,
    additionalData: IWorkflowExecuteAdditionalData,
    mode: WorkflowExecuteMode
  ): Promise<INodeExecutionData[][]> {
    const NodeClass = this.nodeRegistry[node.type];
    if (!NodeClass) {
      throw new Error(`Node type "${node.type}" not found in registry`);
    }

    const nodeInstance = new NodeClass();
    const startTime = Date.now();
    const result = await this.nodeExecutor.executeNode(
      nodeInstance,
      node,
      inputData,
      runExecutionData,
      additionalData,
      mode
    );

    // Store node execution result
    if (!runExecutionData.resultData) {
      runExecutionData.resultData = { runData: {} };
    }
    if (!runExecutionData.resultData.runData) {
      runExecutionData.resultData.runData = {};
    }

    runExecutionData.resultData.runData[node.name] = [{
      startTime,
      executionTime: Date.now() - startTime,
      executionStatus: 'success' as const,
      data: {
        main: result,
      },
    }];

    // Check if execution was put to wait
    if (runExecutionData.waitTill) {
      // Register webhook if needed
      await this.handleWaitNode(workflow, node, runExecutionData, additionalData);

      // Store execution state
      const storedExecution: StoredExecution = {
        id: additionalData.executionId!,
        workflow,
        runExecutionData,
        additionalData,
        currentNodeName: node.name,
        waitTill: runExecutionData.waitTill,
        inputData: result[0] || [],
      };

      this.executionStore.save(storedExecution);
      return result;
    }

    // Continue to next node if not waiting
    const nextNodes = this.getNextNodes(workflow, node);
    if (nextNodes.length > 0) {
      // For now, just execute the first next node
      // TODO: Handle parallel execution
      return await this.executeFromNode(
        workflow,
        nextNodes[0]!,
        result[0] || [],
        runExecutionData,
        additionalData,
        mode
      );
    }

    return result;
  }

  /**
   * Resume execution from webhook call
   */
  async resumeFromWebhook(
    executionId: string,
    webhookPath: string,
    webhookData: {
      body: any;
      headers: Record<string, string>;
      params: Record<string, string>;
      query: Record<string, string>;
      request: Request;
    }
  ): Promise<any> {
    const webhookInfo = this.webhookRegistry.get(webhookPath);
    if (!webhookInfo) {
      throw new Error(`Webhook not found: ${webhookPath}`);
    }

    const execution = this.executionStore.get(executionId);
    if (!execution) {
      throw new Error(`Execution not found: ${executionId}`);
    }

    // Get the waiting node
    const waitNode = execution.workflow.nodes.find((n) => n.name === execution.currentNodeName);
    if (!waitNode) {
      throw new Error(`Wait node not found: ${execution.currentNodeName}`);
    }

    // Execute webhook method on wait node
    const NodeClass = this.nodeRegistry[waitNode.type];
    if (!NodeClass) {
      throw new Error(`Node type "${waitNode.type}" not found`);
    }

    const nodeInstance = new NodeClass();
    const webhookResult = await this.nodeExecutor.executeWebhook(
      nodeInstance,
      waitNode,
      execution.inputData,
      execution.runExecutionData,
      execution.additionalData,
      'webhook',
      webhookData
    );

    // Clean up
    this.webhookRegistry.unregister(webhookPath);
    this.executionStore.delete(executionId);

    // Clear wait state
    execution.runExecutionData.waitTill = undefined;

    // Continue execution with webhook data
    const nextNodes = this.getNextNodes(execution.workflow, waitNode);
    if (nextNodes.length > 0 && webhookResult.workflowData) {
      return await this.executeFromNode(
        execution.workflow,
        nextNodes[0]!,
        webhookResult.workflowData[0] || [],
        execution.runExecutionData,
        execution.additionalData,
        'webhook'
      );
    }

    return webhookResult.webhookResponse || { status: 'success' };
  }

  private async handleWaitNode(
    workflow: IWorkflowBase,
    node: INode,
    runExecutionData: IRunExecutionData,
    additionalData: IWorkflowExecuteAdditionalData
  ): Promise<void> {
    // Check if this is a webhook wait (wait indefinitely means webhook)
    if (runExecutionData.waitTill?.getTime() === WAIT_INDEFINITELY.getTime()) {
      const suffix = (node.parameters.options as any)?.webhookSuffix || '';
      const webhookPath = WebhookRegistry.buildPath(additionalData.executionId!, suffix);

      this.webhookRegistry.register(webhookPath, {
        executionId: additionalData.executionId!,
        workflowId: workflow.meta?.instanceId || 'default',
        nodeName: node.name,
        webhookId: node.webhookId,
      });
    }
  }

  private findStartNode(workflow: IWorkflowBase): INode | null {
    // Find node with no incoming connections
    const nodesWithInputs = new Set<string>();

    Object.values(workflow.connections).forEach((nodeConnections) => {
      Object.values(nodeConnections).forEach((connectionsByType) => {
        connectionsByType.forEach((connections) => {
          connections.forEach((conn) => {
            if (conn) nodesWithInputs.add(conn.node);
          });
        });
      });
    });

    return workflow.nodes.find((node) => !nodesWithInputs.has(node.name)) || workflow.nodes[0] || null;
  }

  private getNextNodes(workflow: IWorkflowBase, currentNode: INode): INode[] {
    const connections = workflow.connections[currentNode.name];
    if (!connections) return [];

    const nextNodeNames = new Set<string>();
    Object.values(connections).forEach((connectionsByType) => {
      connectionsByType.forEach((connections) => {
        connections.forEach((conn) => {
          if (conn) nextNodeNames.add(conn.node);
        });
      });
    });

    return Array.from(nextNodeNames)
      .map((name) => workflow.nodes.find((n) => n.name === name))
      .filter((n): n is INode => n !== undefined);
  }

  private generateExecutionId(): string {
    return `exec_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
}
