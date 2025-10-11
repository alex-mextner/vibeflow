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
  NodeConnectionType,
} from '../types/index.ts';
import type { ExecutionStatusMessage } from '../types/execution-status.ts';
import type { StructuredChunk } from '../types/functions.ts';
import { WAIT_INDEFINITELY, NodeConnectionTypes } from '../types/index.ts';
import { NodeExecutor } from './node-executor.ts';
import { ExecutionStore, type StoredExecution } from './execution-store.ts';
import { WebhookRegistry } from './webhook-registry.ts';
import { SupplyDataContext } from './supply-data-context.ts';
import { createN8nTool } from '../langchain-integration/N8nToolWrapper.ts';

export interface NodeRegistry {
  [nodeType: string]: new () => Node;
}

export class WorkflowExecutor {
  private nodeExecutor = new NodeExecutor();

  constructor(
    private executionStore: ExecutionStore,
    private webhookRegistry: WebhookRegistry,
    private nodeRegistry: NodeRegistry,
    private broadcastFn?: (message: ExecutionStatusMessage) => void,
    private chunkHandlerFn?: (chunk: StructuredChunk) => void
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

    // Setup chunk handler for SSE streaming
    if (this.chunkHandlerFn) {
      additionalData.chunkHandler = this.chunkHandlerFn;
    }

    // Inject executeWorkflow function for ExecuteWorkflow node
    additionalData.executeWorkflow = this.executeSubWorkflow.bind(this);

    // Create active execution tracking
    this.executionStore.createActiveExecution(executionId, workflow.id, workflow);

    // Broadcast workflow execution started
    this.broadcastFn?.({
      type: "workflow.execution.started",
      executionId,
      workflowId: workflow.id,
      timestamp: Date.now(),
    });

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

    await this.executeFromNode(
      workflow,
      startNode,
      [],
      runExecutionData,
      additionalData,
      mode
    );

    // Get results from last executed nodes (nodes without outgoing connections)
    const lastNodes = workflow.nodes.filter(node => {
      const connections = workflow.connections[node.name];
      return !connections || !connections.main || connections.main.length === 0 || connections.main.every(c => !c || c.length === 0);
    });

    // Collect results from last nodes
    const results: INodeExecutionData[][] = [];
    for (const node of lastNodes) {
      const nodeRunData = runExecutionData.resultData?.runData?.[node.name];
      if (nodeRunData && nodeRunData[0]?.data?.main) {
        results.push(...nodeRunData[0].data.main);
      }
    }

    return results.length > 0 ? results : [[]];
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
    const startTime = Date.now();
    let result: INodeExecutionData[][];

    // Check if node has pinned data AND we're in test mode
    if (additionalData.testMode && workflow.pinData && workflow.pinData[node.name]) {
      const pinnedData = workflow.pinData[node.name];
      if (!pinnedData) {
        throw new Error(`Pinned data for node "${node.name}" is empty`);
      }
      result = [pinnedData]; // Wrap in array for consistency

      console.log(`📌 Using pinned data for node: ${node.name}`);

      // Update node state: pinned (no actual execution)
      this.executionStore.updateNodeState(additionalData.executionId || 'unknown', {
        nodeId: node.id || node.name,
        nodeName: node.name,
        status: 'success',
        input: inputData,
        output: result,
        startTime,
        endTime: Date.now(),
      });

      // Broadcast node execution pinned
      this.broadcastFn?.({
        type: "node.execution.pinned",
        executionId: additionalData.executionId || 'unknown',
        nodeId: node.id || node.name,
        nodeName: node.name,
        timestamp: Date.now(),
        duration: Date.now() - startTime,
        output: result,
      });
    } else {
      // Normal execution path (no pinData)
      const NodeClass = this.nodeRegistry[node.type];
      if (!NodeClass) {
        throw new Error(`Node type "${node.type}" not found in registry`);
      }

      const nodeInstance = new NodeClass();

    // Before executing, prepare AI connections if this node needs them
    const aiConnectionData = await this.prepareAIConnections(
      workflow,
      node,
      inputData,
      runExecutionData,
      additionalData,
      mode
    );

      // Update node state: started
      this.executionStore.updateNodeState(additionalData.executionId || 'unknown', {
        nodeId: node.id || node.name,
        nodeName: node.name,
        status: 'executing',
        input: inputData,
        startTime,
      });

      // Broadcast node execution started with input data
      this.broadcastFn?.({
        type: "node.execution.started",
        executionId: additionalData.executionId || 'unknown',
        nodeId: node.id || node.name,
        nodeName: node.name,
        timestamp: startTime,
        input: inputData, // Include input data
      });

      let executionError: Error | undefined;

      try {
        result = await this.nodeExecutor.executeNode(
          nodeInstance,
          node,
          inputData,
          runExecutionData,
          additionalData,
          mode,
          aiConnectionData
        );

        // Update node state: success
        this.executionStore.updateNodeState(additionalData.executionId || 'unknown', {
          nodeId: node.id || node.name,
          nodeName: node.name,
          status: 'success',
          input: inputData,
          output: result,
          startTime,
          endTime: Date.now(),
        });

        // Broadcast node execution finished with output data
        this.broadcastFn?.({
          type: "node.execution.finished",
          executionId: additionalData.executionId || 'unknown',
          nodeId: node.id || node.name,
          nodeName: node.name,
          timestamp: Date.now(),
          duration: Date.now() - startTime,
          output: result, // Include output data
        });
      } catch (error) {
        executionError = error as Error;

        // Update node state: error
        this.executionStore.updateNodeState(additionalData.executionId || 'unknown', {
          nodeId: node.id || node.name,
          nodeName: node.name,
          status: 'error',
          input: inputData,
          startTime,
          endTime: Date.now(),
          error: {
            message: executionError.message,
            stack: executionError.stack,
          },
        });

        // Broadcast node execution error with input data
        this.broadcastFn?.({
          type: "node.execution.error",
          executionId: additionalData.executionId || 'unknown',
          nodeId: node.id || node.name,
          nodeName: node.name,
          timestamp: Date.now(),
          error: {
            message: executionError.message,
            stack: executionError.stack,
          },
          input: inputData, // Include input data that caused the error
        });

        // Mark execution as error in database
        const executionId = additionalData.executionId || 'unknown';
        this.executionStore.completeExecution(executionId, 'error');
        this.executionStore.deleteActiveExecution(executionId);

        throw error;
      }
    } // End of else block (normal execution)

    // Store node execution result (common for both pinData and normal execution)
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

      // Get current node states from active execution
      const activeExec = this.executionStore.getActiveExecution(additionalData.executionId!);
      const nodeStates = activeExec?.nodeStates || new Map();

      // Store execution state
      const storedExecution: StoredExecution = {
        id: additionalData.executionId!,
        workflow,
        runExecutionData,
        additionalData,
        currentNodeName: node.name,
        waitTill: runExecutionData.waitTill,
        inputData: result[0] || [],
        nodeStates, // Transfer node states to stored execution
      };

      this.executionStore.save(storedExecution);

      // Update node state: paused
      this.executionStore.updateNodeState(additionalData.executionId!, {
        nodeId: node.id || node.name,
        nodeName: node.name,
        status: 'paused',
        input: inputData,
        output: result,
        startTime,
        endTime: Date.now(),
      });

      // Delete active execution (now it's stored as paused)
      this.executionStore.deleteActiveExecution(additionalData.executionId!);

      return result;
    }

