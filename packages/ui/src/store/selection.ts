/**
 * Selection store using signals
 * Manages selected nodes and connections in the workflow editor
 */

import { signal } from "@preact/signals-react";
import { CONFIG_API_URL } from "@/config/api";

// Signals
export const selectedNodeIds = signal<Set<string>>(new Set());
export const selectedConnectionIds = signal<Set<string>>(new Set());
export const activeWorkflowId = signal<string | null>(null);
export const activeWorkflowName = signal<string | null>(null);
export const activeWorkflowNodeIds = signal<string[]>([]); // All node IDs in current workflow
export const openedNodeId = signal<string | null>(null); // Currently opened node in NodeEditor

// Actions
export const selectNodes = (nodeIds: string[], replace = true) => {
  if (replace) {
    selectedNodeIds.value = new Set(nodeIds);
    selectedConnectionIds.value = new Set();
  } else {
    selectedNodeIds.value = new Set([...selectedNodeIds.value, ...nodeIds]);
  }
};

export const selectConnections = (connectionIds: string[], replace = true) => {
  if (replace) {
    selectedConnectionIds.value = new Set(connectionIds);
    selectedNodeIds.value = new Set();
  } else {
    selectedConnectionIds.value = new Set([...selectedConnectionIds.value, ...connectionIds]);
  }
};

export const selectAllNodes = () => {
  // Use cached node IDs from active workflow
  const allNodeIds = activeWorkflowNodeIds.value;
  console.log('[Selection] selectAllNodes called, available node IDs:', allNodeIds);

  if (allNodeIds.length === 0) {
    console.warn('[Selection] No nodes in active workflow');
    return;
  }

  console.log('[Selection] Selecting all nodes:', allNodeIds);
  selectedNodeIds.value = new Set(allNodeIds);
  selectedConnectionIds.value = new Set();
  console.log('[Selection] selectedNodeIds after update:', selectedNodeIds.value);
};

export const clearSelection = () => {
  selectedNodeIds.value = new Set();
  selectedConnectionIds.value = new Set();
};

export const setActiveWorkflow = (id: string | null, name: string | null, nodeIds: string[] = []) => {
  activeWorkflowId.value = id;
  activeWorkflowName.value = name;
  activeWorkflowNodeIds.value = nodeIds;
  // Clear selection when switching workflows
  clearSelection();
};

export const setOpenedNode = (nodeId: string | null) => {
  openedNodeId.value = nodeId;
};

// Helper to check if a node is selected
export const isNodeSelected = (nodeId: string) => {
  return selectedNodeIds.value.has(nodeId);
};

// Helper to check if a connection is selected
export const isConnectionSelected = (connectionId: string) => {
  return selectedConnectionIds.value.has(connectionId);
};
