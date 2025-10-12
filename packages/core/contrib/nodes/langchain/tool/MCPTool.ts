/**
 * MCP Tool Node - Generic connector for MCP (Model Context Protocol) servers
 *
 * Wraps MCP server tools as LangChain tools for use with AI Agent node.
 * Automatically discovers available tools from configured MCP servers.
 */

import { Tool } from "@langchain/core/tools";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import type { CallToolResultSchema } from "@modelcontextprotocol/sdk/types.js";
import { Node } from "../../base/Node.ts";
import type { IExecuteFunctions, INodeExecutionData, INodeTypeDescription } from "../../../../src/types/index.ts";

/**
 * MCP Server Configuration
 */
export interface MCPServerConfig {
  name: string;
  command: string;
  args: string[];
  env?: Record<string, string>;
}

/**
 * LangChain tool wrapper for MCP tool
 */
class MCPLangChainTool extends Tool {
  name: string;
  description: string;

  private client: Client;
  private toolName: string;
  private schema: any;

  constructor(
    client: Client,
    toolName: string,
    description: string,
    schema?: any
  ) {
    super();
    this.client = client;
    this.toolName = toolName;
    this.name = `mcp__${toolName}`;
    this.description = description || `MCP tool: ${toolName}`;
    this.schema = schema;
  }

  async _call(input: string | Record<string, any>): Promise<string> {
    try {
      // Parse input if it's JSON string
      let args: any;
      if (typeof input === 'string') {
        try {
          args = JSON.parse(input);
        } catch {
          // If not valid JSON, treat as plain string input
          args = { input };
        }
      } else {
        args = input;
      }

      console.log(`[MCPTool] Calling ${this.toolName} with args:`, args);

      const result = await this.client.callTool({
        name: this.toolName,
        arguments: args,
      });

      // Extract text content from result
      if (result.content && Array.isArray(result.content)) {
        const textContent = result.content
          .filter((c: any) => c.type === 'text')
          .map((c: any) => c.text)
          .join('\n');

        console.log(`[MCPTool] ${this.toolName} returned:`, textContent.substring(0, 200));
        return textContent;
      }

      return JSON.stringify(result);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error(`[MCPTool] Error calling ${this.toolName}:`, errorMessage);
      throw new Error(`MCP tool ${this.toolName} failed: ${errorMessage}`);
    }
  }
}

/**
 * MCP Tool Manager - manages connections to MCP servers and tool discovery
 */
export class MCPToolManager {
  private clients: Map<string, Client> = new Map();
  private transports: Map<string, StdioClientTransport> = new Map();

  /**
   * Connect to an MCP server
   */
  async connect(config: MCPServerConfig): Promise<void> {
    if (this.clients.has(config.name)) {
      console.log(`[MCPTool] Already connected to ${config.name}`);
      return;
    }

    console.log(`[MCPTool] Connecting to MCP server: ${config.name}`);
    console.log(`[MCPTool]   Command: ${config.command} ${config.args.join(' ')}`);

    try {
      const transport = new StdioClientTransport({
        command: config.command,
        args: config.args,
        env: config.env || {},
      });

      const client = new Client(
        {
          name: `vibeflow-mcp-${config.name}`,
          version: '1.0.0',
        },
        {
          capabilities: {},
        }
      );

      await client.connect(transport);

      this.clients.set(config.name, client);
      this.transports.set(config.name, transport);

      console.log(`[MCPTool] ✓ Connected to ${config.name}`);
    } catch (error) {
      console.error(`[MCPTool] ✗ Failed to connect to ${config.name}:`, error);
      throw error;
    }
  }

  /**
   * Disconnect from an MCP server
   */
  async disconnect(serverName: string): Promise<void> {
    const client = this.clients.get(serverName);
    const transport = this.transports.get(serverName);

    if (client) {
      await client.close();
      this.clients.delete(serverName);
    }

    if (transport) {
      await transport.close();
      this.transports.delete(serverName);
    }

    console.log(`[MCPTool] Disconnected from ${serverName}`);
  }

  /**
   * Disconnect from all MCP servers
   */
  async disconnectAll(): Promise<void> {
    const serverNames = Array.from(this.clients.keys());
    for (const serverName of serverNames) {
      await this.disconnect(serverName);
    }
  }

