import { test, expect, describe } from 'bun:test';
import {
  hasExpression,
  extractExpression,
  evaluateExpression,
  createExpressionContext,
  resolveValue,
} from '../src/engine/expression-evaluator.ts';
import type { INodeExecutionData } from '../src/types/index.ts';

describe('Expression Evaluator', () => {
  describe('hasExpression', () => {
    test('detects valid expressions', () => {
      expect(hasExpression('={{$json.name}}')).toBe(true);
      expect(hasExpression('  ={{$json.value}}  ')).toBe(true);
      expect(hasExpression('={{Date.now()}}')).toBe(true);
    });

    test('rejects non-expressions', () => {
      expect(hasExpression('regular string')).toBe(false);
      expect(hasExpression('=$json.name')).toBe(false);
      expect(hasExpression(123)).toBe(false);
      expect(hasExpression(null)).toBe(false);
    });
  });

  describe('extractExpression', () => {
    test('extracts expression content', () => {
      expect(extractExpression('={{$json.name}}')).toBe('$json.name');
      expect(extractExpression('  ={{$json.value}}  ')).toBe('$json.value');
      expect(extractExpression('={{Date.now()}}')).toBe('Date.now()');
    });

    test('returns original for non-expressions', () => {
      expect(extractExpression('plain text')).toBe('plain text');
    });
  });

  describe('evaluateExpression', () => {
    test('evaluates simple variable access', () => {
      const context = {
        $json: { name: 'John', age: 30 },
        $input: { all: () => [] },
        $node: {},
        $workflow: {},
      };

      expect(evaluateExpression('$json.name', context)).toBe('John');
      expect(evaluateExpression('$json.age', context)).toBe(30);
    });

    test('evaluates JavaScript expressions', () => {
      const context = {
        $json: { count: 5 },
        $input: { all: () => [] },
        $node: {},
        $workflow: {},
      };

      expect(evaluateExpression('$json.count * 2', context)).toBe(10);
      expect(evaluateExpression('$json.count > 3 ? "high" : "low"', context)).toBe('high');
    });

    test('evaluates template literals', () => {
      const context = {
        $json: { name: 'Alice', role: 'admin' },
        $input: { all: () => [] },
        $node: {},
        $workflow: {},
      };

      expect(evaluateExpression('`User: ${$json.name} (${$json.role})`', context))
        .toBe('User: Alice (admin)');
    });

    test('handles errors gracefully', () => {
      const context = {
        $json: {},
        $input: { all: () => [] },
        $node: {},
        $workflow: {},
      };

      // Should not throw, returns undefined
      expect(evaluateExpression('$json.nonexistent.deep', context)).toBe(undefined);
    });
  });

  describe('createExpressionContext', () => {
    test('creates context with input data', () => {
      const items: INodeExecutionData[] = [
        { json: { id: 1, name: 'Item 1' } },
        { json: { id: 2, name: 'Item 2' } },
      ];

      const context = createExpressionContext(items, 0);

      expect(context.$input.all()).toEqual(items);
      expect(context.$input.first()).toEqual(items[0]);
      expect(context.$input.last()).toEqual(items[1]);
      expect(context.$json).toEqual({ id: 1, name: 'Item 1' });
    });

    test('provides $node proxy for other nodes', () => {
      const items: INodeExecutionData[] = [{ json: { test: 'value' } }];
      const otherNodeData: INodeExecutionData[] = [{ json: { result: 'success' } }];

      const context = createExpressionContext(
        items,
        0,
        undefined,
        (nodeName) => nodeName === 'Other Node' ? otherNodeData : []
      );

      expect(context.$node['Other Node']).toEqual({ json: { result: 'success' } });
    });
  });

  describe('resolveValue', () => {
    const context = {
      $json: { name: 'Bob', count: 10 },
      $input: { all: () => [] },
      $node: {},
      $workflow: {},
    };

    test('resolves expressions in strings', () => {
      expect(resolveValue('={{$json.name}}', context)).toBe('Bob');
      expect(resolveValue('={{$json.count * 2}}', context)).toBe(20);
    });

    test('resolves expressions in objects', () => {
      const obj = {
        name: '={{$json.name}}',
        double: '={{$json.count * 2}}',
        plain: 'no expression',
      };

      const resolved = resolveValue(obj, context);
      expect(resolved).toEqual({
        name: 'Bob',
        double: 20,
        plain: 'no expression',
      });
    });

    test('resolves expressions in arrays', () => {
      const arr = ['={{$json.name}}', '={{$json.count}}', 'plain'];

      const resolved = resolveValue(arr, context);
      expect(resolved).toEqual(['Bob', 10, 'plain']);
    });

    test('resolves nested structures', () => {
      const nested = {
        user: {
          name: '={{$json.name}}',
          items: ['={{$json.count}}', '={{$json.count + 1}}'],
        },
      };

      const resolved = resolveValue(nested, context);
      expect(resolved).toEqual({
        user: {
          name: 'Bob',
          items: [10, 11],
        },
      });
    });

    test('returns non-expressions unchanged', () => {
      expect(resolveValue('plain text', context)).toBe('plain text');
      expect(resolveValue(123, context)).toBe(123);
      expect(resolveValue(true, context)).toBe(true);
    });
  });

  describe('Integration: Complex expressions', () => {
    test('evaluates complex real-world expressions', () => {
      const items: INodeExecutionData[] = [
        { json: { userId: 123, name: 'Alice', status: 'active' } },
      ];

      const otherNodeData: INodeExecutionData[] = [
        { json: { token: 'abc123', endpoint: 'https://api.example.com' } },
      ];

      const context = createExpressionContext(
        items,
        0,
        undefined,
        (nodeName) => nodeName === 'Auth' ? otherNodeData : []
      );

      // URL construction
      const url = resolveValue('={{$node["Auth"].json.endpoint}}/users/{{$json.userId}}', context);
      expect(url).toBe('https://api.example.com/users/123');

      // Bearer token
      const authHeader = resolveValue('={{`Bearer ${$node["Auth"].json.token}`}}', context);
      expect(authHeader).toBe('Bearer abc123');

      // Conditional logic
      const statusLabel = resolveValue('={{$json.status === "active" ? "Active User" : "Inactive"}}', context);
      expect(statusLabel).toBe('Active User');
    });
  });
});
