import { describe, test, expect, beforeAll, afterAll, mock } from 'bun:test';
import { NodeManager } from '../src/NodeManager';

describe('NodeManager', () => {
  let nodeManager: NodeManager;
  let mockFetch: any;
  const originalFetch = global.fetch;

  beforeAll(() => {
    nodeManager = new NodeManager({
      configApiUrl: 'http://localhost:7575',
    });

    // Mock fetch
    mockFetch = mock((url: string, options?: any) => {
      const method = options?.method || 'GET';

      // Get node data
      if (method === 'GET' && url.includes('/configs/workflow-1/nodes/node-1')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            id: 'node-1',
            name: 'Code',
            type: 'n8n-nodes-base.code',
            parameters: {
              jsCode: 'return [{json: {result: 42}}];',
            },
          }),
        });
      }

      // Get workflow
      if (method === 'GET' && url.includes('/configs/workflow-1')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            id: 'workflow-1',
            name: 'Test Workflow',
            nodes: [
              { id: 'node-1', name: 'Code', type: 'n8n-nodes-base.code' },
            ],
            connections: {},
            pinData: {
              Code: [[{ json: { pinned: true } }]],
            },
          }),
        });
      }

      // Update node or workflow
      if (method === 'PATCH') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ success: true }),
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

  test('getNodeCode should return jsCode parameter', async () => {
    const result = await nodeManager.getNodeCode('workflow-1', 'node-1');

    expect(result.jsCode).toBe('return [{json: {result: 42}}];');
  });

  test('updateNodeCode should update jsCode parameter', async () => {
    const newCode = 'return [{json: {updated: true}}];';
    const result = await nodeManager.updateNodeCode('workflow-1', 'node-1', newCode);

    expect(result.success).toBe(true);
    expect(mockFetch).toHaveBeenCalled();
  });

  test('getNodeContent should return content parameter', async () => {
    // Mock StickyNote node
    const tempFetch = global.fetch;
    global.fetch = mock((url: string) => {
      if (url.includes('/configs/workflow-1/nodes/sticky-1')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            id: 'sticky-1',
            name: 'Note',
            type: 'n8n-nodes-base.stickyNote',
            parameters: {
              content: '# My Note\nHello world',
            },
          }),
        });
      }
      return Promise.resolve({ ok: false, statusText: 'Not Found' });
    }) as any;

    const result = await nodeManager.getNodeContent('workflow-1', 'sticky-1');

    global.fetch = tempFetch;

    expect(result.content).toBe('# My Note\nHello world');
  });

  test('updateNodeContent should update content parameter', async () => {
    const newContent = '# Updated\nNew content';
    const result = await nodeManager.updateNodeContent('workflow-1', 'node-1', newContent);

    expect(result.success).toBe(true);
  });

  test('pinNodeData should add data to workflow pinData', async () => {
    const data = [[{ json: { result: 123 } }]];
    const result = await nodeManager.pinNodeData('workflow-1', 'node-1', data);

    expect(result.success).toBe(true);
    expect(result.message).toContain('Code');
  });

  test('unpinNodeData should remove data from workflow pinData', async () => {
    const result = await nodeManager.unpinNodeData('workflow-1', 'node-1');

    expect(result.success).toBe(true);
    expect(result.message).toContain('Code');
  });

  test('getPinnedData should return all pinned data', async () => {
    const result = await nodeManager.getPinnedData('workflow-1');

    expect(result).toHaveProperty('Code');
    expect(result.Code).toEqual([[{ json: { pinned: true } }]]);
  });

  test('getPinnedData with nodeId should return specific node data', async () => {
    const result = await nodeManager.getPinnedData('workflow-1', 'node-1');

    expect(result).toHaveProperty('Code');
  });
});