  /**
   * Get available tools from a connected MCP server
   */
  async getTools(serverName: string): Promise<Tool[]> {
    const client = this.clients.get(serverName);
    if (!client) {
      throw new Error(`Not connected to MCP server: ${serverName}`);
    }

    console.log(`[MCPTool] Discovering tools from ${serverName}...`);

    try {
      const response = await client.listTools();
      const tools: Tool[] = [];

      console.log(`[MCPTool] Found ${response.tools.length} tools in ${serverName}`);

      for (const toolDef of response.tools) {
        const tool = new MCPLangChainTool(
          client,
          toolDef.name,
          toolDef.description || `Tool from ${serverName}`,
          toolDef.inputSchema
        );
        tools.push(tool);

        console.log(`[MCPTool]   - ${toolDef.name}: ${toolDef.description}`);
      }

      return tools;
    } catch (error) {
      console.error(`[MCPTool] Error getting tools from ${serverName}:`, error);
      throw error;
    }
  }

  /**
   * Get all tools from all connected servers
   */
  async getAllTools(): Promise<Tool[]> {
    const allTools: Tool[] = [];

    for (const serverName of this.clients.keys()) {
      try {
        const tools = await this.getTools(serverName);
        allTools.push(...tools);
      } catch (error) {
        console.error(`[MCPTool] Failed to get tools from ${serverName}:`, error);
      }
    }

    console.log(`[MCPTool] Total tools available: ${allTools.length}`);
    return allTools;
  }

  /**
   * Check if server is connected
   */
  isConnected(serverName: string): boolean {
    return this.clients.has(serverName);
  }

  /**
   * Get list of connected servers
   */
  getConnectedServers(): string[] {
    return Array.from(this.clients.keys());
  }
}

/**
 * Default VibeFlow MCP servers configuration
 */
export const VIBEFLOW_MCP_SERVERS: MCPServerConfig[] = [
  {
    name: 'vibeflow-flow-editor',
    command: 'bun',
    args: ['run', '/Users/ultra/xp/vibeflow/packages/mcp/flow-editor/src/index.ts'],
    env: {
      CONFIG_API_URL: process.env.CONFIG_API_URL || 'http://localhost:7575',
    },
  },
  {
    name: 'vibeflow-node-editor',
    command: 'bun',
    args: ['run', '/Users/ultra/xp/vibeflow/packages/mcp/node-editor/src/index.ts'],
    env: {
      CONFIG_API_URL: process.env.CONFIG_API_URL || 'http://localhost:7575',
      CORE_API_URL: process.env.CORE_API_URL || 'http://localhost:7576',
    },
  },
  {
    name: 'vibeflow-executor',
    command: 'bun',
    args: ['run', '/Users/ultra/xp/vibeflow/packages/mcp/executor/src/index.ts'],
    env: {
      CONFIG_API_URL: process.env.CONFIG_API_URL || 'http://localhost:7575',
      CORE_API_URL: process.env.CORE_API_URL || 'http://localhost:7576',
    },
  },
];

/**
 * MCP Tool Node - n8n node for exposing MCP tools
 */
export class MCPToolNode extends Node {
  description: INodeTypeDescription = {
    displayName: 'MCP Tool',
    name: '@vibeflow/mcp-tool',
    icon: 'fa:plug',
    iconColor: 'blue',
    group: ['transform'],
    version: [1],
    description: 'Connect to MCP servers and expose their tools for AI Agent',
    defaults: {
      name: 'MCP Tool',
    },
    inputs: [],
    outputs: [{ type: 'ai_tool', displayName: 'Tool' }],
    properties: [
      {
        displayName: 'Server Configuration',
        name: 'serverConfig',
        type: 'options',
        default: 'vibeflow',
        options: [
          { name: 'VibeFlow Servers (All)', value: 'vibeflow' },
          { name: 'Flow Editor Only', value: 'flow-editor' },
          { name: 'Node Editor Only', value: 'node-editor' },
          { name: 'Executor Only', value: 'executor' },
          { name: 'Custom', value: 'custom' },
        ],
        description: 'Choose which MCP servers to connect to',
      },
      {
        displayName: 'Custom Server Name',
        name: 'customServerName',
        type: 'string',
        default: '',
        displayOptions: {
          show: {
            serverConfig: ['custom'],
          },
        },
      },
      {
        displayName: 'Custom Command',
        name: 'customCommand',
        type: 'string',
        default: 'bun',
        displayOptions: {
          show: {
            serverConfig: ['custom'],
          },
        },
      },
      {
        displayName: 'Custom Args',
        name: 'customArgs',
        type: 'string',
        default: '',
        description: 'Space-separated arguments',
        displayOptions: {
          show: {
            serverConfig: ['custom'],
          },
        },
      },
    ],
  };

