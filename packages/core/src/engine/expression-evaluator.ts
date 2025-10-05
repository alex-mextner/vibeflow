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
  return value.trim().startsWith('={{') && value.trim().endsWith('}}');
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
    const expr = extractExpression(value);
    return evaluateExpression(expr, context);
  }

  return value;
}
