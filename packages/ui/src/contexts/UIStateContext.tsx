/**
 * UI State Context
 * Global state for active workflow and selection
 * Syncs with AI server via WebSocket
 */

import { createContext, useContext, useEffect, useCallback, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

export interface UIState {
  activeWorkflow: {
    id: string | null;
    name: string | null;
  };
  selection: {
    nodeIds: string[];
    connectionIds: string[];
  };
  selectedNode: {
    id: string | null;
    name: string | null;
    type: string | null;
  };
}

interface UIStateContextValue {
  state: UIState;
  setActiveWorkflow: (id: string | null, name: string | null) => void;
  setSelection: (nodeIds: string[], connectionIds: string[]) => void;
  selectNodes: (nodeIds: string[], replace?: boolean) => void;
  selectConnections: (connectionIds: string[], replace?: boolean) => void;
  setSelectedNode: (id: string | null, name: string | null, type: string | null) => void;
}

const UIStateContext = createContext<UIStateContextValue | null>(null);

const AI_SERVER_COMMANDS_WS_URL = 'ws://localhost:7579/commands';

export function UIStateProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<UIState>({
    activeWorkflow: {
      id: null,
      name: null,
    },
    selection: {
      nodeIds: [],
      connectionIds: [],
    },
    selectedNode: {
      id: null,
      name: null,
      type: null,
    },
  });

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

        // Handle UI commands from AI agent
        switch (command.type) {
          case 'open_workflow':
            navigate(`/flows/${command.workflowId}`);
            break;

          case 'select_nodes':
            selectNodes(command.nodeIds, command.replace ?? true);
            break;

          case 'select_connections':
            selectConnections(command.connectionIds, command.replace ?? true);
            break;

          case 'tool_executed':
            // Ignore tool execution events - they're for debugging, not UI commands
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
        await fetch('http://localhost:7579/ui-state', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            activeWorkflowId: state.activeWorkflow.id,
            activeWorkflowName: state.activeWorkflow.name,
            selectedNodeIds: state.selection.nodeIds,
            selectedConnectionIds: state.selection.connectionIds,
          }),
        });
      } catch (error) {
        console.error('[UIState] Failed to update backend:', error);
      }
    }, 300); // 300ms debounce

    return () => clearTimeout(timeoutId);
  }, [
    state.activeWorkflow.id,
    state.activeWorkflow.name,
    JSON.stringify(state.selection.nodeIds),
    JSON.stringify(state.selection.connectionIds),
  ]);

  const setActiveWorkflow = useCallback((id: string | null, name: string | null) => {
    setState(prev => ({
      ...prev,
      activeWorkflow: { id, name },
    }));
  }, []);

  const setSelection = useCallback((nodeIds: string[], connectionIds: string[]) => {
    setState(prev => ({
      ...prev,
      selection: { nodeIds, connectionIds },
    }));
  }, []);

  const selectNodes = useCallback((nodeIds: string[], replace = true) => {
    setState(prev => ({
      ...prev,
      selection: {
        nodeIds: replace ? nodeIds : [...new Set([...prev.selection.nodeIds, ...nodeIds])],
        connectionIds: replace ? [] : prev.selection.connectionIds,
      },
    }));
  }, []);

  const selectConnections = useCallback((connectionIds: string[], replace = true) => {
    setState(prev => ({
      ...prev,
      selection: {
        nodeIds: replace ? [] : prev.selection.nodeIds,
        connectionIds: replace ? connectionIds : [...new Set([...prev.selection.connectionIds, ...connectionIds])],
      },
    }));
  }, []);

  const setSelectedNode = useCallback((id: string | null, name: string | null, type: string | null) => {
    setState(prev => ({
      ...prev,
      selectedNode: { id, name, type },
    }));
  }, []);

  return (
    <UIStateContext.Provider
      value={{
        state,
        setActiveWorkflow,
        setSelection,
        selectNodes,
        selectConnections,
        setSelectedNode,
      }}
    >
      {children}
    </UIStateContext.Provider>
  );
}

export function useUIState() {
  const context = useContext(UIStateContext);
  if (!context) {
    throw new Error('useUIState must be used within UIStateProvider');
  }
  return context;
}
