/**
 * Code Node - execute JavaScript code
 * Simplified version using Bun's built-in eval
 */

import { Node } from '../base/index.ts';
import type {
  INodeTypeDescription,
  IExecuteFunctions,
  INodeExecutionData,
} from '../../../src/types/index.ts';

export class Code extends Node {
  description: INodeTypeDescription = {
    displayName: 'Code',
    name: 'n8n-nodes-base.code',
    icon: 'file:code.svg',
    iconColor: 'blue',
    group: ['transform'],
    version: [1, 2],
    description: 'Run custom JavaScript code',
    defaults: {
      name: 'Code',
    },
    inputs: ['main'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Mode',
        name: 'mode',
        type: 'options',
        default: 'runOnceForAllItems',
        options: [
          {
            name: 'Run Once for All Items',
            value: 'runOnceForAllItems',
            description: 'Run this code only once, no matter how many input items there are',
          },
          {
            name: 'Run Once for Each Item',
            value: 'runOnceForEachItem',
            description: 'Run this code as many times as there are input items',
          },
        ],
      },
      {
        displayName: 'Language',
        name: 'language',
        type: 'options',
        default: 'javaScript',
        options: [
          {
            name: 'JavaScript',
            value: 'javaScript',
          },
        ],
      },
      {
        displayName: 'JavaScript Code',
        name: 'jsCode',
        type: 'string',
        default: '// Access items using $input.all()\n// Return items to pass to next node\nreturn $input.all();',
        description: 'JavaScript code to execute',
      },
    ],
  };

  async execute(context: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const mode = context.getNodeParameter('mode', 0, 'runOnceForAllItems') as string;
    const code = context.getNodeParameter('jsCode', 0) as string;
    const items = context.getInputData();

    // Create sandbox context
    const createContext = (item?: INodeExecutionData, index?: number) => ({
      $input: {
        all: () => items,
        first: () => items[0],
        last: () => items[items.length - 1],
        item: item || items[0],
        params: context.getNode().parameters,
      },
      $item: (itemIndex: number) => items[itemIndex],
      $items: items,
      $json: item?.json || items[0]?.json || {},

      // $node - Proxy for accessing other nodes data: $node["Node Name"]
      $node: new Proxy({} as any, {
        get: (target, prop: string) => {
          // Get data from node by name
          const nodeData = (context as any).getNodeOutputData?.(prop) || [];
          // Return first item's data for convenient access: $node["NodeName"].json
          return nodeData[index || 0] || { json: {} };
        }
      }),

      $workflow: context.getWorkflow(),

      $execution: {
        id: context.getExecutionId() || 'manual',
        mode: context.getMode(),
        resumeUrl: '',
      },

      // Access data from other nodes: $('Node Name') - alternative syntax
      $: (nodeName: string) => {
        const nodeData = (context as any).getNodeOutputData?.(nodeName) || [];
        return {
          all: () => nodeData,
          first: () => nodeData[0],
          last: () => nodeData[nodeData.length - 1],
          item: nodeData[index || 0],
          itemMatching: (currentItemIndex: number) => {
            // Find item with matching pairedItem
            return nodeData.find((d: INodeExecutionData) =>
              d.pairedItem?.item === currentItemIndex
            ) || nodeData[currentItemIndex];
          },
        };
      },

      console: {
        log: (...args: any[]) => console.log('[Code Node]', ...args),
        error: (...args: any[]) => console.error('[Code Node]', ...args),
        warn: (...args: any[]) => console.warn('[Code Node]', ...args),
      },
      // Helper to create new items
      items: (data: any[]) => data.map(json => ({ json })),
      // Helper to parse JSON with fallback for markdown code blocks
      parseJSON: (text: string) => {
        // Try standard JSON.parse first
        try {
          return JSON.parse(text);
        } catch (e) {
          // Try to extract JSON from markdown code block
          const jsonMatch = text.match(/```(?:json)?\s*(\{[\s\S]*?\})\s*```/);
          if (jsonMatch) {
            try {
              return JSON.parse(jsonMatch[1]);
            } catch (markdownError) {
              // Continue to other recovery attempts
            }
          }

          // Try to fix common JSON issues
          let fixedText = text.trim();

          // Fix unterminated strings by finding the last quote and ensuring it's closed
          // This handles both ASCII and Unicode (including Cyrillic) characters
          let inString = false;
          let lastQuotePos = -1;
          let openBraceCount = 0;
          let closeBraceCount = 0;
          let openBracketCount = 0;
          let closeBracketCount = 0;

          for (let i = 0; i < fixedText.length; i++) {
            const char = fixedText[i];
            const prevChar = i > 0 ? fixedText[i - 1] : '';

            if (char === '"' && prevChar !== '\\') {
              inString = !inString;
              lastQuotePos = i;
            } else if (!inString) {
              if (char === '{') openBraceCount++;
              else if (char === '}') closeBraceCount++;
              else if (char === '[') openBracketCount++;
              else if (char === ']') closeBracketCount++;
            }
          }

          // If we're still in a string at the end, close it
          if (inString && lastQuotePos !== -1) {
            fixedText = fixedText + '"';
          }

          // Close unclosed brackets
          for (let i = 0; i < openBracketCount - closeBracketCount; i++) {
            fixedText += ']';
          }
          // Close unclosed braces
          for (let i = 0; i < openBraceCount - closeBraceCount; i++) {
            fixedText += '}';
          }

          // Try parsing the fixed text
          try {
            return JSON.parse(fixedText);
          } catch (fixError) {
            // Last resort: try to find the longest valid JSON substring
            // Sometimes LLMs return incomplete JSON with trailing text
            let bestMatch = null;
            let bestLength = 0;

            // Try to find valid JSON by progressively removing chars from the end
            for (let endPos = fixedText.length; endPos > fixedText.length * 0.5; endPos -= 10) {
              let candidate = fixedText.substring(0, endPos);

              // Ensure we're at a reasonable JSON boundary
              const lastBrace = candidate.lastIndexOf('}');
              const lastBracket = candidate.lastIndexOf(']');
              const lastQuote = candidate.lastIndexOf('"');

              // Try cutting at the last closing brace/bracket
              for (const cutPos of [lastBrace + 1, lastBracket + 1, lastQuote + 1].filter(p => p > 0)) {
                candidate = fixedText.substring(0, cutPos);
                try {
                  const parsed = JSON.parse(candidate);
                  if (candidate.length > bestLength) {
                    bestMatch = parsed;
                    bestLength = candidate.length;
                  }
                  break;
                } catch {
                  // Try next position
                }
              }

              if (bestMatch) break;
            }

            if (bestMatch) {
              console.warn('[parseJSON] Successfully recovered partial JSON');
              return bestMatch;
            }

            // Absolute last resort - return empty object
            console.error('[parseJSON] All parsing attempts failed, returning empty object');
            console.error(`[parseJSON] Original (first 500): ${text.substring(0, 500)}`);
            console.error(`[parseJSON] Fixed (first 500): ${fixedText.substring(0, 500)}`);
            return {};
          }
        }
      },
      // Custom utility functions
      $max: (...args: number[]) => Math.max(...args),
      $min: (...args: number[]) => Math.min(...args),
      $if: (condition: any, trueValue: any, falseValue: any) => condition ? trueValue : falseValue,
      $ifEmpty: (value: any, defaultValue: any) => (!value || value === '') ? defaultValue : value,
    });

    try {
      if (mode === 'runOnceForAllItems') {
        // Run code once with all items
        const ctx = createContext();
        const AsyncFunction = Object.getPrototypeOf(async function(){}).constructor;
        const fn = new AsyncFunction(...Object.keys(ctx), code);
        const result = await fn(...Object.values(ctx));

        // Ensure result is array of items
        if (Array.isArray(result)) {
          // Check if items are already in correct format
          if (result.length > 0 && result[0]?.json !== undefined) {
            return [result as INodeExecutionData[]];
          }
          // Convert plain objects to items
          return [result.map(json => ({ json }))];
        }

        // Single item returned
        if (result && typeof result === 'object') {
          // Check if result already has 'json' field (n8n format)
          if ('json' in result) {
            return [[result as INodeExecutionData]];
          }
          return [[{ json: result }]];
        }

        return [[]];
      } else {
        // Run code for each item
        const resultItems: INodeExecutionData[] = [];

        for (let i = 0; i < items.length; i++) {
          const item = items[i]!;
          const ctx = createContext(item, i);
          const AsyncFunction = Object.getPrototypeOf(async function(){}).constructor;
          const fn = new AsyncFunction(...Object.keys(ctx), code);
          const result = await fn(...Object.values(ctx));

          // Handle result
          if (result && typeof result === 'object') {
            if (result.json !== undefined) {
              resultItems.push(result as INodeExecutionData);
            } else {
              resultItems.push({ json: result });
            }
          } else if (result !== undefined && result !== null) {
            resultItems.push({ json: { result } });
          }
        }

        return [resultItems];
      }
    } catch (error) {
      console.error('Code execution error:', error);
      throw new Error(`Code execution failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
