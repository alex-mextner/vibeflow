/**
 * UI State Context
 * Connects AI server commands WebSocket to signals store
 */

import { useEffect, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import * as selection from '@/store/selection';

const AI_SERVER_COMMANDS_WS_URL = 'ws://localhost:7579/commands';
const AI_SERVER_URL = 'http://localhost:7579';

export function UIStateProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();

  // Connect to AI server commands WebSocket (receive UI commands only)
  useEffect(() => {
    const ws = new WebSocket(AI_SERVER_COMMANDS_WS_URL);

    ws.onopen = () => {
      console.log('[UIState] Connected to AI commands WebSocket');
    };

    ws.onmessage = (event) => {
      try {
        const command = JSON.parse(event.data);
        console.log('[UIState] Received command from AI:', command);

        // Handle UI commands from MCP UI server
        switch (command.type) {
          case 'open_workflow':
            navigate(`/flows/${command.workflowId}`);
            break;

          case 'select_nodes':
            selection.selectNodes(command.nodeIds, command.replace ?? true);
            break;

          case 'select_connections':
            selection.selectConnections(command.connectionIds, command.replace ?? true);
            break;

          case 'select_all_nodes':
            selection.selectAllNodes();
            break;

          default:
            console.warn('[UIState] Unknown command type:', command.type);
        }
      } catch (error) {
        console.error('[UIState] Failed to parse command:', error);
      }
    };

    ws.onerror = (error) => {
      console.error('[UIState] WebSocket error:', error);
    };

    ws.onclose = () => {
      console.log('[UIState] WebSocket disconnected');
    };

    return () => {
      ws.close();
    };
  }, [navigate]);

  // Send UI state updates to AI server via HTTP (debounced)
  useEffect(() => {
    const timeoutId = setTimeout(async () => {
      try {
        console.log('[UIState] Sending state update to backend');
        await fetch(`${AI_SERVER_URL}/ui-state`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            activeWorkflowId: selection.activeWorkflowId.value,
            activeWorkflowName: selection.activeWorkflowName.value,
            selectedNodeIds: Array.from(selection.selectedNodeIds.value),
            selectedConnectionIds: Array.from(selection.selectedConnectionIds.value),
            openedNodeId: selection.openedNodeId.value,
          }),
        });
      } catch (error) {
        console.error('[UIState] Failed to update backend:', error);
      }
    }, 300); // 300ms debounce

    return () => clearTimeout(timeoutId);
  }, [
    selection.activeWorkflowId.value,
    selection.activeWorkflowName.value,
    // Track changes to Set contents
    selection.selectedNodeIds.value.size,
    selection.selectedConnectionIds.value.size,
    selection.openedNodeId.value,
  ]);

  return <>{children}</>;
}
