/**
 * Hook for listening to AI commands (navigation, queries)
 * Connects to /commands WebSocket on AI server
 */

import { useEffect, useRef } from 'react';

const AI_SERVER_WS_URL = 'ws://localhost:7579/commands';

interface AICommand {
  type: 'tool_executed';
  id: string;
  tool: string;
  input: Record<string, unknown>;
  result: string;
  timestamp: number;
  sessionId: string;
}

interface UseCommandsWebSocketOptions {
  onCommand?: (command: AICommand) => void;
}

export function useCommandsWebSocket(options: UseCommandsWebSocketOptions = {}) {
  const wsRef = useRef<WebSocket | null>(null);
  const onCommandRef = useRef(options.onCommand);

  // Update ref when callback changes
  useEffect(() => {
    onCommandRef.current = options.onCommand;
  }, [options.onCommand]);

  // Create WebSocket connection only once
  useEffect(() => {
    const ws = new WebSocket(AI_SERVER_WS_URL);

    ws.onopen = () => {
      console.log('[Commands] Connected to AI server');
    };

    ws.onmessage = (event) => {
      try {
        const command = JSON.parse(event.data) as AICommand;

        if (command.type === 'tool_executed') {
          console.log('[Commands] Received command:', command.tool);

          // Call the callback if provided
          onCommandRef.current?.(command);
        }
      } catch (error) {
        console.error('[Commands] Failed to process command:', error);
      }
    };

    ws.onerror = (error) => {
      console.error('[Commands] WebSocket error:', error);
    };

    ws.onclose = () => {
      console.log('[Commands] Disconnected from AI server');
    };

    wsRef.current = ws;

    return () => {
      ws.close();
    };
  }, []); // Empty deps - connect only once
}
