import { describe, test, expect } from 'bun:test';
import { ExpressionEvaluator } from '../src/ExpressionEvaluator';

describe('ExpressionEvaluator', () => {
  const evaluator = new ExpressionEvaluator();

  describe('evaluate', () => {
    test('should return plain values as-is', () => {
      const result = evaluator.evaluate('Hello World', {});

      expect(result.result).toBe('Hello World');
      expect(result.error).toBeUndefined();
    });

    test('should evaluate $json expressions', () => {
      const context = {
        json: { name: 'John', age: 30 },
      };

      const result = evaluator.evaluate('{{ $json.name }}', context);

      expect(result.result).toBe('John');
      expect(result.error).toBeUndefined();
    });

    test('should evaluate $node expressions', () => {
      const context = {
        nodes: {
          'HTTP Request': { status: 200, data: 'success' },
        },
      };

      const result = evaluator.evaluate("{{ $node['HTTP Request'].json.status }}", context);

      expect(result.result).toBe(200);
      expect(result.error).toBeUndefined();
    });

    test('should evaluate complex expressions with operations', () => {
      const context = {
        json: { price: 100, quantity: 3 },
      };

      const result = evaluator.evaluate('{{ $json.price * $json.quantity }}', context);

      expect(result.result).toBe(300);
      expect(result.error).toBeUndefined();
    });

    test('should handle nested object access', () => {
      const context = {
        json: {
          user: {
            profile: {
              name: 'Alice',
            },
          },
        },
      };

      const result = evaluator.evaluate('{{ $json.user.profile.name }}', context);

      expect(result.result).toBe('Alice');
      expect(result.error).toBeUndefined();
    });

    test('should return error for invalid expressions', () => {
      const result = evaluator.evaluate('{{ $json.nonexistent.deep.path }}', { json: {} });

      expect(result.result).toBeNull();
      expect(result.error).toContain('Evaluation error');
    });

    test('should handle pinData in context', () => {
      const context = {
        pinData: {
          'Start': { id: 1, name: 'Test' },
        },
      };

      const result = evaluator.evaluate("{{ $node['Start'].json.name }}", context);

      expect(result.result).toBe('Test');
    });
  });

  describe('validateExpression', () => {
    test('should validate correct expressions', () => {
      const result = evaluator.validateExpression('{{ $json.field }}');

      expect(result.valid).toBe(true);
      expect(result.error).toBeUndefined();
    });

    test('should detect unbalanced braces', () => {
      const result = evaluator.validateExpression('{{ $json.field }');

      expect(result.valid).toBe(false);
      expect(result.error).toContain('Unbalanced');
    });

    test('should detect syntax errors', () => {
      const result = evaluator.validateExpression('{{ $json. }}');

      expect(result.valid).toBe(false);
      expect(result.error).toContain('Syntax error');
    });

    test('should validate plain text as valid', () => {
      const result = evaluator.validateExpression('plain text');

      expect(result.valid).toBe(true);
    });
  });

  describe('suggestCompletions', () => {
    test('should suggest $json fields', () => {
      const context = {
        json: { name: 'John', age: 30, email: 'john@example.com' },
      };

      const suggestions = evaluator.suggestCompletions('$json.', context);

      expect(suggestions.length).toBeGreaterThan(0);
      expect(suggestions.some((s) => s.label === '$json.name')).toBe(true);
      expect(suggestions.some((s) => s.label === '$json.age')).toBe(true);
    });

    test('should suggest node names', () => {
      const context = {
        nodes: {
          'HTTP Request': {},
          'Code': {},
        },
      };

      const suggestions = evaluator.suggestCompletions('$node[', context);

      expect(suggestions.length).toBeGreaterThan(0);
      expect(suggestions.some((s) => s.label.includes('HTTP Request'))).toBe(true);
      expect(suggestions.some((s) => s.label.includes('Code'))).toBe(true);
    });

    test('should suggest top-level variables', () => {
      const suggestions = evaluator.suggestCompletions('$', {});

      expect(suggestions.length).toBeGreaterThan(0);
      expect(suggestions.some((s) => s.label === '$json')).toBe(true);
      expect(suggestions.some((s) => s.label === '$node')).toBe(true);
    });
  });

  describe('edge cases', () => {
    test('should handle null context', () => {
      const result = evaluator.evaluate('{{ $json.field }}', {});

      expect(result.result).toBeUndefined();
    });

    test('should handle array access', () => {
      const context = {
        json: { items: ['a', 'b', 'c'] },
      };

      const result = evaluator.evaluate('{{ $json.items[1] }}', context);

      expect(result.result).toBe('b');
    });

    test('should handle boolean expressions', () => {
      const context = {
        json: { active: true, count: 5 },
      };

      const result = evaluator.evaluate('{{ $json.active && $json.count > 3 }}', context);

      expect(result.result).toBe(true);
    });

    test('should handle string concatenation', () => {
      const context = {
        json: { firstName: 'John', lastName: 'Doe' },
      };

      const result = evaluator.evaluate('{{ $json.firstName + " " + $json.lastName }}', context);

      expect(result.result).toBe('John Doe');
    });
  });
});
