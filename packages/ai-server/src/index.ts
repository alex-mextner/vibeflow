/**
 * AI Server - SSE streaming with full chat history
 */

import Anthropic from '@anthropic-ai/sdk';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import type { Tool } from '@modelcontextprotocol/sdk/types.js';
import { ChatDatabase } from './database';

const PORT = parseInt(process.env.AI_SERVER_PORT || '7579');
const ANTHROPIC_API_KEY = process.env.ANTHROPIC_API_KEY;
const DB_PATH = process.env.AI_DB_PATH || './data/ai-chat.db';
const CONFIG_API_URL = process.env.CONFIG_API_URL || 'http://localhost:7575';

if (!ANTHROPIC_API_KEY) {
  console.error('❌ ANTHROPIC_API_KEY is required');
  process.exit(1);
}

const anthropic = new Anthropic({
  apiKey: ANTHROPIC_API_KEY,
  baseURL: 'https://api.z.ai/api/anthropic',
});
const db = new ChatDatabase(DB_PATH);

// MCP clients for VibeFlow tools
const mcpClients = new Map<string, Client>();
const mcpTools = new Map<string, Tool>();
const toolToServer = new Map<string, string>(); // Track which server provides which tool

async function initMcpClients() {
  const servers = [
    {
      name: 'vibeflow-flow-editor',
      command: 'bun',
      args: ['run', '/Users/ultra/xp/vibeflow/packages/mcp/flow-editor/src/index.ts'],
      env: { CONFIG_API_URL },
    },
    {
      name: 'vibeflow-node-editor',
      command: 'bun',
      args: ['run', '/Users/ultra/xp/vibeflow/packages/mcp/node-editor/src/index.ts'],
      env: { CONFIG_API_URL },
    },
    {
      name: 'vibeflow-executor',
      command: 'bun',
      args: ['run', '/Users/ultra/xp/vibeflow/packages/mcp/executor/src/index.ts'],
      env: { CONFIG_API_URL },
    },
    {
      name: 'vibeflow-ui',
      command: 'bun',
      args: ['run', '/Users/ultra/xp/vibeflow/packages/mcp/ui/src/index.ts'],
      env: { AI_SERVER_URL: `http://localhost:${PORT}` },
    },
  ];

  for (const server of servers) {
    try {
      const client = new Client(
        { name: 'vibeflow-ai-server', version: '1.0.0' },
        { capabilities: {} }
      );

      const transport = new StdioClientTransport({
        command: server.command,
        args: server.args,
        env: { ...process.env, ...server.env },
      });

      await client.connect(transport);
      mcpClients.set(server.name, client);

      // Load tools from this server
      const toolsList = await client.listTools();
      for (const tool of toolsList.tools) {
        mcpTools.set(tool.name, tool);
        toolToServer.set(tool.name, server.name); // Remember which server provides this tool
      }

      console.log(`✅ Connected to ${server.name} (${toolsList.tools.length} tools)`);
      console.log(`   Tools: ${toolsList.tools.map(t => t.name).join(', ')}`);
    } catch (error) {
      console.error(`❌ Failed to connect to ${server.name}:`, error);
    }
  }

  console.log(`\n📋 Total tools loaded: ${mcpTools.size}`);
  if (mcpTools.size === 0) {
    console.warn('⚠️  WARNING: No MCP tools loaded! AI will not be able to execute any operations.');
  }
}

// Initialize MCP clients on startup
await initMcpClients();

// CORS headers
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

// WebSocket data type
interface WebSocketData {
  type: 'operations' | 'commands';
}

// WebSocket clients for operation tracking (undo/redo)
const operationClients = new Set<any>();

// WebSocket clients for commands (navigation, queries)
const commandClients = new Set<any>();

function broadcastOperation(operation: any) {
  console.log(`[WS Operations] Broadcasting to ${operationClients.size} clients:`, operation.tool);
  const message = JSON.stringify(operation);
  for (const ws of operationClients) {
    try {
      ws.send(message);
    } catch (error) {
      console.error('[WS Operations] Failed to send to client:', error);
    }
  }
}

