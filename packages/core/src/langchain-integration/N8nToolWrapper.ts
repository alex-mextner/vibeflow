/**
 * N8nToolWrapper - wraps n8n nodes (with usableAsTool: true) as LangChain Tools
 */

import { DynamicStructuredTool } from "@langchain/core/tools";
import { z } from "zod";
import type { INode, INodeExecutionData, IRunExecutionData, IWorkflowExecuteAdditionalData, WorkflowExecuteMode } from "../types/index.ts";
import type { Node } from "../../contrib/nodes/base/index.ts";
import { ExecutionContext } from "../engine/execution-context.ts";

export interface N8nToolConfig {
  nodeInstance: Node;
  nodeConfig: INode;
  additionalData: IWorkflowExecuteAdditionalData;
  mode: WorkflowExecuteMode;
}

/**
 * Create LangChain Tool from n8n node
 */
export function createN8nTool(config: N8nToolConfig): DynamicStructuredTool {
  const { nodeInstance, nodeConfig, additionalData, mode } = config;
  const description = nodeInstance.description;

  // Extract tool name and description
  const toolName = description.name?.replace(/[^a-zA-Z0-9_]/g, "_") || "unnamed_tool";
  const toolDescription = description.description || `Execute ${description.displayName}`;

  // Build Zod schema from node properties
  const schema = buildSchemaFromProperties(description.properties || []);

  console.log(`[N8nToolWrapper] Creating tool: ${toolName}`);
  console.log(`[N8nToolWrapper] Description: ${toolDescription}`);
  console.log(`[N8nToolWrapper] Schema:`, Object.keys(schema.shape || {}));

  // Create the tool
  return new DynamicStructuredTool({
    name: toolName,
    description: toolDescription,
    schema,
    func: async (input: Record<string, any>) => {
      console.log(`[N8nToolWrapper] Executing ${toolName} with input:`, input);

      try {
        // Update node parameters with input from LLM
        const updatedNodeConfig: INode = {
          ...nodeConfig,
          parameters: {
            ...nodeConfig.parameters,
            ...input,
          },
        };

        // Create execution context
        const runExecutionData: IRunExecutionData = {
          resultData: {
            runData: {},
          },
        };

        // Input data for the node (empty array as tools don't have input connections)
        const inputData: INodeExecutionData[] = [{ json: input }];

        const context = new ExecutionContext(
          updatedNodeConfig,
          inputData,
          runExecutionData,
          additionalData,
          mode
        );

        // Execute the node
        const result = await nodeInstance.execute!(context);

        // Extract and return output
        if (result && result[0] && result[0][0]) {
          const outputJson = result[0][0].json;
          const outputString = typeof outputJson === "string"
            ? outputJson
            : JSON.stringify(outputJson, null, 2);

          console.log(`[N8nToolWrapper] ${toolName} returned:`, outputString.substring(0, 200));
          return outputString;
        }

        return JSON.stringify({ message: "No output from tool" });
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : String(error);
        console.error(`[N8nToolWrapper] ${toolName} failed:`, errorMessage);
        return JSON.stringify({ error: errorMessage });
      }
    },
  });
}

/**
 * Build Zod schema from n8n node properties
 */
function buildSchemaFromProperties(properties: any[]): z.ZodObject<any> {
  const shape: Record<string, z.ZodTypeAny> = {};

  for (const prop of properties) {
    // Skip internal/hidden properties
    if (prop.name?.startsWith("_") || prop.displayOptions) {
      continue;
    }

    const fieldName = prop.name || "unknown";
    let zodType: z.ZodTypeAny;

    switch (prop.type) {
      case "string":
        zodType = z.string().describe(prop.description || "");
        break;
      case "number":
        zodType = z.number().describe(prop.description || "");
        break;
      case "boolean":
        zodType = z.boolean().describe(prop.description || "");
        break;
      case "json":
        zodType = z.string().describe(prop.description || "JSON data");
        break;
      case "collection":
        // Collections are complex - treat as optional object
        zodType = z.record(z.any()).optional().describe(prop.description || "");
        break;
      case "options":
        // Extract option values
        const optionValues = prop.options?.map((opt: any) => opt.value) || [];
        if (optionValues.length > 0) {
          zodType = z.enum(optionValues as [string, ...string[]]).describe(prop.description || "");
        } else {
          zodType = z.string().describe(prop.description || "");
        }
        break;
      default:
        zodType = z.any().describe(prop.description || "");
    }

    // Handle default values
    if (prop.default !== undefined && !prop.required) {
      zodType = zodType.default(prop.default);
    }

    // Make optional if not required
    if (!prop.required && prop.default === undefined) {
      zodType = zodType.optional();
    }

    shape[fieldName] = zodType;
  }

  // If no properties found, create a simple schema with query field
  // (common pattern for search tools)
  if (Object.keys(shape).length === 0) {
    shape.query = z.string().describe("Search query or input");
  }

  return z.object(shape);
}
