#!/usr/bin/env node
/**
 * Executor MCP Server
 * Provides tools and resources for workflow execution and monitoring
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
import { ExecutionManager } from './ExecutionManager.js';

const CORE_API_URL = process.env.CORE_API_URL || 'http://localhost:7576';
const CONFIG_API_URL = process.env.CONFIG_API_URL || 'http://localhost:7575';

// Initialize ExecutionManager
const executionManager = new ExecutionManager({ coreApiUrl: CORE_API_URL, configApiUrl: CONFIG_API_URL });

// Create MCP Server
const server = new Server(
  {
    name: 'vibeflow-executor',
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
 * TOOLS - Execution control and monitoring
 */

// Tool schemas
const ExecuteWorkflowSchema = z.object({
  workflowId: z.string(),
  startNodeId: z.string().optional(),
  inputData: z.any().optional(),
});

const ExecuteNodeSchema = z.object({
  workflowId: z.string(),
  nodeId: z.string(),
  inputData: z.any().optional(),
});

const StopExecutionSchema = z.object({
  executionId: z.string(),
});

const ResumeExecutionSchema = z.object({
  executionId: z.string(),
  waitNodeData: z.any().optional(),
});

const GetExecutionStatusSchema = z.object({
  executionId: z.string(),
});

const GetExecutionResultSchema = z.object({
  executionId: z.string(),
});

const GetNodeOutputSchema = z.object({
  executionId: z.string(),
  nodeId: z.string(),
});

const ListExecutionsSchema = z.object({
  workflowId: z.string().optional(),
  status: z.string().optional(),
  limit: z.number().optional(),
});

const GetExecutionLogsSchema = z.object({
  executionId: z.string(),
  nodeId: z.string().optional(),
});

const TestNodeWithInputSchema = z.object({
  workflowId: z.string(),
  nodeId: z.string(),
  testInput: z.any(),
});

const DryRunWorkflowSchema = z.object({
  workflowId: z.string(),
  options: z
    .object({
      checkConnections: z.boolean().optional(),
      validateNodes: z.boolean().optional(),
    })
    .optional(),
});

const SearchNodesSchema = z.object({
  query: z.string(),
});

const GetNodeDefinitionSchema = z.object({
  nodeType: z.string(),
});