    // Continue to next nodes based on which outputs have data
    const connections = workflow.connections[node.name];
    if (connections && connections.main) {
      // Iterate through all connection output indexes
      for (let outputIndex = 0; outputIndex < connections.main.length; outputIndex++) {
        const outputConnections = connections.main[outputIndex];
        if (!outputConnections || outputConnections.length === 0) {
          continue;
        }

        // Get output data for this index
        let outputData = result[outputIndex];

        // If no data at this outputIndex and node returned only one output,
        // use result[0] for all connections (common for simple nodes like Code)
        // This handles cases where UI created connections at wrong outputIndex
        if (!outputData && result.length === 1 && result[0]) {
          outputData = result[0];
        }

        // Skip if no data
        if (!outputData || outputData.length === 0) {
          continue;
        }

        // Execute all nodes connected to this output
        for (const connection of outputConnections) {
          const nextNode = workflow.nodes.find(n => n.name === connection.node);
          if (nextNode) {
            await this.executeFromNode(
              workflow,
              nextNode,
              outputData,
              runExecutionData,
              additionalData,
              mode
            );
          }
        }
      }

      return result;
    }

    // No more nodes - execution completed
    const executionId = additionalData.executionId || 'unknown';
    this.executionStore.completeExecution(executionId, 'completed');
    this.executionStore.deleteActiveExecution(executionId);