function broadcastCommand(command: any) {
  console.log(`[WS Commands] Broadcasting to ${commandClients.size} clients:`, command.tool);
  const message = JSON.stringify(command);
  for (const ws of commandClients) {
    try {
      ws.send(message);
    } catch (error) {
      console.error('[WS Commands] Failed to send to client:', error);
    }
  }
}

const server = Bun.serve<WebSocketData>({
  port: PORT,
  idleTimeout: 120, // 2 minutes for SSE streaming
  async fetch(req, server) {
    const url = new URL(req.url);

    // WebSocket upgrade for operation tracking (undo/redo)
    if (url.pathname === '/operations' && server.upgrade(req, { data: { type: 'operations' } })) {
      return; // Upgraded to WebSocket
    }

    // WebSocket upgrade for commands (navigation, queries)
    if (url.pathname === '/commands' && server.upgrade(req, { data: { type: 'commands' } })) {
      return; // Upgraded to WebSocket
    }

    // CORS preflight
    if (req.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    // === API Endpoints ===

    // Health check
    if (url.pathname === '/health') {
      return Response.json({ status: 'ok' }, { headers: corsHeaders });
    }

    // List loaded tools
    if (url.pathname === '/tools') {
      const tools = Array.from(mcpTools.values()).map(tool => ({
        name: tool.name,
        description: tool.description,
      }));
      return Response.json({
        count: tools.length,
        tools,
      }, { headers: corsHeaders });
    }

    // Create session
    if (url.pathname === '/sessions' && req.method === 'POST') {
      const body = await req.json() as { workflowId?: string; workflowName?: string };
      const session = db.createSession({
        id: crypto.randomUUID(),
        workflowId: body.workflowId,
        workflowName: body.workflowName,
      });

      return Response.json(session, { headers: corsHeaders });
    }

    // Get session
    if (url.pathname.match(/^\/sessions\/[^/]+$/) && req.method === 'GET') {
      const parts = url.pathname.split('/');
      const sessionId = parts[2];
      if (!sessionId) {
        return Response.json({ error: 'Invalid session ID' }, { status: 400, headers: corsHeaders });
      }

      const session = db.getSession(sessionId);
      if (!session) {
        return Response.json({ error: 'Session not found' }, { status: 404, headers: corsHeaders });
      }

      return Response.json(session, { headers: corsHeaders });
    }

    // List sessions
    if (url.pathname === '/sessions' && req.method === 'GET') {
      const sessions = db.listSessions();
      return Response.json(sessions, { headers: corsHeaders });
    }

    // Create new session
    if (url.pathname === '/sessions/new' && req.method === 'POST') {
      const newSessionId = `session-${Date.now()}`;
      const session = db.createSession({
        id: newSessionId,
        workflowId: null,
        workflowName: null,
      });
      console.log('[AI Server] Created new session:', newSessionId);
      return Response.json(session, { headers: corsHeaders });
    }

    // Get messages
    if (url.pathname.match(/^\/sessions\/[^/]+\/messages$/) && req.method === 'GET') {
      const parts = url.pathname.split('/');
      const sessionId = parts[2];
      if (!sessionId) {
        return Response.json({ error: 'Invalid session ID' }, { status: 400, headers: corsHeaders });
      }

      const messages = db.getMessages(sessionId);
      return Response.json(messages, { headers: corsHeaders });
    }

    // Get UI state
    if (url.pathname === '/ui-state' && req.method === 'GET') {
      const uiState = db.getUIState();
      return Response.json(uiState, { headers: corsHeaders });
    }

    // Update UI state (from frontend)
    if (url.pathname === '/ui-state' && req.method === 'POST') {
      const update = await req.json();
      console.log('[AI Server] Updating UI state:', update);

      db.updateUIState({
        activeWorkflowId: update.activeWorkflowId,
        activeWorkflowName: update.activeWorkflowName,
        selectedNodeIds: update.selectedNodeIds,
        selectedConnectionIds: update.selectedConnectionIds,
        openedNodeId: update.openedNodeId,
      });

      return Response.json({ success: true }, { headers: corsHeaders });
    }

    // Send UI command (for AI to control UI)
    if (url.pathname === '/ui-command' && req.method === 'POST') {
      const command = await req.json();
      console.log('[AI Server] Broadcasting UI command:', command);

      // Broadcast command to all connected command clients
      for (const client of commandClients) {
        client.send(JSON.stringify(command));
      }

      return Response.json({ success: true }, { headers: corsHeaders });
    }

    // Chat with SSE streaming
    if (url.pathname === '/chat' && req.method === 'POST') {
      return handleChatSSE(req);
    }

    return new Response('AI Server', { status: 200, headers: corsHeaders });
  },

  websocket: {
    open(ws) {
      const wsType = ws.data?.type || 'unknown';

      if (wsType === 'operations') {
        operationClients.add(ws);
        console.log(`[WS Operations] Client connected (total: ${operationClients.size})`);
      } else if (wsType === 'commands') {
        commandClients.add(ws);
        console.log(`[WS Commands] Client connected (total: ${commandClients.size})`);
      } else {
        console.warn(`[WS] Unknown client type: ${wsType}`);
      }
    },

    message(ws, message) {
      // WebSocket is only for sending from backend to frontend
      const wsType = ws.data?.type || 'unknown';
      console.log(`[WS ${wsType}] Received unexpected message from client:`, message.toString());
    },

    close(ws) {
      const wsType = ws.data?.type || 'unknown';

      if (wsType === 'operations') {
        operationClients.delete(ws);
        console.log(`[WS Operations] Client disconnected (total: ${operationClients.size})`);
      } else if (wsType === 'commands') {
        commandClients.delete(ws);
        console.log(`[WS Commands] Client disconnected (total: ${commandClients.size})`);
      }
    },
  },
});

async function handleChatSSE(req: Request): Promise<Response> {
  const body = await req.json() as {
    sessionId?: string;
    message: string;
    workflowId?: string;
    workflowName?: string;
  };

  const { message, workflowId, workflowName } = body;

  // Use or create default session
  const sessions = db.listSessions(1);
  let session = sessions.length > 0 ? sessions[0] : null;

  if (!session) {
    session = db.createSession({
      id: 'default-session',
      workflowId,
      workflowName,
    });
  } else {
    // Update workflow info if provided
    if (workflowId || workflowName) {
      db.updateSession(session.id, { workflowId, workflowName });
    }
  }

  const sessionId = session.id;

  // Save user message
  const userMessageId = crypto.randomUUID();
  db.addMessage({
    id: userMessageId,
    sessionId,
    role: 'user',
    content: message,
  });

  // Get conversation history and parse structured content
  const history = db.getMessages(sessionId);
  const messages = history.map(m => {
    // Parse content if it's a JSON string (for assistant messages with tool_use blocks)
    let content: any = m.content;
    try {
      const parsed = JSON.parse(m.content);
      // If parsed successfully and it's an array, use it (structured content)
      if (Array.isArray(parsed)) {
        content = parsed;
      }
    } catch {
      // If parsing fails, it's a plain string (user messages)
      content = m.content;
    }

    return {
      role: m.role as 'user' | 'assistant',
      content,
    };
  });

  // Build system prompt
  let systemMessage = 'You are a helpful AI assistant for VibeFlow workflow automation platform. ';
  systemMessage += 'IMPORTANT: Always respond in the same language as the user\'s message. ';
  systemMessage += '\n\n**WEB TOOLS**: You have web_search (for searching) and web_fetch (for fetching specific URLs). ';
  systemMessage += 'Use web_search to find current information, documentation, or answers. ';
  systemMessage += 'Use web_fetch to analyze specific webpages or documentation pages. ';
  systemMessage += '\n\n**WORKFLOW CONTEXT**: Use get_active_workflow tool to see which workflow is currently open in the UI. ';
  systemMessage += '\n\n**BATCH OPERATIONS**: Use move_nodes for multiple nodes at once. ';
  systemMessage += '\n\n**COMPLETION**: Never stop until the task is COMPLETELY finished. ';

  // Convert MCP tools to Anthropic format
  const anthropicTools: any[] = Array.from(mcpTools.values()).map(tool => ({
    name: tool.name,
    description: tool.description || '',
    input_schema: tool.inputSchema,
  }));

  // Add provider-defined tools: WebSearch and WebFetch
  // These are provider-defined but still need standard tool format
  anthropicTools.push({
    name: 'web_search',
    description: 'Search the web for current information. Returns search results with titles, URLs, and snippets.',
    input_schema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Search query'
        },
        allowed_domains: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional: Only search these domains'
        },
        blocked_domains: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional: Exclude these domains'
        }
      },
      required: ['query']
    }
  });

  anthropicTools.push({
    name: 'web_fetch',
    description: 'Fetch and analyze content from a specific webpage URL. Supports HTML pages and PDFs.',
    input_schema: {
      type: 'object',
      properties: {
        url: {
          type: 'string',
          description: 'URL to fetch'
        },
        prompt: {
          type: 'string',
          description: 'Optional: Specific question or instruction for analyzing the content'
        }
      },
      required: ['url']
    }
  });

  console.log(`[Chat] Sending ${anthropicTools.length} tools to Anthropic (${mcpTools.size} MCP + WebSearch + WebFetch)`);
  console.log('[Chat] First 3 MCP tools:', JSON.stringify(anthropicTools.slice(0, 3).map(t => ({ name: t.name, hasInputSchema: !!t.input_schema })), null, 2));
  console.log('[Chat] Last 2 provider tools:', JSON.stringify(anthropicTools.slice(-2).map(t => ({ type: t.type, max_uses: t.max_uses })), null, 2));

  // Find update_node_content specifically
  const updateNodeContentTool = anthropicTools.find(t => t.name === 'update_node_content');
  if (updateNodeContentTool) {
    console.log('[Chat] update_node_content tool details:', JSON.stringify(updateNodeContentTool, null, 2));
  } else {
    console.warn('[Chat] WARNING: update_node_content NOT found in anthropicTools array!');
  }

  // SSE stream
  const stream = new ReadableStream({
    async start(controller) {
      const encoder = new TextEncoder();

      function send(event: string, data: any) {
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      }

      // Keep-alive ping every 5 seconds to prevent timeout
      const keepAliveInterval = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(`: keep-alive\n\n`));
        } catch {
          clearInterval(keepAliveInterval);
        }
      }, 5000);

      try {
        let assistantMessage = '';
        let assistantMessageId = crypto.randomUUID();
        let iteration = 0;
        const maxIterations = 15;
        let conversationMessages = [...messages];

        while (iteration < maxIterations) {
          iteration++;

          console.log(`[Chat] Starting iteration ${iteration}, sending ${conversationMessages.length} messages to Claude`);

          let response;
          try {
            response = await anthropic.messages.create({
              model: 'glm-4.6',
              max_tokens: 4096,
              system: systemMessage,
              messages: conversationMessages as any,
              tools: anthropicTools.length > 0 ? anthropicTools : undefined,
              stream: true,
            }, {
              headers: {
                'anthropic-beta': 'web-fetch-2025-09-10',
              },
            });
          } catch (error) {
            console.error('[Chat] Error calling Anthropic API:', error);
            throw error;
          }

          let currentText = '';
          const contentBlocks: Array<{ type: string; text?: string; id?: string; name?: string; input?: any }> = [];
          const toolUses: Array<{ id: string; name: string; input: any }> = [];
          const currentToolUse: { id?: string; name?: string; input?: string } = {};

          // Stream response
          for await (const event of response) {
            if (event.type === 'content_block_start') {
              if (event.content_block.type === 'text') {
                send('text_start', {});
              } else if (event.content_block.type === 'tool_use') {
                currentToolUse.id = event.content_block.id;
                currentToolUse.name = event.content_block.name;
                currentToolUse.input = '';
                send('tool_start', {
                  id: event.content_block.id,
                  tool: event.content_block.name,
                });
              }
            }

            if (event.type === 'content_block_delta') {
              if (event.delta.type === 'text_delta') {
                currentText += event.delta.text;
                assistantMessage += event.delta.text;
                send('token', { text: event.delta.text });
              } else if (event.delta.type === 'input_json_delta') {
                // Accumulate tool input JSON
                if (currentToolUse.input !== undefined) {
                  currentToolUse.input += event.delta.partial_json;
                }
              }
            }

            if (event.type === 'content_block_stop') {
              // Finalize text block
              if (currentText) {
                contentBlocks.push({
                  type: 'text',
                  text: currentText,
                });
                currentText = '';
              }

              // Finalize tool use block
              if (currentToolUse.id && currentToolUse.name && currentToolUse.input !== undefined) {
                try {
                  const input = JSON.parse(currentToolUse.input);
                  toolUses.push({
                    id: currentToolUse.id,
                    name: currentToolUse.name,
                    input,
                  });
                  contentBlocks.push({
                    type: 'tool_use',
                    id: currentToolUse.id,
                    name: currentToolUse.name,
                    input,
                  });
                } catch (e) {
                  console.error('[AI Server] Failed to parse tool input:', e);
                }
                // Reset for next tool
                currentToolUse.id = undefined;
                currentToolUse.name = undefined;
                currentToolUse.input = undefined;
              }
            }
          }

          // Check if there are tool uses
          if (toolUses.length === 0) {
            // No more tools - done
            send('done', {});

            // Save assistant message with structured content
            db.addMessage({
              id: assistantMessageId,
              sessionId,
              role: 'assistant',
              content: JSON.stringify(contentBlocks),
            });

            break;
          }

          // Execute tools
          const toolResults: any[] = [];

          console.log(`[Chat] Claude wants to execute ${toolUses.length} tools:`, toolUses.map(tu => tu.name));

          for (const toolUse of toolUses) {
            console.log(`[Chat] Processing tool call: ${toolUse.name}`);

            // Check if this is a provider-defined tool (web_search, web_fetch)
            // These are handled automatically by Claude API, not via MCP
            const isProviderTool = toolUse.name === 'web_search' || toolUse.name === 'web_fetch';

            if (isProviderTool) {
              console.log(`[Chat] Skipping provider-defined tool: ${toolUse.name} (handled by Claude API)`);
              // Provider tools are handled by Claude - results come in the stream
              // We don't execute them via MCP, just log for transparency
              send('tool_call', {
                id: toolUse.id,
                tool: toolUse.name,
                input: toolUse.input,
              });
              continue;
            }

            send('tool_call', {
              id: toolUse.id,
              tool: toolUse.name,
              input: toolUse.input,
            });

            // Save tool call to DB
            const toolCallId = crypto.randomUUID();
            db.addToolCall({
              id: toolCallId,
              messageId: assistantMessageId,
              sessionId,
              tool: toolUse.name,
              input: JSON.stringify(toolUse.input),
              status: 'pending',
            });

            // Execute tool via MCP
            try {
              const result = await executeMCPTool(toolUse.name, toolUse.input);

              send('tool_result', {
                id: toolUse.id,
                tool: toolUse.name,
                result,
              });

              // Update tool call
              db.updateToolCall(toolCallId, {
                result: JSON.stringify(result),
                status: 'success',
              });

              // Broadcast to appropriate WS channel
              // UI commands are handled by MCP UI server via /ui-command HTTP endpoint
              // Only workflow operations need to be broadcast for undo/redo tracking
              const serverName = toolToServer.get(toolUse.name);
              const isUICommand = serverName === 'vibeflow-ui';

              if (!isUICommand) {
                // Only broadcast workflow operations (not UI commands)
                const eventData = {
                  type: 'tool_executed',
                  id: toolCallId,
                  tool: toolUse.name,
                  input: toolUse.input,
                  result,
                  timestamp: Date.now(),
                  sessionId,
                };

                console.log(`[Chat] Broadcasting workflow operation: ${toolUse.name}`);
                broadcastOperation(eventData);
              } else {
                console.log(`[Chat] UI command ${toolUse.name} handled by MCP UI server`);
              }

              toolResults.push({
                type: 'tool_result',
                tool_use_id: toolUse.id,
                content: JSON.stringify(result),
              });
            } catch (error) {
              const errorMsg = error instanceof Error ? error.message : String(error);

              send('tool_error', {
                id: toolUse.id,
                tool: toolUse.name,
                error: errorMsg,
              });

              db.updateToolCall(toolCallId, {
                result: JSON.stringify({ error: errorMsg }),
                status: 'error',
              });

              toolResults.push({
                type: 'tool_result',
                tool_use_id: toolUse.id,
                content: JSON.stringify({ error: errorMsg }),
                is_error: true,
              });
            }
          }

          // Save assistant message with tool_use blocks to database
          db.addMessage({
            id: assistantMessageId,
            sessionId,
            role: 'assistant',
            content: JSON.stringify(contentBlocks),
          });

          // Continue conversation with tool results
          conversationMessages.push({
            role: 'assistant',
            content: toolUses.map(tu => ({
              type: 'tool_use',
              id: tu.id,
              name: tu.name,
              input: tu.input,
            })) as any,
          });

          conversationMessages.push({
            role: 'user',
            content: toolResults as any,
          });

          // Save user message with tool_result blocks to database
          db.addMessage({
            id: crypto.randomUUID(),
            sessionId,
            role: 'user',
            content: JSON.stringify(toolResults),
          });

          // Generate new message ID for next iteration
          assistantMessageId = crypto.randomUUID();
        }

        clearInterval(keepAliveInterval);
        controller.close();
      } catch (error) {
        clearInterval(keepAliveInterval);
        send('error', {
          error: error instanceof Error ? error.message : String(error),
        });
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      ...corsHeaders,
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  });
}

