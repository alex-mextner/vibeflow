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
      systemMessage += 'IMPORTANT: Always respond in the same language as the user\'s message. If the user writes in Russian, respond in Russian. If in English, respond in English. ';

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

      systemMessage += 'Use the available MCP tools to help the user create, modify, and execute workflows. ';
      systemMessage += '\n\n**IMPORTANT BATCH OPERATIONS**: When moving multiple nodes, ALWAYS use move_nodes tool instead of calling move_node multiple times. This is much faster and more efficient. ';
      systemMessage += 'For example, to arrange 5 nodes in a circle, calculate all positions first, then call move_nodes once with all positions.\n\n';
      systemMessage += '**IMPORTANT COMPLETION RULE**: Never stop or give a final response until you have COMPLETELY finished the requested task. ';
      systemMessage += 'If user asks to arrange 10 nodes, you must arrange ALL 10 nodes, not just some of them. ';
      systemMessage += 'If you need to perform multiple operations (e.g., get workflow, then move nodes, then report results), complete ALL steps before responding. ';
      systemMessage += 'Do not give partial results or say "I can help with that" without actually doing the work.\n\n';
      systemMessage += '**IMPORTANT PARAMETER EDITING RULE**: Before modifying ANY node parameter, you MUST first call get_node_parameters tool to understand:\n';
      systemMessage += '- Available parameter names and their exact paths\n';
      systemMessage += '- Parameter types (string, number, boolean, enum, etc.)\n';
      systemMessage += '- Valid value ranges (min/max for numbers, enum options for enums)\n';
      systemMessage += '- Default values\n';
      systemMessage += '- Required fields\n\n';
      systemMessage += 'For example, if user asks to "change sticky note color to red":\n';
      systemMessage += '1. First call: get_node_parameters(workflowId, nodeId) to see available color options\n';
      systemMessage += '2. Check the properties array for the "color" parameter\n';
      systemMessage += '3. Look at parameter.options array to see valid enum values (e.g., [{name: "Red", value: "#ff0000"}, ...])\n';
      systemMessage += '4. Then call: update_node_parameter(workflowId, nodeId, "color", "#ff0000")\n\n';
      systemMessage += 'Never guess parameter names or values - always fetch the schema first!\n\n';
      systemMessage += 'After executing tools, always explain the results in human-readable format with emojis (📋 for workflows, 📝 for nodes, ✅ for success, ❌ for errors). ';
      systemMessage += 'Don\'t just repeat raw JSON - interpret it for the user in a friendly way. ';
      systemMessage += 'Be concise and helpful. When user says "this workflow" or "this node", they refer to the current context mentioned above.';

      // Convert messages to Anthropic format
      let anthropicMessages: any[] = messages.map(msg => ({
        role: msg.role,
        content: msg.content,
      }));

      // Tool calling loop - continue until Claude gives a final text response
      let maxIterations = 15; // Allow multiple tool calls for complex operations
      let iteration = 0;

      while (iteration < maxIterations) {
        iteration++;

        // Create streaming request to Claude
        const response = await this.anthropic.messages.create({
          model: 'claude-3-5-sonnet-20241022',
          max_tokens: 4096,
          system: systemMessage,
          messages: anthropicMessages,
          tools: anthropicTools.length > 0 ? anthropicTools : undefined,
        });

        // Check if Claude wants to use tools
        const toolUseBlocks = response.content.filter(block => block.type === 'tool_use');
        const textBlocks = response.content.filter(block => block.type === 'text');

        // Stream text blocks if any
        for (const block of textBlocks) {
          if (block.type === 'text') {
            yield {
              type: 'text',
              data: block.text,
            };
          }
        }

        // If no tool use, we're done
        if (toolUseBlocks.length === 0) {
          break;
        }

        // Execute all tools
        const toolResults: any[] = [];

        for (const toolUse of toolUseBlocks) {
          if (toolUse.type !== 'tool_use') continue;

          // Notify UI about tool use
          yield {
            type: 'tool_use',
            data: {
              id: toolUse.id,
              name: toolUse.name,
              input: toolUse.input,
            },
          };

          // Execute tool
          try {
            const toolName = `mcp__${toolUse.name}`;
            const tool = (await this.mcpManager!.getAllTools()).find(t => t.name === toolName);

            if (!tool) {
              throw new Error(`Tool ${toolName} not found`);
            }

            const result = await tool.invoke(toolUse.input);

            // Notify UI about result (full result)
            yield {
              type: 'tool_result',
              data: {
                id: toolUse.id,
                name: toolUse.name,
                result: result,
              },
            };

            // Store full result for Claude
            toolResults.push({
              type: 'tool_result',
              tool_use_id: toolUse.id,
              content: result,
            });

          } catch (error) {
            const errorMessage = error instanceof Error ? error.message : String(error);

            // Notify UI about error
            yield {
              type: 'tool_result',
              data: {
                id: toolUse.id,
                name: toolUse.name,
                error: errorMessage,
              },
            };

            // Store error for Claude
            toolResults.push({
              type: 'tool_result',
              tool_use_id: toolUse.id,
              content: `Error: ${errorMessage}`,
              is_error: true,
            });
          }
        }

        // Add Claude's response and tool results to conversation history
        anthropicMessages.push({
          role: 'assistant',
          content: response.content,
        });

        anthropicMessages.push({
          role: 'user',
          content: toolResults,
        });

        // Continue loop - Claude will analyze results and respond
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
