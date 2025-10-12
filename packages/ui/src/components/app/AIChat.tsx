/**
 * AI Chat Component - Connected to AI Agent with MCP Tools
 *
 * Allows users to interact with workflows using natural language.
 * Powered by AI Agent with VibeFlow MCP tools for workflow management.
 */

import { useState, useRef, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { cn } from '@/lib/utils';
import { Loader2, Send, Sparkles, Wrench, CheckCircle2, XCircle } from 'lucide-react';
import './AIChat.css';

export interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: Date;
  toolCalls?: ToolCall[];
  error?: string;
}

export interface ToolCall {
  tool: string;
  input: Record<string, any>;
  result?: string;
  status: 'pending' | 'success' | 'error';
}

interface AIChatProps {
  workflowId?: string;
  workflowName?: string;
  selectedNodeId?: string;
  selectedNodeName?: string;
  selectedNodeType?: string;
  onWorkflowChange?: () => void;
  className?: string;
}

export function AIChat({
  workflowId,
  workflowName,
  selectedNodeId,
  selectedNodeName,
  selectedNodeType,
  onWorkflowChange,
  className
}: AIChatProps) {
  // Build initial greeting with context
  const initialGreeting = (() => {
    let greeting = 'Hi! I can help you create and manage workflows.';

    if (workflowId && workflowName) {
      greeting += `\n\nYou're currently editing workflow "${workflowName}" (${workflowId}).`;
    }

    if (selectedNodeId && selectedNodeName) {
      greeting += `\nYou have node "${selectedNodeName}" selected${selectedNodeType ? ` (type: ${selectedNodeType})` : ''}.`;
    }

    greeting += '\n\nTry asking me:\n- "Add a code node"\n- "What can this node do?"\n- "Connect this node to..."\n- "Execute this workflow"';

    return greeting;
  })();

  const [messages, setMessages] = useState<Message[]>([
    {
      id: '0',
      role: 'assistant',
      content: initialGreeting,
      timestamp: new Date(),
    }
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [mcpEnabled, setMcpEnabled] = useState(true);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const sendMessage = async () => {
    if (!input.trim() || isLoading) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: 'user',
      content: input,
      timestamp: new Date(),
    };

    setMessages(prev => [...prev, userMessage]);
    const userInput = input;
    setInput('');
    setIsLoading(true);

    // Create assistant message placeholder
    const assistantId = (Date.now() + 1).toString();
    const assistantMessage: Message = {
      id: assistantId,
      role: 'assistant',
      content: '',
      timestamp: new Date(),
      toolCalls: [],
    };
    setMessages(prev => [...prev, assistantMessage]);

    try {
      // Prepare message history for API (only user/assistant messages)
      const messageHistory = [
        ...messages.filter(m => m.role !== 'system').map(m => ({
          role: m.role,
          content: m.content,
        })),
        { role: 'user' as const, content: userInput },
      ];

      // Open SSE connection
      const response = await fetch('http://localhost:7576/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: messageHistory,
          workflowId,
          enableMcpTools: mcpEnabled,
          mcpToolsConfig: 'vibeflow',
        }),
      });

      if (!response.ok) {
        throw new Error(`API error: ${response.statusText}`);
      }

      if (!response.body) {
        throw new Error('No response body');
      }

      // Process SSE stream
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));

              if (data.type === 'text') {
                // Text chunk from Claude
                setMessages(prev => prev.map(msg =>
                  msg.id === assistantId
                    ? { ...msg, content: msg.content + data.data }
                    : msg
                ));
              } else if (data.type === 'tool_use') {
                // Tool being called
                setMessages(prev => prev.map(msg =>
                  msg.id === assistantId
                    ? {
                        ...msg,
                        toolCalls: [
                          ...(msg.toolCalls || []),
                          {
                            tool: data.data.name,
                            input: data.data.input,
                            status: 'pending' as const,
                          },
                        ],
                      }
                    : msg
                ));
              } else if (data.type === 'tool_result') {
                // Tool result
                setMessages(prev => prev.map(msg => {
                  if (msg.id !== assistantId) return msg;
                  const toolCalls = msg.toolCalls?.map(tc =>
                    tc.tool === data.data.name && tc.status === 'pending'
                      ? { ...tc, result: data.data.result || data.data.error, status: data.data.error ? 'error' as const : 'success' as const }
                      : tc
                  );
                  return { ...msg, toolCalls };
                }));
              } else if (data.type === 'done') {
                // Execution finished
                if (onWorkflowChange) {
                  onWorkflowChange();
                }
              } else if (data.type === 'error') {
                // Error during execution
                setMessages(prev => prev.map(msg =>
                  msg.id === assistantId
                    ? { ...msg, error: data.data.error }
                    : msg
                ));
              }
            } catch (e) {
              console.error('Failed to parse SSE data:', e);
            }
          }
        }
      }

    } catch (error) {
      setMessages(prev => prev.map(msg =>
        msg.id === assistantId
          ? {
              ...msg,
              content: 'Sorry, I encountered an error. Make sure the backend server is running.',
              error: error instanceof Error ? error.message : String(error),
            }
          : msg
      ));
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className={cn('ai-chat', className)}>
      <div className="ai-chat-header">
        <div className="flex items-center gap-2">
          <Sparkles className="h-5 w-5" />
          <span className="font-semibold">AI Assistant</span>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant={mcpEnabled ? 'default' : 'outline'}
            size="sm"
            onClick={() => setMcpEnabled(!mcpEnabled)}
            className="gap-1"
          >
            <Wrench className="h-3 w-3" />
            {mcpEnabled ? 'MCP Tools On' : 'MCP Tools Off'}
          </Button>
        </div>
      </div>

      <ScrollArea ref={scrollRef} className="ai-chat-messages">
        {messages.map((message) => (
          <div
            key={message.id}
            className={cn(
              'ai-message',
              message.role === 'user' && 'ai-message-user',
              message.role === 'assistant' && 'ai-message-assistant'
            )}
          >
            <div className="ai-message-content">
              <div className="ai-message-text">{message.content}</div>

              {message.toolCalls && message.toolCalls.length > 0 && (
                <div className="ai-tool-calls">
                  <div className="text-xs font-medium text-muted-foreground mb-2">
                    Tool Calls:
                  </div>
                  {message.toolCalls.map((toolCall, idx) => (
                    <div key={idx} className="ai-tool-call">
                      <div className="flex items-center gap-2">
                        {toolCall.status === 'success' && (
                          <CheckCircle2 className="h-3 w-3 text-green-500" />
                        )}
                        {toolCall.status === 'error' && (
                          <XCircle className="h-3 w-3 text-red-500" />
                        )}
                        {toolCall.status === 'pending' && (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        )}
                        <span className="text-xs font-mono">{toolCall.tool}</span>
                      </div>
                      {toolCall.result && (
                        <div className="text-xs text-muted-foreground mt-1">
                          {toolCall.result.substring(0, 100)}
                          {toolCall.result.length > 100 && '...'}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {message.error && (
                <div className="ai-message-error">
                  Error: {message.error}
                </div>
              )}
            </div>
            <div className="ai-message-time">
              {message.timestamp.toLocaleTimeString()}
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="ai-message ai-message-assistant">
            <div className="ai-message-content">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span className="text-sm text-muted-foreground">Thinking...</span>
            </div>
          </div>
        )}
      </ScrollArea>

      <div className="ai-chat-input">
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyPress={handleKeyPress}
          placeholder={mcpEnabled ? "Ask me to create, edit, or execute workflows..." : "MCP tools disabled. Enable for workflow control."}
          disabled={isLoading}
          className="flex-1"
        />
        <Button
          onClick={sendMessage}
          disabled={isLoading || !input.trim()}
          size="icon"
        >
          {isLoading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Send className="h-4 w-4" />
          )}
        </Button>
      </div>
    </div>
  );
}