// Execute MCP tool via MCP SDK
async function executeMCPTool(toolName: string, input: Record<string, unknown>): Promise<string> {
  console.log(`[executeMCPTool] Executing tool: ${toolName}`);
  console.log(`[executeMCPTool] Available tools in mcpTools:`, Array.from(mcpTools.keys()).slice(0, 5));

  const tool = mcpTools.get(toolName);
  if (!tool) {
    console.error(`[executeMCPTool] Tool ${toolName} NOT FOUND in mcpTools map!`);
    console.error(`[executeMCPTool] All available tools:`, Array.from(mcpTools.keys()));
    throw new Error(`Tool ${toolName} not found`);
  }

  console.log(`[executeMCPTool] Tool found in mcpTools, trying to execute via MCP clients...`);

  // Find which client owns this tool
  for (const client of mcpClients.values()) {
    try {
      const result = await client.callTool({ name: toolName, arguments: input });

      if (result.isError) {
        const content = result.content as Array<{ type: string; text?: string }>;
        throw new Error(content[0]?.text || 'Tool execution failed');
      }

      // Return the text content
      const content = result.content as Array<{ type: string; text?: string }>;
      return content[0]?.text || JSON.stringify(result.content);
    } catch (error) {
      // Try next client if this one doesn't have the tool
      if (error instanceof Error && (
        error.message.includes('not found') ||
        error.message.includes('Unknown tool')
      )) {
        continue;
      }
      throw error;
    }
  }

  throw new Error(`No MCP client found for tool ${toolName}`);
}

// Graceful shutdown - close all MCP clients
async function cleanup() {
  console.log('\n🧹 Cleaning up MCP clients...');
  for (const [name, client] of mcpClients.entries()) {
    try {
      await client.close();
      console.log(`✅ Closed ${name}`);
    } catch (error) {
      console.error(`❌ Failed to close ${name}:`, error);
    }
  }
  process.exit(0);
}

process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);
process.on('exit', () => {
  console.log('👋 AI Server stopped');
});

console.log(`🤖 AI Server running on http://localhost:${PORT}`);
console.log(`   Chat (SSE): POST http://localhost:${PORT}/chat`);
console.log(`   Sessions: GET/POST http://localhost:${PORT}/sessions`);
console.log(`   Database: ${DB_PATH}`);
