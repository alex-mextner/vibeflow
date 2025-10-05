import { Node } from '../../base/index.ts';
import type {
  INodeTypeDescription,
  IExecuteFunctions,
  INodeExecutionData,
} from '../../../../src/types/index.ts';
import type { BaseLanguageModel } from '@langchain/core/language_models/base';

/**
 * Basic LLM Chain Node
 * Sends prompts to connected LLM and returns responses
 */
export class ChainLlm extends Node {
  description: INodeTypeDescription = {
    displayName: 'Basic LLM Chain',
    name: 'chainLlm',
    icon: 'fa:link',
    iconColor: 'black',
    group: ['transform'],
    version: [1],
    description: 'Send prompts to a language model',
    defaults: {
      name: 'LLM Chain',
    },
    inputs: ['main', 'ai_languageModel'],
    outputs: ['main'],
    properties: [
      {
        displayName: 'Prompt',
        name: 'prompt',
        type: 'string',
        default: '',
        description: 'The prompt to send to the LLM',
        typeOptions: {
          rows: 4,
        },
      },
      {
        displayName: 'Options',
        name: 'options',
        type: 'collection',
        default: {},
        placeholder: 'Add Option',
        options: [
          {
            displayName: 'System Message',
            name: 'systemMessage',
            type: 'string',
            default: '',
            description: 'System message to set context',
            typeOptions: {
              rows: 2,
            },
          },
        ],
      },
    ],
  };

  async execute(context: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = context.getInputData();
    const returnData: INodeExecutionData[] = [];

    // Get the LLM from the ai_languageModel input
    const llm = (await context.getInputConnectionData('ai_languageModel', 0)) as BaseLanguageModel;

    if (!llm) {
      throw new Error('No language model connected. Connect an LLM node to the ai_languageModel input.');
    }

    // Process each input item
    for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
      const prompt = context.getNodeParameter('prompt', itemIndex) as string;
      const options = context.getNodeParameter('options', itemIndex, {}) as {
        systemMessage?: string;
      };

      // Replace expressions in prompt with item data
      const processedPrompt = prompt.replace(/\{\{(.*?)\}\}/g, (_, expression) => {
        try {
          // Simple expression evaluation - access $json properties
          if (expression.startsWith('$json.')) {
            const path = expression.substring(6);
            return items[itemIndex]?.json[path] ?? '';
          }
          return '';
        } catch (error) {
          return '';
        }
      });

      try {
        let messages: any[] = [];

        // Add system message if provided
        if (options.systemMessage) {
          messages.push({
            role: 'system',
            content: options.systemMessage,
          });
        }

        // Add user prompt
        messages.push({
          role: 'user',
          content: processedPrompt,
        });

        // Invoke the LLM
        const response = await llm.invoke(processedPrompt);

        // Extract text from response
        let responseText = '';
        if (typeof response === 'string') {
          responseText = response;
        } else if (response && typeof response === 'object') {
          // Handle AIMessage or other response types
          responseText = (response as any).content || (response as any).text || JSON.stringify(response);
        }

        returnData.push({
          json: {
            response: responseText,
            prompt: processedPrompt,
          },
        });
      } catch (error) {
        if (context.continueOnFail()) {
          returnData.push({
            json: {
              error: error instanceof Error ? error.message : String(error),
            },
          });
          continue;
        }
        throw error;
      }
    }

    return [returnData];
  }
}
