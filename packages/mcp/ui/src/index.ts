#!/usr/bin/env node
/**
 * UI MCP Server
 * Provides tools for UI state management and navigation
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';

const AI_SERVER_URL = process.env.AI_SERVER_URL || 'http://localhost:7579';

// UI State type
interface UIState {
  activeWorkflowId: string | null;
  activeWorkflowName: string | null;
  selectedNodeIds: string[];
  selectedConnectionIds: string[];
  openedNodeId: string | null;
}

// Create MCP Server
const server = new Server(
  {
    name: 'vibeflow-ui',
    version: '0.1.0',
  },
  {
    capabilities: {
      tools: {},
    },
  },
);

// Tool schemas
const GetActiveWorkflowSchema = z.object({});

const GetSelectedNodesSchema = z.object({});

const OpenWorkflowSchema = z.object({
  workflowId: z.string().describe('Workflow ID to open'),
});

const SelectNodesSchema = z.object({
  nodeIds: z.array(z.string()).describe('Array of node IDs to select'),
  replace: z.boolean().optional().describe('Replace current selection (default: true)'),
});

const SelectConnectionsSchema = z.object({
  connectionIds: z.array(z.string()).describe('Array of connection IDs to select'),
  replace: z.boolean().optional().describe('Replace current selection (default: true)'),
});

const SelectAllNodesSchema = z.object({});

const GetOpenedNodeSchema = z.object({});

/**
 * List available tools
 */
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: 'get_active_workflow',
        description: 'Get currently active workflow information (id, name)',
        inputSchema: {
          type: 'object',
          properties: {},
        },
      },
      {
        name: 'get_selected_nodes',
        description: 'Get currently selected nodes and connections',
        inputSchema: {
          type: 'object',
          properties: {},
        },
      },
      {
        name: 'get_opened_node',
        description: 'Get currently opened node in NodeEditor (null if no node is opened)',
        inputSchema: {
          type: 'object',
          properties: {},
        },
      },
      {
        name: 'open_workflow',
        description: 'Open/switch to a specific workflow in the UI',
        inputSchema: {
          type: 'object',
          properties: {
            workflowId: {
              type: 'string',
              description: 'Workflow ID to open',
            },
          },
          required: ['workflowId'],
        },
      },
      {
        name: 'select_nodes',
        description: 'Select one or more nodes in the workflow editor',
        inputSchema: {
          type: 'object',
          properties: {
            nodeIds: {
              type: 'array',
              items: { type: 'string' },
              description: 'Array of node IDs to select',
            },
            replace: {
              type: 'boolean',
              description: 'Replace current selection (default: true)',
            },
          },
          required: ['nodeIds'],
        },
      },
      {
        name: 'select_connections',
        description: 'Select one or more connections in the workflow editor',
        inputSchema: {
          type: 'object',
          properties: {
            connectionIds: {
              type: 'array',
              items: { type: 'string' },
              description: 'Array of connection IDs to select',
            },
            replace: {
              type: 'boolean',
              description: 'Replace current selection (default: true)',
            },
          },
          required: ['connectionIds'],
        },
      },
      {
        name: 'select_all_nodes',
        description: 'Select all nodes in the currently active workflow',
        inputSchema: {
          type: 'object',
          properties: {},
        },
      },
    ],
  };
});

/**
 * Handle tool calls
 */
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  switch (request.params.name) {
    case 'get_active_workflow': {
      const response = await fetch(`${AI_SERVER_URL}/ui-state`);
      if (!response.ok) {
        throw new Error(`Failed to get UI state: ${response.statusText}`);
      }
      const uiState = await response.json() as UIState;
      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            id: uiState.activeWorkflowId,
            name: uiState.activeWorkflowName,
          }, null, 2),
        }],
      };
    }

    case 'get_selected_nodes': {
      const response = await fetch(`${AI_SERVER_URL}/ui-state`);
      if (!response.ok) {
        throw new Error(`Failed to get UI state: ${response.statusText}`);
      }
      const uiState = await response.json() as UIState;
      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            nodeIds: uiState.selectedNodeIds,
            connectionIds: uiState.selectedConnectionIds,
          }, null, 2),
        }],
      };
    }

    case 'get_opened_node': {
      GetOpenedNodeSchema.parse(request.params.arguments);
      const response = await fetch(`${AI_SERVER_URL}/ui-state`);
      if (!response.ok) {
        throw new Error(`Failed to get UI state: ${response.statusText}`);
      }
      const uiState = await response.json() as UIState;
      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            openedNodeId: uiState.openedNodeId,
          }, null, 2),
        }],
      };
    }

    case 'open_workflow': {
      const args = OpenWorkflowSchema.parse(request.params.arguments);
      const response = await fetch(`${AI_SERVER_URL}/ui-command`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'open_workflow',
          workflowId: args.workflowId,
        }),
      });
      if (!response.ok) {
        throw new Error(`Failed to send command: ${response.statusText}`);
      }
      return {
        content: [{ type: 'text', text: JSON.stringify({ success: true }) }],
      };
    }

    case 'select_nodes': {
      const args = SelectNodesSchema.parse(request.params.arguments);
      const response = await fetch(`${AI_SERVER_URL}/ui-command`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'select_nodes',
          nodeIds: args.nodeIds,
          replace: args.replace ?? true,
        }),
      });
      if (!response.ok) {
        throw new Error(`Failed to send command: ${response.statusText}`);
      }
      return {
        content: [{ type: 'text', text: JSON.stringify({ success: true }) }],
      };
    }

    case 'select_connections': {
      const args = SelectConnectionsSchema.parse(request.params.arguments);
      const response = await fetch(`${AI_SERVER_URL}/ui-command`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'select_connections',
          connectionIds: args.connectionIds,
          replace: args.replace ?? true,
        }),
      });
      if (!response.ok) {
        throw new Error(`Failed to send command: ${response.statusText}`);
      }
      return {
        content: [{ type: 'text', text: JSON.stringify({ success: true }) }],
      };
    }

    case 'select_all_nodes': {
      SelectAllNodesSchema.parse(request.params.arguments);
      const response = await fetch(`${AI_SERVER_URL}/ui-command`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'select_all_nodes',
        }),
      });
      if (!response.ok) {
        throw new Error(`Failed to send command: ${response.statusText}`);
      }
      return {
        content: [{ type: 'text', text: JSON.stringify({ success: true }) }],
      };
    }

    default:
      throw new Error(`Unknown tool: ${request.params.name}`);
  }
});

// Start server
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('VibeFlow UI MCP Server running on stdio');
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
