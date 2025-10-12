#!/usr/bin/env node
/**
 * FlowEditor MCP Server
 * Provides tools and resources for workflow structure management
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
import { FlowManager } from './FlowManager.js';

const CONFIG_API_URL = process.env.CONFIG_API_URL || 'http://localhost:7575';

// Initialize FlowManager
const flowManager = new FlowManager({ configApiUrl: CONFIG_API_URL });

// Create MCP Server
const server = new Server(
  {
    name: 'vibeflow-flow-editor',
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
 * TOOLS - Actions for workflow management
 */

// Tool schemas
const CreateWorkflowSchema = z.object({
  name: z.string().describe('Name of the new workflow'),
  settings: z.record(z.any()).optional().describe('Optional workflow settings'),
});

const GetWorkflowSchema = z.object({
  id: z.string().describe('Workflow ID'),
});

const UpdateWorkflowSchema = z.object({
  id: z.string().describe('Workflow ID'),
  partial: z.record(z.any()).describe('Partial workflow data to update'),
});

const DeleteWorkflowSchema = z.object({
  id: z.string().describe('Workflow ID'),
});

const AddNodeSchema = z.object({
  workflowId: z.string().describe('Workflow ID'),
  type: z.string().describe('Node type (e.g., n8n-nodes-base.code)'),
  position: z.tuple([z.number(), z.number()]).optional().describe('Node position [x, y]'),
  name: z.string().optional().describe('Optional custom node name'),
});

const DeleteNodeSchema = z.object({
  workflowId: z.string().describe('Workflow ID'),
  nodeId: z.string().describe('Node ID'),
});

const MoveNodeSchema = z.object({
  workflowId: z.string().describe('Workflow ID'),
  nodeId: z.string().describe('Node ID'),
  position: z.tuple([z.number(), z.number()]).describe('New position [x, y]'),
});

const MoveNodesSchema = z.object({
  workflowId: z.string().describe('Workflow ID'),
  positions: z.array(z.object({
    nodeId: z.string().describe('Node ID'),
    position: z.tuple([z.number(), z.number()]).describe('Position [x, y]'),
  })).describe('Array of node positions to update'),
});

const RenameNodeSchema = z.object({
  workflowId: z.string().describe('Workflow ID'),
  nodeId: z.string().describe('Node ID'),
  newName: z.string().describe('New node name'),
});

const DuplicateNodeSchema = z.object({
  workflowId: z.string().describe('Workflow ID'),
  nodeId: z.string().describe('Node ID to duplicate'),
});

const AddConnectionSchema = z.object({
  workflowId: z.string().describe('Workflow ID'),
  source: z.string().describe('Source node name'),
  target: z.string().describe('Target node name'),
  sourceIndex: z.number().optional().describe('Source output index (default: 0)'),
  targetIndex: z.number().optional().describe('Target input index (default: 0)'),
});

const DeleteConnectionSchema = z.object({
  workflowId: z.string().describe('Workflow ID'),
  source: z.string().describe('Source node name'),
  target: z.string().describe('Target node name'),
  sourceIndex: z.number().optional().describe('Source output index (default: 0)'),
  targetIndex: z.number().optional().describe('Target input index (default: 0)'),
});

const GetConnectionsSchema = z.object({
  workflowId: z.string().describe('Workflow ID'),
  nodeId: z.string().optional().describe('Optional: filter connections for specific node'),
});

const AutoLayoutSchema = z.object({
  workflowId: z.string().describe('Workflow ID'),
  algorithm: z.enum(['dagre', 'simple']).optional().describe('Layout algorithm (default: simple)'),
});

const GetNodePositionSchema = z.object({
  workflowId: z.string().describe('Workflow ID'),
  nodeId: z.string().describe('Node ID'),
});

