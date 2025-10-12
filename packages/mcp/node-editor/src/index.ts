#!/usr/bin/env node
/**
 * NodeEditor MCP Server
 * Provides tools and resources for node parameter management
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
  ListPromptsRequestSchema,
  GetPromptRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { ParameterManager } from './ParameterManager.js';
import { NodeManager } from './NodeManager.js';
import { ExpressionEvaluator } from './ExpressionEvaluator.js';

const CONFIG_API_URL = process.env.CONFIG_API_URL || 'http://localhost:7575';
const CORE_API_URL = process.env.CORE_API_URL || 'http://localhost:7576';

// Initialize managers
const parameterManager = new ParameterManager({ configApiUrl: CONFIG_API_URL, coreApiUrl: CORE_API_URL });
const nodeManager = new NodeManager({ configApiUrl: CONFIG_API_URL });
const expressionEvaluator = new ExpressionEvaluator();

// Create MCP Server
const server = new Server(
  {
    name: 'vibeflow-node-editor',
    version: '0.1.0',
  },
  {
    capabilities: {
      tools: {},
      resources: {},
      prompts: {},
    },
  },
);

/**
 * TOOLS - Parameter and content management
 */

// Tool schemas
const GetNodeParametersSchema = z.object({
  workflowId: z.string(),
  nodeId: z.string(),
});

const UpdateNodeParameterSchema = z.object({
  workflowId: z.string(),
  nodeId: z.string(),
  path: z.string().describe('Parameter path (e.g., "mode" or "options.timeout")'),
  value: z.any(),
});

const UpdateNodeParametersSchema = z.object({
  workflowId: z.string(),
  nodeId: z.string(),
  parameters: z.record(z.any()),
});

const ResetParameterToDefaultSchema = z.object({
  workflowId: z.string(),
  nodeId: z.string(),
  path: z.string(),
});

const GetParameterSchemaSchema = z.object({
  nodeType: z.string(),
  parameterPath: z.string(),
});

const ValidateNodeSchema = z.object({
  workflowId: z.string(),
  nodeId: z.string(),
});

const GetNodeCodeSchema = z.object({
  workflowId: z.string(),
  nodeId: z.string(),
});

const UpdateNodeCodeSchema = z.object({
  workflowId: z.string(),
  nodeId: z.string(),
  jsCode: z.string(),
});

const GetNodeContentSchema = z.object({
  workflowId: z.string(),
  nodeId: z.string(),
});

const UpdateNodeContentSchema = z.object({
  workflowId: z.string(),
  nodeId: z.string(),
  content: z.string(),
});

const PinNodeDataSchema = z.object({
  workflowId: z.string(),
  nodeId: z.string(),
  data: z.any(),
});

const UnpinNodeDataSchema = z.object({
  workflowId: z.string(),
  nodeId: z.string(),
});

const GetPinnedDataSchema = z.object({
  workflowId: z.string(),
  nodeId: z.string().optional(),
});

const EvaluateExpressionSchema = z.object({
  expression: z.string(),
  context: z.object({
    json: z.record(z.any()).optional(),
    nodes: z.record(z.any()).optional(),
    pinData: z.record(z.any()).optional(),
  }),
});

const ValidateExpressionSchema = z.object({
  expression: z.string(),
});

const SuggestCompletionsSchema = z.object({
  partialExpression: z.string(),
  context: z.object({
    json: z.record(z.any()).optional(),
    nodes: z.record(z.any()).optional(),
  }),
});

