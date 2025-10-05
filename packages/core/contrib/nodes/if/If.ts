/**
 * IF Node - conditional routing
 * Routes items to true/false outputs based on condition
 */

import { Node } from '../base/index.ts';
import type {
  INodeTypeDescription,
  IExecuteFunctions,
  INodeExecutionData,
} from '../../../src/types/index.ts';
import {
  createExpressionContext,
  resolveValue,
} from '../../../src/engine/expression-evaluator.ts';

export class If extends Node {
  description: INodeTypeDescription = {
    displayName: 'IF',
    name: 'n8n-nodes-base.if',
    icon: 'fa:map-signs',
    iconColor: 'green',
    group: ['transform'],
    version: [2, 2.1, 2.2],
    description: 'Route items to different branches (true/false)',
    defaults: {
      name: 'IF',
      color: '#408000',
    },
    inputs: ['main'],
    outputs: ['main', 'main'],
    properties: [
      {
        displayName: 'Conditions',
        name: 'conditions',
        type: 'filter',
        default: {},
        description: 'Conditions to evaluate',
      },
      {
        displayName: 'Options',
        name: 'options',
        type: 'collection',
        default: {},
        options: [
          {
            name: 'Ignore Case',
            value: 'ignoreCase',
            description: 'Whether to ignore letter case when evaluating conditions',
          },
        ],
      },
    ],
  };

  async execute(context: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const trueItems: INodeExecutionData[] = [];
    const falseItems: INodeExecutionData[] = [];

    const items = context.getInputData();

    items.forEach((item, itemIndex) => {
      try {
        // Get condition result
        let pass = false;

        try {
          const conditions: any = context.getNodeParameter('conditions', itemIndex, {});

          // Evaluate filter conditions
          if (conditions && Array.isArray(conditions.conditions)) {
            const conditionResults = conditions.conditions.map((condition: any) => {
              // Get values - these might be expressions that need evaluation
              // Use getNodeParameter to ensure expressions are evaluated
              let leftValue = condition.leftValue;
              let rightValue = condition.rightValue;

              // If the values are expression strings (={{...}}), we need to evaluate them
              // Since they're nested in the conditions object, getNodeParameter won't auto-evaluate
              // We need to manually trigger evaluation via the expression evaluator
              if (typeof leftValue === 'string' && leftValue.startsWith('={{')) {
                // Helper to get node data - works with ExecutionContext
                const getNodeData = (nodeName: string) => {
                  // ExecutionContext has this method, but it's not in IExecuteFunctions interface
                  if ('getNodeOutputData' in context && typeof (context as any).getNodeOutputData === 'function') {
                    return (context as any).getNodeOutputData(nodeName);
                  }
                  return [];
                };

                const expressionContext = createExpressionContext(
                  context.getInputData(),
                  itemIndex,
                  undefined,
                  getNodeData
                );
                leftValue = resolveValue(leftValue, expressionContext);
              }

              if (typeof rightValue === 'string' && rightValue.startsWith('={{')) {
                const getNodeData = (nodeName: string) => {
                  if ('getNodeOutputData' in context && typeof (context as any).getNodeOutputData === 'function') {
                    return (context as any).getNodeOutputData(nodeName);
                  }
                  return [];
                };

                const expressionContext = createExpressionContext(
                  context.getInputData(),
                  itemIndex,
                  undefined,
                  getNodeData
                );
                rightValue = resolveValue(rightValue, expressionContext);
              }

              const operator = condition.operator;

              if (!operator || !operator.type) {
                return false;
              }

              // Handle array operations
              if (operator.type === 'array') {
                const operation = operator.operation;

                if (operation === 'notEmpty') {
                  return Array.isArray(leftValue) && leftValue.length > 0;
                }
                if (operation === 'empty') {
                  return !Array.isArray(leftValue) || leftValue.length === 0;
                }
                if (operation === 'contains') {
                  return Array.isArray(leftValue) && leftValue.includes(rightValue);
                }
                if (operation === 'notContains') {
                  return !Array.isArray(leftValue) || !leftValue.includes(rightValue);
                }
              }

              // Handle string operations
              if (operator.type === 'string') {
                const operation = operator.operation;
                const left = String(leftValue || '');
                const right = String(rightValue || '');

                if (operation === 'equals') return left === right;
                if (operation === 'notEquals') return left !== right;
                if (operation === 'contains') return left.includes(right);
                if (operation === 'notContains') return !left.includes(right);
                if (operation === 'startsWith') return left.startsWith(right);
                if (operation === 'endsWith') return left.endsWith(right);
                if (operation === 'isEmpty') return left === '';
                if (operation === 'isNotEmpty') return left !== '';
              }

              // Handle number operations
              if (operator.type === 'number') {
                const operation = operator.operation;
                const left = Number(leftValue);
                const right = Number(rightValue);

                if (operation === 'equals') return left === right;
                if (operation === 'notEquals') return left !== right;
                if (operation === 'larger') return left > right;
                if (operation === 'largerEqual') return left >= right;
                if (operation === 'smaller') return left < right;
                if (operation === 'smallerEqual') return left <= right;
              }

              // Handle boolean operations
              if (operator.type === 'boolean') {
                const operation = operator.operation;
                if (operation === 'true') return Boolean(leftValue) === true;
                if (operation === 'false') return Boolean(leftValue) === false;
              }

              return false;
            });

            // Apply combinator (and/or)
            const combinator = conditions.combinator || 'and';
            if (combinator === 'and') {
              pass = conditionResults.every((r: boolean) => r);
            } else {
              pass = conditionResults.some((r: boolean) => r);
            }
          } else {
            // Fallback to simple boolean check
            pass = Boolean(conditions);
          }
        } catch (error) {
          // If condition evaluation fails, route to false
          pass = false;
        }

        // Preserve pairedItem for tracking
        if (item.pairedItem === undefined) {
          item.pairedItem = { item: itemIndex };
        }

        if (pass) {
          trueItems.push(item);
        } else {
          falseItems.push(item);
        }
      } catch (error) {
        // On error, route to false unless continueOnFail is enabled
        falseItems.push(item);
      }
    });

    return [trueItems, falseItems];
  }
}