// Register tools
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: 'create_workflow',
        description: 'Create a new workflow',
        inputSchema: {
          type: 'object',
          properties: {
            name: { type: 'string', description: 'Name of the new workflow' },
            settings: { type: 'object', description: 'Optional workflow settings' },
          },
          required: ['name'],
        },
      },
      {
        name: 'get_workflow',
        description: 'Get workflow by ID',
        inputSchema: {
          type: 'object',
          properties: {
            id: { type: 'string', description: 'Workflow ID' },
          },
          required: ['id'],
        },
      },
      {
        name: 'update_workflow',
        description: 'Update workflow (partial update)',
        inputSchema: {
          type: 'object',
          properties: {
            id: { type: 'string', description: 'Workflow ID' },
            partial: { type: 'object', description: 'Partial workflow data to update' },
          },
          required: ['id', 'partial'],
        },
      },
      {
        name: 'delete_workflow',
        description: 'Delete a workflow',
        inputSchema: {
          type: 'object',
          properties: {
            id: { type: 'string', description: 'Workflow ID' },
          },
          required: ['id'],
        },
      },
      {
        name: 'list_workflows',
        description: 'List all workflows',
        inputSchema: {
          type: 'object',
          properties: {},
        },
      },
      {
        name: 'add_node',
        description: 'Add a new node to workflow',
        inputSchema: {
          type: 'object',
          properties: {
            workflowId: { type: 'string', description: 'Workflow ID' },
            type: { type: 'string', description: 'Node type (e.g., n8n-nodes-base.code)' },
            position: { type: 'array', items: { type: 'number' }, description: 'Node position [x, y]' },
            name: { type: 'string', description: 'Optional custom node name' },
          },
          required: ['workflowId', 'type'],
        },
      },
      {
        name: 'delete_node',
        description: 'Delete a node from workflow',
        inputSchema: {
          type: 'object',
          properties: {
            workflowId: { type: 'string', description: 'Workflow ID' },
            nodeId: { type: 'string', description: 'Node ID' },
          },
          required: ['workflowId', 'nodeId'],
        },
      },
      {
        name: 'move_node',
        description: 'Move node to new position',
        inputSchema: {
          type: 'object',
          properties: {
            workflowId: { type: 'string', description: 'Workflow ID' },
            nodeId: { type: 'string', description: 'Node ID' },
            position: { type: 'array', items: { type: 'number' }, description: 'New position [x, y]' },
          },
          required: ['workflowId', 'nodeId', 'position'],
        },
      },
      {
        name: 'move_nodes',
        description: 'Move multiple nodes to new positions (batch update). Use this instead of calling move_node multiple times for better performance.',
        inputSchema: {
          type: 'object',
          properties: {
            workflowId: { type: 'string', description: 'Workflow ID' },
            positions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  nodeId: { type: 'string', description: 'Node ID' },
                  position: { type: 'array', items: { type: 'number' }, description: 'Position [x, y]' },
                },
                required: ['nodeId', 'position'],
              },
              description: 'Array of node positions to update',
            },
          },
          required: ['workflowId', 'positions'],
        },
      },
      {
        name: 'rename_node',
        description: 'Rename a node',
        inputSchema: {
          type: 'object',
          properties: {
            workflowId: { type: 'string', description: 'Workflow ID' },
            nodeId: { type: 'string', description: 'Node ID' },
            newName: { type: 'string', description: 'New node name' },
          },
          required: ['workflowId', 'nodeId', 'newName'],
        },
      },
      {
        name: 'duplicate_node',
        description: 'Duplicate an existing node',
        inputSchema: {
          type: 'object',
          properties: {
            workflowId: { type: 'string', description: 'Workflow ID' },
            nodeId: { type: 'string', description: 'Node ID to duplicate' },
          },
          required: ['workflowId', 'nodeId'],
        },
      },
      {
        name: 'add_connection',
        description: 'Add a connection between two nodes',
        inputSchema: {
          type: 'object',
          properties: {
            workflowId: { type: 'string', description: 'Workflow ID' },
            source: { type: 'string', description: 'Source node name' },
            target: { type: 'string', description: 'Target node name' },
            sourceIndex: { type: 'number', description: 'Source output index (default: 0)' },
            targetIndex: { type: 'number', description: 'Target input index (default: 0)' },
          },
          required: ['workflowId', 'source', 'target'],
        },
      },
      {
        name: 'delete_connection',
        description: 'Delete a connection between nodes',
        inputSchema: {
          type: 'object',
          properties: {
            workflowId: { type: 'string', description: 'Workflow ID' },
            source: { type: 'string', description: 'Source node name' },
            target: { type: 'string', description: 'Target node name' },
            sourceIndex: { type: 'number', description: 'Source output index (default: 0)' },
            targetIndex: { type: 'number', description: 'Target input index (default: 0)' },
          },
          required: ['workflowId', 'source', 'target'],
        },
      },
      {
        name: 'get_connections',
        description: 'Get all connections for workflow or specific node',
        inputSchema: {
          type: 'object',
          properties: {
            workflowId: { type: 'string', description: 'Workflow ID' },
            nodeId: { type: 'string', description: 'Optional: filter connections for specific node' },
          },
          required: ['workflowId'],
        },
      },
      {
        name: 'auto_layout',
        description: 'Automatically layout nodes in workflow',
        inputSchema: {
          type: 'object',
          properties: {
            workflowId: { type: 'string', description: 'Workflow ID' },
            algorithm: { type: 'string', enum: ['dagre', 'simple'], description: 'Layout algorithm (default: simple)' },
          },
          required: ['workflowId'],
        },
      },
      {
        name: 'get_node_position',
        description: 'Get position of a specific node',
        inputSchema: {
          type: 'object',
          properties: {
            workflowId: { type: 'string', description: 'Workflow ID' },
            nodeId: { type: 'string', description: 'Node ID' },
          },
          required: ['workflowId', 'nodeId'],
        },
      },
    ],
  };
});