// Register tools
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: 'get_node_parameters',
        description: 'Get node parameters with defaults and schema',
        inputSchema: {
          type: 'object',
          properties: {
            workflowId: { type: 'string' },
            nodeId: { type: 'string' },
          },
          required: ['workflowId', 'nodeId'],
        },
      },
      {
        name: 'update_node_parameter',
        description: 'Update a single node parameter (supports nested paths like "options.timeout")',
        inputSchema: {
          type: 'object',
          properties: {
            workflowId: { type: 'string' },
            nodeId: { type: 'string' },
            path: { type: 'string', description: 'Parameter path' },
            value: { description: 'New value' },
          },
          required: ['workflowId', 'nodeId', 'path', 'value'],
        },
      },
      {
        name: 'update_node_parameters',
        description: 'Update multiple node parameters at once',
        inputSchema: {
          type: 'object',
          properties: {
            workflowId: { type: 'string' },
            nodeId: { type: 'string' },
            parameters: { type: 'object', description: 'Parameters object' },
          },
          required: ['workflowId', 'nodeId', 'parameters'],
        },
      },
      {
        name: 'reset_parameter_to_default',
        description: 'Reset a parameter to its default value',
        inputSchema: {
          type: 'object',
          properties: {
            workflowId: { type: 'string' },
            nodeId: { type: 'string' },
            path: { type: 'string' },
          },
          required: ['workflowId', 'nodeId', 'path'],
        },
      },
      {
        name: 'get_parameter_schema',
        description: 'Get schema for a specific parameter',
        inputSchema: {
          type: 'object',
          properties: {
            nodeType: { type: 'string', description: 'Node type (e.g., n8n-nodes-base.code)' },
            parameterPath: { type: 'string', description: 'Parameter path' },
          },
          required: ['nodeType', 'parameterPath'],
        },
      },
      {
        name: 'validate_node',
        description: 'Validate node parameters against schema',
        inputSchema: {
          type: 'object',
          properties: {
            workflowId: { type: 'string' },
            nodeId: { type: 'string' },
          },
          required: ['workflowId', 'nodeId'],
        },
      },
      {
        name: 'get_node_code',
        description: 'Get JavaScript code from a Code node',
        inputSchema: {
          type: 'object',
          properties: {
            workflowId: { type: 'string' },
            nodeId: { type: 'string' },
          },
          required: ['workflowId', 'nodeId'],
        },
      },
      {
        name: 'update_node_code',
        description: 'Update JavaScript code in a Code node',
        inputSchema: {
          type: 'object',
          properties: {
            workflowId: { type: 'string' },
            nodeId: { type: 'string' },
            jsCode: { type: 'string', description: 'JavaScript code' },
          },
          required: ['workflowId', 'nodeId', 'jsCode'],
        },
      },
      {
        name: 'get_node_content',
        description: 'Get content from a StickyNote node',
        inputSchema: {
          type: 'object',
          properties: {
            workflowId: { type: 'string' },
            nodeId: { type: 'string' },
          },
          required: ['workflowId', 'nodeId'],
        },
      },
      {
        name: 'update_node_content',
        description: 'Update content in a StickyNote node',
        inputSchema: {
          type: 'object',
          properties: {
            workflowId: { type: 'string' },
            nodeId: { type: 'string' },
            content: { type: 'string', description: 'Markdown content' },
          },
          required: ['workflowId', 'nodeId', 'content'],
        },
      },
      {
        name: 'pin_node_data',
        description: 'Pin node output data to workflow (for testing)',
        inputSchema: {
          type: 'object',
          properties: {
            workflowId: { type: 'string' },
            nodeId: { type: 'string' },
            data: { description: 'Output data to pin' },
          },
          required: ['workflowId', 'nodeId', 'data'],
        },
      },
      {
        name: 'unpin_node_data',
        description: 'Remove pinned data from node',
        inputSchema: {
          type: 'object',
          properties: {
            workflowId: { type: 'string' },
            nodeId: { type: 'string' },
          },
          required: ['workflowId', 'nodeId'],
        },
      },
      {
        name: 'get_pinned_data',
        description: 'Get pinned data for workflow or specific node',
        inputSchema: {
          type: 'object',
          properties: {
            workflowId: { type: 'string' },
            nodeId: { type: 'string', description: 'Optional: specific node ID' },
          },
          required: ['workflowId'],
        },
      },
      {
        name: 'evaluate_expression',
        description: 'Evaluate n8n expression (e.g., {{ $json.field }})',
        inputSchema: {
          type: 'object',
          properties: {
            expression: { type: 'string', description: 'n8n expression to evaluate' },
            context: {
              type: 'object',
              properties: {
                json: { type: 'object', description: 'Previous node output' },
                nodes: { type: 'object', description: 'All node outputs' },
                pinData: { type: 'object', description: 'Pinned data' },
              },
            },
          },
          required: ['expression', 'context'],
        },
      },
      {
        name: 'validate_expression',
        description: 'Validate n8n expression syntax',
        inputSchema: {
          type: 'object',
          properties: {
            expression: { type: 'string' },
          },
          required: ['expression'],
        },
      },
      {
        name: 'suggest_completions',
        description: 'Get completion suggestions for expression editor',
        inputSchema: {
          type: 'object',
          properties: {
            partialExpression: { type: 'string' },
            context: {
              type: 'object',
              properties: {
                json: { type: 'object' },
                nodes: { type: 'object' },
              },
            },
          },
          required: ['partialExpression', 'context'],
        },
      },
    ],
  };
});