    return result;
  }

  /**
   * Resume execution from webhook call (Wait node webhooks)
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

  /**
   * Execute workflow starting from webhook node (activation webhooks)
   */
  async executeFromWebhook(
    workflow: IWorkflowBase,
    webhookNodeName: string,
    webhookData: {
      body: any;
      headers: Record<string, string>;
      params: Record<string, string>;
      query: Record<string, string>;
      request: Request;
    },
    testMode?: boolean
  ): Promise<any> {
    // Find webhook node
    const webhookNode = workflow.nodes.find((n) => n.name === webhookNodeName);
    if (!webhookNode) {
      throw new Error(`Webhook node not found: ${webhookNodeName}`);
    }

    // Get node class
    const NodeClass = this.nodeRegistry[webhookNode.type];
    if (!NodeClass) {
      throw new Error(`Node type "${webhookNode.type}" not found`);
    }

    // Create execution context
    const executionId = this.generateExecutionId();

    // Create active execution tracking
    this.executionStore.createActiveExecution(executionId, workflow.id, workflow);

    // Broadcast workflow execution started
    this.broadcastFn?.({
      type: "workflow.execution.started",
      executionId,
      workflowId: workflow.id,
      timestamp: Date.now(),
    });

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

    const additionalData: IWorkflowExecuteAdditionalData = {
      executionId,
      webhookWaitingBaseUrl: '',
      testMode: testMode || false, // Pass testMode to additionalData
    };

    // Setup chunk handler for SSE streaming
    if (this.chunkHandlerFn) {
      additionalData.chunkHandler = this.chunkHandlerFn;
    }

    // Execute webhook method
    const nodeInstance = new NodeClass();
    const webhookResult = await this.nodeExecutor.executeWebhook(
      nodeInstance,
      webhookNode,
      [],
      runExecutionData,
      additionalData,
      'webhook',
      webhookData
    );

    // Save webhook data to runData so $node['Webhook Start'] can access it
    if (webhookResult.workflowData && webhookResult.workflowData[0]) {
      runExecutionData.resultData = runExecutionData.resultData || {};
      runExecutionData.resultData.runData = runExecutionData.resultData.runData || {};
      runExecutionData.resultData.runData[webhookNodeName] = [{
        startTime: Date.now(),
        executionTime: 0,
        executionStatus: 'success' as const,
        data: {
          main: webhookResult.workflowData,
        },
      }];
    }

    // Check if webhook wants to return immediately
    // responseMode can be in parameters.responseMode or parameters.options.responseData
    const responseMode = webhookNode.parameters.responseMode ||
      (webhookNode.parameters.options?.responseData === 'allEntries' ? 'lastNode' : 'onReceived');

    // Continue workflow execution from webhook node
    const nextNodes = this.getNextNodes(workflow, webhookNode);
    if (nextNodes.length > 0 && webhookResult.workflowData) {
      if (responseMode === 'onReceived') {
        // Execute workflow in background, return immediate response
        this.executeFromNode(
          workflow,
          nextNodes[0]!,
          webhookResult.workflowData[0] || [],
          runExecutionData,
          additionalData,
          'webhook'
        ).catch(error => {
          console.error('[WorkflowExecutor] Background execution error:', error);
        });

        return webhookResult.webhookResponse || { status: 'success' };
      }

      // responseMode === 'lastNode' - wait for execution to complete
      const finalResult = await this.executeFromNode(
        workflow,
        nextNodes[0]!,
        webhookResult.workflowData[0] || [],
        runExecutionData,
        additionalData,
        'webhook'
      );

      return {
        status: 200,
        body: finalResult[0]?.map(item => item.json) || [],
      };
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
        workflowId: workflow.id || 'default',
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

  /**
   * Execute sub-workflow - called by ExecuteWorkflow node
   */
  async executeSubWorkflow(
    workflowInfo: any,
    inputData: INodeExecutionData[],
    runExecutionData?: IRunExecutionData,
    options?: any
  ): Promise<any> {
    let workflow: IWorkflowBase;

    // Load workflow from workflowInfo
    if (workflowInfo.id) {
      // Load from config server
      const configServerUrl = process.env.CONFIG_SERVER_URL || 'http://localhost:7575';
      const response = await fetch(`${configServerUrl}/workflows/${workflowInfo.id}`);

      if (!response.ok) {
        throw new Error(`Failed to load workflow ${workflowInfo.id}: ${response.statusText}`);
      }

      workflow = await response.json();
    } else if (workflowInfo.code) {
      // Use inline workflow code
      workflow = workflowInfo.code;
    } else {
      throw new Error('workflowInfo must have either id or code');
    }

    // Create new execution context for sub-workflow
    const subExecutionId = this.generateExecutionId();
    const subAdditionalData: IWorkflowExecuteAdditionalData = {
      executionId: subExecutionId,
      webhookWaitingBaseUrl: '',
      // Inherit executeWorkflow so sub-workflow can also execute sub-workflows
      executeWorkflow: this.executeSubWorkflow.bind(this),
    };

    // If chunkHandler is available, pass it to sub-workflow
    if (this.chunkHandlerFn) {
      subAdditionalData.chunkHandler = this.chunkHandlerFn;
    }

    const doNotWaitToFinish = options?.doNotWaitToFinish || false;

    // Find ExecuteWorkflowTrigger node as entry point
    const triggerNode = workflow.nodes.find(
      (n) => n.type === 'n8n-nodes-base.executeWorkflowTrigger'
    );

    if (!triggerNode) {
      throw new Error('Sub-workflow must have an ExecuteWorkflowTrigger node');
    }

    // Create run execution data for sub-workflow
    const subRunExecutionData: IRunExecutionData = {
      resultData: {
        runData: {},
      },
      executionData: {
        contextData: {},
        nodeExecutionStack: [],
        waitingExecution: {},
      },
    };

    // Create in-memory active execution (don't save to database)
    // Sub-executions are tracked through parent execution metadata
    this.executionStore.createActiveExecution(subExecutionId, workflow.id || 'sub-workflow', workflow);

    if (doNotWaitToFinish) {
      // Fire and forget - execute in background
      this.executeFromNode(
        workflow,
        triggerNode,
        inputData,
        subRunExecutionData,
        subAdditionalData,
        'integrated'
      ).catch(error => {
        console.error('[WorkflowExecutor] Sub-workflow execution error:', error);
        this.executionStore.deleteActiveExecution(subExecutionId);
      });

      return {
        executionId: subExecutionId,
        data: null,
        finished: false,
      };
    }

    // Wait for completion - execute from trigger node with inputData
    await this.executeFromNode(
      workflow,
      triggerNode,
      inputData,
      subRunExecutionData,
      subAdditionalData,
      'integrated'
    );

    // Get results from last executed nodes (nodes without outgoing connections)
    const lastNodes = workflow.nodes.filter(node => {
      const connections = workflow.connections[node.name];
      return !connections || !connections.main || connections.main.length === 0 || connections.main.every(c => !c || c.length === 0);
    });

    console.log('[WorkflowExecutor] Sub-workflow last nodes:', lastNodes.map(n => n.name));

    // Collect results from last nodes
    const results: INodeExecutionData[][] = [];
    for (const node of lastNodes) {
      const nodeRunData = subRunExecutionData.resultData?.runData?.[node.name];
      if (nodeRunData && nodeRunData[0]?.data?.main) {
        results.push(...nodeRunData[0].data.main);
      }
    }

    console.log('[WorkflowExecutor] Sub-workflow results:', JSON.stringify(results).substring(0, 200));

    // Clean up active execution
    this.executionStore.deleteActiveExecution(subExecutionId);

    return {
      executionId: subExecutionId,
      data: results.length > 0 ? results : [[]], // Return empty array if no results
      finished: true,
    };
  }

  /**
   * Prepare AI connections for a node
   * This finds all AI-type input connections and calls supplyData on them
   */
  private async prepareAIConnections(
    workflow: IWorkflowBase,
    node: INode,
    inputData: INodeExecutionData[],
    runExecutionData: IRunExecutionData,
    additionalData: IWorkflowExecuteAdditionalData,
    mode: WorkflowExecuteMode
  ): Promise<Map<string, any>> {
    const aiConnectionData = new Map<string, any>();

    // Get all connections to this node
    const connections = workflow.connections;

    // AI connection types
    const aiConnectionTypes: NodeConnectionType[] = [
      NodeConnectionTypes.AiLanguageModel,
      NodeConnectionTypes.AiTool,
      NodeConnectionTypes.AiMemory,
      NodeConnectionTypes.AiOutputParser,
      NodeConnectionTypes.AiEmbedding,
      NodeConnectionTypes.AiVectorStore,
      NodeConnectionTypes.AiDocument,
      NodeConnectionTypes.AiTextSplitter,
      NodeConnectionTypes.AiRetriever,
    ];

    // Find all nodes that connect to this node with AI connection types
    for (const [sourceNodeName, sourceConnections] of Object.entries(connections)) {
      for (const connectionType of aiConnectionTypes) {
        const typeConnections = sourceConnections[connectionType];
        if (!typeConnections) continue;

        // Check if any connection points to our node
        for (const connectionArray of typeConnections) {
          for (const connection of connectionArray) {
            if (connection && connection.node === node.name) {
              // This source node connects to our node with an AI connection type
              const sourceNode = workflow.nodes.find(n => n.name === sourceNodeName);
              if (!sourceNode) continue;

              // Get the node instance
              const SourceNodeClass = this.nodeRegistry[sourceNode.type];
              if (!SourceNodeClass) continue;

              const sourceNodeInstance = new SourceNodeClass();

              let suppliedData: any = null;

              // Check if it has supplyData method
              if (sourceNodeInstance.supplyData) {
                // LangChain nodes with supplyData (LLM, OutputParser, etc.)
                const supplyContext = new SupplyDataContext(
                  sourceNode,
                  inputData,
                  runExecutionData,
                  additionalData,
                  mode
                );

                const itemIndex = connection.index || 0;
                const supplyDataResult = await sourceNodeInstance.supplyData(supplyContext, itemIndex);
                suppliedData = supplyDataResult.response;
              } else if (connectionType === NodeConnectionTypes.AiTool && sourceNodeInstance.description?.usableAsTool) {
                // Regular n8n node marked as usableAsTool - wrap it as LangChain Tool
                console.log(`[WorkflowExecutor] Creating N8nTool wrapper for: ${sourceNode.name} (${sourceNode.type})`);

                suppliedData = createN8nTool({
                  nodeInstance: sourceNodeInstance,
                  nodeConfig: sourceNode,
                  additionalData,
                  mode,
                });
              }

              // Store the supplied data if we got any
              if (suppliedData) {
                const itemIndex = connection.index || 0;
                const connectionKey = `${connectionType}_${itemIndex}`;

                // If we already have data for this connection, make it an array
                const existingData = aiConnectionData.get(connectionKey);
                if (existingData) {
                  if (Array.isArray(existingData)) {
                    existingData.push(suppliedData);
                  } else {
                    aiConnectionData.set(connectionKey, [existingData, suppliedData]);
                  }
                } else {
                  aiConnectionData.set(connectionKey, suppliedData);
                }
              }
            }
          }
        }
      }
    }

    return aiConnectionData;
  }
}
