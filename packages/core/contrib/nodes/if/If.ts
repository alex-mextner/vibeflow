/**
 * IF Node - conditional routing (fully declarative)
 * Routes items to true/false outputs based on filter conditions
 *
 * Вся логика операторов описана декларативно в FILTER_OPERATORS_SCHEMA
 * Executor компилирует функции из строк и выполняет их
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
import {
  executeFilter,
  FILTER_OPERATORS_SCHEMA,
  type FilterValue,
} from './declarative-filter-executor.ts';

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
        default: {
          conditions: [],
          combinator: 'and',
          options: {
            caseSensitive: true,
          },
        },
        description: 'Conditions to evaluate',
        typeOptions: {
          filter: {
            // Декларативная схема операторов - используется на фронте для рендеринга UI
            operatorsSchema: FILTER_OPERATORS_SCHEMA,
          },
        },
      },
      {
        displayName: 'Options',
        name: 'options',
        type: 'collection',
        default: {},
        options: [
          {
            displayName: 'Ignore Case',
            name: 'ignoreCase',
            type: 'boolean',
            default: true,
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
    const options = context.getNodeParameter('options', 0, {}) as { ignoreCase?: boolean };

    items.forEach((item, itemIndex) => {
      try {
        let pass = false;

        try {
          // Получаем фильтр из параметров
          const filterValue = context.getNodeParameter('conditions', itemIndex, {}) as any;

          // Если это не структура фильтра - fallback на простой boolean
          if (!filterValue || !filterValue.conditions || !Array.isArray(filterValue.conditions)) {
            pass = Boolean(filterValue);
          } else {
            // Резолвим expressions в значениях conditions
            const resolvedFilter: FilterValue = {
              ...filterValue,
              conditions: filterValue.conditions.map((condition: any) => {
                // Helper для получения данных других нод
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

                // Резолвим leftValue если это выражение
                let leftValue = condition.leftValue;
                if (typeof leftValue === 'string' && leftValue.startsWith('={{')) {
                  leftValue = resolveValue(leftValue, expressionContext);
                }

                // Резолвим rightValue если это выражение
                let rightValue = condition.rightValue;
                if (typeof rightValue === 'string' && rightValue.startsWith('={{')) {
                  rightValue = resolveValue(rightValue, expressionContext);
                }

                return {
                  ...condition,
                  leftValue,
                  rightValue,
                };
              }),
              options: {
                caseSensitive: !(options.ignoreCase ?? false),
              },
            };

            // Используем декларативный executor
            pass = executeFilter(resolvedFilter);
          }
        } catch (error) {
          console.error('IF node condition evaluation error:', error);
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
        console.error('IF node execution error:', error);
        // On error, route to false
        falseItems.push(item);
      }
    });

    return [trueItems, falseItems];
  }
}
