/**
 * Hook for tracking AI operations and converting them to LocalPatch format
 * Listens to WebSocket from AI server and adds patches to localHistory
 */

import { useEffect, useRef } from 'react';

import type { N8nWorkflow } from '@/api/config';

import type { LocalPatch } from './useLocalHistory';

const AI_SERVER_WS_URL = 'ws://localhost:7579/operations';

interface AIOperation {
  type: 'tool_executed';
  id: string;
  tool: string;
  input: Record<string, unknown>;
  result: string;
  timestamp: number;
  sessionId: string;
}

interface UseOperationHistoryOptions {
  workflow: N8nWorkflow | null;
  localHistory: {
    addPatch: (patch: LocalPatch) => void;
    undo: () => LocalPatch | null;
    redo: () => LocalPatch | null;
    canUndo: boolean;
    canRedo: boolean;
    clear: () => void;
  };
}

/**
 * Convert AI operation to LocalPatch
 * Extracts oldValue from workflow and newValue from operation result
 */
function operationToPatch(
  operation: AIOperation,
  workflow: N8nWorkflow
): LocalPatch | null {
  const { tool, input, result } = operation;

  try {
    const resultData = typeof result === 'string' ? JSON.parse(result) : result;

    // add_node → createNodes
    if (tool === 'add_node') {
      const nodeId = resultData.node?.id || resultData.id;
      const nodeName = resultData.node?.name || resultData.name;
      if (!nodeId || !nodeName) return null;

      return {
        type: 'createNodes',
        nodeIds: [nodeId],
        nodeNames: [nodeName],
      };
    }

    // delete_node → deleteNodes
    if (tool === 'delete_node') {
      const nodeId = (input as any).nodeId;
      const node = workflow.nodes.find((n) => n.id === nodeId);
      if (!node) return null;

      // Find connections to/from this node
      const nodeConnections: any = {};
      if (workflow.connections[node.name]) {
        nodeConnections[node.name] = workflow.connections[node.name];
      }

      return {
        type: 'deleteNodes',
        nodes: [node],
        connections: nodeConnections,
      };
    }

    // update_node_parameter → patchNode
    if (tool === 'update_node_parameter') {
      const nodeId = (input as any).nodeId;
      const path = (input as any).path;
      const newValue = (input as any).value;

      const node = workflow.nodes.find((n) => n.id === nodeId);
      if (!node) return null;

      // Extract old value from node parameters
      const keys = path.split('.');
      let oldValue: any = node.parameters || {};
      for (const key of keys) {
        oldValue = oldValue?.[key];
      }

      return {
        type: 'patchNode',
        nodeId,
        field: `parameters.${path}`,
        oldValue,
        newValue,
      };
    }

    // move_node → patchNode position
    if (tool === 'move_node') {
      const nodeId = (input as any).nodeId;
      const newPosition = (input as any).position;

      const node = workflow.nodes.find((n) => n.id === nodeId);
      if (!node) return null;

      return {
        type: 'patchNode',
        nodeId,
        field: 'position',
        oldValue: node.position,
        newValue: newPosition,
      };
    }

    // rename_node → patchNode name
    if (tool === 'rename_node') {
      const nodeId = (input as any).nodeId;
      const newName = (input as any).newName;

      const node = workflow.nodes.find((n) => n.id === nodeId);
      if (!node) return null;

      return {
        type: 'patchNode',
        nodeId,
        field: 'name',
        oldValue: node.name,
        newValue: newName,
      };
    }

    // update_node_code → patchNode jsCode
    if (tool === 'update_node_code') {
      const nodeId = (input as any).nodeId;
      const newCode = (input as any).jsCode;

      const node = workflow.nodes.find((n) => n.id === nodeId);
      if (!node) return null;

      const oldCode = (node.parameters as any)?.jsCode || '';

      return {
        type: 'patchNode',
        nodeId,
        field: 'parameters.jsCode',
        oldValue: oldCode,
        newValue: newCode,
      };
    }

    // update_node_content → patchNode content (for StickyNote)
    if (tool === 'update_node_content') {
      const nodeId = (input as any).nodeId;
      const newContent = (input as any).content;

      const node = workflow.nodes.find((n) => n.id === nodeId);
      if (!node) return null;

      const oldContent = (node.parameters as any)?.content || '';

      return {
        type: 'patchNode',
        nodeId,
        field: 'parameters.content',
        oldValue: oldContent,
        newValue: newContent,
      };
    }

    // add_connection → createConnections
    if (tool === 'add_connection') {
      const sourceName = (input as any).source;
      const targetName = (input as any).target;
      const sourceIndex = (input as any).sourceIndex || 0;
      const targetIndex = (input as any).targetIndex || 0;

      return {
        type: 'createConnections',
        connections: [
          {
            sourceName,
            outputType: 'main',
            targetName,
            connectionData: {
              node: targetName,
              type: 'main',
              index: targetIndex,
            },
          },
        ],
      };
    }

    // delete_connection → deleteConnections
    if (tool === 'delete_connection') {
      const sourceName = (input as any).source;
      const targetName = (input as any).target;
      const sourceIndex = (input as any).sourceIndex || 0;
      const targetIndex = (input as any).targetIndex || 0;

      // Find connection in workflow
      const outputType = 'main';
      const connectionData = workflow.connections[sourceName]?.[outputType]?.find(
        (connectionGroup: any) =>
          connectionGroup.some((conn: any) => conn.node === targetName && conn.index === targetIndex)
      )?.[0];

      if (!connectionData) return null;

      return {
        type: 'deleteConnections',
        connections: [
          {
            sourceName,
            outputType,
            targetName,
            connectionData,
          },
        ],
      };
    }

    // Navigation/read-only commands - silently ignore (they don't mutate workflow)
    const navigationCommands = ['select_nodes', 'select_all_nodes', 'get_workflow', 'get_selected_nodes', 'get_node_parameters'];
    if (navigationCommands.includes(tool)) {
      return null;
    }

    // Unknown operation - this is now an error since non-mutating ops go to /commands WS
    console.warn('[Operation History] Unknown mutating tool:', tool);
    return null;
  } catch (error) {
    console.error('[Operation History] Failed to convert operation to patch:', error);
    return null;
  }
}

