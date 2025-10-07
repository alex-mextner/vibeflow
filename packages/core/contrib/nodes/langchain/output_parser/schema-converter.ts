/**
 * Schema Converter - converts JSON Schema to Zod schemas
 */

import { z, ZodType, ZodRawShape } from 'zod';

/**
 * Convert JSON example to Zod schema by inferring types
 */
export function jsonExampleToZod(example: any): ZodType<any> {
  if (example === null || example === undefined) {
    return z.any();
  }

  const type = typeof example;

  switch (type) {
    case 'string':
      return z.string();
    case 'number':
      return z.number();
    case 'boolean':
      return z.boolean();
    case 'object':
      if (Array.isArray(example)) {
        // Array - infer from first element
        if (example.length === 0) {
          return z.array(z.any());
        }
        const elementSchema = jsonExampleToZod(example[0]);
        return z.array(elementSchema);
      } else {
        // Object - infer from properties
        const shape: ZodRawShape = {};
        for (const [key, value] of Object.entries(example)) {
          shape[key] = jsonExampleToZod(value);
        }
        return z.object(shape).passthrough(); // Allow additional properties
      }
    default:
      return z.any();
  }
}

/**
 * Convert JSON Schema to Zod schema
 */
export function jsonSchemaToZod(schema: any): ZodType<any> {
  if (!schema || typeof schema !== 'object') {
    return z.any();
  }

  const type = schema.type;

  switch (type) {
    case 'string':
      return z.string();

    case 'number':
    case 'integer':
      return z.number();

    case 'boolean':
      return z.boolean();

    case 'array':
      if (schema.items) {
        const itemsSchema = jsonSchemaToZod(schema.items);
        return z.array(itemsSchema);
      }
      return z.array(z.any());

    case 'object':
      if (schema.properties) {
        const shape: ZodRawShape = {};
        const required = schema.required || [];

        for (const [key, propSchema] of Object.entries(schema.properties)) {
          let zodSchema = jsonSchemaToZod(propSchema);

          // Make optional if not in required array
          if (!required.includes(key)) {
            zodSchema = zodSchema.optional();
          }

          shape[key] = zodSchema;
        }

        // Allow additional properties (passthrough) unless explicitly forbidden
        const additionalProperties = schema.additionalProperties !== false;
        const objectSchema = z.object(shape);

        return additionalProperties ? objectSchema.passthrough() : objectSchema;
      }
      // Object with no properties specified - allow anything
      return z.object({}).passthrough();

    case 'null':
      return z.null();

    default:
      // Unknown type or no type specified
      return z.any();
  }
}

/**
 * Parse JSON string safely
 */
export function parseJsonSafely(jsonString: string): any {
  try {
    return JSON.parse(jsonString);
  } catch (error) {
    console.warn('Failed to parse JSON:', error);
    return null;
  }
}
