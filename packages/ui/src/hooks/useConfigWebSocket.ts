/**
 * WebSocket hook for receiving config updates from @repo/config
 */

import { useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";

export interface ConfigWebSocketOptions {
  /** WebSocket URL. Defaults to ws://localhost:7575/ws */
  url?: string;
  /** Workflow ID to subscribe to */
  workflowId?: string;
  /** Auto-reconnect on disconnect */
  autoReconnect?: boolean;
  /** Reconnect interval in ms */
  reconnectInterval?: number;
}

const DEFAULT_WS_URL = import.meta.env.VITE_CONFIG_WS_URL || "ws://localhost:7575/ws";

export function useConfigWebSocket(options: ConfigWebSocketOptions = {}) {
  const {
    url = DEFAULT_WS_URL,
    workflowId,
    autoReconnect = true,
    reconnectInterval = 3000,
  } = options;

  const ws = useRef<WebSocket | null>(null);
  const reconnectTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queryClient = useQueryClient();

  const connect = () => {
    try {
      ws.current = new WebSocket(url);

      ws.current.onopen = () => {
        console.log("✓ WebSocket connected to config server");

        // Clear any pending reconnect
        if (reconnectTimeout.current) {
          clearTimeout(reconnectTimeout.current);
          reconnectTimeout.current = null;
        }

        // Subscribe to workflow updates if workflowId provided
        if (workflowId && ws.current?.readyState === WebSocket.OPEN) {
          ws.current.send(JSON.stringify({ type: "subscribe", workflowId }));
          console.log(`  → Subscribed to workflow: ${workflowId}`);
        }
      };

      ws.current.onclose = () => {
        console.log("✗ WebSocket disconnected from config server");

        // Auto-reconnect
        if (autoReconnect && !reconnectTimeout.current) {
          console.log(`  → Reconnecting in ${reconnectInterval}ms...`);
          reconnectTimeout.current = setTimeout(() => {
            reconnectTimeout.current = null;
            connect();
          }, reconnectInterval);
        }
      };

      ws.current.onerror = (error) => {
        console.error("Config WebSocket error:", error);
      };

      ws.current.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);

          switch (message.type) {
            case "initial":
              // Initial list of all workflows
              queryClient.setQueryData(["workflows"], message.data);
              break;

            case "config-updated":
              // Specific workflow updated
              console.log(`🔄 Workflow updated via WS: ${message.workflowId}`);
              console.log(`  → Nodes: ${message.data?.nodes?.length || 0}, Connections:`, message.data?.connections);

              // Get old data for comparison
              const oldWorkflowData = queryClient.getQueryData(["workflow", message.workflowId]);
              console.log(`  → Old connections:`, (oldWorkflowData as any)?.connections);

              // Update specific workflow cache - always create new object to trigger re-render
              queryClient.setQueryData(["workflow", message.workflowId], () => {
                // Return a new object to ensure React Query detects the change
                return { ...message.data };
              });

              // Update workflows list cache (find and replace the updated workflow)
              queryClient.setQueryData<any[]>(["workflows"], (oldData) => {
                if (!oldData) return oldData;
                return oldData.map((w) =>
                  w.id === message.workflowId ? { ...message.data } : w
                );
              });

              console.log(`✅ Query cache updated for workflow: ${message.workflowId}`);
              break;

            case "git-status":
              // Git status update for specific workflow
              console.log('📊 Git status received:', message.data);
              if (message.data.workflowId) {
                // Update git status for specific workflow
                queryClient.setQueryData(["git-status", message.data.workflowId], {
                  workflowId: message.data.workflowId,
                  hasChanges: message.data.hasChanges
                });
                console.log(`✅ Updated git status for workflow ${message.data.workflowId}: hasChanges=${message.data.hasChanges}`);
              } else {
                // Legacy: global git status (fallback)
                queryClient.setQueryData(["git-status"], message.data);
              }
              break;
          }
        } catch (error) {
          console.error("Failed to parse config WebSocket message:", error);
        }
      };
    } catch (error) {
      console.error("Failed to create config WebSocket:", error);
    }
  };

  useEffect(() => {
    connect();

    return () => {
      if (reconnectTimeout.current) {
        clearTimeout(reconnectTimeout.current);
      }
      ws.current?.close();
    };
  }, [url, workflowId]);

  return {
    // Could expose connection state if needed
  };
}
