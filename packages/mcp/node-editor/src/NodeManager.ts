/**
 * NodeManager - Business logic for node content management
 * Handles code, content, pin data operations
 */

export interface NodeManagerOptions {
  configApiUrl: string;
}

export interface PinDataResult {
  success: boolean;
  message?: string;
}

export class NodeManager {
  private configApiUrl: string;

  constructor(options: NodeManagerOptions) {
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
   * Get node code (jsCode parameter for Code nodes)
   */
  async getNodeCode(workflowId: string, nodeId: string): Promise<{ jsCode: string }> {
    const response = await fetch(`${this.configApiUrl}/configs/${workflowId}/nodes/${nodeId}`);
    if (!response.ok) {
      throw new Error(`Failed to get node: ${response.statusText}`);
    }

    const nodeData = await response.json();
    const jsCode = nodeData.parameters?.jsCode || '';

    return { jsCode };
  }

  /**
   * Update node code (jsCode parameter)
   */
  async updateNodeCode(workflowId: string, nodeId: string, jsCode: string): Promise<{ success: boolean }> {
    // Get current node data
    const nodeResponse = await fetch(`${this.configApiUrl}/configs/${workflowId}/nodes/${nodeId}`);
    if (!nodeResponse.ok) {
      throw new Error(`Failed to get node: ${nodeResponse.statusText}`);
    }
    const nodeData = await nodeResponse.json();

    // Update jsCode parameter
    const updatedParams = {
      ...nodeData.parameters,
      jsCode,
    };

    const response = await fetch(`${this.configApiUrl}/configs/${workflowId}/nodes/${nodeId}`, {
      method: 'PATCH',
      headers: this.getHeaders(),
      body: JSON.stringify({ parameters: updatedParams }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Failed to update code: ${errorText}`);
    }

    return { success: true };
  }

  /**
   * Get node content (content parameter for StickyNote nodes)
   */
  async getNodeContent(workflowId: string, nodeId: string): Promise<{ content: string }> {
    const response = await fetch(`${this.configApiUrl}/configs/${workflowId}/nodes/${nodeId}`);
    if (!response.ok) {
      throw new Error(`Failed to get node: ${response.statusText}`);
    }

    const nodeData = await response.json();
    const content = nodeData.parameters?.content || '';

    return { content };
  }

  /**
   * Update node content (content parameter)
   */
  async updateNodeContent(workflowId: string, nodeId: string, content: string): Promise<{ success: boolean }> {
    // Get current node data
    const nodeResponse = await fetch(`${this.configApiUrl}/configs/${workflowId}/nodes/${nodeId}`);
    if (!nodeResponse.ok) {
      throw new Error(`Failed to get node: ${nodeResponse.statusText}`);
    }
    const nodeData = await nodeResponse.json();

    // Update content parameter
    const updatedParams = {
      ...nodeData.parameters,
      content,
    };

    const response = await fetch(`${this.configApiUrl}/configs/${workflowId}/nodes/${nodeId}`, {
      method: 'PATCH',
      headers: this.getHeaders(),
      body: JSON.stringify({ parameters: updatedParams }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Failed to update content: ${errorText}`);
    }

    return { success: true };
  }

  /**
   * Pin node data (save output data to workflow)
   */
  async pinNodeData(workflowId: string, nodeId: string, data: any): Promise<PinDataResult> {
    // Get node name first
    const nodeResponse = await fetch(`${this.configApiUrl}/configs/${workflowId}/nodes/${nodeId}`);
    if (!nodeResponse.ok) {
      throw new Error(`Failed to get node: ${nodeResponse.statusText}`);
    }
    const nodeData = await nodeResponse.json();
    const nodeName = nodeData.name;

    // Get current workflow
    const workflowResponse = await fetch(`${this.configApiUrl}/configs/${workflowId}`);
    if (!workflowResponse.ok) {
      throw new Error(`Failed to get workflow: ${workflowResponse.statusText}`);
    }
    const workflow = await workflowResponse.json();

    // Update pinData
    const updatedPinData = {
      ...workflow.pinData,
      [nodeName]: data,
    };

    // Save workflow with partial=true
    const response = await fetch(`${this.configApiUrl}/configs/${workflowId}?partial=true`, {
      method: 'PATCH',
      headers: this.getHeaders(),
      body: JSON.stringify({ pinData: updatedPinData }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Failed to pin data: ${errorText}`);
    }

    return {
      success: true,
      message: `Pinned data for node "${nodeName}"`,
    };
  }

  /**
   * Unpin node data (remove from workflow)
   */
  async unpinNodeData(workflowId: string, nodeId: string): Promise<PinDataResult> {
    // Get node name first
    const nodeResponse = await fetch(`${this.configApiUrl}/configs/${workflowId}/nodes/${nodeId}`);
    if (!nodeResponse.ok) {
      throw new Error(`Failed to get node: ${nodeResponse.statusText}`);
    }
    const nodeData = await nodeResponse.json();
    const nodeName = nodeData.name;

    // Get current workflow
    const workflowResponse = await fetch(`${this.configApiUrl}/configs/${workflowId}`);
    if (!workflowResponse.ok) {
      throw new Error(`Failed to get workflow: ${workflowResponse.statusText}`);
    }
    const workflow = await workflowResponse.json();

    // Remove from pinData
    const updatedPinData = { ...workflow.pinData };
    delete updatedPinData[nodeName];

    // Save workflow
    const response = await fetch(`${this.configApiUrl}/configs/${workflowId}?partial=true`, {
      method: 'PATCH',
      headers: this.getHeaders(),
      body: JSON.stringify({ pinData: updatedPinData }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Failed to unpin data: ${errorText}`);
    }

    return {
      success: true,
      message: `Unpinned data for node "${nodeName}"`,
    };
  }

  /**
   * Get pinned data for a node or all nodes
   */
  async getPinnedData(workflowId: string, nodeId?: string): Promise<Record<string, any>> {
    // Get workflow
    const response = await fetch(`${this.configApiUrl}/configs/${workflowId}`);
    if (!response.ok) {
      throw new Error(`Failed to get workflow: ${response.statusText}`);
    }
    const workflow = await response.json();
    const pinData = workflow.pinData || {};

    // If nodeId specified, return only that node's data
    if (nodeId) {
      const nodeResponse = await fetch(`${this.configApiUrl}/configs/${workflowId}/nodes/${nodeId}`);
      if (!nodeResponse.ok) {
        throw new Error(`Failed to get node: ${nodeResponse.statusText}`);
      }
      const nodeData = await nodeResponse.json();
      const nodeName = nodeData.name;

      return {
        [nodeName]: pinData[nodeName] || null,
      };
    }

    return pinData;
  }
}
