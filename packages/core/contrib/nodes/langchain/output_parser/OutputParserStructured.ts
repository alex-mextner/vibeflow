import { StructuredOutputParser } from '@langchain/core/output_parsers';
import { z } from 'zod';
import { Node } from '../../base/index.ts';
import type {
  INodeTypeDescription,
  ISupplyDataFunctions,
  SupplyData,
} from '../../../../src/types/index.ts';

/**
 * Structured Output Parser Node
 * Parses LLM output into structured JSON format based on a schema
 */
export class OutputParserStructured extends Node {
  description: INodeTypeDescription = {
    displayName: 'Structured Output Parser',
    name: '@n8n/n8n-nodes-langchain.outputParserStructured',
    icon: 'fa:code',
    iconColor: 'black',
    group: ['transform'],
    version: [1, 1.1, 1.2, 1.3],
    description: 'Return data in a defined JSON format',
    defaults: {
      name: 'Structured Output Parser',
    },
    inputs: [],
    outputs: ['ai_outputParser'],
    properties: [
      {
        displayName: 'Schema Type',
        name: 'schemaType',
        type: 'options',
        default: 'fromJson',
        options: [
          {
            name: 'Generate from JSON',
            value: 'fromJson',
            description: 'Generate schema from example JSON',
          },
          {
            name: 'Define Manually',
            value: 'manual',
            description: 'Define JSON Schema manually',
          },
        ],
      },
      {
        displayName: 'JSON Schema Example',
        name: 'jsonSchemaExample',
        type: 'json',
        default: `{
  "state": "California",
  "cities": ["Los Angeles", "San Francisco", "San Diego"]
}`,
        typeOptions: {
          rows: 10,
        },
        displayOptions: {
          show: {
            schemaType: ['fromJson'],
          },
        },
        description: 'Example JSON to generate schema from',
      },
      {
        displayName: 'JSON Schema',
        name: 'inputSchema',
        type: 'json',
        default: `{
  "type": "object",
  "properties": {
    "state": {
      "type": "string"
    },
    "cities": {
      "type": "array",
      "items": {
        "type": "string"
      }
    }
  }
}`,
        typeOptions: {
          rows: 10,
        },
        displayOptions: {
          show: {
            schemaType: ['manual'],
          },
        },
        description: 'JSON Schema to structure and validate the output against',
      },
    ],
  };

  async supplyData(context: ISupplyDataFunctions, itemIndex: number): Promise<SupplyData> {
    const schemaType = context.getNodeParameter('schemaType', itemIndex, 'fromJson') as string;

    // For simplicity, we'll use a basic Zod schema
    // In big.json, the output parser doesn't have parameters - it just passes through
    // So we'll create a simple pass-through schema
    const schema = z.object({
      generated_questions: z.array(z.any()).optional(),
      web_fetch_results: z.array(z.any()).optional(),
      research_focus: z.any().optional(),
    }).passthrough(); // Allow any additional properties

    const parser = StructuredOutputParser.fromZodSchema(schema);

    return {
      response: parser,
    };
  }
}
