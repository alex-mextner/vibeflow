const CONFIG_SERVER_URL = import.meta.env.VITE_CONFIG_API || 'http://localhost:7575';

import type { DrawingsData } from '../types/drawings';

export interface N8nWorkflow {
  id: string;
  name: string;
  nodes: any[];
  connections: Record<string, any>;
  active: boolean;
  settings?: any;
  versionId?: string;
  meta?: any;
  pinData?: any;
  tags?: string[];
  drawings?: DrawingsData;
}

export const configApi = {
  async getWorkflows(): Promise<N8nWorkflow[]> {
    const response = await fetch(`${CONFIG_SERVER_URL}/configs`);
    if (!response.ok) {
      throw new Error(`Failed to fetch workflows: ${response.statusText}`);
    }
    return response.json();
  },

  async getWorkflow(id: string): Promise<N8nWorkflow> {
    const response = await fetch(`${CONFIG_SERVER_URL}/configs/${id}`);
    if (!response.ok) {
      throw new Error(`Failed to fetch workflow ${id}: ${response.statusText}`);
    }
    return response.json();
  },

  async updateWorkflow(id: string, workflow: N8nWorkflow): Promise<void> {
    const response = await fetch(`${CONFIG_SERVER_URL}/configs/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(workflow),
    });
    if (!response.ok) {
      throw new Error(`Failed to update workflow ${id}: ${response.statusText}`);
    }
  },

  async validateWorkflow(id: string, workflow?: N8nWorkflow): Promise<{ valid: boolean; errors: any[] }> {
    const response = await fetch(`${CONFIG_SERVER_URL}/configs/${id}/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: workflow ? JSON.stringify(workflow) : '',
    });
    if (!response.ok) {
      throw new Error(`Failed to validate workflow ${id}: ${response.statusText}`);
    }
    return response.json();
  },

  async prepareCommit(): Promise<{ message: string; diff: string; status: string }> {
    const response = await fetch(`${CONFIG_SERVER_URL}/commit`, {
      method: 'POST',
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || `Failed to prepare commit: ${response.statusText}`);
    }
    return response.json();
  },

  async approveCommit(message: string): Promise<{ success: boolean; message: string }> {
    const response = await fetch(`${CONFIG_SERVER_URL}/approve-commit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message }),
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || `Failed to approve commit: ${response.statusText}`);
    }
    return response.json();
  },

  async cancelCommit(): Promise<{ success: boolean }> {
    const response = await fetch(`${CONFIG_SERVER_URL}/cancel-commit`, {
      method: 'POST',
    });
    if (!response.ok) {
      throw new Error(`Failed to cancel commit: ${response.statusText}`);
    }
    return response.json();
  },

  async createWorkflow(name: string): Promise<{ id: string }> {
    const response = await fetch(`${CONFIG_SERVER_URL}/configs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }),
    });
    if (!response.ok) {
      throw new Error(`Failed to create workflow: ${response.statusText}`);
    }
    return response.json();
  },

  async getStatus(): Promise<{ status: string; hasChanges: boolean }> {
    const response = await fetch(`${CONFIG_SERVER_URL}/status`);
    if (!response.ok) {
      throw new Error(`Failed to get status: ${response.statusText}`);
    }
    return response.json();
  },

  async deleteWorkflow(id: string): Promise<{ success: boolean }> {
    const response = await fetch(`${CONFIG_SERVER_URL}/configs/${id}`, {
      method: 'DELETE',
    });
    if (!response.ok) {
      throw new Error(`Failed to delete workflow ${id}: ${response.statusText}`);
    }
    return response.json();
  },

  async addNode(
    workflowId: string,
    nodeData: {
      name: string;
      type: string;
      position: [number, number];
      parameters?: Record<string, any>;
      typeVersion?: number;
    }
  ): Promise<any> {
    const response = await fetch(`${CONFIG_SERVER_URL}/configs/${workflowId}/nodes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(nodeData),
    });
    if (!response.ok) {
      throw new Error(`Failed to add node: ${response.statusText}`);
    }
    return response.json();
  },

  async getAvailableNodes(): Promise<{ nodes: string[] }> {
    const response = await fetch('http://localhost:7576/nodes');
    if (!response.ok) {
      throw new Error(`Failed to fetch available nodes: ${response.statusText}`);
    }
    return response.json();
  },
};
