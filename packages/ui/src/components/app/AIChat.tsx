/**
 * AI Chat Component - Connected to AI Agent with MCP Tools
 *
 * Allows users to interact with workflows using natural language.
 * Powered by AI Agent with VibeFlow MCP tools for workflow management.
 */

import { useState, useRef, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { Loader2, CheckCircle2, XCircle, Plus, X } from 'lucide-react';
import { useClickAway, useLocalStorage } from 'react-use';
import Editor from '@monaco-editor/react';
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
  onOpenNodesPalette?: () => void;
  onExpandedChange?: (expanded: boolean) => void;
  className?: string;
}

interface ChatHistory {
  id: string;
  title: string;
  messages: Message[];
  createdAt: Date;
}

// Chat size presets
const WIDTH_SIZES = [400, 450, 500, 550, 600]; // 5 positions for width (start with 400)
const HEIGHT_SIZES = [520, 550, 600, 650, 680, 700, 750, 800, 850, 900]; // 10 positions for height (start with 520)

// Inline component for tool call details inside chat
function ToolCallDetailsInline({ toolCall, onClose }: { toolCall: ToolCall; onClose: () => void }) {
  // Detect system theme
  const isDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  const editorTheme = isDark ? 'vs-dark' : 'vs';

  const formatOutput = () => {
    if (!toolCall.result) return '// No output yet';

    // If result is already an object, stringify it
    if (typeof toolCall.result !== 'string') {
      return JSON.stringify(toolCall.result, null, 2);
    }

    // If result is a string, try to parse it as JSON
    const resultStr = toolCall.result;
    if (resultStr.startsWith('{') || resultStr.startsWith('[')) {
      try {
        const parsed = JSON.parse(resultStr);
        return JSON.stringify(parsed, null, 2);
      } catch {
        // If parsing fails, return as plain text
        return resultStr;
      }
    }

    // Plain text result
    return resultStr;
  };

  const inputText = JSON.stringify(toolCall.input || {}, null, 2);
  const outputText = formatOutput();

  // Calculate heights based on line count (max 15 lines, will scroll)
  const inputLines = Math.min(inputText.split('\n').length, 15);
  const outputLines = Math.min(outputText.split('\n').length, 15);
  const inputHeight = Math.max(inputLines * 19 + 10, 100); // Min 100px, max ~15 lines
  const outputHeight = Math.max(outputLines * 19 + 10, 100); // Min 100px, max ~15 lines

  return (
    <div className="flex flex-col gap-4 p-4 border-t bg-muted/30">
      {/* Header with close button */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-mono font-semibold">{toolCall.tool}</h3>
          <p className="text-xs text-muted-foreground">Tool call details</p>
        </div>
        <Button variant="ghost" size="icon" onClick={onClose}>
          <X className="h-4 w-4" />
        </Button>
      </div>

      {/* Input section */}
      <div className="flex flex-col">
        <h4 className="text-sm font-medium mb-2 text-muted-foreground">Input</h4>
        <div className="border rounded-md overflow-hidden bg-background">
          <Editor
            height={`${inputHeight}px`}
            language="json"
            value={inputText}
            options={{
              readOnly: true,
              minimap: { enabled: false },
              scrollBeyondLastLine: false,
              fontSize: 12,
              lineNumbers: 'on',
              folding: true,
              foldingStrategy: 'indentation',
              automaticLayout: true,
            }}
            theme={editorTheme}
          />
        </div>
      </div>

      {/* Output section */}
      <div className="flex flex-col">
        <h4 className="text-sm font-medium mb-2 text-muted-foreground">Output</h4>
        <div className="border rounded-md overflow-hidden bg-background">
          <Editor
            height={`${outputHeight}px`}
            language="json"
            value={outputText}
            options={{
              readOnly: true,
              minimap: { enabled: false },
              scrollBeyondLastLine: false,
              fontSize: 12,
              lineNumbers: 'on',
              folding: true,
              foldingStrategy: 'indentation',
              wordWrap: 'on',
              automaticLayout: true,
            }}
            theme={editorTheme}
          />
        </div>
      </div>
    </div>
  );
}

export function AIChat({
  workflowId,
  workflowName,
  selectedNodeId,
  selectedNodeName,
  selectedNodeType,
  onWorkflowChange,
  onOpenNodesPalette,
  onExpandedChange,
  className
}: AIChatProps) {
  const [input, setInput] = useState('');
  const [isExpanded, setIsExpanded] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [chatHistory, setChatHistory] = useState<ChatHistory[]>([]);
  const [currentChatId, setCurrentChatId] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [selectedToolCall, setSelectedToolCall] = useState<ToolCall | null>(null);
  const [savedSizeBeforeToolCall, setSavedSizeBeforeToolCall] = useState<{ width: number; height: number } | null>(null);

  // Size state with localStorage
  const [widthIndex, setWidthIndex] = useLocalStorage<number>('ai-chat-width-index', 0); // Start at 400px (min)
  const [heightIndex, setHeightIndex] = useLocalStorage<number>('ai-chat-height-index', 0); // Start at 520px (min)

  const scrollRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const resizeRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Current size values for CSS transition
  const currentWidth = WIDTH_SIZES[widthIndex || 0];
  const currentHeight = HEIGHT_SIZES[heightIndex || 1];

  // Click away to collapse chat
  useClickAway(chatContainerRef, () => {
    if (isExpanded) {
      setIsExpanded(false);
      // Remove focus from input when collapsing
      inputRef.current?.blur();
    }
  });

  // Load chat history on mount (only sessions list, not messages)
  useEffect(() => {
    console.log('[AIChat] Loading sessions...');

    const loadSessions = async () => {
      try {
        const sessionsResponse = await fetch('http://localhost:7579/sessions');
        console.log('[AIChat] Sessions response:', sessionsResponse.status);

        if (!sessionsResponse.ok) {
          console.log('[AIChat] Failed to load sessions, status:', sessionsResponse.status);
          return;
        }

        const sessions = await sessionsResponse.json();
        console.log('[AIChat] Loaded sessions:', sessions.length);

        if (sessions.length === 0) {
          console.log('[AIChat] No sessions found');
          return;
        }

        // Create chat history entries with empty messages (will be loaded on demand)
        const loadedHistory: ChatHistory[] = sessions.map((session: any) => ({
          id: session.id,
          title: session.workflowName || `Chat ${new Date(session.createdAt).toLocaleDateString()}`,
          messages: [], // Empty - will load when user clicks
          createdAt: new Date(session.createdAt),
        }));

        console.log('[AIChat] Created history entries:', loadedHistory.length);
        setChatHistory(loadedHistory);

        // Load messages for the most recent session only
        if (sessions.length > 0) {
          const latestSessionId = sessions[0].id;
          loadChatMessages(latestSessionId);
        }
      } catch (error) {
        console.error('Failed to load sessions:', error);
      }
    };

    loadSessions();
  }, []); // Load once on mount

  // Helper function to convert DB messages to UI format
  const convertDbMessagesToUI = (dbMessages: any[]): Message[] => {
    return dbMessages.map((msg: any) => {
      let content = msg.content;
      let toolCalls: ToolCall[] | undefined;

      // Parse content if it's JSON string
      try {
        const parsed = JSON.parse(msg.content);
        if (Array.isArray(parsed)) {
          // It's a structured content array (assistant message with tool_use or user with tool_result)
          const textBlocks = parsed.filter((block: any) => block.type === 'text');
          content = textBlocks.map((block: any) => block.text).join('\n');

          // Extract tool calls from tool_use blocks
          const toolUseBlocks = parsed.filter((block: any) => block.type === 'tool_use');
          if (toolUseBlocks.length > 0) {
            toolCalls = toolUseBlocks.map((block: any) => ({
              tool: block.name,
              input: block.input,
              status: 'success' as const,
            }));
          }
        }
      } catch {
        // Plain text content
        content = msg.content;
      }

      return {
        id: msg.id,
        role: msg.role,
        content,
        timestamp: new Date(msg.timestamp),
        toolCalls,
      };
    });
  };

  // Load messages for specific chat session
  const loadChatMessages = async (sessionId: string) => {
    try {
      const messagesResponse = await fetch(`http://localhost:7579/sessions/${sessionId}/messages`);
      if (!messagesResponse.ok) {
        console.warn(`[AIChat] Failed to load messages for session ${sessionId}`);
        return;
      }

      const dbMessages = await messagesResponse.json();
      const uiMessages = convertDbMessagesToUI(dbMessages);

      // Update chat history with loaded messages
      setChatHistory(prev => prev.map(chat => {
        if (chat.id === sessionId) {
          // Update title from first user message if available
          const firstUserMessage = uiMessages.find(m => m.role === 'user');
          const title = firstUserMessage?.content.slice(0, 50) || chat.title;
          return { ...chat, title, messages: uiMessages };
        }
        return chat;
      }));

      // Set as current messages
      setMessages(uiMessages);
      setCurrentChatId(sessionId);

      console.log(`[AIChat] Loaded ${uiMessages.length} messages for session ${sessionId}`);
    } catch (error) {
      console.error(`Failed to load messages for session ${sessionId}:`, error);
    }
  };

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    if (scrollRef.current && isExpanded) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isExpanded]);

  // Notify parent when expanded state changes
  useEffect(() => {
    onExpandedChange?.(isExpanded);
  }, [isExpanded, onExpandedChange]);

  // Handle resize icon drag
  const handleResizeStart = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const startX = e.clientX;
    const startY = e.clientY;
    const startWidthIndex = widthIndex || 0;
    const startHeightIndex = heightIndex || 1;
    const startWidth = WIDTH_SIZES[startWidthIndex];
    const startHeight = HEIGHT_SIZES[startHeightIndex];

    // Add dragging cursor
    document.body.style.cursor = 'nwse-resize';

    const handleMouseMove = (moveEvent: MouseEvent) => {
      // Delta X: INVERT - when moving LEFT (decreasing X), width should INCREASE
      // This is because resize icon is at top-left corner
      const deltaX = startX - moveEvent.clientX;

      // Delta Y: positive when moving DOWN, but we want height to INCREASE when moving UP
      // So we invert: when Y decreases (moving up), deltaY becomes positive
      const deltaY = startY - moveEvent.clientY;

      // Calculate target dimensions
      const targetWidth = startWidth + deltaX;
      const targetHeight = startHeight + deltaY;

      // Find closest width preset
      let closestWidthIndex = startWidthIndex;
      let minWidthDist = Infinity;
      WIDTH_SIZES.forEach((size, index) => {
        const dist = Math.abs(size - targetWidth);
        if (dist < minWidthDist) {
          minWidthDist = dist;
          closestWidthIndex = index;
        }
      });

      // Find closest height preset
      let closestHeightIndex = startHeightIndex;
      let minHeightDist = Infinity;
      HEIGHT_SIZES.forEach((size, index) => {
        const dist = Math.abs(size - targetHeight);
        if (dist < minHeightDist) {
          minHeightDist = dist;
          closestHeightIndex = index;
        }
      });

      // Only update if changed
      if (closestWidthIndex !== widthIndex) {
        setWidthIndex(closestWidthIndex);
      }
      if (closestHeightIndex !== heightIndex) {
        setHeightIndex(closestHeightIndex);
      }
    };

    const handleMouseUp = () => {
      document.body.style.cursor = '';
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
  };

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

    // Assistant message will be created on first content
    const assistantId = (Date.now() + 1).toString();
    let assistantMessageCreated = false;

    const ensureAssistantMessage = () => {
      if (!assistantMessageCreated) {
        assistantMessageCreated = true;
        const assistantMessage: Message = {
          id: assistantId,
          role: 'assistant',
          content: '',
          timestamp: new Date(),
          toolCalls: [],
        };
        setMessages(prev => [...prev, assistantMessage]);
      }
    };

    try {
      // Create abort controller for this request
      const abortController = new AbortController();
      abortControllerRef.current = abortController;

      // Open SSE connection to new AI server
      const response = await fetch('http://localhost:7579/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: userInput,
          workflowId,
          workflowName,
        }),
        signal: abortController.signal,
      });

      if (!response.ok) {
        throw new Error(`API error: ${response.statusText}`);
      }

      if (!response.body) {
        throw new Error('No response body');
      }

      // Process SSE stream (new format with event types)
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let currentEvent = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          // Ignore SSE comments (keep-alive pings)
          if (line.startsWith(':')) {
            continue;
          }

          if (line.startsWith('event: ')) {
            currentEvent = line.slice(7).trim();
          } else if (line.startsWith('data: ')) {
            try {
              const data = JSON.parse(line.slice(6));

              if (currentEvent === 'token') {
                // Text token from Claude
                ensureAssistantMessage();
                setMessages(prev => prev.map(msg =>
                  msg.id === assistantId
                    ? { ...msg, content: msg.content + data.text }
                    : msg
                ));
              } else if (currentEvent === 'tool_start') {
                // Tool call started (just logging for now)
                console.log('[AIChat] Tool started:', data.tool);
              } else if (currentEvent === 'tool_call') {
                // Tool being called
                ensureAssistantMessage();
                setMessages(prev => prev.map(msg =>
                  msg.id === assistantId
                    ? {
                        ...msg,
                        toolCalls: [
                          ...(msg.toolCalls || []),
                          {
                            tool: data.tool,
                            input: data.input,
                            status: 'pending' as const,
                          },
                        ],
                      }
                    : msg
                ));
              } else if (currentEvent === 'tool_result') {
                // Tool result
                setMessages(prev => prev.map(msg => {
                  if (msg.id !== assistantId) return msg;
                  const toolCalls = msg.toolCalls?.map(tc =>
                    tc.tool === data.tool && tc.status === 'pending'
                      ? { ...tc, result: data.result, status: 'success' as const }
                      : tc
                  );
                  return { ...msg, toolCalls };
                }));
              } else if (currentEvent === 'tool_error') {
                // Tool error
                setMessages(prev => prev.map(msg => {
                  if (msg.id !== assistantId) return msg;
                  const toolCalls = msg.toolCalls?.map(tc =>
                    tc.tool === data.tool && tc.status === 'pending'
                      ? { ...tc, result: data.error, status: 'error' as const }
                      : tc
                  );
                  return { ...msg, toolCalls };
                }));
              } else if (currentEvent === 'done') {
                // Execution finished
                if (onWorkflowChange) {
                  onWorkflowChange();
                }
              } else if (currentEvent === 'error') {
                // Error during execution
                setMessages(prev => prev.map(msg =>
                  msg.id === assistantId
                    ? { ...msg, error: data.error }
                    : msg
                ));
              }
            } catch (e) {
              console.error('[AIChat] Failed to parse SSE data:', e);
            }
          }
        }
      }

    } catch (error: any) {
      ensureAssistantMessage();
      if (error.name === 'AbortError') {
        // Request was cancelled
        setMessages(prev => prev.map(msg =>
          msg.id === assistantId
            ? { ...msg, content: 'Execution stopped by user.', error: 'Cancelled' }
            : msg
        ));
      } else {
        setMessages(prev => prev.map(msg =>
          msg.id === assistantId
            ? {
                ...msg,
                content: 'Sorry, I encountered an error. Make sure the backend server is running.',
                error: error instanceof Error ? error.message : String(error),
              }
            : msg
        ));
      }
    } finally {
      setIsLoading(false);
      abortControllerRef.current = null;
    }
  };

  const stopExecution = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    } else if (e.key === 'Escape' && isLoading) {
      e.preventDefault();
      stopExecution();
    }
  };

  // Save current chat to history
  const saveCurrentChat = () => {
    if (messages.length === 0) return;

    const chatId = currentChatId || Date.now().toString();
    const title = messages.find(m => m.role === 'user')?.content.slice(0, 50) || 'New Chat';

    setChatHistory(prev => {
      const existing = prev.find(c => c.id === chatId);
      if (existing) {
        return prev.map(c => c.id === chatId ? { ...c, messages, title } : c);
      }
      return [...prev, { id: chatId, title, messages, createdAt: new Date() }];
    });

    setCurrentChatId(chatId);
  };

  // Start new chat
  const startNewChat = async () => {
    saveCurrentChat();
    setMessages([]);
    setCurrentChatId(null);
    setShowHistory(false);

    // Focus input after clearing
    setTimeout(() => {
      inputRef.current?.focus();
    }, 0);

    // Tell backend to start a new session
    try {
      await fetch('http://localhost:7579/sessions/new', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      console.log('[AIChat] New session created on backend');
    } catch (error) {
      console.error('[AIChat] Failed to create new session:', error);
    }
  };

  // Load chat from history
  const loadChat = async (chatId: string) => {
    saveCurrentChat();

    // Check if messages are already loaded
    const chat = chatHistory.find(c => c.id === chatId);
    if (chat && chat.messages.length > 0) {
      // Already loaded, just display
      setMessages(chat.messages);
      setCurrentChatId(chatId);
      setShowHistory(false);
    } else {
      // Load messages from backend
      setShowHistory(false);
      await loadChatMessages(chatId);
    }
  };

  // Save chat when messages change
  useEffect(() => {
    if (messages.length > 0 && !isLoading) {
      const timer = setTimeout(() => saveCurrentChat(), 500);
      return () => clearTimeout(timer);
    }
  }, [messages, isLoading]);

  // Expand chat when tool call is selected
  useEffect(() => {
    if (selectedToolCall && !savedSizeBeforeToolCall) {
      // ONLY save size when transitioning from no tool call to having one
      // This prevents overwriting the original size when switching between tool calls
      setSavedSizeBeforeToolCall({ width: widthIndex || 0, height: heightIndex || 0 });
      // Expand to max size
      setWidthIndex(WIDTH_SIZES.length - 1); // Max width
      setHeightIndex(HEIGHT_SIZES.length - 1); // Max height
    } else if (!selectedToolCall && savedSizeBeforeToolCall) {
      // Restore previous size when closing
      setWidthIndex(savedSizeBeforeToolCall.width);
      setHeightIndex(savedSizeBeforeToolCall.height);
      setSavedSizeBeforeToolCall(null);
    }
  }, [selectedToolCall]);

  return (
    <div className={className} ref={chatContainerRef} data-ai-chat>
      {/* Popup window with AI logo and features */}
      <div className={cn("ai-chat-popup", isExpanded && "expanded")}>
        <div
          className="ai-popup-window"
          style={{
            width: `${currentWidth}px`,
            height: `${currentHeight}px`,
            transition: 'width 0.3s cubic-bezier(0.34, 1.56, 0.64, 1), height 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
          }}
        >
          <div
            ref={resizeRef}
            className="resize-icon"
            onMouseDown={handleResizeStart}
            style={{ cursor: 'nwse-resize' }}
          >
            <svg
              width="65"
              height="65"
              viewBox="0 0 65 65"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-label="Resize"
              role="img"
            >
              <path
                d="M5.82499 24.8511C7.11337 20.3579 9.51582 16.2631 12.8094 12.9464C16.103 9.62973 20.181 7.19875 24.665 5.87904"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>

          {/* Chat history when expanded and show history */}
          {isExpanded && showHistory && (
            <div className="ai-chat-history">
              <div className="ai-chat-history-header">
                <h3 className="text-lg font-semibold">Chat History</h3>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowHistory(false)}
                >
                  ✕
                </Button>
              </div>
              <div className="ai-chat-history-list">
                {chatHistory.length === 0 ? (
                  <div className="text-sm text-muted-foreground p-4">
                    No chat history yet. Start a conversation!
                  </div>
                ) : (
                  chatHistory.map((chat) => (
                    <div
                      key={chat.id}
                      className="ai-chat-history-item"
                      onClick={() => loadChat(chat.id)}
                    >
                      <div className="font-medium">{chat.title}</div>
                      <div className="text-xs text-muted-foreground">
                        {chat.messages.length} messages • {chat.createdAt.toLocaleDateString()}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Header when expanded */}
          {isExpanded && !showHistory && (
            <div className={cn(
              "ai-messages-header",
              messages.length === 0 && "ai-messages-header-empty"
            )}>
              {messages.length > 0 && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowHistory(true)}
                  title="Chat History"
                >
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                    <path d="M2 3h12v2H2V3zm0 4h12v2H2V7zm0 4h12v2H2v-2z"/>
                  </svg>
                </Button>
              )}
              {messages.length > 0 && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={startNewChat}
                  title="New Chat"
                >
                  <Plus className="h-4 w-4" />
                </Button>
              )}
              {messages.length === 0 && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowHistory(true)}
                  title="Chat History"
                  className="ml-auto"
                >
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor">
                    <path d="M2 3h12v2H2V3zm0 4h12v2H2V7zm0 4h12v2H2v-2z"/>
                  </svg>
                </Button>
              )}
            </div>
          )}

          {/* Messages area when expanded */}
          {isExpanded && !showHistory && messages.length > 0 && (
            <div ref={scrollRef} className="ai-messages-area">
              {messages.filter(msg => {
                // Hide empty user messages
                if (msg.role === 'user' && !msg.content.trim()) {
                  return false;
                }
                return true;
              }).map((message) => {
                // For assistant messages with tool calls, render text and each tool call separately
                if (message.role === 'assistant' && message.toolCalls && message.toolCalls.length > 0) {
                  return (
                    <div key={message.id}>
                      {/* Assistant text message (if not empty) */}
                      {message.content && (
                        <div className="ai-message ai-message-assistant">
                          <div className="ai-message-content">
                            <div className="ai-message-text">
                              {message.content}
                            </div>
                          </div>
                          <div className="ai-message-time">
                            {message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </div>
                        </div>
                      )}

                      {/* Each tool call as separate message */}
                      {message.toolCalls.map((toolCall, idx) => (
                        <div key={`${message.id}-tool-${idx}`}>
                          <div className="ai-message ai-message-assistant">
                            <div className="ai-message-content">
                              <div className="ai-tool-calls">
                                <div
                                  className="ai-tool-call cursor-pointer hover:bg-opacity-80 transition-colors"
                                  onClick={() => setSelectedToolCall(selectedToolCall === toolCall ? null : toolCall)}
                                  title="Click to toggle details"
                                >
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
                                  {toolCall.result && selectedToolCall !== toolCall && (
                                    <div className="text-xs text-muted-foreground mt-1">
                                      {toolCall.result.substring(0, 100)}
                                      {toolCall.result.length > 100 && '...'}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                            <div className="ai-message-time">
                              {message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            </div>
                          </div>

                          {/* Tool call details directly under this tool call */}
                          {selectedToolCall === toolCall && (
                            <ToolCallDetailsInline
                              toolCall={toolCall}
                              onClose={() => setSelectedToolCall(null)}
                            />
                          )}
                        </div>
                      ))}
                    </div>
                  );
                }

                // Regular message (user or assistant without tool calls)
                return (
                  <div
                    key={message.id}
                    className={cn(
                      'ai-message',
                      message.role === 'user' && 'ai-message-user',
                      message.role === 'assistant' && 'ai-message-assistant'
                    )}
                  >
                    <div className="ai-message-content">
                      <div className="ai-message-text">
                        {message.content}
                      </div>

                      {message.error && (
                        <div className="ai-message-error">
                          Error: {message.error}
                        </div>
                      )}
                    </div>
                    <div className="ai-message-time">
                      {message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </div>
                  </div>
                );
              })}
              {isLoading && (
                <div className="ai-message ai-message-assistant">
                  <div className="ai-message-content">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span className="text-sm text-muted-foreground">Thinking...</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* AI logo and features text when collapsed or empty chat */}
          {(!isExpanded || messages.length === 0) && !showHistory && (
            <>
              <div className="ai-logo">
                <svg
                  width="80"
                  height="80"
                  viewBox="0 0 80 80"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  aria-label="AI Assistant"
                  role="img"
                >
                  <path
                    fillRule="evenodd"
                    clipRule="evenodd"
                    d="M30 15C30.5432 15.0001 31.0716 15.1771 31.5053 15.5043C31.9389 15.8315 32.2542 16.291 32.4034 16.8133L35.1134 26.3C35.6969 28.3431 36.7915 30.2037 38.2939 31.7061C39.7964 33.2085 41.657 34.3032 43.7 34.8867L53.1867 37.5967C53.7087 37.7462 54.1678 38.0616 54.4946 38.4952C54.8214 38.9288 54.9982 39.457 54.9982 40C54.9982 40.543 54.8214 41.0712 54.4946 41.5048C54.1678 41.9384 53.7087 42.2538 53.1867 42.4033L43.7 45.1133C41.657 45.6968 39.7964 46.7915 38.2939 48.2939C36.7915 49.7963 35.6969 51.6569 35.1134 53.7L32.4034 63.1867C32.2538 63.7086 31.9384 64.1678 31.5048 64.4946C31.0712 64.8214 30.543 64.9982 30 64.9982C29.457 64.9982 28.9288 64.8214 28.4952 64.4946C28.0616 64.1678 27.7462 63.7086 27.5967 63.1867L24.8867 53.7C24.3032 51.6569 23.2085 49.7963 21.7061 48.2939C20.2037 46.7915 18.3431 45.6968 16.3 45.1133L6.81336 42.4033C6.29138 42.2538 5.83227 41.9384 5.50544 41.5048C5.17861 41.0712 5.00183 40.543 5.00183 40C5.00183 39.457 5.17861 38.9288 5.50544 38.4952C5.83227 38.0616 6.29138 37.7462 6.81336 37.5967L16.3 34.8867C18.3431 34.3032 20.2037 33.2085 21.7061 31.7061C23.2085 30.2037 24.3032 28.3431 24.8867 26.3L27.5967 16.8133C27.7459 16.291 28.0612 15.8315 28.4948 15.5043C28.9284 15.1771 29.4568 15.0001 30 15ZM60 5C60.5578 4.99969 61.0996 5.18588 61.5393 5.52895C61.979 5.87203 62.2914 6.35229 62.4267 6.89333L63.2867 10.3467C64.0734 13.48 66.52 15.9267 69.6534 16.7133L73.1067 17.5733C73.6488 17.7076 74.1303 18.0195 74.4745 18.4593C74.8186 18.8991 75.0056 19.4415 75.0056 20C75.0056 20.5585 74.8186 21.1009 74.4745 21.5407C74.1303 21.9805 73.6488 22.2924 73.1067 22.4267L69.6534 23.2867C66.52 24.0733 64.0734 26.52 63.2867 29.6533L62.4267 33.1067C62.2924 33.6488 61.9805 34.1303 61.5407 34.4744C61.1009 34.8186 60.5585 35.0056 60 35.0056C59.4416 35.0056 58.8992 34.8186 58.4594 34.4744C58.0196 34.1303 57.7076 33.6488 57.5734 33.1067L56.7134 29.6533C56.3287 28.1148 55.5332 26.7097 54.4118 25.5882C53.2904 24.4668 51.8853 23.6713 50.3467 23.2867L46.8934 22.4267C46.3513 22.2924 45.8698 21.9805 45.5256 21.5407C45.1814 21.1009 44.9944 20.5585 44.9944 20C44.9944 19.4415 45.1814 18.8991 45.5256 18.4593C45.8698 18.0195 46.3513 17.7076 46.8934 17.5733L50.3467 16.7133C51.8853 16.3287 53.2904 15.5332 54.4118 14.4117C55.5332 13.2903 56.3287 11.8852 56.7134 10.3467L57.5734 6.89333C57.7087 6.35229 58.0211 5.87203 58.4608 5.52895C58.9005 5.18588 59.4423 4.99969 60 5ZM55 50C55.5251 49.9997 56.0369 50.1647 56.4629 50.4716C56.8889 50.7786 57.2074 51.2118 57.3734 51.71L58.6867 55.6533C59.1867 57.1433 60.3534 58.3167 61.8467 58.8133L65.79 60.13C66.2866 60.2967 66.7182 60.6152 67.024 61.0404C67.3298 61.4656 67.4944 61.9762 67.4944 62.5C67.4944 63.0238 67.3298 63.5343 67.024 63.9596C66.7182 64.3848 66.2866 64.7033 65.79 64.87L61.8467 66.1867C60.3567 66.6867 59.1834 67.8533 58.6867 69.3467L57.37 73.29C57.2033 73.7865 56.8849 74.2182 56.4596 74.524C56.0344 74.8298 55.5238 74.9943 55 74.9943C54.4762 74.9943 53.9657 74.8298 53.5404 74.524C53.1152 74.2182 52.7967 73.7865 52.63 73.29L51.3134 69.3467C51.0678 68.6109 50.6545 67.9424 50.106 67.394C49.5576 66.8455 48.8891 66.4322 48.1534 66.1867L44.21 64.87C43.7135 64.7033 43.2818 64.3848 42.976 63.9596C42.6702 63.5343 42.5057 63.0238 42.5057 62.5C42.5057 61.9762 42.6702 61.4656 42.976 61.0404C43.2818 60.6152 43.7135 60.2967 44.21 60.13L48.1534 58.8133C49.6434 58.3133 50.8167 57.1467 51.3134 55.6533L52.63 51.71C52.7958 51.2124 53.1138 50.7795 53.5391 50.4726C53.9645 50.1657 54.4755 50.0004 55 50Z"
                    fill="#969696"
                  />
                </svg>
              </div>
              <div className="ai-features-text">
                <div
                  className="ai-feature-suggestion"
                  onClick={() => {
                    setInput('Add a new node');
                    setTimeout(() => inputRef.current?.focus(), 0);
                  }}
                >
                  Add / Remove Nodes...
                </div>
                <div
                  className="ai-feature-suggestion"
                  onClick={() => {
                    setInput('Edit node parameters');
                    setTimeout(() => inputRef.current?.focus(), 0);
                  }}
                >
                  Edit Node Params...
                </div>
                <div
                  className="ai-feature-suggestion"
                  onClick={() => {
                    setInput('What does this flow do?');
                    setTimeout(() => inputRef.current?.focus(), 0);
                  }}
                >
                  Ask about Flow...
                </div>
                <div
                  className="ai-feature-suggestion"
                  onClick={() => {
                    setInput('Find ');
                    setTimeout(() => inputRef.current?.focus(), 0);
                  }}
                >
                  Find anything across any Flows...
                </div>
                <div
                  className="ai-feature-suggestion"
                  onClick={() => {
                    setInput('Tidy up the flow');
                    setTimeout(() => inputRef.current?.focus(), 0);
                  }}
                >
                  Tidy up keeping your style...
                </div>
                <div
                  className="ai-feature-suggestion"
                  onClick={() => {
                    setInput('Create a workflow that ');
                    setTimeout(() => inputRef.current?.focus(), 0);
                  }}
                >
                  Scaffold entire flow!..
                </div>
                <div
                  className="ai-feature-suggestion"
                  onClick={() => {
                    setInput('Browse ');
                    setTimeout(() => inputRef.current?.focus(), 0);
                  }}
                >
                  Browse data, templates and more...
                </div>
                <div
                  className="ai-feature-suggestion"
                  onClick={() => {
                    setInput('');
                    setTimeout(() => inputRef.current?.focus(), 0);
                  }}
                >
                  And just talk =)
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Toolbar with input and buttons (always visible) */}
      <div className="ai-chat-toolbar">
        <div className="search-field-container">
          <div className="search-field-input">
            <div
              className="sf-symbol search-icon"
              onClick={() => {
                setTimeout(() => inputRef.current?.focus(), 0);
              }}
            >
              􀆿
            </div>
            <div className="search-input-wrapper">
              <input
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onFocus={() => setIsExpanded(true)}
                onKeyDown={handleKeyDown}
                className="search-input-field"
                placeholder="Ask AI anything..."
              />
            </div>
            <div className="sf-symbol mic-icon">􀊱</div>
          </div>
        </div>
        {isLoading ? (
          <Button
            className="h-10 w-10 rounded-full bg-red-500 hover:bg-red-600"
            onClick={stopExecution}
            title="Stop execution (Esc)"
          >
            <div className="sf-symbol text-white text-xl">􀛷</div>
          </Button>
        ) : (
          <Button
            className="h-10 w-10 rounded-full bg-[#007AFF] hover:bg-[#0051D5]"
            onClick={() => onOpenNodesPalette?.()}
          >
            <div className="sf-symbol text-white text-xl">􀅼</div>
          </Button>
        )}
      </div>
    </div>
  );
}
