/**
 * Monaco Autocomplete Provider for expression templates
 */

import * as monaco from 'monaco-editor';
import { isCursorInsideExpression } from './utils';

export interface CompletionContext {
  executedNodes: string[];
  prevNodeOutput?: Record<string, any>;
  workflow?: any;
}

let providerRegistered = false;

// Store context getters per model URI
const contextGetters = new Map<string, () => CompletionContext>();

/**
 * Register context getter for a specific model
 */
export function setModelContext(modelUri: string, getContext: () => CompletionContext) {
  contextGetters.set(modelUri, getContext);
}

/**
 * Clear context getter for a specific model
 */
export function clearModelContext(modelUri: string) {
  contextGetters.delete(modelUri);
}

/**
 * Register Monaco completion provider once (global)
 */
export function registerCompletionProvider() {
  if (providerRegistered) return;

  monaco.languages.registerCompletionItemProvider('expression-template', {
    triggerCharacters: ['$', '.', '[', ' '],

    provideCompletionItems: (model, position) => {
      const textUntilPosition = model.getValueInRange({
        startLineNumber: 1,
        startColumn: 1,
        endLineNumber: position.lineNumber,
        endColumn: position.column,
      });

      const offset = model.getOffsetAt(position);
      const fullText = model.getValue();

      // Only provide suggestions inside {{ }}
      if (!isCursorInsideExpression(fullText, offset)) {
        return { suggestions: [] };
      }

      // Get context for this model
      const getContext = contextGetters.get(model.uri.toString());
      if (!getContext) {
        return { suggestions: [] };
      }

      const context = getContext();
      const suggestions: monaco.languages.CompletionItem[] = [];

      // Get word before cursor for filtering
      const word = model.getWordUntilPosition(position);
      const range = {
        startLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endLineNumber: position.lineNumber,
        endColumn: word.endColumn,
      };

      // Check if we're after a dot (member access)
      const textBeforeCursor = textUntilPosition.slice(-10);
      const isAfterDot = /\.\w*$/.test(textBeforeCursor);

      // Check if we're accessing $node (looking for node names)
      const isNodeAccess = /\$node\[['"]?\w*$/.test(textUntilPosition);

      if (isNodeAccess) {
        // Suggest node names
        context.executedNodes.forEach((nodeName) => {
          suggestions.push({
            label: nodeName,
            kind: monaco.languages.CompletionItemKind.Variable,
            insertText: nodeName,
            range,
            documentation: `Output from node: ${nodeName}`,
            sortText: `0_${nodeName}`,
          });
        });
      } else if (isAfterDot) {
        // After dot - suggest object properties from $json
        if (textBeforeCursor.includes('$json.')) {
          const jsonData = context.prevNodeOutput;
          if (jsonData) {
            Object.keys(jsonData).forEach((key) => {
              const value = jsonData[key];
              const valueType = typeof value;

              suggestions.push({
                label: key,
                kind: monaco.languages.CompletionItemKind.Field,
                insertText: key,
                range,
                documentation: `Type: ${valueType}, Value: ${JSON.stringify(value).slice(0, 100)}`,
                sortText: `0_${key}`,
              });
            });
          }
        }
      } else {
        // Not after dot - show global variables and node access patterns

        // $node access pattern
        suggestions.push({
          label: "$node['...']",
          kind: monaco.languages.CompletionItemKind.Snippet,
          insertText: "$node['${1}']",
          insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: 'Access output from another node',
          sortText: '0_node',
        });

        // $json - previous node output
        suggestions.push({
          label: '$json',
          kind: monaco.languages.CompletionItemKind.Variable,
          insertText: '$json',
          range,
          documentation: 'Output data from the previous node',
          sortText: '0_json',
        });

        // $input helpers
        suggestions.push(
          {
            label: '$input.all()',
            kind: monaco.languages.CompletionItemKind.Method,
            insertText: '$input.all()',
            range,
            documentation: 'Get all input items',
            sortText: '1_input_all',
          },
          {
            label: '$input.first()',
            kind: monaco.languages.CompletionItemKind.Method,
            insertText: '$input.first()',
            range,
            documentation: 'Get first input item',
            sortText: '1_input_first',
          },
          {
            label: '$input.last()',
            kind: monaco.languages.CompletionItemKind.Method,
            insertText: '$input.last()',
            range,
            documentation: 'Get last input item',
            sortText: '1_input_last',
          }
        );

        // Time/date helpers
        suggestions.push(
          {
            label: '$now',
            kind: monaco.languages.CompletionItemKind.Variable,
            insertText: '$now',
            range,
            documentation: 'Current date as Date object',
            sortText: '2_now',
          },
          {
            label: '$nowTs',
            kind: monaco.languages.CompletionItemKind.Variable,
            insertText: '$nowTs',
            range,
            documentation: 'Current timestamp (milliseconds)',
            sortText: '2_nowTs',
          },
          {
            label: '$nowIso',
            kind: monaco.languages.CompletionItemKind.Variable,
            insertText: '$nowIso',
            range,
            documentation: 'Current date in ISO format (with time)',
            sortText: '2_nowIso',
          },
          {
            label: '$nowIsoDate',
            kind: monaco.languages.CompletionItemKind.Variable,
            insertText: '$nowIsoDate',
            range,
            documentation: 'Current date in ISO format (date only)',
            sortText: '2_nowIsoDate',
          }
        );

        // Operators and common patterns
        suggestions.push(
          {
            label: '&& (AND)',
            kind: monaco.languages.CompletionItemKind.Operator,
            insertText: '&& ',
            range,
            documentation: 'Logical AND operator. Example: condition1 && condition2',
            sortText: '3_and',
          },
          {
            label: '|| (OR)',
            kind: monaco.languages.CompletionItemKind.Operator,
            insertText: '|| ',
            range,
            documentation: 'Logical OR operator. Example: condition1 || condition2',
            sortText: '3_or',
          },
          {
            label: '!= null',
            kind: monaco.languages.CompletionItemKind.Snippet,
            insertText: '!= null',
            range,
            documentation: 'Check if value is not null. Example: $json.field != null',
            sortText: '3_not_null',
          },
          {
            label: '=== (strict equal)',
            kind: monaco.languages.CompletionItemKind.Operator,
            insertText: '=== ',
            range,
            documentation: 'Strict equality comparison',
            sortText: '3_equal',
          }
        );

        // Math functions
        suggestions.push(
          {
            label: 'Math.max()',
            kind: monaco.languages.CompletionItemKind.Function,
            insertText: 'Math.max(${1:value1}, ${2:value2})',
            insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            range,
            documentation: 'Returns the largest of the given numbers. Example: Math.max(10, 20)',
            sortText: '4_math_max',
          },
          {
            label: 'Math.min()',
            kind: monaco.languages.CompletionItemKind.Function,
            insertText: 'Math.min(${1:value1}, ${2:value2})',
            insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            range,
            documentation: 'Returns the smallest of the given numbers. Example: Math.min(10, 20)',
            sortText: '4_math_min',
          },
          {
            label: 'Math.round()',
            kind: monaco.languages.CompletionItemKind.Function,
            insertText: 'Math.round(${1:value})',
            insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            range,
            documentation: 'Rounds to the nearest integer',
            sortText: '4_math_round',
          },
          {
            label: 'Math.floor()',
            kind: monaco.languages.CompletionItemKind.Function,
            insertText: 'Math.floor(${1:value})',
            insertTextRules: monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            range,
            documentation: 'Rounds down to the nearest integer',
            sortText: '4_math_floor',
          }
        );

        // String methods
        suggestions.push(
          {
            label: '.toLowerCase()',
            kind: monaco.languages.CompletionItemKind.Method,
            insertText: 'toLowerCase()',
            range,
            documentation: 'Convert string to lowercase',
            sortText: '5_string_lower',
          },
          {
            label: '.toUpperCase()',
            kind: monaco.languages.CompletionItemKind.Method,
            insertText: 'toUpperCase()',
            range,
            documentation: 'Convert string to uppercase',
            sortText: '5_string_upper',
          },
          {
            label: '.trim()',
            kind: monaco.languages.CompletionItemKind.Method,
            insertText: 'trim()',
            range,
            documentation: 'Remove whitespace from both ends',
            sortText: '5_string_trim',
          }
        );
      }

      return { suggestions };
    },
  });

  providerRegistered = true;
}
