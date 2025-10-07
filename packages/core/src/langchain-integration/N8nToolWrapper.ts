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

  // Build Zod schema from node properties and parameters
  const schema = buildSchemaFromProperties(description.properties || [], nodeConfig.parameters);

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
        // In n8n, tool args are passed as INPUT DATA, not as parameters!
        // The node reads them via getInputData() and uses them to resolve $fromAI expressions

        // First, merge node parameters with defaults from description
        const mergedParameters = mergeWithDefaults(
          nodeConfig.parameters,
          description.properties || []
        );

        const updatedNodeConfig: INode = {
          ...nodeConfig,
          parameters: mergedParameters,
        };

        // Create execution context
        const runExecutionData: IRunExecutionData = {
          resultData: {
            runData: {},
          },
        };

        // Pass tool args as input data (n8n way)
        // This allows $fromAI to resolve values from $json.key
        const inputData: INodeExecutionData[] = [{ json: input }];

        const context = new ExecutionContext(
          updatedNodeConfig,
          inputData,
          runExecutionData,
          additionalData,
          mode
        );

        // Execute the node with context as 'this'
        const result = await nodeInstance.execute!.call(context, context);

        console.log(`[N8nToolWrapper] ${toolName} result structure:`, {
          hasResult: !!result,
          resultLength: result?.length,
          firstItemLength: result?.[0]?.length,
          firstItem: result?.[0]?.[0],
        });

        // Extract and return output
        if (result && result[0] && result[0][0]) {
          const outputJson = result[0][0].json;
          const outputString = typeof outputJson === "string"
            ? outputJson
            : (outputJson ? JSON.stringify(outputJson, null, 2) : "null");

          console.log(`[N8nToolWrapper] ${toolName} returned:`, outputString.substring(0, 200));
          return outputString;
        }

        console.log(`[N8nToolWrapper] ${toolName} - no valid output in result`);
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
 * Merge node parameters with defaults from node description
 */
function mergeWithDefaults(parameters: Record<string, any>, properties: any[]): Record<string, any> {
  const merged = { ...parameters };

  for (const prop of properties) {
    const name = prop.name;
    if (name && merged[name] === undefined && prop.default !== undefined) {
      merged[name] = prop.default;
      console.log(`[N8nToolWrapper] Set default parameter: ${name} = ${prop.default}`);
    }
  }

  return merged;
}

/**
 * Extract $fromAI arguments from node parameters
 * Parses expressions like $fromAI('query', 'Search query', 'string')
 */
function extractFromAIArguments(parameters: Record<string, any>): Array<{ key: string; description: string; type: string }> {
  const args: Array<{ key: string; description: string; type: string }> = [];
  const fromAIRegex = /\$fromAI\s*\(\s*['"`]([^'"`]+)['"`]\s*,\s*['"`]([^'"`]*)['"`](?:\s*,\s*['"`]([^'"`]*)['"`])?\s*\)/g;

  // Traverse all parameter values looking for $fromAI calls
  function traverse(obj: any) {
    if (typeof obj === 'string') {
      let match;
      while ((match = fromAIRegex.exec(obj)) !== null) {
        args.push({
          key: match[1]?.toLowerCase() || '',
          description: match[2] || '',
          type: match[3] || 'string',
        });
      }
    } else if (Array.isArray(obj)) {
      obj.forEach(traverse);
    } else if (obj && typeof obj === 'object') {
      Object.values(obj).forEach(traverse);
    }
  }

  traverse(parameters);
  return args;
}

/**
 * Build Zod schema from $fromAI arguments in node parameters
 */
function buildSchemaFromProperties(_properties: any[], nodeParameters: Record<string, any>): z.ZodObject<any> {
  const shape: Record<string, z.ZodTypeAny> = {};

  // First, extract $fromAI arguments from parameters
  const fromAIArgs = extractFromAIArguments(nodeParameters);
  console.log(`[N8nToolWrapper] Found $fromAI arguments:`, fromAIArgs);

  for (const arg of fromAIArgs) {
    let zodType: z.ZodTypeAny;
    switch (arg.type.toLowerCase()) {
      case 'number':
        zodType = z.number().describe(arg.description);
        break;
      case 'boolean':
        zodType = z.boolean().describe(arg.description);
        break;
      default:
        zodType = z.string().describe(arg.description);
    }
    shape[arg.key] = zodType;
  }

  // Note: We don't add explicit properties to schema
  // Only $fromAI arguments should be in the schema for LLM to provide
  // Other parameters are pre-configured in the node

  // Only add fallback query if no $fromAI arguments were found
  if (Object.keys(shape).length === 0) {
    shape.query = z.string().describe("Search query, question, or task description for the tool");
  }

  return z.object(shape);
}
