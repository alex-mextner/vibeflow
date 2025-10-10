import { test, expect, describe, mock } from 'bun:test';
import { Code } from '../contrib/nodes/code/Code.ts';
import { If } from '../contrib/nodes/if/If.ts';
import { SplitOut } from '../contrib/nodes/splitOut/SplitOut.ts';
import { ExecutionContext } from '../src/engine/execution-context.ts';
import type { INode, INodeExecutionData } from '../src/types/index.ts';

describe('Code Node', () => {
  const createCodeContext = (code: string, items: INodeExecutionData[], mode = 'runOnceForAllItems') => {
    const node: INode = {
      id: 'code-1',
      name: 'Code',
      type: 'n8n-nodes-base.code',
      typeVersion: 1,
      position: [0, 0],
      parameters: { mode, jsCode: code },
    };

    return new ExecutionContext(node, items, {}, {}, 'integrated');
  };

  test('executes code with $input access', async () => {
    const items: INodeExecutionData[] = [
      { json: { value: 10 } },
      { json: { value: 20 } },
    ];

    const code = `
      const total = $input.all().reduce((sum, item) => sum + item.json.value, 0);
      return [{ json: { total } }];
    `;

    const context = createCodeContext(code, items);
    const codeNode = new Code();
    const result = await codeNode.execute(context);

    expect(result[0]).toEqual([{ json: { total: 30 } }]);
  });

  test('executes code runOnceForEachItem', async () => {
    const items: INodeExecutionData[] = [
      { json: { value: 5 } },
      { json: { value: 10 } },
    ];

    const code = `return { json: { doubled: $json.value * 2 } };`;

    const context = createCodeContext(code, items, 'runOnceForEachItem');
    const codeNode = new Code();
    const result = await codeNode.execute(context);

    expect(result[0]).toHaveLength(2);
    expect(result[0]?.[0]).toEqual({ json: { doubled: 10 } });
    expect(result[0]?.[1]).toEqual({ json: { doubled: 20 } });
  });

  test('provides $node access to other nodes data', async () => {
    const items: INodeExecutionData[] = [{ json: { id: 1 } }];

    const code = `
      const otherData = $node["Other Node"];
      return [{ json: { fromOther: otherData?.json?.result || 'not found' } }];
    `;

    const runData = {
      resultData: {
        runData: {
          'Other Node': [{
            startTime: Date.now(),
            executionTime: 100,
            executionStatus: 'success' as const,
            data: {
              main: [[{ json: { result: 'success!' } }]],
            },
          }],
        },
      },
    };

    const node: INode = {
      id: 'code-1',
      name: 'Code',
      type: 'n8n-nodes-base.code',
      typeVersion: 1,
      position: [0, 0],
      parameters: { mode: 'runOnceForAllItems', jsCode: code },
    };

    const context = new ExecutionContext(node, items, runData, {}, 'integrated');
    const codeNode = new Code();
    const result = await codeNode.execute(context);

    expect(result[0]?.[0]?.json.fromOther).toBe('success!');
  });

  test('handles errors gracefully', async () => {
    const items: INodeExecutionData[] = [{ json: {} }];
    const code = `throw new Error('Test error');`;

    const context = createCodeContext(code, items);
    const codeNode = new Code();

    await expect(codeNode.execute(context)).rejects.toThrow();
  });

  test('supports custom utility functions $max, $min, $if, $ifEmpty', async () => {
    const items: INodeExecutionData[] = [
      { json: { score1: 85, score2: 92, name: '', age: 25 } },
    ];

    const code = `
      return [{
        json: {
          maxScore: $max($json.score1, $json.score2),
          minScore: $min($json.score1, $json.score2),
          ageGroup: $if($json.age >= 18, 'Adult', 'Minor'),
          displayName: $ifEmpty($json.name, 'Anonymous')
        }
      }];
    `;

    const context = createCodeContext(code, items);
    const codeNode = new Code();
    const result = await codeNode.execute(context);

    expect(result[0]).toEqual([{
      json: {
        maxScore: 92,
        minScore: 85,
        ageGroup: 'Adult',
        displayName: 'Anonymous'
      }
    }]);
  });
});

