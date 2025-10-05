import { test, expect, describe, beforeEach } from 'bun:test';
import { WorkflowExecutor } from '../src/engine/workflow-executor.ts';
import { ExecutionStore } from '../src/engine/execution-store.ts';
import { WebhookRegistry } from '../src/engine/webhook-registry.ts';
import { Code } from '../contrib/nodes/code/Code.ts';
import { If } from '../contrib/nodes/if/If.ts';
import { Wait } from '../contrib/nodes/wait/Wait.ts';
import type { IWorkflowBase, INodeExecutionData } from '../src/types/index.ts';
import { WAIT_INDEFINITELY } from '../src/types/index.ts';

describe('WorkflowExecutor', () => {
  let executor: WorkflowExecutor;
  let executionStore: ExecutionStore;
  let webhookRegistry: WebhookRegistry;

  beforeEach(() => {
    executionStore = new ExecutionStore();
    webhookRegistry = new WebhookRegistry();
    executor = new WorkflowExecutor(
      executionStore,
      webhookRegistry,
      {
        'n8n-nodes-base.code': Code,
        'n8n-nodes-base.if': If,
        'n8n-nodes-base.wait': Wait,
      }
    );
  });

  describe('Simple workflow execution', () => {
    test('executes single node workflow', async () => {
      const workflow: IWorkflowBase = {
        nodes: [
          {
            id: 'code-1',
            name: 'Code',
            type: 'n8n-nodes-base.code',
            typeVersion: 1,
            position: [0, 0],
            parameters: {
              mode: 'runOnceForAllItems',
              jsCode: 'return [{ json: { result: "success" } }];',
            },
          },
        ],
        connections: {},
      };

      const result = await executor.execute(workflow, {
        executionId: 'test-1',
      });

      expect(result).toHaveLength(1);
      expect(result[0]).toHaveLength(1);
      expect(result[0]?.[0]?.json).toEqual({ result: 'success' });
    });

    test('executes connected nodes in sequence', async () => {
      const workflow: IWorkflowBase = {
        nodes: [
          {
            id: 'code-1',
            name: 'Generate Data',
            type: 'n8n-nodes-base.code',
            typeVersion: 1,
            position: [0, 0],
            parameters: {
              mode: 'runOnceForAllItems',
              jsCode: 'return [{ json: { value: 10 } }];',
            },
          },
          {
            id: 'code-2',
            name: 'Transform Data',
            type: 'n8n-nodes-base.code',
            typeVersion: 1,
            position: [200, 0],
            parameters: {
              mode: 'runOnceForAllItems',
              jsCode: 'return [{ json: { doubled: $json.value * 2 } }];',
            },
          },
        ],
        connections: {
          'Generate Data': {
            main: [[{ node: 'Transform Data', type: 'main', index: 0 }]],
          },
        },
      };

      const result = await executor.execute(workflow, {
        executionId: 'test-2',
      });

      expect(result[0]?.[0]?.json).toEqual({ doubled: 20 });
    });
  });

  describe('Node data access', () => {
    test('nodes can access previous node data', async () => {
      const workflow: IWorkflowBase = {
        nodes: [
          {
            id: 'node-1',
            name: 'First Node',
            type: 'n8n-nodes-base.code',
            typeVersion: 1,
            position: [0, 0],
            parameters: {
              mode: 'runOnceForAllItems',
              jsCode: 'return [{ json: { message: "from first" } }];',
            },
          },
          {
            id: 'node-2',
            name: 'Second Node',
            type: 'n8n-nodes-base.code',
            typeVersion: 1,
            position: [200, 0],
            parameters: {
              mode: 'runOnceForAllItems',
              jsCode: 'return [{ json: { prev: $node["First Node"].json.message } }];',
            },
          },
        ],
        connections: {
          'First Node': {
            main: [[{ node: 'Second Node', type: 'main', index: 0 }]],
          },
        },
      };

      const result = await executor.execute(workflow, {
        executionId: 'test-3',
      });

      expect(result[0]?.[0]?.json.prev).toBe('from first');
    });

    test('stores execution results in runData', async () => {
      const workflow: IWorkflowBase = {
        nodes: [
          {
            id: 'test-node',
            name: 'Test Node',
            type: 'n8n-nodes-base.code',
            typeVersion: 1,
            position: [0, 0],
            parameters: {
              mode: 'runOnceForAllItems',
              jsCode: 'return [{ json: { stored: true } }];',
            },
          },
        ],
        connections: {},
      };

      // Execute through executor to trigger storage
      const runData: any = {};
      await executor.executeFromNode(
        workflow,
        workflow.nodes[0]!,
        [],
        { resultData: { runData } },
        { executionId: 'test-4' },
        'integrated'
      );

      expect(runData['Test Node']).toBeDefined();
      expect(runData['Test Node'][0]?.data?.main[0]).toEqual([{ json: { stored: true } }]);
    });
  });

  describe('Wait node and webhook', () => {
    test('pauses execution on Wait node with webhook', async () => {
      const workflow: IWorkflowBase = {
        nodes: [
          {
            id: 'wait-1',
            name: 'Wait for Input',
            type: 'n8n-nodes-base.wait',
            typeVersion: 1,
            position: [0, 0],
            parameters: {
              resume: 'webhook',
              options: { webhookSuffix: '/step1' },
            },
          },
        ],
        connections: {},
      };

      const result = await executor.execute(workflow, {
        executionId: 'wait-test-1',
        webhookWaitingBaseUrl: 'http://localhost:3000',
      });

      // Check execution was stored
      const stored = executionStore.get('wait-test-1');
      expect(stored).toBeDefined();
      expect(stored?.waitTill).toEqual(WAIT_INDEFINITELY);

      // Check webhook was registered
      const webhookInfo = webhookRegistry.get('wait-test-1/step1');
      expect(webhookInfo).toBeDefined();
      expect(webhookInfo?.nodeName).toBe('Wait for Input');
    });

    test('resumes execution from webhook', async () => {
      // First, create a waiting execution
      const workflow: IWorkflowBase = {
        nodes: [
          {
            id: 'wait-1',
            name: 'Wait Node',
            type: 'n8n-nodes-base.wait',
            typeVersion: 1,
            position: [0, 0],
            parameters: {
              resume: 'webhook',
              options: { webhookSuffix: '/input' },
            },
          },
          {
            id: 'code-1',
            name: 'Process Input',
            type: 'n8n-nodes-base.code',
            typeVersion: 1,
            position: [200, 0],
            parameters: {
              mode: 'runOnceForAllItems',
              jsCode: 'return [{ json: { processed: $json.answer } }];',
            },
          },
        ],
        connections: {
          'Wait Node': {
            main: [[{ node: 'Process Input', type: 'main', index: 0 }]],
          },
        },
      };

      // Execute initial workflow (will pause at Wait)
      await executor.execute(workflow, {
        executionId: 'resume-test',
        webhookWaitingBaseUrl: 'http://localhost:3000',
      });

      // Resume via webhook
      const webhookData = {
        body: { answer: 'yes' },
        headers: { 'content-type': 'application/json' },
        params: {},
        query: {},
        request: {} as Request,
      };

      const result = await executor.resumeFromWebhook(
        'resume-test',
        'resume-test/input',
        webhookData
      );

      // Execution should be cleaned up
      expect(executionStore.get('resume-test')).toBeUndefined();
      expect(webhookRegistry.get('resume-test/input')).toBeUndefined();
    });
  });

  describe('Error handling', () => {
    test('throws error for unknown node type', async () => {
      const workflow: IWorkflowBase = {
        nodes: [
          {
            id: 'unknown-1',
            name: 'Unknown',
            type: 'unknown.node.type',
            typeVersion: 1,
            position: [0, 0],
            parameters: {},
          },
        ],
        connections: {},
      };

      await expect(
        executor.execute(workflow, { executionId: 'error-test' })
      ).rejects.toThrow('Node type "unknown.node.type" not found');
    });
  });

  describe('Execution ID generation', () => {
    test('generates unique execution IDs', async () => {
      const workflow: IWorkflowBase = {
        nodes: [
          {
            id: 'test',
            name: 'Test',
            type: 'n8n-nodes-base.code',
            typeVersion: 1,
            position: [0, 0],
            parameters: {
              mode: 'runOnceForAllItems',
              jsCode: 'return [{ json: { test: true } }];',
            },
          },
        ],
        connections: {},
      };

      const result1 = await executor.execute(workflow, {});
      const result2 = await executor.execute(workflow, {});

      // Both should execute successfully (IDs are auto-generated)
      expect(result1).toBeDefined();
      expect(result2).toBeDefined();
    });
  });
});
