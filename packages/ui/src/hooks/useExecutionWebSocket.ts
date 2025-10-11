/**
 * WebSocket hook for receiving execution status updates from @repo/core
 */

import { useEffect, useRef, useState } from "react";
import { CORE_WS_URL } from "@/config/api";

export type ExecutionStatusMessage =
  | {
      type: "node.execution.started";
      executionId: string;
      nodeId: string;
      nodeName: string;
      timestamp: number;
      input?: any;
    }
  | {
      type: "node.execution.finished";
      executionId: string;
      nodeId: string;
      nodeName: string;
      timestamp: number;
      duration: number;
      output?: any;
    }
  | {
      type: "node.execution.pinned";
      executionId: string;
      nodeId: string;
      nodeName: string;
      timestamp: number;
      duration: number;
      output?: any;
    }
  | {
      type: "node.execution.error";
      executionId: string;
      nodeId: string;
      nodeName: string;
      timestamp: number;
      error: { message: string; stack?: string };
      input?: any;
    }
  | {
      type: "workflow.execution.started";
      executionId: string;
      timestamp: number;
    }
  | {
      type: "workflow.execution.finished";
      executionId: string;
      timestamp: number;
      duration: number;
      status: string;
    }
  | {
      type: "execution.state.snapshot";
      executionId: string;
      workflowId?: string;
      nodeStates: Array<{
        nodeId: string;
        nodeName: string;
        status: NodeExecutionStatus;
        input?: any;
        output?: any;
        startTime?: number;
        endTime?: number;
        error?: { message: string; stack?: string };
      }>;
      timestamp: number;
    };

export type NodeExecutionStatus =
  | "idle"
  | "executing"
  | "success"
  | "pinned"  // Active pinned (during execution with animation)
  | "pinned-idle"  // Has pinData but not executing (pale purple)
  | "error"
  | "paused";

export interface UseExecutionWebSocketOptions {
  /** WebSocket URL. Defaults to ws://localhost:7576/ws/execution */
  url?: string;
  /** Auto-reconnect on disconnect */
  autoReconnect?: boolean;
  /** Reconnect interval in ms */
  reconnectInterval?: number;
}

const DEFAULT_WS_URL =
  import.meta.env.VITE_WS_EXECUTION_URL || `${CORE_WS_URL}/ws/execution`;

export function useExecutionWebSocket(
  options: UseExecutionWebSocketOptions = {}
) {
  const {
    url = DEFAULT_WS_URL,
    autoReconnect = true,
    reconnectInterval = 3000,
  } = options;

  const ws = useRef<WebSocket | null>(null);
  const reconnectTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [nodeStatuses, setNodeStatuses] = useState<
    Map<string, NodeExecutionStatus>
  >(new Map());
  const [nodeData, setNodeData] = useState<
    Map<string, { input?: any; output?: any; error?: { message: string; stack?: string } }>
  >(new Map());
  const [isConnected, setIsConnected] = useState(false);
  const [lastMessage, setLastMessage] = useState<ExecutionStatusMessage | null>(
    null
  );

  const connect = () => {
    try {
      ws.current = new WebSocket(url);

      ws.current.onopen = () => {
        console.log("✓ WebSocket connected to execution server");
        setIsConnected(true);
        // Clear any pending reconnect
        if (reconnectTimeout.current) {
          clearTimeout(reconnectTimeout.current);
          reconnectTimeout.current = null;
        }
      };

      ws.current.onclose = () => {
        console.log("✗ WebSocket disconnected");
        setIsConnected(false);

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
        console.error("WebSocket error:", error);
      };

      ws.current.onmessage = (event) => {
        try {
          const message: ExecutionStatusMessage = JSON.parse(event.data);
          console.log('[WebSocket] Message received:', message.type, message);
          setLastMessage(message);

          setNodeStatuses((prev) => {
            const next = new Map(prev);

            switch (message.type) {
              case "execution.state.snapshot":
                // Handle state snapshot on connection - merge with existing
                for (const nodeState of message.nodeStates) {
                  next.set(nodeState.nodeId, nodeState.status);
                }
                break;
              case "workflow.execution.started":
                // Reset all node statuses when workflow starts
                return new Map();
              case "node.execution.started":
                next.set(message.nodeId, "executing");
                break;
              case "node.execution.finished":
                next.set(message.nodeId, "success");
                break;
              case "node.execution.pinned":
                next.set(message.nodeId, "pinned");
                break;
              case "node.execution.error":
                next.set(message.nodeId, "error");
                break;
            }

            return next;
          });

          // Update node data
          setNodeData((prev) => {
            const next = new Map(prev);

            switch (message.type) {
              case "execution.state.snapshot":
                // Handle state snapshot on connection - merge with existing
                for (const nodeState of message.nodeStates) {
                  next.set(nodeState.nodeId, {
                    input: nodeState.input,
                    output: nodeState.output,
                    error: nodeState.error,
                  });
                }
                break;
              case "workflow.execution.started":
                // Reset all node data when workflow starts
                return new Map();
              case "node.execution.started":
                if (message.input) {
                  next.set(message.nodeId, {
                    input: message.input,
                    output: prev.get(message.nodeId)?.output
                  });
                }
                break;
              case "node.execution.finished":
                if (message.output) {
                  next.set(message.nodeId, {
                    input: prev.get(message.nodeId)?.input,
                    output: message.output
                  });
                }
                break;
              case "node.execution.pinned":
                if (message.output) {
                  next.set(message.nodeId, {
                    input: prev.get(message.nodeId)?.input,
                    output: message.output
                  });
                }
                break;
              case "node.execution.error":
                next.set(message.nodeId, {
                  input: message.input || prev.get(message.nodeId)?.input,
                  output: prev.get(message.nodeId)?.output,
                  error: message.error,
                });
                break;
            }

            return next;
          });
        } catch (error) {
          console.error("Failed to parse WebSocket message:", error);
        }
      };
    } catch (error) {
      console.error("Failed to create WebSocket:", error);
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
  }, [url]);

  const resetStatuses = () => {
    setNodeStatuses(new Map());
    setNodeData(new Map());
    setLastMessage(null);
  };

  const getNodeStatus = (nodeId: string): NodeExecutionStatus => {
    return nodeStatuses.get(nodeId) || "idle";
  };

  const getNodeData = (nodeId: string) => {
    return nodeData.get(nodeId);
  };

  return {
    nodeStatuses,
    nodeData,
    isConnected,
    lastMessage,
    resetStatuses,
    getNodeStatus,
    getNodeData,
  };
}