// Tool execution handler
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  try {
    switch (request.params.name) {
      case 'get_node_parameters': {
        const args = GetNodeParametersSchema.parse(request.params.arguments);
        const result = await parameterManager.getNodeParameters(args.workflowId, args.nodeId);
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        };
      }

      case 'update_node_parameter': {
        const args = UpdateNodeParameterSchema.parse(request.params.arguments);
        const result = await parameterManager.updateNodeParameter(args.workflowId, args.nodeId, args.path, args.value);
        return {
          content: [{ type: 'text', text: JSON.stringify(result) }],
        };
      }

      case 'update_node_parameters': {
        const args = UpdateNodeParametersSchema.parse(request.params.arguments);
        const result = await parameterManager.updateNodeParameters(args.workflowId, args.nodeId, args.parameters);
        return {
          content: [{ type: 'text', text: JSON.stringify(result) }],
        };
      }

      case 'reset_parameter_to_default': {
        const args = ResetParameterToDefaultSchema.parse(request.params.arguments);
        const result = await parameterManager.resetParameterToDefault(args.workflowId, args.nodeId, args.path);
        return {
          content: [{ type: 'text', text: JSON.stringify(result) }],
        };
      }

      case 'get_parameter_schema': {
        const args = GetParameterSchemaSchema.parse(request.params.arguments);
        const result = await parameterManager.getParameterSchema(args.nodeType, args.parameterPath);
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        };
      }

      case 'validate_node': {
        const args = ValidateNodeSchema.parse(request.params.arguments);
        const result = await parameterManager.validateNode(args.workflowId, args.nodeId);
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        };
      }

      case 'get_node_code': {
        const args = GetNodeCodeSchema.parse(request.params.arguments);
        const result = await nodeManager.getNodeCode(args.workflowId, args.nodeId);
        return {
          content: [{ type: 'text', text: JSON.stringify(result) }],
        };
      }

      case 'update_node_code': {
        const args = UpdateNodeCodeSchema.parse(request.params.arguments);
        const result = await nodeManager.updateNodeCode(args.workflowId, args.nodeId, args.jsCode);
        return {
          content: [{ type: 'text', text: JSON.stringify(result) }],
        };
      }

      case 'get_node_content': {
        const args = GetNodeContentSchema.parse(request.params.arguments);
        const result = await nodeManager.getNodeContent(args.workflowId, args.nodeId);
        return {
          content: [{ type: 'text', text: JSON.stringify(result) }],
        };
      }

      case 'update_node_content': {
        const args = UpdateNodeContentSchema.parse(request.params.arguments);
        const result = await nodeManager.updateNodeContent(args.workflowId, args.nodeId, args.content);
        return {
          content: [{ type: 'text', text: JSON.stringify(result) }],
        };
      }

      case 'pin_node_data': {
        const args = PinNodeDataSchema.parse(request.params.arguments);
        const result = await nodeManager.pinNodeData(args.workflowId, args.nodeId, args.data);
        return {
          content: [{ type: 'text', text: JSON.stringify(result) }],
        };
      }

      case 'unpin_node_data': {
        const args = UnpinNodeDataSchema.parse(request.params.arguments);
        const result = await nodeManager.unpinNodeData(args.workflowId, args.nodeId);
        return {
          content: [{ type: 'text', text: JSON.stringify(result) }],
        };
      }

      case 'get_pinned_data': {
        const args = GetPinnedDataSchema.parse(request.params.arguments);
        const result = await nodeManager.getPinnedData(args.workflowId, args.nodeId);
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        };
      }

      case 'evaluate_expression': {
        const args = EvaluateExpressionSchema.parse(request.params.arguments);
        const result = expressionEvaluator.evaluate(args.expression, args.context);
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        };
      }

      case 'validate_expression': {
        const args = ValidateExpressionSchema.parse(request.params.arguments);
        const result = expressionEvaluator.validateExpression(args.expression);
        return {
          content: [{ type: 'text', text: JSON.stringify(result) }],
        };
      }

      case 'suggest_completions': {
        const args = SuggestCompletionsSchema.parse(request.params.arguments);
        const result = expressionEvaluator.suggestCompletions(args.partialExpression, args.context);
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        };
      }

      default:
        throw new Error(`Unknown tool: ${request.params.name}`);
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    return {
      content: [{ type: 'text', text: `Error: ${errorMessage}` }],
      isError: true,
    };
  }
});