export function useOperationHistory(options: UseOperationHistoryOptions) {
  const wsRef = useRef<WebSocket | null>(null);
  const { workflow, localHistory } = options;

  // Store latest workflow and localHistory in refs to avoid recreating WebSocket
  const workflowRef = useRef(workflow);
  const localHistoryRef = useRef(localHistory);

  // Update refs when props change
  useEffect(() => {
    workflowRef.current = workflow;
  }, [workflow]);

  useEffect(() => {
    localHistoryRef.current = localHistory;
  }, [localHistory]);

  // Create WebSocket connection only once
  useEffect(() => {
    const ws = new WebSocket(AI_SERVER_WS_URL);

    ws.onopen = () => {
      console.log('[Operation History] Connected to AI server');
    };

    ws.onmessage = (event) => {
      try {
        const operation = JSON.parse(event.data) as AIOperation;

        if (operation.type === 'tool_executed' && workflowRef.current) {
          console.log('[Operation History] Received AI operation:', operation.tool);

          // Convert operation to patch using current workflow
          const patch = operationToPatch(operation, workflowRef.current);

          if (patch) {
            console.log('[Operation History] Created patch:', patch);
            localHistoryRef.current.addPatch(patch);
          }
          // No else - navigation ops don't need patches
        }
      } catch (error) {
        console.error('[Operation History] Failed to process operation:', error);
      }
    };

    ws.onerror = (error) => {
      console.error('[Operation History] WebSocket error:', error);
    };

    ws.onclose = () => {
      console.log('[Operation History] Disconnected from AI server');
    };

    wsRef.current = ws;

    return () => {
      ws.close();
    };
  }, []); // Empty deps - connect only once
}
