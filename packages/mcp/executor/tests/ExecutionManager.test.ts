import { describe, test, expect, beforeAll, afterAll, mock } from 'bun:test';
import { ExecutionManager } from '../src/ExecutionManager';

describe('ExecutionManager', () => {
  let executionManager: ExecutionManager;
  let mockFetch: any;
  const originalFetch = global.fetch;

  beforeAll(() => {
    executionManager = new ExecutionManager({
      coreApiUrl: 'http://localhost:7576',
      configApiUrl: 'http://localhost:7575',
    });

    // Mock fetch
    mockFetch = mock((url: string, options?: any) => {
      const method = options?.method || 'GET';

      // Get workflow
      if (method === 'GET' && url.includes('/configs/workflow-1')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            id: 'workflow-1',
            name: 'Test Workflow',
            nodes: [
              { id: 'node-1', name: 'Start', type: 'n8n-nodes-base.webhook' },
              { id: 'node-2', name: 'Code', type: 'n8n-nodes-base.code' },
            ],
            connections: {
              Start: {
                main: [[{ node: 'Code', type: 'main', index: 0 }]],
              },
            },
          }),
        });
      }

      // Execute workflow
      if (method === 'POST' && url.includes('/execute')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            executionId: 'exec-123',
            status: 'running',
          }),
        });
      }

      // Execute node
      if (method === 'POST' && url.includes('/execute-node')) {
        const body = JSON.parse(options.body);
        return Promise.resolve({
          ok: true,
          json: async () => ({
            output: [[{ json: { result: 'success' } }]],
            error: undefined,
          }),
        });
      }

      // Get execution status
      if (method === 'GET' && url.includes('/executions/exec-123/status')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            executionId: 'exec-123',
            workflowId: 'workflow-1',
            status: 'completed',
            startedAt: '2025-01-01T00:00:00Z',
            finishedAt: '2025-01-01T00:00:10Z',
            progress: 100,
          }),
        });
      }

      // Get execution result
      if (method === 'GET' && url.includes('/executions/exec-123/result')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            result: [[{ json: { final: 'result' } }]],
            nodeStates: [
              {
                node_id: 'node-1',
                node_name: 'Start',
                status: 'completed',
                output_data: JSON.stringify([[{ json: { data: 'test' } }]]),
              },
            ],
          }),
        });
      }

      // List executions
      if (method === 'GET' && url.includes('/executions?')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            executions: [
              {
                executionId: 'exec-123',
                workflowId: 'workflow-1',
                status: 'completed',
                startedAt: '2025-01-01T00:00:00Z',
              },
            ],
          }),
        });
      }

      // List available nodes
      if (method === 'GET' && url.includes('/nodes') && !url.includes('n8n-nodes-base')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            nodes: [
              {
                type: 'n8n-nodes-base.code',
                displayName: 'Code',
                name: 'code',
                group: ['transform'],
                version: 1,
                description: 'Execute JavaScript code',
              },
              {
                type: 'n8n-nodes-base.httpRequest',
                displayName: 'HTTP Request',
                name: 'httpRequest',
                group: ['input'],
                version: 3,
                description: 'Make HTTP requests',
              },
            ],
          }),
        });
      }

      // Get node definition
      if (method === 'GET' && url.includes('/nodes/n8n-nodes-base.code')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            type: 'n8n-nodes-base.code',
            displayName: 'Code',
            name: 'code',
            group: ['transform'],
            version: 1,
            description: 'Execute JavaScript code',
            defaults: {
              jsCode: '',
              mode: 'runOnceForEachItem',
            },
          }),
        });
      }

      // Stop/Resume execution
      if (method === 'POST' && (url.includes('/stop') || url.includes('/resume'))) {
        return Promise.resolve({
          ok: true,
          json: async () => ({ success: true }),
        });
      }

      // Get logs
      if (method === 'GET' && url.includes('/logs')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            logs: ['[INFO] Execution started', '[INFO] Node Start executed', '[INFO] Execution completed'],
          }),
        });
      }

      // Get node output
      if (method === 'GET' && url.includes('/nodes/node-1/output')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            output: [[{ json: { data: 'test' } }]],
            error: undefined,
          }),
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

  test('executeWorkflow should start workflow execution', async () => {
    const result = await executionManager.executeWorkflow('workflow-1');

    expect(result).toHaveProperty('executionId');
    expect(result).toHaveProperty('status');
    expect(result.executionId).toBe('exec-123');
    expect(result.status).toBe('running');
  });

  test('executeWorkflow with options should pass parameters', async () => {
    const result = await executionManager.executeWorkflow('workflow-1', {
      startNodeId: 'node-1',
      inputData: { test: 'data' },
    });

    expect(result.executionId).toBe('exec-123');
    expect(mockFetch).toHaveBeenCalled();
  });

  test('executeNode should execute a single node', async () => {
    const result = await executionManager.executeNode('workflow-1', 'node-1', [{ json: { input: 'test' } }]);

    expect(result).toHaveProperty('output');
    // Mock returns output in json response
    expect(mockFetch).toHaveBeenCalled();
  });

  test('stopExecution should stop running execution', async () => {
    const result = await executionManager.stopExecution('exec-123');

    expect(result.success).toBe(true);
  });

  test('resumeExecution should resume paused execution', async () => {
    const result = await executionManager.resumeExecution('exec-123', { data: 'resume' });

    expect(result.success).toBe(true);
  });

  test('getExecutionStatus should return execution state', async () => {
    const result = await executionManager.getExecutionStatus('exec-123');

    expect(result.executionId).toBe('exec-123');
    expect(result.workflowId).toBe('workflow-1');
    expect(result.status).toBe('completed');
    expect(result.progress).toBe(100);
  });

  test('getExecutionResult should return execution result', async () => {
    const result = await executionManager.getExecutionResult('exec-123');

    expect(result.executionId).toBe('exec-123');
    expect(result).toHaveProperty('result');
    expect(result).toHaveProperty('nodeStates');
    expect(result.nodeStates).toHaveLength(1);
  });

  test('getNodeOutput should return node output from execution', async () => {
    const result = await executionManager.getNodeOutput('exec-123', 'node-1');

    expect(result).toHaveProperty('output');
    // Mock returns output in json response
    expect(mockFetch).toHaveBeenCalled();
  });

  test('listExecutions should return execution list', async () => {
    const result = await executionManager.listExecutions('workflow-1', 'completed', 10);

    expect(Array.isArray(result)).toBe(true);
    expect(result).toHaveLength(1);
    expect(result[0].executionId).toBe('exec-123');
  });

  test('getExecutionLogs should return logs', async () => {
    const result = await executionManager.getExecutionLogs('exec-123');

    expect(result).toHaveProperty('logs');
    expect(Array.isArray(result.logs)).toBe(true);
    expect(result.logs.length).toBeGreaterThan(0);
  });

  test('testNodeWithInput should test node and return duration', async () => {
    const result = await executionManager.testNodeWithInput('workflow-1', 'node-1', [{ json: { test: 'input' } }]);

    expect(result).toHaveProperty('output');
    expect(result).toHaveProperty('duration');
    expect(typeof result.duration).toBe('number');
  });

  test('dryRunWorkflow should validate workflow without executing', async () => {
    const result = await executionManager.dryRunWorkflow('workflow-1', {
      checkConnections: true,
      validateNodes: true,
    });

    expect(result).toHaveProperty('plan');
    expect(result).toHaveProperty('validation');
    expect(Array.isArray(result.plan)).toBe(true);
    expect(result.validation.valid).toBe(true);
  });

  test('dryRunWorkflow should detect invalid connections', async () => {
    // Mock workflow with invalid connection
    const tempFetch = global.fetch;
    global.fetch = mock((url: string) => {
      if (url.includes('/configs/workflow-bad')) {
        return Promise.resolve({
          ok: true,
          json: async () => ({
            id: 'workflow-bad',
            nodes: [{ id: 'node-1', name: 'Start', type: 'n8n-nodes-base.webhook' }],
            connections: {
              Start: {
                main: [[{ node: 'NonExistent', type: 'main', index: 0 }]],
              },
            },
          }),
        });
      }
      return tempFetch(url);
    }) as any;

    const result = await executionManager.dryRunWorkflow('workflow-bad');

    global.fetch = tempFetch;

    expect(result.validation.valid).toBe(false);
    expect(result.validation.errors.length).toBeGreaterThan(0);
  });

  test('listAvailableNodes should return node types', async () => {
    const result = await executionManager.listAvailableNodes();

    expect(Array.isArray(result)).toBe(true);
    expect(result.length).toBeGreaterThan(0);
    expect(result[0]).toHaveProperty('type');
    expect(result[0]).toHaveProperty('displayName');
  });

  test('getNodeDefinition should return node details', async () => {
    const result = await executionManager.getNodeDefinition('n8n-nodes-base.code');

    expect(result.type).toBe('n8n-nodes-base.code');
    expect(result.displayName).toBe('Code');
    expect(result).toHaveProperty('defaults');
  });

  test('searchNodes should filter nodes by query', async () => {
    const result = await executionManager.searchNodes('http');

    expect(Array.isArray(result)).toBe(true);
    const hasHttpNode = result.some((node) => node.type.includes('httpRequest'));
    expect(hasHttpNode).toBe(true);
  });

  test('searchNodes should search in description and groups', async () => {
    const result = await executionManager.searchNodes('transform');

    expect(Array.isArray(result)).toBe(true);
    const hasTransformNode = result.some((node) => node.group?.includes('transform'));
    expect(hasTransformNode).toBe(true);
  });
});
