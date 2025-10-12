/**
 * ExecutionManager - Business logic for workflow execution
 * Handles execution control, monitoring, and node registry
 */

import type { ExecutionState, ExecutionResult, NodeState } from '@vibeflowapp/mcp-shared';

export interface ExecutionManagerOptions {
  coreApiUrl: string;
  configApiUrl: string;
}

export interface ExecutionOptions {
  startNodeId?: string;
  inputData?: any;
  pinData?: boolean; // Use pinned data
}

export interface NodeDefinition {
  type: string;
  displayName: string;
  name: string;
  group: string[];
  version: number;
  description: string;
  defaults?: Record<string, any>;
  inputs?: string[];
  outputs?: string[];
}

export class ExecutionManager {
  private coreApiUrl: string;
  private configApiUrl: string;

  constructor(options: ExecutionManagerOptions) {
    this.coreApiUrl = options.coreApiUrl;
    this.configApiUrl = options.configApiUrl;
  }

  /**
   * Execute a workflow
   */
  async executeWorkflow(
    workflowId: string,
    options: ExecutionOptions = {},
  ): Promise<{ executionId: string; status: string }> {
    // Get workflow from config
    const workflowResponse = await fetch(`${this.configApiUrl}/configs/${workflowId}`);
    if (!workflowResponse.ok) {
      throw new Error(`Failed to get workflow: ${workflowResponse.statusText}`);
    }
    const workflow = await workflowResponse.json();

    // Execute via Core API
    const executeResponse = await fetch(`${this.coreApiUrl}/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        workflow,
        startNode: options.startNodeId,
        inputData: options.inputData,
      }),
    });

    if (!executeResponse.ok) {
      const errorText = await executeResponse.text();
      throw new Error(`Execution failed: ${errorText}`);
    }

    const result = await executeResponse.json();

    return {
      executionId: result.executionId || `exec-${Date.now()}`,
      status: result.status || 'running',
    };
  }

  /**
   * Execute a single node (for testing)
   */
  async executeNode(
    workflowId: string,
    nodeId: string,
    inputData?: any,
  ): Promise<{ output: any; error?: string }> {
    // Get workflow
    const workflowResponse = await fetch(`${this.configApiUrl}/configs/${workflowId}`);
    if (!workflowResponse.ok) {
      throw new Error(`Failed to get workflow: ${workflowResponse.statusText}`);
    }
    const workflow = await workflowResponse.json();

    // Find node
    const node = workflow.nodes.find((n: any) => n.id === nodeId);
    if (!node) {
      throw new Error(`Node ${nodeId} not found`);
    }

    // Execute node via Core API
    const executeResponse = await fetch(`${this.coreApiUrl}/execute-node`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        node,
        inputData: inputData || [{ json: {} }],
      }),
    });

    if (!executeResponse.ok) {
      const errorText = await executeResponse.text();
      throw new Error(`Node execution failed: ${errorText}`);
    }

    const result = await executeResponse.json();

    return {
      output: result.output,
      error: result.error?.message,
    };
  }

  /**
   * Stop an execution
   */
  async stopExecution(executionId: string): Promise<{ success: boolean }> {
    const response = await fetch(`${this.coreApiUrl}/executions/${executionId}/stop`, {
      method: 'POST',
    });

    if (!response.ok) {
      throw new Error(`Failed to stop execution: ${response.statusText}`);
    }

    return { success: true };
  }

  /**
   * Resume a paused execution (e.g., Wait node)
   */
  async resumeExecution(executionId: string, waitNodeData?: any): Promise<{ success: boolean }> {
    const response = await fetch(`${this.coreApiUrl}/executions/${executionId}/resume`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: waitNodeData }),
    });

    if (!response.ok) {
      throw new Error(`Failed to resume execution: ${response.statusText}`);
    }

    return { success: true };
  }

  /**
   * Get execution status
   */
  async getExecutionStatus(executionId: string): Promise<ExecutionState> {
    const response = await fetch(`${this.coreApiUrl}/executions/${executionId}/status`);

    if (!response.ok) {
      throw new Error(`Failed to get execution status: ${response.statusText}`);
    }

    const data = await response.json();

    return {
      executionId,
      workflowId: data.workflowId || '',
      status: data.status || 'unknown',
      startedAt: data.startedAt || new Date().toISOString(),
      finishedAt: data.finishedAt,
      currentNode: data.currentNode,
      progress: data.progress,
    };
  }

  /**
   * Get execution result (when completed)
   */
  async getExecutionResult(executionId: string): Promise<ExecutionResult> {
    const response = await fetch(`${this.coreApiUrl}/executions/${executionId}/result`);

    if (!response.ok) {
      throw new Error(`Failed to get execution result: ${response.statusText}`);
    }

    const data = await response.json();

    return {
      executionId,
      result: data.result,
      nodeStates: data.nodeStates || [],
    };
  }

  /**
   * Get output data for a specific node in execution
   */
  async getNodeOutput(executionId: string, nodeId: string): Promise<{ output: any; error?: string }> {
    const response = await fetch(`${this.coreApiUrl}/executions/${executionId}/nodes/${nodeId}/output`);

    if (!response.ok) {
      throw new Error(`Failed to get node output: ${response.statusText}`);
    }

    const data = await response.json();

    return {
      output: data.output,
      error: data.error,
    };
  }

  /**
   * List recent executions
   */
  async listExecutions(
    workflowId?: string,
    status?: string,
    limit: number = 50,
  ): Promise<ExecutionState[]> {
    const params = new URLSearchParams();
    if (workflowId) params.append('workflowId', workflowId);
    if (status) params.append('status', status);
    params.append('limit', limit.toString());

    const response = await fetch(`${this.coreApiUrl}/executions?${params}`);

    if (!response.ok) {
      throw new Error(`Failed to list executions: ${response.statusText}`);
    }

    const data = await response.json();
    return data.executions || [];
  }

  /**
   * Get execution logs
   */
  async getExecutionLogs(executionId: string, nodeId?: string): Promise<{ logs: string[] }> {
    const url = nodeId
      ? `${this.coreApiUrl}/executions/${executionId}/nodes/${nodeId}/logs`
      : `${this.coreApiUrl}/executions/${executionId}/logs`;

    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`Failed to get execution logs: ${response.statusText}`);
    }

    const data = await response.json();
    return { logs: data.logs || [] };
  }

  /**
   * Test node with input data (dry run without saving)
   */
  async testNodeWithInput(
    workflowId: string,
    nodeId: string,
    testInput: any,
  ): Promise<{ output: any; error?: string; duration: number }> {
    const startTime = Date.now();

    const result = await this.executeNode(workflowId, nodeId, testInput);

    const duration = Date.now() - startTime;

    return {
      output: result.output,
      error: result.error,
      duration,
    };
  }

  /**
   * Dry run workflow (validate without executing)
   */
  async dryRunWorkflow(
    workflowId: string,
    options: { checkConnections?: boolean; validateNodes?: boolean } = {},
  ): Promise<{ plan: any[]; validation: { valid: boolean; errors: string[] } }> {
    // Get workflow
    const workflowResponse = await fetch(`${this.configApiUrl}/configs/${workflowId}`);
    if (!workflowResponse.ok) {
      throw new Error(`Failed to get workflow: ${workflowResponse.statusText}`);
    }
    const workflow = await workflowResponse.json();

    // Validate workflow structure
    const errors: string[] = [];
    const plan: any[] = [];

    // Check nodes exist
    if (!workflow.nodes || workflow.nodes.length === 0) {
      errors.push('Workflow has no nodes');
    }

    // Check connections
    if (options.checkConnections !== false) {
      for (const sourceNode in workflow.connections) {
        const sourceExists = workflow.nodes.some((n: any) => n.name === sourceNode);
        if (!sourceExists) {
          errors.push(`Connection source "${sourceNode}" not found in workflow`);
        }

        for (const outputType in workflow.connections[sourceNode]) {
          for (const connArray of workflow.connections[sourceNode][outputType]) {
            for (const conn of connArray) {
              const targetExists = workflow.nodes.some((n: any) => n.name === conn.node);
              if (!targetExists) {
                errors.push(`Connection target "${conn.node}" not found in workflow`);
              }
            }
          }
        }
      }
    }

    // Build execution plan (topological sort)
    if (workflow.nodes && workflow.nodes.length > 0) {
      const visited = new Set<string>();
      const executionOrder: any[] = [];

      const visit = (nodeName: string) => {
        if (visited.has(nodeName)) return;
        visited.add(nodeName);

        const node = workflow.nodes.find((n: any) => n.name === nodeName);
        if (node) {
          executionOrder.push({
            nodeId: node.id,
            nodeName: node.name,
            nodeType: node.type,
          });
        }

        // Visit connected nodes
        if (workflow.connections[nodeName]) {
          for (const outputType in workflow.connections[nodeName]) {
            for (const connArray of workflow.connections[nodeName][outputType]) {
              for (const conn of connArray) {
                visit(conn.node);
              }
            }
          }
        }
      };

      // Start from nodes with no inputs (start nodes)
      for (const node of workflow.nodes) {
        const hasInput = Object.values(workflow.connections).some((conn: any) =>
          Object.values(conn).some((outputs: any) =>
            outputs.some((outputArray: any) => outputArray.some((c: any) => c.node === node.name)),
          ),
        );

        if (!hasInput) {
          visit(node.name);
        }
      }

      plan.push(...executionOrder);
    }

    return {
      plan,
      validation: {
        valid: errors.length === 0,
        errors,
      },
    };
  }

  /**
   * List all available node types
   */
  async listAvailableNodes(): Promise<NodeDefinition[]> {
    const response = await fetch(`${this.coreApiUrl}/nodes`);

    if (!response.ok) {
      throw new Error(`Failed to list nodes: ${response.statusText}`);
    }

    const data = await response.json();
    return data.nodes || [];
  }

  /**
   * Get definition for a specific node type
   */
  async getNodeDefinition(nodeType: string): Promise<NodeDefinition> {
    const response = await fetch(`${this.coreApiUrl}/nodes/${encodeURIComponent(nodeType)}`);

    if (!response.ok) {
      throw new Error(`Failed to get node definition: ${response.statusText}`);
    }

    return response.json();
  }

  /**
   * Search for node types
   */
  async searchNodes(query: string): Promise<NodeDefinition[]> {
    const allNodes = await this.listAvailableNodes();

    const lowerQuery = query.toLowerCase();

    return allNodes.filter(
      (node) =>
        node.displayName?.toLowerCase().includes(lowerQuery) ||
        node.name?.toLowerCase().includes(lowerQuery) ||
        node.description?.toLowerCase().includes(lowerQuery) ||
        node.group?.some((g) => g.toLowerCase().includes(lowerQuery)),
    );
  }
}
