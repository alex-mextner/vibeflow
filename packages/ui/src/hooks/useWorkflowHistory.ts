/**
 * Minimal hook for undo/redo operations
 * All history management happens on backend via file watcher
 */

import { useCallback, useState, useEffect } from "react";
import { CONFIG_API_URL } from "@/config/api";

interface UseWorkflowHistoryOptions {
  workflowId: string;
}

export type HistorySource = 'local' | 'remote' | 'commit' | 'external' | 'ai' | 'git';

export interface HistoryEntry {
  id: string;
  timestamp: number;
  description?: string;
  source?: HistorySource;
  author?: string;
  snapshot: {
    nodes?: any[];
    connections?: Record<string, any>;
  } | null;
}

export function useWorkflowHistory(options: UseWorkflowHistoryOptions) {
  const { workflowId } = options;

  // Track can undo/redo state
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [currentHistoryId, setCurrentHistoryId] = useState<string | null>(null);

  /**
   * Undo - restore previous version
   * Backend writes file, file watcher broadcasts to all clients
   */
  const undo = useCallback(async () => {
    try {
      const response = await fetch(`${CONFIG_API_URL}/history/${workflowId}/undo`);
      const result = await response.json();

      if (!response.ok) {
        console.warn("[useWorkflowHistory] Cannot undo:", result.error);
        return;
      }

      // Update undo/redo availability
      setCanUndo(result.canUndo || false);
      setCanRedo(result.canRedo || false);

      console.log("[useWorkflowHistory] Undo successful, file watcher will broadcast update");
    } catch (error) {
      console.error("[useWorkflowHistory] Failed to undo:", error);
    }
  }, [workflowId]);

  /**
   * Redo - restore next version
   * Backend writes file, file watcher broadcasts to all clients
   */
  const redo = useCallback(async () => {
    try {
      const response = await fetch(`${CONFIG_API_URL}/history/${workflowId}/redo`);
      const result = await response.json();

      if (!response.ok) {
        console.warn("[useWorkflowHistory] Cannot redo:", result.error);
        return;
      }

      // Update undo/redo availability
      setCanUndo(result.canUndo || false);
      setCanRedo(result.canRedo || false);

      console.log("[useWorkflowHistory] Redo successful, file watcher will broadcast update");
    } catch (error) {
      console.error("[useWorkflowHistory] Failed to redo:", error);
    }
  }, [workflowId]);

  /**
   * Fetch history list from backend
   */
  const fetchHistory = useCallback(async () => {
    if (!workflowId) return;

    try {
      const response = await fetch(`${CONFIG_API_URL}/history/${workflowId}`);
      if (!response.ok) {
        console.warn("[useWorkflowHistory] Failed to fetch history");
        return;
      }

      const result = await response.json();
      setHistory(result.history || []);
      setCurrentHistoryId(result.currentHistoryId || null);
      setCanUndo(result.canUndo || false);
      setCanRedo(result.canRedo || false);
    } catch (error) {
      console.error("[useWorkflowHistory] Failed to fetch history:", error);
    }
  }, [workflowId]);

  // Fetch history on mount and when workflowId changes
  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  return {
    undo,
    redo,
    canUndo,
    canRedo,
    history,
    currentHistoryId,
    refreshHistory: fetchHistory,
  };
}