  async execute(context: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const serverConfig = context.getNodeParameter('serverConfig', 0) as string;
    const manager = new MCPToolManager();

    try {
      let serversToConnect: MCPServerConfig[] = [];

      switch (serverConfig) {
        case 'vibeflow':
          serversToConnect = VIBEFLOW_MCP_SERVERS;
          break;
        case 'flow-editor':
          serversToConnect = [VIBEFLOW_MCP_SERVERS[0]];
          break;
        case 'node-editor':
          serversToConnect = [VIBEFLOW_MCP_SERVERS[1]];
          break;
        case 'executor':
          serversToConnect = [VIBEFLOW_MCP_SERVERS[2]];
          break;
        case 'custom': {
          const name = context.getNodeParameter('customServerName', 0) as string;
          const command = context.getNodeParameter('customCommand', 0) as string;
          const argsStr = context.getNodeParameter('customArgs', 0) as string;
          const args = argsStr.split(/\s+/).filter(a => a.length > 0);

          serversToConnect = [{
            name,
            command,
            args,
          }];
          break;
        }
      }

      // Connect to servers
      for (const config of serversToConnect) {
        await manager.connect(config);
      }

      // Get all tools
      const tools = await manager.getAllTools();

      console.log(`[MCPToolNode] Returning ${tools.length} tools as output`);

      // Return tools as ai_tool output
      return [[{
        json: {
          tools,
          serverConfig,
          connectedServers: manager.getConnectedServers(),
          toolCount: tools.length,
        },
      }]];

    } catch (error) {
      console.error('[MCPToolNode] Error:', error);
      throw error;
    } finally {
      // Cleanup: disconnect from all servers
      await manager.disconnectAll();
    }
  }

  /**
   * Supply data for ai_tool output type
   */
  async supplyData(context: IExecuteFunctions, itemIndex: number): Promise<any> {
    const serverConfig = context.getNodeParameter('serverConfig', itemIndex) as string;
    const manager = new MCPToolManager();

    try {
      let serversToConnect: MCPServerConfig[] = [];

      switch (serverConfig) {
        case 'vibeflow':
          serversToConnect = VIBEFLOW_MCP_SERVERS;
          break;
        case 'flow-editor':
          serversToConnect = [VIBEFLOW_MCP_SERVERS[0]];
          break;
        case 'node-editor':
          serversToConnect = [VIBEFLOW_MCP_SERVERS[1]];
          break;
        case 'executor':
          serversToConnect = [VIBEFLOW_MCP_SERVERS[2]];
          break;
        case 'custom': {
          const name = context.getNodeParameter('customServerName', itemIndex) as string;
          const command = context.getNodeParameter('customCommand', itemIndex) as string;
          const argsStr = context.getNodeParameter('customArgs', itemIndex) as string;
          const args = argsStr.split(/\s+/).filter(a => a.length > 0);

          serversToConnect = [{
            name,
            command,
            args,
          }];
          break;
        }
      }

      // Connect to servers
      for (const config of serversToConnect) {
        await manager.connect(config);
      }

      // Get all tools
      const tools = await manager.getAllTools();

      console.log(`[MCPToolNode] Supplying ${tools.length} tools for ai_tool connection`);

      // Return tools array directly for ai_tool connection
      return tools;

    } catch (error) {
      console.error('[MCPToolNode] Error in supplyData:', error);
      throw error;
    }
    // Note: We don't disconnect here as tools need to stay connected during agent execution
  }
}