/**
 * RESOURCES - Read-only data access
 */
server.setRequestHandler(ListResourcesRequestSchema, async () => {
  return {
    resources: [
      {
        uri: 'vibeflow://node-defaults/{nodeType}',
        name: 'Node Defaults',
        description: 'Get defaults and schema for a node type',
        mimeType: 'application/json',
      },
    ],
  };
});

server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
  const uri = request.params.uri;

  try {
    // vibeflow://node-defaults/{nodeType}
    const nodeDefaultsMatch = uri.match(/^vibeflow:\/\/node-defaults\/(.+)$/);
    if (nodeDefaultsMatch) {
      const nodeType = decodeURIComponent(nodeDefaultsMatch[1]);
      const response = await fetch(`${CORE_API_URL}/nodes/${encodeURIComponent(nodeType)}/defaults`);

      if (!response.ok) {
        throw new Error(`Failed to get node defaults: ${response.statusText}`);
      }

      const defaults = await response.json();
      return {
        contents: [
          {
            uri,
            mimeType: 'application/json',
            text: JSON.stringify(defaults, null, 2),
          },
        ],
      };
    }

    throw new Error(`Unknown resource: ${uri}`);
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to read resource: ${errorMessage}`);
  }
});

/**
 * PROMPTS - Pre-written templates
 */
server.setRequestHandler(ListPromptsRequestSchema, async () => {
  return {
    prompts: [
      {
        name: 'update_code_node',
        description: 'Update code in a Code node',
        arguments: [
          { name: 'workflowId', description: 'Workflow ID', required: true },
          { name: 'nodeId', description: 'Node ID', required: true },
          { name: 'description', description: 'What the code should do', required: true },
        ],
      },
      {
        name: 'set_node_parameter',
        description: 'Set a specific parameter in a node',
        arguments: [
          { name: 'workflowId', description: 'Workflow ID', required: true },
          { name: 'nodeId', description: 'Node ID', required: true },
          { name: 'parameterPath', description: 'Parameter path', required: true },
          { name: 'value', description: 'New value', required: true },
        ],
      },
      {
        name: 'validate_workflow_nodes',
        description: 'Validate all nodes in a workflow',
        arguments: [{ name: 'workflowId', description: 'Workflow ID', required: true }],
      },
      {
        name: 'create_test_data',
        description: 'Pin test data to a node',
        arguments: [
          { name: 'workflowId', description: 'Workflow ID', required: true },
          { name: 'nodeId', description: 'Node ID', required: true },
          { name: 'description', description: 'Describe the test data', required: true },
        ],
      },
      {
        name: 'inspect_node',
        description: 'Get detailed information about a specific node',
        arguments: [
          { name: 'workflowId', description: 'Workflow ID', required: true },
          { name: 'nodeId', description: 'Node ID', required: true },
        ],
      },
      {
        name: 'find_nodes_by_type',
        description: 'Find all nodes of a specific type in a workflow',
        arguments: [
          { name: 'workflowId', description: 'Workflow ID', required: true },
          { name: 'nodeType', description: 'Node type (e.g., n8n-nodes-base.code)', required: true },
        ],
      },
    ],
  };
});

server.setRequestHandler(GetPromptRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  switch (name) {
    case 'update_code_node': {
      const workflowId = args?.workflowId;
      const nodeId = args?.nodeId;
      const description = args?.description;

      if (!workflowId || !nodeId || !description) {
        throw new Error('workflowId, nodeId, and description are required');
      }

      return {
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `Update the code in node ${nodeId} (workflow ${workflowId}) to: ${description}

Use the "update_node_code" tool with appropriate JavaScript code that:
1. Handles the input data correctly
2. Returns data in n8n format: [{ json: { ... } }]
3. Includes error handling
4. Is well-commented`,
            },
          },
        ],
      };
    }

    case 'set_node_parameter': {
      const workflowId = args?.workflowId;
      const nodeId = args?.nodeId;
      const parameterPath = args?.parameterPath;
      const value = args?.value;

      if (!workflowId || !nodeId || !parameterPath) {
        throw new Error('workflowId, nodeId, and parameterPath are required');
      }

      return {
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `Set parameter "${parameterPath}" to "${value}" in node ${nodeId} (workflow ${workflowId})

Use the "update_node_parameter" tool.`,
            },
          },
        ],
      };
    }

    case 'validate_workflow_nodes': {
      const workflowId = args?.workflowId;

      if (!workflowId) {
        throw new Error('workflowId is required');
      }

      return {
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `Validate all nodes in workflow ${workflowId}:
1. Get the workflow structure
2. For each node, call "validate_node"
3. Report any validation errors or warnings
4. Suggest fixes for any issues found`,
            },
          },
        ],
      };
    }

    case 'create_test_data': {
      const workflowId = args?.workflowId;
      const nodeId = args?.nodeId;
      const description = args?.description;

      if (!workflowId || !nodeId || !description) {
        throw new Error('workflowId, nodeId, and description are required');
      }

      return {
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `Create and pin test data for node ${nodeId} (workflow ${workflowId}):
Description: ${description}

Generate appropriate test data in n8n format: [[{ json: { ... } }]]
Use the "pin_node_data" tool to save it.`,
            },
          },
        ],
      };
    }

    case 'inspect_node': {
      const workflowId = args?.workflowId;
      const nodeId = args?.nodeId;

      if (!workflowId || !nodeId) {
        throw new Error('workflowId and nodeId are required');
      }

      return {
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `Provide detailed information about node ${nodeId} in workflow ${workflowId}:

1. Use get_node_parameters to get all parameters
2. If it's a Code node, use get_node_code to get the code
3. If it's a StickyNote, use get_node_content to get the content
4. Present the information in a friendly format:
   - 📝 Node name and type
   - ⚙️ Key parameters (don't show all, just important ones)
   - 📄 Code/content preview (if applicable)
   - 🔗 Connection points (inputs/outputs)

Be concise and highlight only the most important details!`,
            },
          },
        ],
      };
    }

    case 'find_nodes_by_type': {
      const workflowId = args?.workflowId;
      const nodeType = args?.nodeType;

      if (!workflowId || !nodeType) {
        throw new Error('workflowId and nodeType are required');
      }

      return {
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `Find all nodes of type "${nodeType}" in workflow ${workflowId}:

1. First, get the workflow using flow-editor's get_workflow tool
2. Filter nodes by type (check node.type field)
3. For each matching node, show:
   - 📝 Node name (node ID)
   - 📍 Position in workflow
4. Present results like:
   "Found 3 ${nodeType} nodes:
   📝 "Process Data" at position (250, 300)
   📝 "Transform Result" at position (400, 300)"

If no nodes found, suggest what the user might want to do next (e.g., "Would you like to add one?").`,
            },
          },
        ],
      };
    }

    default:
      throw new Error(`Unknown prompt: ${name}`);
  }
});

/**
 * Start server
 */
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);

  // Logging to stderr (stdout is reserved for MCP protocol)
  console.error('VibeFlow NodeEditor MCP Server running on stdio');
  console.error(`Config API URL: ${CONFIG_API_URL}`);
  console.error(`Core API URL: ${CORE_API_URL}`);
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
