const CONFIG_SERVER_URL = import.meta.env.VITE_CONFIG_SERVER_URL || 'http://localhost:7575';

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
};
