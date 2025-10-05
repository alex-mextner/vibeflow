/**
 * Expression Evaluator for ={{...}} syntax
 */

import type { INodeExecutionData, IRunExecutionData } from '../types/index.ts';

export interface ExpressionContext {
  $input: {
    all: () => INodeExecutionData[];
    first: () => INodeExecutionData | undefined;
    last: () => INodeExecutionData | undefined;
    item: INodeExecutionData | undefined;
  };
  $json: Record<string, any>;
  $node: Record<string, INodeExecutionData>;
  $workflow: { id?: string; name?: string };
  [key: string]: any;
}

/**
 * Check if value contains expression
 */
export function hasExpression(value: any): boolean {
  if (typeof value !== 'string') return false;
  // Check for ={{...}}, {{...}}, or =expression pattern
  // =expression is used for template strings with embedded expressions
  return /^=|={{.+?}}|{{.+?}}/.test(value);
}

/**
 * Extract expression from ={{expression}}
 */
export function extractExpression(value: string): string {
  const trimmed = value.trim();
  if (trimmed.startsWith('={{') && trimmed.endsWith('}}')) {
    return trimmed.slice(3, -2).trim();
  }
  return value;
}

/**
 * Evaluate expression with context
 */
export function evaluateExpression(
  expression: string,
  context: ExpressionContext
): any {
  try {
    // Create function with context variables
    const contextKeys = Object.keys(context);
    const contextValues = Object.values(context);

    // Wrap in try-catch for safer evaluation
    const code = `
      try {
        return (${expression});
      } catch (error) {
        console.error('Expression eval error:', error);
        return undefined;
      }
    `;

    const fn = new Function(...contextKeys, code);
    return fn(...contextValues);
  } catch (error) {
    console.error('Expression evaluation failed:', expression, error);
    return undefined;
  }
}

/**
 * Create expression context from execution data
 */
export function createExpressionContext(
  inputData: INodeExecutionData[],
  itemIndex: number,
  runExecutionData?: IRunExecutionData,
  getNodeData?: (nodeName: string) => INodeExecutionData[]
): ExpressionContext {
  const currentItem = inputData[itemIndex];

  // Create $node proxy for accessing other nodes
  const $node = new Proxy({} as any, {
    get: (target, prop: string) => {
      if (!getNodeData) return { json: {} };
      const nodeData = getNodeData(prop);
      return nodeData[itemIndex] || nodeData[0] || { json: {} };
    }
  });

  return {
    $input: {
      all: () => inputData,
      first: () => inputData[0],
      last: () => inputData[inputData.length - 1],
      item: currentItem,
    },
    $json: currentItem?.json || {},
    $node,
    $workflow: { id: 'workflow', name: 'Workflow' },
    $item: (index: number) => inputData[index],
    $items: inputData,
  };
}

/**
 * Replace expressions in template string with balanced bracket handling
 */
function replaceExpressions(
  str: string,
  startMarker: string,
  endMarker: string,
  context: ExpressionContext
): string {
  let result = '';
  let pos = 0;

  while (pos < str.length) {
    const startIdx = str.indexOf(startMarker, pos);
    if (startIdx === -1) {
      result += str.slice(pos);
      break;
    }

    // Add everything before the marker
    result += str.slice(pos, startIdx);

    // Find matching closing }} with proper bracket balancing
    // We need to handle object literals like { key: value } inside expressions
    let endIdx = startIdx + startMarker.length;
    let inString = false;
    let stringChar = '';
    let braceDepth = 0;

    while (endIdx < str.length - 1) {
      const char = str[endIdx];
      const nextChar = str[endIdx + 1];

      // Handle strings to avoid counting braces inside them
      if ((char === '"' || char === "'" || char === '`') && str[endIdx - 1] !== '\\') {
        if (!inString) {
          inString = true;
          stringChar = char;
        } else if (char === stringChar) {
          inString = false;
        }
      }

      if (!inString) {
        if (char === '{') {
          braceDepth++;
          endIdx++;
        }
        else if (char === '}') {
          if (nextChar === '}') {
            // Found }} - check if it's the closing marker
            if (braceDepth === 0) {
              // This is our closing }}
              const expr = str.slice(startIdx + startMarker.length, endIdx);
              const evalResult = evaluateExpression(expr.trim(), context);
              result += evalResult !== undefined ? String(evalResult) : (startMarker + expr + endMarker);
              pos = endIdx + 2; // Skip }}
              break;
            } else {
              // This is }} closing an object literal
              braceDepth--;
              endIdx += 2; // Skip both }
            }
          } else {
            // Single } closing an object literal
            if (braceDepth > 0) {
              braceDepth--;
            }
            endIdx++;
          }
        }
        else {
          endIdx++;
        }
      } else {
        endIdx++;
      }
    }

    // If we didn't find a match, keep the original
    if (endIdx >= str.length) {
      result += str.slice(startIdx);
      break;
    }
  }

  return result;
}

/**
 * Resolve value - evaluate if expression, return as-is otherwise
 */
export function resolveValue(
  value: any,
  context: ExpressionContext
): any {
  // Handle objects recursively
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const resolved: any = {};
    for (const [key, val] of Object.entries(value)) {
      resolved[key] = resolveValue(val, context);
    }
    return resolved;
  }

  // Handle arrays recursively
  if (Array.isArray(value)) {
    return value.map(v => resolveValue(v, context));
  }

  // Handle expressions
  if (hasExpression(value)) {
    const trimmed = value.trim();

    // Check if it's a pure expression (ONLY ={{...}} with nothing else)
    const isPureExpression =
      trimmed.startsWith('={{') &&
      trimmed.endsWith('}}') &&
      trimmed.indexOf('}}') === trimmed.length - 2; // Only one }}

    if (isPureExpression) {
      // Pure expression - extract and evaluate
      const expr = extractExpression(value);
      return evaluateExpression(expr, context);
    }

    // Check if it's a template string (starts with = but not ={{)
    if (trimmed.startsWith('=') && !trimmed.startsWith('={{')) {
      // Template string: =http://example.com/{{var}}
      // Remove leading = and process {{...}} replacements
      let result = trimmed.slice(1);

      // Replace {{...}} expressions
      result = replaceExpressions(result, '{{', '}}', context);

      return result;
    }

    // Template string with embedded ={{...}} or {{...}}
    let result = value;

    // Replace ={{...}} first
    result = replaceExpressions(result, '={{', '}}', context);

    // Then replace {{...}}
    result = replaceExpressions(result, '{{', '}}', context);

    return result;
  }

  return value;
}
