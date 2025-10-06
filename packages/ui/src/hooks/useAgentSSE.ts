/**
 * SSE Hook for AI Agent iteration tracking
 */

import { useEffect, useRef } from 'react';
import type { StructuredChunk } from '../types/agent-iterations';

interface UseAgentSSEOptions {
  executionId: string | null;
  onChunk: (chunk: StructuredChunk) => void;
  onError?: (error: Event) => void;
  enabled?: boolean;
}

/**
 * Hook to connect to SSE stream for agent iterations
 */
export function useAgentSSE({
  executionId,
  onChunk,
  onError,
  enabled = true,
}: UseAgentSSEOptions) {
  const eventSourceRef = useRef<EventSource | null>(null);
  const onChunkRef = useRef(onChunk);
  const onErrorRef = useRef(onError);

  // Keep refs up to date without triggering useEffect
  useEffect(() => {
    onChunkRef.current = onChunk;
    onErrorRef.current = onError;
  }, [onChunk, onError]);

  useEffect(() => {
    console.log('[SSE] useEffect triggered:', { executionId, enabled });

    if (!executionId || !enabled) {
      console.log('[SSE] Skipping connection - not ready');
      return;
    }

    // Create SSE connection
    const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:7576';
    const url = `${apiUrl}/sse/execution/${executionId}`;

    console.log(`[SSE] Connecting to ${url}`);
    const eventSource = new EventSource(url);
    eventSourceRef.current = eventSource;

    // Handle chunk events
    eventSource.addEventListener('chunk', (event) => {
      try {
        const chunk = JSON.parse(event.data) as StructuredChunk;
        if (chunk.type !== 'item') {
          console.log('[SSE] Received chunk:', chunk.type);
        }
        onChunkRef.current(chunk);
      } catch (error) {
        console.error('[SSE] Parse error:', error);
      }
    });

    // Handle connection open
    eventSource.addEventListener('open', () => {
      console.log('[SSE] Connection opened');
    });

    // Handle errors
    eventSource.addEventListener('error', (error) => {
      console.error('[SSE] Connection error:', error);
      onErrorRef.current?.(error);

      // EventSource will auto-reconnect, but if connection is closed, cleanup
      if (eventSource.readyState === EventSource.CLOSED) {
        console.log('[SSE] Connection closed');
        eventSource.close();
      }
    });

    // Cleanup on unmount
    return () => {
      console.log('[SSE] Disconnecting');
      eventSource.close();
      eventSourceRef.current = null;
    };
  }, [executionId, enabled]);

  return {
    connected: eventSourceRef.current?.readyState === EventSource.OPEN,
    disconnect: () => {
      eventSourceRef.current?.close();
      eventSourceRef.current = null;
    },
  };
}
