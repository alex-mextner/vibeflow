import { test, expect, describe } from 'bun:test';
import { ExecutionContext } from '../src/engine/execution-context.ts';
import type {
  INode,
  INodeExecutionData,
  IRunExecutionData,
  IWorkflowExecuteAdditionalData,
} from '../src/types/index.ts';

describe('ExecutionContext', () => {
  const createMockNode = (parameters: any = {}): INode => ({
    id: 'test-node',
    name: 'Test Node',
    type: 'test.node',
    typeVersion: 1,
    position: [0, 0],
    parameters,
  });

  const createMockRunData = (withOtherNodes = false): IRunExecutionData => ({
    resultData: withOtherNodes ? {
      runData: {
        'Other Node': [{
          startTime: Date.now(),
          executionTime: 100,
          executionStatus: 'success' as const,
          data: {
            main: [[{ json: { result: 'from other node' } }]],
          },
        }],
      },
    } : {},
  });

  const createMockAdditionalData = (): IWorkflowExecuteAdditionalData => ({
    executionId: 'test-exec-123',
    webhookWaitingBaseUrl: 'http://localhost:3000',
  });

  describe('getNodeParameter', () => {
    test('returns parameter value', () => {
      const node = createMockNode({ testParam: 'value123' });
      const context = new ExecutionContext(
        node,
        [],
        createMockRunData(),
        createMockAdditionalData(),
        'integrated'
      );

      expect(context.getNodeParameter('testParam', 0)).toBe('value123');
    });

    test('returns fallback when parameter missing', () => {
      const node = createMockNode({});
      const context = new ExecutionContext(
        node,
        [],
        createMockRunData(),
        createMockAdditionalData(),
        'integrated'
      );

      expect(context.getNodeParameter('missing', 0, 'fallback')).toBe('fallback');
    });

    test('evaluates expressions in parameters', () => {
      const node = createMockNode({
        url: '={{$json.apiUrl}}/users',
      });
      const items: INodeExecutionData[] = [
        { json: { apiUrl: 'https://api.example.com' } },
      ];

      const context = new ExecutionContext(
        node,
        items,
        createMockRunData(),
        createMockAdditionalData(),
        'integrated'
      );

      const url = context.getNodeParameter('url', 0);
      expect(url).toBe('https://api.example.com/users');
    });

    test('evaluates expressions with access to other nodes', () => {
      const node = createMockNode({
        token: '={{$node["Other Node"].json.result}}',
      });
      const items: INodeExecutionData[] = [{ json: {} }];

      const context = new ExecutionContext(
        node,
        items,
        createMockRunData(true),
        createMockAdditionalData(),
        'integrated'
      );

      const token = context.getNodeParameter('token', 0);
      expect(token).toBe('from other node');
    });
  });

  describe('getNodeOutputData', () => {
    test('retrieves data from other nodes', () => {
      const context = new ExecutionContext(
        createMockNode(),
        [],
        createMockRunData(true),
        createMockAdditionalData(),
        'integrated'
      );

      const data = context.getNodeOutputData('Other Node');
      expect(data).toEqual([{ json: { result: 'from other node' } }]);
    });

    test('returns empty array for non-existent node', () => {
      const context = new ExecutionContext(
        createMockNode(),
        [],
        createMockRunData(),
        createMockAdditionalData(),
        'integrated'
      );

      const data = context.getNodeOutputData('Nonexistent');
      expect(data).toEqual([]);
    });
  });

  describe('putExecutionToWait', () => {
    test('sets waitTill in runExecutionData', async () => {
      const runData = createMockRunData();
      const context = new ExecutionContext(
        createMockNode(),
        [],
        runData,
        createMockAdditionalData(),
        'integrated'
      );

      const waitDate = new Date('2025-12-31');
      await context.putExecutionToWait(waitDate);

      expect(runData.waitTill).toEqual(waitDate);
    });
  });

  describe('getInputData', () => {
    test('returns input data items', () => {
      const items: INodeExecutionData[] = [
        { json: { id: 1 } },
        { json: { id: 2 } },
      ];

      const context = new ExecutionContext(
        createMockNode(),
        items,
        createMockRunData(),
        createMockAdditionalData(),
        'integrated'
      );

      expect(context.getInputData()).toEqual(items);
    });
  });

  describe('Webhook context', () => {
    test('provides webhook data access', () => {
      const webhookData = {
        body: { test: 'data' },
        headers: { 'content-type': 'application/json' },
        params: { id: '123' },
        query: { filter: 'active' },
        request: {} as Request,
      };

      const context = new ExecutionContext(
        createMockNode(),
        [],
        createMockRunData(),
        createMockAdditionalData(),
        'webhook',
        webhookData
      );

      expect(context.getBodyData()).toEqual({ test: 'data' });
      expect(context.getHeaderData()).toEqual({ 'content-type': 'application/json' });
      expect(context.getParamsData()).toEqual({ id: '123' });
      expect(context.getQueryData()).toEqual({ filter: 'active' });
    });

    test('generates webhook URL correctly', () => {
      const node = createMockNode({
        options: { webhookSuffix: '/step1' },
      });

      const context = new ExecutionContext(
        node,
        [],
        createMockRunData(),
        createMockAdditionalData(),
        'webhook'
      );

      const url = context.getNodeWebhookUrl('default');
      expect(url).toBe('http://localhost:3000/webhook/test-exec-123/step1');
    });
  });
});