// Tool execution handler
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  try {
    switch (request.params.name) {
      case 'create_workflow': {
        const args = CreateWorkflowSchema.parse(request.params.arguments);
        const result = await flowManager.createWorkflow(args.name, args.settings);
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        };
      }

      case 'get_workflow': {
        const args = GetWorkflowSchema.parse(request.params.arguments);
        const result = await flowManager.getWorkflow(args.id);
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        };
      }

      case 'update_workflow': {
        const args = UpdateWorkflowSchema.parse(request.params.arguments);
        const result = await flowManager.updateWorkflow(args.id, args.partial);
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        };
      }

      case 'delete_workflow': {
        const args = DeleteWorkflowSchema.parse(request.params.arguments);
        const result = await flowManager.deleteWorkflow(args.id);
        return {
          content: [{ type: 'text', text: JSON.stringify(result) }],
        };
      }

      case 'list_workflows': {
        const workflows = await flowManager.listWorkflows();
        // Return only essential info to reduce token usage
        const summary = workflows.map(w => ({
          id: w.id,
          name: w.name,
          active: w.active,
          nodeCount: w.nodes?.length || 0,
          connectionCount: Object.keys(w.connections || {}).length,
        }));
        return {
          content: [{ type: 'text', text: JSON.stringify(summary, null, 2) }],
        };
      }

      case 'add_node': {
        const args = AddNodeSchema.parse(request.params.arguments);
        const result = await flowManager.addNode(args.workflowId, args.type, args.position, args.name);
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        };
      }

      case 'delete_node': {
        const args = DeleteNodeSchema.parse(request.params.arguments);
        const result = await flowManager.deleteNode(args.workflowId, args.nodeId);
        return {
          content: [{ type: 'text', text: JSON.stringify(result) }],
        };
      }

      case 'move_node': {
        const args = MoveNodeSchema.parse(request.params.arguments);
        const result = await flowManager.moveNode(args.workflowId, args.nodeId, args.position);
        return {
          content: [{ type: 'text', text: JSON.stringify(result) }],
        };
      }

      case 'move_nodes': {
        const args = MoveNodesSchema.parse(request.params.arguments);
        const result = await flowManager.moveNodes(args.workflowId, args.positions);
        return {
          content: [{ type: 'text', text: JSON.stringify(result) }],
        };
      }

      case 'rename_node': {
        const args = RenameNodeSchema.parse(request.params.arguments);
        const result = await flowManager.renameNode(args.workflowId, args.nodeId, args.newName);
        return {
          content: [{ type: 'text', text: JSON.stringify(result) }],
        };
      }

      case 'duplicate_node': {
        const args = DuplicateNodeSchema.parse(request.params.arguments);
        const result = await flowManager.duplicateNode(args.workflowId, args.nodeId);
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        };
      }

      case 'add_connection': {
        const args = AddConnectionSchema.parse(request.params.arguments);
        const result = await flowManager.addConnection(
          args.workflowId,
          args.source,
          args.target,
          args.sourceIndex,
          args.targetIndex,
        );
        return {
          content: [{ type: 'text', text: JSON.stringify(result) }],
        };
      }

      case 'delete_connection': {
        const args = DeleteConnectionSchema.parse(request.params.arguments);
        const result = await flowManager.deleteConnection(
          args.workflowId,
          args.source,
          args.target,
          args.sourceIndex,
          args.targetIndex,
        );
        return {
          content: [{ type: 'text', text: JSON.stringify(result) }],
        };
      }

      case 'get_connections': {
        const args = GetConnectionsSchema.parse(request.params.arguments);
        const result = await flowManager.getConnections(args.workflowId, args.nodeId);
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
        };
      }

      case 'auto_layout': {
        const args = AutoLayoutSchema.parse(request.params.arguments);
        const result = await flowManager.autoLayout(args.workflowId, args.algorithm);
        return {
          content: [{ type: 'text', text: JSON.stringify(result) }],
        };
      }

      case 'get_node_position': {
        const args = GetNodePositionSchema.parse(request.params.arguments);
        const result = await flowManager.getNodePosition(args.workflowId, args.nodeId);
        return {
          content: [{ type: 'text', text: JSON.stringify(result) }],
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
        uri: 'vibeflow://workflows',
        name: 'All Workflows',
        description: 'List of all workflows',
        mimeType: 'application/json',
      },
    ],
  };
});

