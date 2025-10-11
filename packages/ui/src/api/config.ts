import { CONFIG_API_URL, CORE_API_URL } from '../config/api';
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
  belongsTo?: string; // Parent workflow ID if this is a subflow
}

export const configApi = {
  async getWorkflows(options?: { belongsTo?: string | null }, signal?: AbortSignal): Promise<N8nWorkflow[]> {
    const params = new URLSearchParams();
    if (options?.belongsTo !== undefined) {
      params.set('belongsTo', options.belongsTo === null ? '' : options.belongsTo);
    }
    const url = `${CONFIG_API_URL}/configs${params.toString() ? `?${params}` : ''}`;
    const response = await fetch(url, { signal });
    if (!response.ok) {
      throw new Error(`Failed to fetch workflows: ${response.statusText}`);
    }
    return response.json();
  },

  async getWorkflow(id: string, signal?: AbortSignal): Promise<N8nWorkflow> {
    const response = await fetch(`${CONFIG_API_URL}/configs/${id}`, { signal });
    if (!response.ok) {
      throw new Error(`Failed to fetch workflow ${id}: ${response.statusText}`);
    }
    return response.json();
  },

  async updateWorkflow(id: string, workflow: N8nWorkflow): Promise<void> {
    const response = await fetch(`${CONFIG_API_URL}/configs/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(workflow),
    });
    if (!response.ok) {
      throw new Error(`Failed to update workflow ${id}: ${response.statusText}`);
    }
  },

  async validateWorkflow(id: string, workflow?: N8nWorkflow): Promise<{ valid: boolean; errors: any[] }> {
    const response = await fetch(`${CONFIG_API_URL}/configs/${id}/validate`, {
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
    const response = await fetch(`${CONFIG_API_URL}/commit`, {
      method: 'POST',
    });
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || `Failed to prepare commit: ${response.statusText}`);
    }
    return response.json();
  },

  async approveCommit(message: string): Promise<{ success: boolean; message: string }> {
    const response = await fetch(`${CONFIG_API_URL}/approve-commit`, {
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
    const response = await fetch(`${CONFIG_API_URL}/cancel-commit`, {
      method: 'POST',
    });
    if (!response.ok) {
      throw new Error(`Failed to cancel commit: ${response.statusText}`);
    }
    return response.json();
  },

  async createWorkflow(name: string): Promise<{ id: string }> {
    const response = await fetch(`${CONFIG_API_URL}/configs`, {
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
    const response = await fetch(`${CONFIG_API_URL}/status`);
    if (!response.ok) {
      throw new Error(`Failed to get status: ${response.statusText}`);
    }
    return response.json();
  },

  async deleteWorkflow(id: string): Promise<{ success: boolean }> {
    const response = await fetch(`${CONFIG_API_URL}/configs/${id}`, {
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
    const response = await fetch(`${CONFIG_API_URL}/configs/${workflowId}/nodes`, {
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
    const response = await fetch(`${CORE_API_URL}/nodes`);
    if (!response.ok) {
      throw new Error(`Failed to fetch available nodes: ${response.statusText}`);
    }
    return response.json();
  },
};