// Register tools
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: 'execute_workflow',
        description: 'Execute a workflow',
        inputSchema: {
          type: 'object',
          properties: {
            workflowId: { type: 'string', description: 'Workflow ID' },
            startNodeId: { type: 'string', description: 'Optional: start from specific node' },
            inputData: { description: 'Optional: input data for execution' },
          },
          required: ['workflowId'],
        },
      },
      {
        name: 'execute_node',
        description: 'Execute a single node (for testing)',
        inputSchema: {
          type: 'object',
          properties: {
            workflowId: { type: 'string', description: 'Workflow ID' },
            nodeId: { type: 'string', description: 'Node ID to execute' },
            inputData: { description: 'Optional: input data for node' },
          },
          required: ['workflowId', 'nodeId'],
        },
      },
      {
        name: 'stop_execution',
        description: 'Stop a running execution',
        inputSchema: {
          type: 'object',
          properties: {
            executionId: { type: 'string', description: 'Execution ID' },
          },
          required: ['executionId'],
        },
      },
      {
        name: 'resume_execution',
        description: 'Resume a paused execution (e.g., after Wait node)',
        inputSchema: {
          type: 'object',
          properties: {
            executionId: { type: 'string', description: 'Execution ID' },
            waitNodeData: { description: 'Optional: data to pass to Wait node' },
          },
          required: ['executionId'],
        },
      },
      {
        name: 'get_execution_status',
        description: 'Get current status of an execution',
        inputSchema: {
          type: 'object',
          properties: {
            executionId: { type: 'string', description: 'Execution ID' },
          },
          required: ['executionId'],
        },
      },
      {
        name: 'get_execution_result',
        description: 'Get result of a completed execution',
        inputSchema: {
          type: 'object',
          properties: {
            executionId: { type: 'string', description: 'Execution ID' },
          },
          required: ['executionId'],
        },
      },
      {
        name: 'get_node_output',
        description: 'Get output data for a specific node in execution',
        inputSchema: {
          type: 'object',
          properties: {
            executionId: { type: 'string', description: 'Execution ID' },
            nodeId: { type: 'string', description: 'Node ID' },
          },
          required: ['executionId', 'nodeId'],
        },
      },
      {
        name: 'list_executions',
        description: 'List recent executions',
        inputSchema: {
          type: 'object',
          properties: {
            workflowId: { type: 'string', description: 'Optional: filter by workflow' },
            status: { type: 'string', description: 'Optional: filter by status' },
            limit: { type: 'number', description: 'Optional: limit results (default: 50)' },
          },
        },
      },
      {
        name: 'get_execution_logs',
        description: 'Get execution logs',
        inputSchema: {
          type: 'object',
          properties: {
            executionId: { type: 'string', description: 'Execution ID' },
            nodeId: { type: 'string', description: 'Optional: filter logs for specific node' },
          },
          required: ['executionId'],
        },
      },
      {
        name: 'test_node_with_input',
        description: 'Test a node with specific input data',
        inputSchema: {
          type: 'object',
          properties: {
            workflowId: { type: 'string', description: 'Workflow ID' },
            nodeId: { type: 'string', description: 'Node ID' },
            testInput: { description: 'Test input data' },
          },
          required: ['workflowId', 'nodeId', 'testInput'],
        },
      },
      {
        name: 'dry_run_workflow',
        description: 'Validate workflow without executing (dry run)',
        inputSchema: {
          type: 'object',
          properties: {
            workflowId: { type: 'string', description: 'Workflow ID' },
            options: {
              type: 'object',
              properties: {
                checkConnections: { type: 'boolean', description: 'Check connection validity' },
                validateNodes: { type: 'boolean', description: 'Validate node configurations' },
              },
            },
          },
          required: ['workflowId'],
        },
      },
      {
        name: 'list_available_nodes',
        description: 'List all available node types',
        inputSchema: {
          type: 'object',
          properties: {},
        },
      },
      {
        name: 'get_node_definition',
        description: 'Get definition for a specific node type',
        inputSchema: {
          type: 'object',
          properties: {
            nodeType: { type: 'string', description: 'Node type (e.g., n8n-nodes-base.code)' },
          },
          required: ['nodeType'],
        },
      },
      {
        name: 'search_store_nodes',
        description: `🔍 Search available node types in the node store (NOT workflow nodes)

RETURNS: [{ type: "n8n-nodes-base.code", category: "logic", score: 100 }, ...]

HOW TO USE:
1. Search by keyword: query="http" → finds HTTP Request node type
2. Search by category: query="trigger" → finds all webhook/timer types
3. Fuzzy search: query="telegr" → finds Telegram node type
4. List all: query="" → returns all available node types with categories

CATEGORIES (use as search queries):
• trigger - Webhooks, timers
• action - HTTP, Telegram, Brave Search
• ai - LangChain, LLM, agents, embeddings
• logic - Code, If, Switch
• data - Split, Markdown, Filter
• flow-control - Wait, Delay
• automation - Playwright

EXAMPLES:
query="code" → { type: "n8n-nodes-base.code", category: "logic", score: 100 }
query="webhook" → All webhook node types (high scores first)
query="langchain" → All AI/LangChain node types
query="trigger" → All trigger category node types
query="" → ALL available node types (26+) grouped by category

💡 TIP: Use .type from results to add nodes to workflows via flow-editor tools`,
        inputSchema: {
          type: 'object',
          properties: {
            query: {
              type: 'string',
              description: 'Search query (keyword, partial name, or category). Empty = list all nodes.',
            },
          },
          required: ['query'],
        },
      },
    ],
  };
});

