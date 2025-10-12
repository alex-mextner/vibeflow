/**
 * AI Chat Service - Standalone chat powered by Claude SDK with MCP tools
 *
 * Uses Anthropic Claude with VibeFlow MCP servers to help users
 * create and manage workflows through natural language.
 */

import Anthropic from '@anthropic-ai/sdk';
import { MCPToolManager, VIBEFLOW_MCP_SERVERS } from '../../contrib/nodes/langchain/tool/MCPTool.ts';

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface ChatOptions {
  workflowId?: string;
  workflowName?: string;
  selectedNodeId?: string;
  selectedNodeName?: string;
  selectedNodeType?: string;
  enableMcpTools?: boolean;
  mcpToolsConfig?: 'vibeflow' | 'flow-editor' | 'node-editor' | 'executor';
}

export interface ChatStreamChunk {
  type: 'text' | 'tool_use' | 'tool_result' | 'done' | 'error';
  data: any;
}

export class AIChatService {
  private anthropic: Anthropic;
  private mcpManager: MCPToolManager | null = null;

  constructor() {
    const apiKey = process.env.ANTHROPIC_API_KEY;
    if (!apiKey) {
      throw new Error('ANTHROPIC_API_KEY environment variable is required for AI Chat');
    }

    this.anthropic = new Anthropic({ apiKey });
  }

  /**
   * Initialize MCP tools
   */
  private async initMcpTools(config: string = 'vibeflow'): Promise<void> {
    if (this.mcpManager) return;

    this.mcpManager = new MCPToolManager();

    let serversToConnect = VIBEFLOW_MCP_SERVERS;

    // Filter servers based on config
    if (config === 'flow-editor') {
      serversToConnect = [VIBEFLOW_MCP_SERVERS[0]];
    } else if (config === 'node-editor') {
      serversToConnect = [VIBEFLOW_MCP_SERVERS[1]];
    } else if (config === 'executor') {
      serversToConnect = [VIBEFLOW_MCP_SERVERS[2]];
    }

    // Connect to MCP servers
    for (const serverConfig of serversToConnect) {
      await this.mcpManager.connect(serverConfig);
    }

    console.log('[AI Chat] MCP tools initialized:', this.mcpManager.getConnectedServers());
  }

  /**
   * Cleanup MCP connections
   */
  async cleanup(): Promise<void> {
    if (this.mcpManager) {
      await this.mcpManager.disconnectAll();
      this.mcpManager = null;
    }
  }

  /**
   * Chat with streaming response
   */
  async *chat(
    messages: ChatMessage[],
    options: ChatOptions = {}
  ): AsyncGenerator<ChatStreamChunk> {
    const {
      workflowId,
      workflowName,
      selectedNodeId,
      selectedNodeName,
      selectedNodeType,
      enableMcpTools = true,
      mcpToolsConfig = 'vibeflow'
    } = options;

    try {
      // Initialize MCP tools if enabled
      let anthropicTools: any[] = [];
      if (enableMcpTools) {
        await this.initMcpTools(mcpToolsConfig);
        const mcpTools = await this.mcpManager!.getAllTools();

        // Convert LangChain tools to Anthropic tool format
        anthropicTools = mcpTools.map(tool => ({
          name: tool.name.replace('mcp__', ''), // Remove mcp__ prefix
          description: tool.description,
          input_schema: tool.schema || {
            type: 'object',
            properties: {},
          },
        }));

        console.log(`[AI Chat] Loaded ${anthropicTools.length} MCP tools`);
      }

      // Build system message with context
      let systemMessage = 'You are a helpful AI assistant for VibeFlow workflow automation platform. ';

      if (workflowId) {
        systemMessage += `The user is currently editing workflow "${workflowName || workflowId}" (ID: ${workflowId}). `;
      }

      if (selectedNodeId) {
        systemMessage += `They have node "${selectedNodeName || selectedNodeId}" selected`;
        if (selectedNodeType) {
          systemMessage += ` (type: ${selectedNodeType})`;
        }
        systemMessage += '. ';
      }

      systemMessage += 'Use the available MCP tools to help the user create, modify, and execute workflows. Be concise and helpful. When user says "this workflow" or "this node", they refer to the current context mentioned above.';

      // Convert messages to Anthropic format
      const anthropicMessages = messages.map(msg => ({
        role: msg.role,
        content: msg.content,
      }));

      // Stream response from Claude
      const stream = await this.anthropic.messages.stream({
        model: 'claude-3-5-sonnet-20241022',
        max_tokens: 4096,
        system: systemMessage,
        messages: anthropicMessages,
        tools: anthropicTools.length > 0 ? anthropicTools : undefined,
      });

      // Process stream
      for await (const event of stream) {
        if (event.type === 'content_block_delta') {
          if (event.delta.type === 'text_delta') {
            yield {
              type: 'text',
              data: event.delta.text,
            };
          }
        } else if (event.type === 'content_block_start') {
          if (event.content_block.type === 'tool_use') {
            yield {
              type: 'tool_use',
              data: {
                id: event.content_block.id,
                name: event.content_block.name,
                input: event.content_block.input,
              },
            };

            // Execute tool
            try {
              const toolName = `mcp__${event.content_block.name}`;
              const tool = (await this.mcpManager!.getAllTools()).find(t => t.name === toolName);

              if (!tool) {
                throw new Error(`Tool ${toolName} not found`);
              }

              const result = await tool.invoke(event.content_block.input);

              yield {
                type: 'tool_result',
                data: {
                  id: event.content_block.id,
                  name: event.content_block.name,
                  result: result.substring(0, 500), // Truncate for display
                },
              };
            } catch (error) {
              yield {
                type: 'tool_result',
                data: {
                  id: event.content_block.id,
                  name: event.content_block.name,
                  error: error instanceof Error ? error.message : String(error),
                },
              };
            }
          }
        }
      }

      yield { type: 'done', data: {} };

    } catch (error) {
      console.error('[AI Chat] Error:', error);
      yield {
        type: 'error',
        data: {
          error: error instanceof Error ? error.message : String(error),
        },
      };
    } finally {
      // Cleanup MCP connections
      await this.cleanup();
    }
  }
}
