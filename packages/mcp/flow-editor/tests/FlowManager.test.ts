import { describe, test, expect, beforeAll, afterAll, mock } from 'bun:test';
import { FlowManager } from '../src/FlowManager';

// Mock fetch for testing
const originalFetch = global.fetch;

describe('FlowManager', () => {
  let flowManager: FlowManager;
  let mockFetch: any;

  beforeAll(() => {
    flowManager = new FlowManager({ configApiUrl: 'http://localhost:7575' });

    // Setup mock fetch
    mockFetch = mock((url: string, options?: any) => {
      // Mock responses based on URL and method
      const method = options?.method || 'GET';

      if (method === 'POST' && url.includes('/configs')) {
        // Create workflow
        const body = JSON.parse(options.body);
        return Promise.resolve({
          ok: true,
          json: async () => ({
            id: 'workflow-1',
            ...body,
            nodes: [],
            connections: {},
          }),
        });
      }

      if (method === 'GET' && url.includes('/configs/workflow-1')) {
        // Get workflow
        return Promise.resolve({
          ok: true,
          json: async () => ({
            id: 'workflow-1',
            name: 'Test Workflow',
            nodes: [
              {
                id: 'node-1',
                name: 'Start',
                type: 'n8n-nodes-base.webhook',
                typeVersion: 1,
                position: [250, 300],
                parameters: {},
              },
            ],
            connections: {},
          }),
        });
      }

      if (method === 'POST' && url.includes('/nodes')) {
        // Add node
        const body = JSON.parse(options.body);
        return Promise.resolve({
          ok: true,
          json: async () => body,
        });
      }

      return Promise.resolve({
        ok: false,
        statusText: 'Not Found',
        text: async () => 'Not Found',
      });
    });

    global.fetch = mockFetch as any;
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  test('createWorkflow should create a new workflow', async () => {
    const result = await flowManager.createWorkflow('Test Workflow', { timeout: 3600 });

    expect(result).toHaveProperty('id');
    expect(result).toHaveProperty('workflow');
    expect(result.workflow.name).toBe('Test Workflow');
    expect(result.workflow.settings).toEqual({ timeout: 3600 });
  });

  test('getWorkflow should retrieve workflow by ID', async () => {
    const workflow = await flowManager.getWorkflow('workflow-1');

    expect(workflow.id).toBe('workflow-1');
    expect(workflow.name).toBe('Test Workflow');
    expect(workflow.nodes).toHaveLength(1);
  });

  test('addNode should add a new node to workflow', async () => {
    const node = await flowManager.addNode('workflow-1', 'n8n-nodes-base.code', [300, 400], 'Process Data');

    expect(node).toHaveProperty('id');
    expect(node.name).toBe('Process Data');
    expect(node.type).toBe('n8n-nodes-base.code');
    expect(node.position).toEqual([300, 400]);
  });

  test('generateNodeName should create unique names', async () => {
    // This would test the utility function
    const { generateNodeName } = await import('@vibeflowapp/mcp-shared');

    const name1 = generateNodeName('n8n-nodes-base.code', []);
    expect(name1).toBe('Code');

    const name2 = generateNodeName('n8n-nodes-base.code', ['Code']);
    expect(name2).toBe('Code1');

    const name3 = generateNodeName('n8n-nodes-base.code', ['Code', 'Code1']);
    expect(name3).toBe('Code2');
  });
});
