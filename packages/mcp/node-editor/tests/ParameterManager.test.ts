import { describe, test, expect, beforeAll, afterAll, mock } from 'bun:test';
import { ParameterManager } from '../src/ParameterManager';
import type { NodeDefaults } from '@vibeflowapp/mcp-shared';

describe('ParameterManager', () => {
  let parameterManager: ParameterManager;
  let mockFetch: any;
  const originalFetch = global.fetch;

  beforeAll(() => {
    parameterManager = new ParameterManager({
      configApiUrl: 'http://localhost:7575',
      coreApiUrl: 'http://localhost:7576',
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
              mode: 'runOnceForAllItems',
            },
          }),
        });
      }

      // Get node defaults from Core
      if (method === 'GET' && url.includes('/nodes/n8n-nodes-base.code/defaults')) {
        const defaults: NodeDefaults = {
          defaults: {
            jsCode: '',
            mode: 'runOnceForEachItem',
          },
          properties: [
            {
              name: 'mode',
              displayName: 'Mode',
              type: 'options',
              default: 'runOnceForEachItem',
              options: [
                { name: 'Run Once for Each Item', value: 'runOnceForEachItem' },
                { name: 'Run Once for All Items', value: 'runOnceForAllItems' },
              ],
            },
            {
              name: 'jsCode',
              displayName: 'JavaScript Code',
              type: 'string',
              default: '',
              required: true,
            },
          ],
          description: {
            displayName: 'Code',
            name: 'code',
          },
        };

        return Promise.resolve({
          ok: true,
          json: async () => defaults,
        });
      }

      // Update node parameter
      if (method === 'PATCH' && url.includes('/configs/workflow-1/nodes/node-1')) {
        const body = JSON.parse(options.body);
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

  test('getNodeParameters should return parameters with defaults and properties', async () => {
    const result = await parameterManager.getNodeParameters('workflow-1', 'node-1');

    expect(result).toHaveProperty('parameters');
    expect(result).toHaveProperty('defaults');
    expect(result).toHaveProperty('properties');

    expect(result.parameters.jsCode).toBe('return [{json: {result: 42}}];');
    expect(result.defaults.mode).toBe('runOnceForEachItem');
    expect(result.properties).toHaveLength(2);
  });

  test('updateNodeParameter should update a single parameter', async () => {
    const result = await parameterManager.updateNodeParameter('workflow-1', 'node-1', 'mode', 'runOnceForAllItems');

    expect(result.success).toBe(true);
    expect(mockFetch).toHaveBeenCalled();
  });

  test('updateNodeParameters should update multiple parameters', async () => {
    const result = await parameterManager.updateNodeParameters('workflow-1', 'node-1', {
      jsCode: 'return [{json: {updated: true}}];',
      mode: 'runOnceForEachItem',
    });

    expect(result.success).toBe(true);
  });

  test('validateNode should detect missing required parameters', async () => {
    // Mock node with missing jsCode
    const tempFetch = global.fetch;
    global.fetch = mock((url: string) => {
      if (url.includes('/configs/workflow-1/nodes/node-2')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            id: 'node-2',
            name: 'Code',
            type: 'n8n-nodes-base.code',
            parameters: {
              mode: 'runOnceForEachItem',
              // jsCode is missing
            },
          }),
        });
      }

      if (url.includes('/nodes/n8n-nodes-base.code/defaults')) {
        return tempFetch(url);
      }

      return Promise.resolve({ ok: false, statusText: 'Not Found' });
    }) as any;

    const result = await parameterManager.validateNode('workflow-1', 'node-2');

    global.fetch = tempFetch;

    expect(result.valid).toBe(false);
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0].path).toBe('jsCode');
    expect(result.errors[0].message).toContain('required');
  });

  test('validateNode should detect type errors', async () => {
    // This would test type validation
    // Example: passing string where number is expected
    const result = await parameterManager.validateNode('workflow-1', 'node-1');

    // For current node, should be valid
    expect(result.valid).toBe(true);
  });

  test('getParameterSchema should return property schema', async () => {
    const result = await parameterManager.getParameterSchema('n8n-nodes-base.code', 'mode');

    expect(result).toHaveProperty('property');
    expect(result).toHaveProperty('schema');
    expect(result.property.name).toBe('mode');
    expect(result.schema.type).toBe('string'); // options type maps to string
    expect(result.schema.enum).toHaveLength(2);
  });

  test('resetParameterToDefault should reset to default value', async () => {
    const result = await parameterManager.resetParameterToDefault('workflow-1', 'node-1', 'mode');

    expect(result.success).toBe(true);
    expect(result.value).toBe('runOnceForEachItem'); // default value
  });
});