// Tool execution handler
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  try {
    switch (request.params.name) {
      case 'execute_workflow': {
        const args = ExecuteWorkflowSchema.parse(request.params.arguments);
        const result = await executionManager.executeWorkflow(args.workflowId, {
          startNodeId: args.startNodeId,
          inputData: args.inputData,
        });
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        };
      }

      case 'execute_node': {
        const args = ExecuteNodeSchema.parse(request.params.arguments);
        const result = await executionManager.executeNode(args.workflowId, args.nodeId, args.inputData);
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        };
      }

      case 'stop_execution': {
        const args = StopExecutionSchema.parse(request.params.arguments);
        const result = await executionManager.stopExecution(args.executionId);
        return {
          content: [{ type: 'text', text: JSON.stringify(result) }],
        };
      }

      case 'resume_execution': {
        const args = ResumeExecutionSchema.parse(request.params.arguments);
        const result = await executionManager.resumeExecution(args.executionId, args.waitNodeData);
        return {
          content: [{ type: 'text', text: JSON.stringify(result) }],
        };
      }

      case 'get_execution_status': {
        const args = GetExecutionStatusSchema.parse(request.params.arguments);
        const result = await executionManager.getExecutionStatus(args.executionId);
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        };
      }

      case 'get_execution_result': {
        const args = GetExecutionResultSchema.parse(request.params.arguments);
        const result = await executionManager.getExecutionResult(args.executionId);
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        };
      }

      case 'get_node_output': {
        const args = GetNodeOutputSchema.parse(request.params.arguments);
        const result = await executionManager.getNodeOutput(args.executionId, args.nodeId);
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        };
      }

      case 'list_executions': {
        const args = ListExecutionsSchema.parse(request.params.arguments);
        const result = await executionManager.listExecutions(args.workflowId, args.status, args.limit);
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        };
      }

      case 'get_execution_logs': {
        const args = GetExecutionLogsSchema.parse(request.params.arguments);
        const result = await executionManager.getExecutionLogs(args.executionId, args.nodeId);
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        };
      }

      case 'test_node_with_input': {
        const args = TestNodeWithInputSchema.parse(request.params.arguments);
        const result = await executionManager.testNodeWithInput(args.workflowId, args.nodeId, args.testInput);
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        };
      }

      case 'dry_run_workflow': {
        const args = DryRunWorkflowSchema.parse(request.params.arguments);
        const result = await executionManager.dryRunWorkflow(args.workflowId, args.options);
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        };
      }

      case 'list_available_nodes': {
        const result = await executionManager.listAvailableNodes();
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        };
      }

      case 'get_node_definition': {
        const args = GetNodeDefinitionSchema.parse(request.params.arguments);
        const result = await executionManager.getNodeDefinition(args.nodeType);
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        };
      }

      case 'search_store_nodes': {
        const args = SearchNodesSchema.parse(request.params.arguments);
        const result = await executionManager.searchNodes(args.query);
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
 * RESOURCES - Read-only execution data
 */
server.setRequestHandler(ListResourcesRequestSchema, async () => {
  return {
    resources: [
      {
        uri: 'vibeflow://executions',
        name: 'Recent Executions',
        description: 'List of recent workflow executions',
        mimeType: 'application/json',
      },
      {
        uri: 'vibeflow://nodes',
        name: 'Available Nodes',
        description: 'List of all available node types',
        mimeType: 'application/json',
      },
    ],
  };
});

server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
  const uri = request.params.uri;

  try {
    if (uri === 'vibeflow://executions') {
      const executions = await executionManager.listExecutions();
      return {
        contents: [
          {
            uri,
            mimeType: 'application/json',
            text: JSON.stringify(executions, null, 2),
          },
        ],
      };
    }

    if (uri === 'vibeflow://nodes') {
      const nodes = await executionManager.listAvailableNodes();
      return {
        contents: [
          {
            uri,
            mimeType: 'application/json',
            text: JSON.stringify(nodes, null, 2),
          },
        ],
      };
    }

    // vibeflow://execution/{id}
    const executionMatch = uri.match(/^vibeflow:\/\/execution\/(.+)$/);
    if (executionMatch) {
      const executionId = executionMatch[1];
      const result = await executionManager.getExecutionResult(executionId);
      return {
        contents: [
          {
            uri,
            mimeType: 'application/json',
            text: JSON.stringify(result, null, 2),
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
 * PROMPTS - Execution templates
 */
server.setRequestHandler(ListPromptsRequestSchema, async () => {
  return {
    prompts: [
      {
        name: 'run_workflow',
        description: 'Execute a workflow and monitor progress',
        arguments: [{ name: 'workflowId', description: 'Workflow ID', required: true }],
      },
      {
        name: 'test_node',
        description: 'Test a node with sample data',
        arguments: [
          { name: 'workflowId', description: 'Workflow ID', required: true },
          { name: 'nodeId', description: 'Node ID', required: true },
        ],
      },
      {
        name: 'debug_execution',
        description: 'Debug a failed execution',
        arguments: [{ name: 'executionId', description: 'Execution ID', required: true }],
      },
      {
        name: 'validate_workflow',
        description: 'Validate workflow before running',
        arguments: [{ name: 'workflowId', description: 'Workflow ID', required: true }],
      },
      {
        name: 'show_execution_history',
        description: 'Show recent execution history with stats',
        arguments: [
          { name: 'workflowId', description: 'Optional: filter by workflow ID', required: false },
          { name: 'limit', description: 'Number of executions to show (default: 10)', required: false },
        ],
      },
    ],
  };
});

server.setRequestHandler(GetPromptRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  switch (name) {
    case 'run_workflow': {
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
              text: `Execute workflow ${workflowId} and monitor its progress:
1. Use "execute_workflow" to start execution
2. Get the executionId from response
3. Poll "get_execution_status" to check progress
4. When status is "completed", use "get_execution_result" to get final result
5. If status is "error", check logs with "get_execution_logs"
6. Report execution status and results`,
            },
          },
        ],
      };
    }

    case 'test_node': {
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
              text: `Test node ${nodeId} in workflow ${workflowId}:
1. Create sample test data appropriate for this node type
2. Use "test_node_with_input" with the test data
3. Analyze the output
4. Report execution time and results
5. Suggest any issues or improvements`,
            },
          },
        ],
      };
    }

    case 'debug_execution': {
      const executionId = args?.executionId;
      if (!executionId) {
        throw new Error('executionId is required');
      }

      return {
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `Debug failed execution ${executionId}:
1. Get execution result with "get_execution_result"
2. Check which nodes failed (nodeStates)
3. Get logs with "get_execution_logs"
4. Analyze error messages
5. Identify root cause
6. Suggest fixes`,
            },
          },
        ],
      };
    }

    case 'validate_workflow': {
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
              text: `Validate workflow ${workflowId} before execution:
1. Run "dry_run_workflow" with full validation
2. Check execution plan for logical issues
3. Verify all connections are valid
4. Check for missing required parameters
5. Report validation results
6. If valid, suggest next steps to execute`,
            },
          },
        ],
      };
    }

    case 'show_execution_history': {
      const workflowId = args?.workflowId;
      const limit = args?.limit || 10;

      return {
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `Show execution history${workflowId ? ` for workflow ${workflowId}` : ' (all workflows)'}:

1. Use list_executions${workflowId ? ` with workflowId="${workflowId}"` : ''} and limit=${limit}
2. For each execution, show:
   - 🔄 Execution ID (truncated)
   - 📋 Workflow name (if available)
   - Status: ✅ completed, ❌ error, ⏸️ waiting, 🔄 running
   - ⏱️ Start time (human-readable)
3. Calculate stats:
   - Total executions shown
   - Success rate (percentage)
   - Most recent status
4. Present in a table-like format:

**Recent Executions:**
✅ exec_abc... | "My Workflow" | Completed | 2 minutes ago
❌ exec_def... | "Test Flow" | Error | 5 minutes ago

**Stats:**
Total: 10 executions
Success rate: 80%

If there are failed executions, suggest: "Use debug_execution to investigate errors."`,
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
  console.error('VibeFlow Executor MCP Server running on stdio');
  console.error(`Core API URL: ${CORE_API_URL}`);
  console.error(`Config API URL: ${CONFIG_API_URL}`);
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