server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
  const uri = request.params.uri;

  try {
    if (uri === 'vibeflow://workflows') {
      const workflows = await flowManager.listWorkflows();
      return {
        contents: [
          {
            uri,
            mimeType: 'application/json',
            text: JSON.stringify(workflows, null, 2),
          },
        ],
      };
    }

    // vibeflow://workflow/{id}
    const workflowMatch = uri.match(/^vibeflow:\/\/workflow\/(.+)$/);
    if (workflowMatch) {
      const workflowId = workflowMatch[1];
      const workflow = await flowManager.getWorkflow(workflowId);
      return {
        contents: [
          {
            uri,
            mimeType: 'application/json',
            text: JSON.stringify(workflow, null, 2),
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
 * PROMPTS - Pre-written templates for common tasks
 */
server.setRequestHandler(ListPromptsRequestSchema, async () => {
  return {
    prompts: [
      {
        name: 'create_http_workflow',
        description: 'Create a simple HTTP request workflow',
        arguments: [
          {
            name: 'workflowName',
            description: 'Name of the workflow to create',
            required: true,
          },
          {
            name: 'apiUrl',
            description: 'API URL to call',
            required: true,
          },
        ],
      },
      {
        name: 'add_code_node_after',
        description: 'Add a Code node after a specific node',
        arguments: [
          {
            name: 'workflowId',
            description: 'Workflow ID',
            required: true,
          },
          {
            name: 'afterNodeId',
            description: 'Node ID to add after',
            required: true,
          },
        ],
      },
      {
        name: 'connect_nodes',
        description: 'Connect two nodes in a workflow',
        arguments: [
          {
            name: 'workflowId',
            description: 'Workflow ID',
            required: true,
          },
          {
            name: 'sourceNode',
            description: 'Source node name',
            required: true,
          },
          {
            name: 'targetNode',
            description: 'Target node name',
            required: true,
          },
        ],
      },
      {
        name: 'organize_workflow',
        description: 'Organize and layout workflow nodes',
        arguments: [
          {
            name: 'workflowId',
            description: 'Workflow ID',
            required: true,
          },
        ],
      },
      {
        name: 'analyze_workflow',
        description: 'Analyze workflow structure and provide detailed statistics',
        arguments: [
          {
            name: 'workflowId',
            description: 'Workflow ID to analyze',
            required: true,
          },
        ],
      },
      {
        name: 'format_workflow_list',
        description: 'Format list of workflows in a human-readable way',
        arguments: [],
      },
    ],
  };
});

server.setRequestHandler(GetPromptRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  switch (name) {
    case 'create_http_workflow': {
      const workflowName = args?.workflowName || 'New HTTP Workflow';
      const apiUrl = args?.apiUrl || 'https://api.example.com/data';

      return {
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `Create a workflow named "${workflowName}" that:
1. Starts with a Webhook node to trigger the workflow
2. Adds an HTTP Request node that calls ${apiUrl}
3. Adds a Code node to process the response
4. Connects all nodes in sequence
5. Auto-layouts the nodes for better visualization

Use the flow-editor tools to accomplish this.`,
            },
          },
        ],
      };
    }

    case 'add_code_node_after': {
      const workflowId = args?.workflowId;
      const afterNodeId = args?.afterNodeId;

      if (!workflowId || !afterNodeId) {
        throw new Error('workflowId and afterNodeId are required');
      }

      return {
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `In workflow ${workflowId}:
1. Get the position of node ${afterNodeId}
2. Add a new Code node positioned below it (offset y by 150)
3. Connect the original node to the new Code node
4. Return the new node details`,
            },
          },
        ],
      };
    }

    case 'connect_nodes': {
      const workflowId = args?.workflowId;
      const sourceNode = args?.sourceNode;
      const targetNode = args?.targetNode;

      if (!workflowId || !sourceNode || !targetNode) {
        throw new Error('workflowId, sourceNode, and targetNode are required');
      }

      return {
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `In workflow ${workflowId}, create a connection from "${sourceNode}" to "${targetNode}".`,
            },
          },
        ],
      };
    }

    case 'organize_workflow': {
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
              text: `Organize workflow ${workflowId} by applying auto-layout to arrange all nodes in a clear, readable structure.`,
            },
          },
        ],
      };
    }

    case 'analyze_workflow': {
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
              text: `Analyze workflow ${workflowId} and provide a detailed summary:

1. Use get_workflow to fetch the workflow data
2. Count total nodes and group by type
3. Count total connections
4. List all node types present
5. Check for any disconnected nodes (nodes with no connections)
6. Present the summary in a friendly format with emojis:
   - 📋 Workflow name
   - 🔢 Total nodes
   - 🔗 Total connections
   - 📝 Node types breakdown
   - ⚠️ Any issues found

Be concise and helpful!`,
            },
          },
        ],
      };
    }

    case 'format_workflow_list': {
      return {
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `List all workflows in a beautiful format:

1. Use list_workflows to get all workflows
2. For each workflow, show:
   - 📋 Workflow name (with ID in parentheses)
   - Show first 3-4 nodes if available
3. Group by:
   - ✅ Active workflows (if active field exists)
   - 📝 Draft/inactive workflows
4. Add total count at the end

Example format:
✅ **Active Workflows**
📋 "My API Flow" (flow-123)
   ↳ Contains: Webhook, HTTP Request, Code

📝 **Draft Workflows**
📋 "Test Flow" (test-456)
   ↳ Empty workflow

**Total:** 2 workflows`,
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
  console.error('VibeFlow FlowEditor MCP Server running on stdio');
  console.error(`Config API URL: ${CONFIG_API_URL}`);
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
