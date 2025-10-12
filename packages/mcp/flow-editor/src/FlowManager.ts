/**
 * FlowManager - Business logic for workflow management
 * Handles CRUD operations for workflows, nodes, connections
 */

import type { N8nWorkflow, N8nNode, N8nConnection, N8nConnections } from '@vibeflowapp/mcp-shared';
import { generateNodeName, findNodeById, findNodeByName, validateWorkflowStructure } from '@vibeflowapp/mcp-shared';

export interface FlowManagerOptions {
  configApiUrl: string;
}

export class FlowManager {
  private configApiUrl: string;

  constructor(options: FlowManagerOptions) {
    this.configApiUrl = options.configApiUrl;
  }

  /**
   * Generate headers for API requests
   * Includes X-Change-Source: ai to mark changes as coming from AI
   */
  private getHeaders(): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      'X-Change-Source': 'ai',
    };
  }

  /**
   * Create a new workflow
   */
  async createWorkflow(name: string, settings?: Record<string, any>): Promise<{ id: string; workflow: N8nWorkflow }> {
    const workflow: Partial<N8nWorkflow> = {
      name,
      nodes: [],
      connections: {},
      active: false,
      settings: settings || {},
      staticData: {},
      pinData: {},
    };

    const response = await fetch(`${this.configApiUrl}/configs`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(workflow),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Failed to create workflow: ${error}`);
    }

    const created = await response.json();
    return { id: created.id, workflow: created };
  }

  /**
   * Get workflow by ID
   */
  async getWorkflow(id: string): Promise<N8nWorkflow> {
    const response = await fetch(`${this.configApiUrl}/configs/${id}`);

    if (!response.ok) {
      throw new Error(`Failed to get workflow: ${response.statusText}`);
    }

    return response.json();
  }

  /**
   * Update workflow (partial or full)
   */
  async updateWorkflow(id: string, partial: Partial<N8nWorkflow>): Promise<N8nWorkflow> {
    const response = await fetch(`${this.configApiUrl}/configs/${id}?partial=true`, {
      method: 'PATCH',
      headers: this.getHeaders(),
      body: JSON.stringify(partial),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Failed to update workflow: ${error}`);
    }

    return response.json();
  }

  /**
   * Delete workflow
   */
  async deleteWorkflow(id: string): Promise<{ success: boolean }> {
    const response = await fetch(`${this.configApiUrl}/configs/${id}`, {
      method: 'DELETE',
    });

    if (!response.ok) {
      throw new Error(`Failed to delete workflow: ${response.statusText}`);
    }

    return { success: true };
  }

  /**
   * List all workflows
   */
  async listWorkflows(): Promise<N8nWorkflow[]> {
    const response = await fetch(`${this.configApiUrl}/configs`);

    if (!response.ok) {
      throw new Error(`Failed to list workflows: ${response.statusText}`);
    }

    return response.json();
  }

  /**
   * Add node to workflow
   */
  async addNode(
    workflowId: string,
    type: string,
    position?: [number, number],
    name?: string,
  ): Promise<N8nNode> {
    const workflow = await this.getWorkflow(workflowId);

    // Generate unique name if not provided
    const existingNames = workflow.nodes.map((n) => n.name);
    const nodeName = name || generateNodeName(type, existingNames);

    const newNode: N8nNode = {
      id: `node-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      name: nodeName,
      type,
      typeVersion: 1,
      position: position || [250, 300],
      parameters: {},
    };

    const response = await fetch(`${this.configApiUrl}/configs/${workflowId}/nodes`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(newNode),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Failed to add node: ${error}`);
    }

    return response.json();
  }

  /**
   * Delete node from workflow
   */
  async deleteNode(workflowId: string, nodeId: string): Promise<{ success: boolean }> {
    const response = await fetch(`${this.configApiUrl}/configs/${workflowId}/nodes/${nodeId}`, {
      method: 'DELETE',
    });

    if (!response.ok) {
      throw new Error(`Failed to delete node: ${response.statusText}`);
    }

    return { success: true };
  }

  /**
   * Move node to new position
   */
  async moveNode(workflowId: string, nodeId: string, position: [number, number]): Promise<{ success: boolean }> {
    const response = await fetch(`${this.configApiUrl}/configs/${workflowId}/nodes/${nodeId}`, {
      method: 'PATCH',
      headers: this.getHeaders(),
      body: JSON.stringify({ position }),
    });

    if (!response.ok) {
      throw new Error(`Failed to move node: ${response.statusText}`);
    }

    return { success: true };
  }

  /**
   * Move multiple nodes to new positions (batch update)
   */
  async moveNodes(
    workflowId: string,
    positions: Array<{ nodeId: string; position: [number, number] }>
  ): Promise<{ success: boolean; moved: number }> {
    // Convert nodeId to id for partial merge
    const positionUpdates = positions.map(p => ({
      id: p.nodeId,
      position: p.position,
    }));

    const response = await fetch(`${this.configApiUrl}/configs/${workflowId}?partial=true`, {
      method: 'PATCH',
      headers: this.getHeaders(),
      body: JSON.stringify({ nodes: positionUpdates }),
    });

    if (!response.ok) {
      throw new Error(`Failed to move nodes: ${response.statusText}`);
    }

    return { success: true, moved: positions.length };
  }

  /**
   * Rename node
   */
  async renameNode(workflowId: string, nodeId: string, newName: string): Promise<{ success: boolean }> {
    const response = await fetch(`${this.configApiUrl}/configs/${workflowId}/nodes/${nodeId}`, {
      method: 'PATCH',
      headers: this.getHeaders(),
      body: JSON.stringify({ name: newName }),
    });

    if (!response.ok) {
      throw new Error(`Failed to rename node: ${response.statusText}`);
    }

    return { success: true };
  }

  /**
   * Duplicate node
   */
  async duplicateNode(workflowId: string, nodeId: string): Promise<N8nNode> {
    const workflow = await this.getWorkflow(workflowId);
    const originalNode = findNodeById(workflow, nodeId);

    if (!originalNode) {
      throw new Error(`Node ${nodeId} not found`);
    }

    // Generate unique name
    const existingNames = workflow.nodes.map((n) => n.name);
    const newName = generateNodeName(originalNode.type, existingNames);

    const newNode: N8nNode = {
      ...originalNode,
      id: `node-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      name: newName,
      position: [originalNode.position[0] + 50, originalNode.position[1] + 50],
    };

    const response = await fetch(`${this.configApiUrl}/configs/${workflowId}/nodes`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify(newNode),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Failed to duplicate node: ${error}`);
    }

    return response.json();
  }

  /**
   * Add connection between nodes
   */
  async addConnection(
    workflowId: string,
    source: string, // source node name
    target: string, // target node name
    sourceIndex: number = 0,
    targetIndex: number = 0,
  ): Promise<{ success: boolean }> {
    const encodedSource = encodeURIComponent(source);
    const encodedTarget = encodeURIComponent(target);
    const response = await fetch(`${this.configApiUrl}/configs/${workflowId}/edges/${encodedSource}/${encodedTarget}`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({
        outputIndex: sourceIndex,
        inputIndex: targetIndex,
      }),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Failed to add connection: ${error}`);
    }

    return { success: true };
  }

  /**
   * Delete connection
   */
  async deleteConnection(
    workflowId: string,
    source: string,
    target: string,
    sourceIndex: number = 0,
    targetIndex: number = 0,
  ): Promise<{ success: boolean }> {
    const encodedSource = encodeURIComponent(source);
    const encodedTarget = encodeURIComponent(target);
    const response = await fetch(`${this.configApiUrl}/configs/${workflowId}/edges/${encodedSource}/${encodedTarget}`, {
      method: 'DELETE',
    });

    if (!response.ok) {
      throw new Error(`Failed to delete connection: ${response.statusText}`);
    }

    return { success: true };
  }

  /**
   * Get all connections for a workflow or specific node
   */
  async getConnections(workflowId: string, nodeId?: string): Promise<N8nConnections> {
    const workflow = await this.getWorkflow(workflowId);

    if (!nodeId) {
      return workflow.connections;
    }

    // Filter connections for specific node
    const node = findNodeById(workflow, nodeId);
    if (!node) {
      throw new Error(`Node ${nodeId} not found`);
    }

    const filtered: N8nConnections = {};

    // Find connections where this node is the source
    if (workflow.connections[node.name]) {
      filtered[node.name] = workflow.connections[node.name];
    }

    return filtered;
  }

  /**
   * Auto-layout nodes in workflow
   */
  async autoLayout(workflowId: string, algorithm: 'dagre' | 'simple' = 'simple'): Promise<{ success: boolean }> {
    console.log(`[FlowManager] Auto-layout started: workflow=${workflowId}, algorithm=${algorithm}`);

    const workflow = await this.getWorkflow(workflowId);
    console.log(`[FlowManager] Loaded workflow with ${workflow.nodes.length} nodes`);

    if (algorithm === 'simple') {
      // Simple layout: arrange nodes in columns based on depth
      const positioned = this.simpleLayout(workflow);
      console.log(`[FlowManager] Calculated positions for ${positioned.length} nodes`);

      // Batch update node positions using partial merge by id
      // Only send id and position for efficient partial update
      const positionUpdates = positioned.map(node => ({
        id: node.id,
        position: node.position,
      }));

      console.log(`[FlowManager] Sending position updates:`, JSON.stringify(positionUpdates, null, 2));

      const response = await fetch(`${this.configApiUrl}/configs/${workflowId}?partial=true`, {
        method: 'PATCH',
        headers: this.getHeaders(),
        body: JSON.stringify({ nodes: positionUpdates }),
      });

      if (!response.ok) {
        const error = await response.text();
        console.error(`[FlowManager] Failed to update positions:`, error);
        throw new Error(`Failed to update node positions: ${error}`);
      }

      console.log(`[FlowManager] Position updates sent successfully`);
    }

    return { success: true };
  }

  /**
   * Simple layout algorithm: arrange nodes in columns
   */
  private simpleLayout(workflow: N8nWorkflow): N8nNode[] {
    const COLUMN_WIDTH = 400;
    const ROW_HEIGHT = 150;

    // Calculate depth for each node
    const depths = new Map<string, number>();
    const visited = new Set<string>();

    const calculateDepth = (nodeName: string, depth: number = 0) => {
      if (visited.has(nodeName)) return;
      visited.add(nodeName);

      const currentDepth = depths.get(nodeName) || 0;
      depths.set(nodeName, Math.max(currentDepth, depth));

      // Find nodes connected to this node
      const connections = workflow.connections[nodeName];
      if (connections) {
        for (const outputType in connections) {
          for (const connArray of connections[outputType]) {
            for (const conn of connArray) {
              calculateDepth(conn.node, depth + 1);
            }
          }
        }
      }
    };

    // Start from nodes with no inputs (start nodes)
    for (const node of workflow.nodes) {
      const hasInput = Object.values(workflow.connections).some((conn) =>
        Object.values(conn).some((outputs) =>
          outputs.some((outputArray) => outputArray.some((c) => c.node === node.name)),
        ),
      );

      if (!hasInput) {
        calculateDepth(node.name);
      }
    }

    // Group nodes by depth
    const columns = new Map<number, N8nNode[]>();
    for (const node of workflow.nodes) {
      const depth = depths.get(node.name) || 0;
      if (!columns.has(depth)) {
        columns.set(depth, []);
      }
      columns.get(depth)!.push(node);
    }

    // Position nodes
    const positioned: N8nNode[] = [];
    for (const [depth, nodes] of columns) {
      nodes.forEach((node, index) => {
        positioned.push({
          ...node,
          position: [depth * COLUMN_WIDTH + 100, index * ROW_HEIGHT + 100],
        });
      });
    }

    return positioned;
  }

  /**
   * Get node position
   */
  async getNodePosition(workflowId: string, nodeId: string): Promise<{ x: number; y: number }> {
    const workflow = await this.getWorkflow(workflowId);
    const node = findNodeById(workflow, nodeId);

    if (!node) {
      throw new Error(`Node ${nodeId} not found`);
    }

    return { x: node.position[0], y: node.position[1] };
  }
}
