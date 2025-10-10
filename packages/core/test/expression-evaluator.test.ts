import { test, expect, describe } from 'bun:test';
import {
  hasExpression,
  evaluateExpression,
  createExpressionContext,
  resolveValue,
} from '../src/engine/expression-evaluator.ts';
import type { INodeExecutionData } from '../src/types/index.ts';

describe('Expression Evaluator', () => {
  describe('hasExpression', () => {
    test('detects =template format', () => {
      expect(hasExpression('={{$json.name}}')).toBe(true);
      expect(hasExpression('=http://example.com')).toBe(true);
      expect(hasExpression('=string{{var}}')).toBe(true);
    });


    test('rejects non-expressions', () => {
      expect(hasExpression('regular string')).toBe(false);
      expect(hasExpression('string without braces')).toBe(false);
      expect(hasExpression('  =value  ')).toBe(false); // spaces before = means not an expression
      expect(hasExpression('string{{var}}')).toBe(false); // {{}} without = is not an expression
      expect(hasExpression('{{var}}')).toBe(false); // {{}} without = is not an expression
      expect(hasExpression(123)).toBe(false);
      expect(hasExpression(null)).toBe(false);
      expect(hasExpression(undefined)).toBe(false);
    });
  });

  describe('evaluateExpression', () => {
    test('evaluates simple variable access', () => {
      const context = {
        $json: { name: 'John', age: 30 },
        $input: { all: () => [], first: () => undefined, last: () => undefined, item: undefined },
        $node: {},
        $workflow: {},
      };

      expect(evaluateExpression('$json.name', context)).toBe('John');
      expect(evaluateExpression('$json.age', context)).toBe(30);
    });

    test('evaluates JavaScript expressions', () => {
      const context = {
        $json: { count: 5 },
        $input: { all: () => [], first: () => undefined, last: () => undefined, item: undefined },
        $node: {},
        $workflow: {},
      };

      expect(evaluateExpression('$json.count * 2', context)).toBe(10);
      expect(evaluateExpression('$json.count > 3 ? "high" : "low"', context)).toBe('high');
    });

    test('evaluates template literals', () => {
      const context = {
        $json: { name: 'Alice', role: 'admin' },
        $input: { all: () => [], first: () => undefined, last: () => undefined, item: undefined },
        $node: {},
        $workflow: {},
      };

      expect(evaluateExpression('`User: ${$json.name} (${$json.role})`', context))
        .toBe('User: Alice (admin)');
    });

    test('handles errors gracefully', () => {
      const context = {
        $json: {},
        $input: { all: () => [], first: () => undefined, last: () => undefined, item: undefined },
        $node: {},
        $workflow: {},
      };

      // Should not throw, returns undefined
      expect(evaluateExpression('$json.nonexistent.deep', context)).toBe(undefined);
    });
  });

  describe('resolveValue - =template format', () => {
    const context = {
      $json: { name: 'Bob', count: 10, id: 123 },
      $input: { all: () => [], first: () => undefined, last: () => undefined, item: undefined },
      $node: {},
      $workflow: {},
    };

    test('={{var}} - pure expression', () => {
      expect(resolveValue('={{$json.name}}', context)).toBe('Bob');
      expect(resolveValue('={{$json.count * 2}}', context)).toBe(20);
      expect(resolveValue('={{ $json.id }}', context)).toBe(123);
    });

    test('=string{{var}} - template with one variable', () => {
      expect(resolveValue('=http://api.com/{{$json.id}}', context))
        .toBe('http://api.com/123');
      expect(resolveValue('=User: {{$json.name}}', context))
        .toBe('User: Bob');
    });

    test('=string{{var1}}string{{var2}} - template with multiple variables', () => {
      expect(resolveValue('=Name: {{$json.name}}, Count: {{$json.count}}', context))
        .toBe('Name: Bob, Count: 10');
      expect(resolveValue('=http://api.com/{{$json.id}}/items/{{$json.count}}', context))
        .toBe('http://api.com/123/items/10');
    });

    test('=string{{var1}}{{var2}} - consecutive variables', () => {
      expect(resolveValue('={{$json.name}}{{$json.count}}', context))
        .toBe('Bob10');
      expect(resolveValue('=User{{$json.id}}Count{{$json.count}}', context))
        .toBe('User123Count10');
    });

    test('=plain string - no variables', () => {
      expect(resolveValue('=http://example.com', context))
        .toBe('http://example.com');
      expect(resolveValue('=just a string', context))
        .toBe('just a string');
    });
  });

  describe('resolveValue - {{var}} format without =', () => {
    const context = {
      $json: { name: 'Alice', age: 25 },
      $input: { all: () => [], first: () => undefined, last: () => undefined, item: undefined },
      $node: {},
      $workflow: {},
    };

    test('string{{var}} - should stay as is (no = prefix)', () => {
      // Without = prefix, {{}} should NOT be evaluated
      expect(resolveValue('string{{var}}', context))
        .toBe('string{{var}}');
      expect(resolveValue('Hello {{$json.name}}', context))
        .toBe('Hello {{$json.name}}');
    });

    test('plain string without expressions', () => {
      expect(resolveValue('plain text', context)).toBe('plain text');
      expect(resolveValue('no braces here', context)).toBe('no braces here');
    });
  });

  describe('resolveValue - objects and arrays', () => {
    const context = {
      $json: { name: 'Charlie', score: 95 },
      $input: { all: () => [], first: () => undefined, last: () => undefined, item: undefined },
      $node: {},
      $workflow: {},
    };

    test('resolves expressions in objects', () => {
      const obj = {
        user: '={{$json.name}}',
        url: '=http://api.com/{{$json.score}}',
        plain: 'no expression',
      };

      const resolved = resolveValue(obj, context);
      expect(resolved).toEqual({
        user: 'Charlie',
        url: 'http://api.com/95',
        plain: 'no expression',
      });
    });

    test('resolves expressions in arrays', () => {
      const arr = [
        '={{$json.name}}',
        '=Score: {{$json.score}}',
        'plain',
      ];

      const resolved = resolveValue(arr, context);
      expect(resolved).toEqual(['Charlie', 'Score: 95', 'plain']);
    });

    test('resolves nested structures', () => {
      const nested = {
        user: {
          name: '={{$json.name}}',
          urls: [
            '=http://api.com/{{$json.score}}',
            '=http://api.com/{{$json.score}}/details',
          ],
        },
      };

      const resolved = resolveValue(nested, context);
      expect(resolved).toEqual({
        user: {
          name: 'Charlie',
          urls: [
            'http://api.com/95',
            'http://api.com/95/details',
          ],
        },
      });
    });
  });

  describe('Integration: Real-world n8n patterns', () => {
    test('URL construction with query parameters', () => {
      const items: INodeExecutionData[] = [
        { json: { userId: 123, task: 'review' } },
      ];

      const context = createExpressionContext(items, 0);

      const url = resolveValue(
        '=http://api.com/users/{{$json.userId}}?task={{$json.task}}',
        context
      );
      expect(url).toBe('http://api.com/users/123?task=review');
    });

    test('Complex template with $node access', () => {
      const items: INodeExecutionData[] = [
        { json: { text: 'Hello' } },
      ];

      const webhookData: INodeExecutionData[] = [
        { json: { body: { chat_id: 5153477378, user_id: 5153477378 } } },
      ];

      const context = createExpressionContext(
        items,
        0,
        undefined,
        (nodeName) => nodeName === 'Webhook Start' ? webhookData : []
      );

      const chatId = resolveValue('={{$node["Webhook Start"].json.body.chat_id}}', context);
      expect(chatId).toBe(5153477378);

      const url = resolveValue(
        '=http://api.telegram.org/bot{{$node["Webhook Start"].json.body.user_id}}/sendMessage',
        context
      );
      expect(url).toBe('http://api.telegram.org/bot5153477378/sendMessage');
    });

    test('Conditional expressions in templates', () => {
      const items: INodeExecutionData[] = [
        { json: { status: 'active', count: 10 } },
      ];

      const context = createExpressionContext(items, 0);

      const message = resolveValue(
        '={{$json.status === "active" ? "Active: " + $json.count : "Inactive"}}',
        context
      );
      expect(message).toBe('Active: 10');
    });

    test('Multiple variables in URL with special characters', () => {
      const items: INodeExecutionData[] = [
        { json: { query: 'test user', date: '2025-10-05' } },
      ];

      const context = createExpressionContext(items, 0);

      const url = resolveValue(
        '=http://api.com/search?q={{$json.query}}&date={{$json.date}}',
        context
      );
      expect(url).toBe('http://api.com/search?q=test user&date=2025-10-05');
    });
  });

  describe('Edge cases', () => {
    const context = {
      $json: { value: 'test', empty: '', nullValue: null, undefinedValue: undefined },
      $input: { all: () => [], first: () => undefined, last: () => undefined, item: undefined },
      $node: {},
      $workflow: {},
    };

    test('handles empty values', () => {
      expect(resolveValue('={{$json.empty}}', context)).toBe('');
      expect(resolveValue('=prefix{{$json.empty}}suffix', context)).toBe('prefixsuffix');
    });

    test('handles null and undefined', () => {
      expect(resolveValue('={{$json.nullValue}}', context)).toBe(null);
      expect(resolveValue('={{$json.undefinedValue}}', context)).toBe(undefined);
    });

    test('preserves non-string types', () => {
      expect(resolveValue(123, context)).toBe(123);
      expect(resolveValue(true, context)).toBe(true);
      expect(resolveValue(null, context)).toBe(null);
    });

    test('handles escaped braces (if any)', () => {
      // Template with actual text that looks like expressions
      // but without = prefix, should stay unchanged
      expect(resolveValue('Use {{variable}} in templates', context))
        .toBe('Use {{variable}} in templates');
    });
  });

  describe('Custom utility functions', () => {
    test('$max - returns maximum value', () => {
      const items: INodeExecutionData[] = [
        { json: { score1: 85, score2: 92, score3: 78 } },
      ];
      const context = createExpressionContext(items, 0);

      expect(resolveValue('={{$max(1, 2, 3)}}', context)).toBe(3);
      expect(resolveValue('={{$max($json.score1, $json.score2, $json.score3)}}', context)).toBe(92);
      expect(resolveValue('={{$max(-5, -10, -1)}}', context)).toBe(-1);
    });

    test('$min - returns minimum value', () => {
      const items: INodeExecutionData[] = [
        { json: { price1: 100, price2: 75, price3: 120 } },
      ];
      const context = createExpressionContext(items, 0);

      expect(resolveValue('={{$min(1, 2, 3)}}', context)).toBe(1);
      expect(resolveValue('={{$min($json.price1, $json.price2, $json.price3)}}', context)).toBe(75);
      expect(resolveValue('={{$min(-5, -10, -1)}}', context)).toBe(-10);
    });

    test('$if - conditional function', () => {
      const items: INodeExecutionData[] = [
        { json: { age: 25, premium: true, count: 0 } },
      ];
      const context = createExpressionContext(items, 0);

      expect(resolveValue('={{$if($json.age >= 18, "Adult", "Minor")}}', context)).toBe('Adult');
      expect(resolveValue('={{$if($json.age < 18, "Adult", "Minor")}}', context)).toBe('Minor');
      expect(resolveValue('={{$if($json.premium, "Pro", "Free")}}', context)).toBe('Pro');
      expect(resolveValue('={{$if($json.count > 0, $json.count, "No items")}}', context)).toBe('No items');
    });

    test('$ifEmpty - default value for empty', () => {
      const items: INodeExecutionData[] = [
        { json: { name: 'Alice', description: '', email: null } },
      ];
      const context = createExpressionContext(items, 0);

      expect(resolveValue('={{$ifEmpty($json.name, "Unknown")}}', context)).toBe('Alice');
      expect(resolveValue('={{$ifEmpty($json.description, "No description")}}', context)).toBe('No description');
      expect(resolveValue('={{$ifEmpty($json.email, "no-email@example.com")}}', context)).toBe('no-email@example.com');
      expect(resolveValue('={{$ifEmpty($json.nonexistent, "default")}}', context)).toBe('default');
    });

    test('Custom functions in templates', () => {
      const items: INodeExecutionData[] = [
        { json: { score1: 85, score2: 92, name: '' } },
      ];
      const context = createExpressionContext(items, 0);

      expect(resolveValue('=Best score: {{$max($json.score1, $json.score2)}}', context))
        .toBe('Best score: 92');
      expect(resolveValue('=User: {{$ifEmpty($json.name, "Anonymous")}}', context))
        .toBe('User: Anonymous');
    });

    test('Combining custom functions', () => {
      const items: INodeExecutionData[] = [
        { json: { values: [10, 20, 30], threshold: 25 } },
      ];
      const context = createExpressionContext(items, 0);

      // Use $max with $if
      expect(resolveValue('={{$if($max(10, 20, 30) > $json.threshold, "High", "Low")}}', context))
        .toBe('High');

      // Use $min with $if
      expect(resolveValue('={{$if($min(10, 20, 30) < $json.threshold, "Below", "Above")}}', context))
        .toBe('Below');
    });
  });
});
