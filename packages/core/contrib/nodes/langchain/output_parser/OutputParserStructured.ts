import { StructuredOutputParser } from '@langchain/core/output_parsers';
import { z } from 'zod';
import { Node } from '../../base/index.ts';
import type {
  INodeTypeDescription,
  ISupplyDataFunctions,
  SupplyData,
} from '../../../../src/types/index.ts';
import { jsonExampleToZod, jsonSchemaToZod, parseJsonSafely } from './schema-converter.ts';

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

    let zodSchema: z.ZodType<any>;

    if (schemaType === 'fromJson') {
      // Generate schema from example JSON
      const jsonSchemaExample = context.getNodeParameter('jsonSchemaExample', itemIndex, '') as string;

      if (!jsonSchemaExample || jsonSchemaExample.trim() === '') {
        // Fallback to passthrough schema
        zodSchema = z.object({}).passthrough();
      } else {
        const exampleData = parseJsonSafely(jsonSchemaExample);
        if (exampleData) {
          zodSchema = jsonExampleToZod(exampleData);
        } else {
          console.warn('Failed to parse jsonSchemaExample, using passthrough schema');
          zodSchema = z.object({}).passthrough();
        }
      }
    } else if (schemaType === 'manual') {
      // Use manually defined JSON Schema
      const inputSchema = context.getNodeParameter('inputSchema', itemIndex, '') as string;

      if (!inputSchema || inputSchema.trim() === '') {
        // Fallback to passthrough schema
        zodSchema = z.object({}).passthrough();
      } else {
        const schemaData = parseJsonSafely(inputSchema);
        if (schemaData) {
          zodSchema = jsonSchemaToZod(schemaData);
        } else {
          console.warn('Failed to parse inputSchema, using passthrough schema');
          zodSchema = z.object({}).passthrough();
        }
      }
    } else {
      // Unknown schema type - fallback to passthrough
      console.warn(`Unknown schemaType: ${schemaType}, using passthrough schema`);
      zodSchema = z.object({}).passthrough();
    }

    const parser = StructuredOutputParser.fromZodSchema(zodSchema);

    return {
      response: parser,
    };
  }
}