describe('IF Node', () => {
  const createIfContext = (items: INodeExecutionData[], conditions: any = {}) => {
    const node: INode = {
      id: 'if-1',
      name: 'IF',
      type: 'n8n-nodes-base.if',
      typeVersion: 1,
      position: [0, 0],
      parameters: { conditions },
    };

    return new ExecutionContext(node, items, {}, {}, 'integrated');
  };

  test('routes items to true/false outputs', async () => {
    const items: INodeExecutionData[] = [
      { json: { status: 'active' } },
      { json: { status: 'inactive' } },
      { json: { status: 'active' } },
    ];

    const context = createIfContext(items, true); // TODO: proper condition evaluation
    const ifNode = new If();
    const [trueItems, falseItems] = await ifNode.execute(context);

    expect(trueItems).toHaveLength(3); // For now all go to true (basic impl)
    expect(falseItems).toHaveLength(0);
  });

  test('preserves pairedItem information', async () => {
    const items: INodeExecutionData[] = [
      { json: { id: 1 } },
      { json: { id: 2 } },
    ];

    const context = createIfContext(items, false);
    const ifNode = new If();
    const [trueItems, falseItems] = await ifNode.execute(context);

    const allItems = [...trueItems, ...falseItems];
    allItems.forEach((item, idx) => {
      expect(item.pairedItem).toBeDefined();
    });
  });
});

describe('SplitOut Node', () => {
  const createSplitContext = (items: INodeExecutionData[], fieldName: string) => {
    const node: INode = {
      id: 'split-1',
      name: 'Split Out',
      type: 'n8n-nodes-base.splitOut',
      typeVersion: 1,
      position: [0, 0],
      parameters: { fieldToSplitOut: fieldName },
    };

    return new ExecutionContext(node, items, {}, {}, 'integrated');
  };

  test('splits array field into separate items', async () => {
    const items: INodeExecutionData[] = [
      { json: { users: [{ name: 'Alice' }, { name: 'Bob' }, { name: 'Charlie' }] } },
    ];

    const context = createSplitContext(items, 'users');
    const splitNode = new SplitOut();
    const result = await splitNode.execute(context);

    expect(result[0]).toHaveLength(3);
    expect(result[0]?.[0]).toEqual({ json: { name: 'Alice' }, pairedItem: { item: 0 } });
    expect(result[0]?.[1]).toEqual({ json: { name: 'Bob' }, pairedItem: { item: 0 } });
    expect(result[0]?.[2]).toEqual({ json: { name: 'Charlie' }, pairedItem: { item: 0 } });
  });

  test('handles primitive arrays', async () => {
    const items: INodeExecutionData[] = [
      { json: { tags: ['javascript', 'typescript', 'bun'] } },
    ];

    const context = createSplitContext(items, 'tags');
    const splitNode = new SplitOut();
    const result = await splitNode.execute(context);

    expect(result[0]).toHaveLength(3);
    expect(result[0]?.[0]?.json).toEqual({ tags: 'javascript' });
    expect(result[0]?.[1]?.json).toEqual({ tags: 'typescript' });
    expect(result[0]?.[2]?.json).toEqual({ tags: 'bun' });
  });

  test('passes through non-array fields', async () => {
    const items: INodeExecutionData[] = [
      { json: { notAnArray: 'just a string' } },
    ];

    const context = createSplitContext(items, 'notAnArray');
    const splitNode = new SplitOut();
    const result = await splitNode.execute(context);

    expect(result[0]).toHaveLength(1);
    expect(result[0]?.[0]?.json).toEqual({ notAnArray: 'just a string' });
  });

  test('preserves pairedItem for tracking', async () => {
    const items: INodeExecutionData[] = [
      { json: { items: [1, 2] } },
      { json: { items: [3, 4] } },
    ];

    const context = createSplitContext(items, 'items');
    const splitNode = new SplitOut();
    const result = await splitNode.execute(context);

    expect(result[0]).toHaveLength(4);
    expect(result[0]?.[0]?.pairedItem).toEqual({ item: 0 });
    expect(result[0]?.[1]?.pairedItem).toEqual({ item: 0 });
    expect(result[0]?.[2]?.pairedItem).toEqual({ item: 1 });
    expect(result[0]?.[3]?.pairedItem).toEqual({ item: 1 });
  });
});
