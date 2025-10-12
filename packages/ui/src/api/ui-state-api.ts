/**
 * UI State API
 * Exposes UI state via HTTP for MCP server access
 * Uses a simple HTTP server that reads from window.VibeflowUI
 */

declare global {
  interface Window {
    VibeflowUI: {
      getActiveWorkflow: () => { id: string | null; name: string | null };
      getSelection: () => { nodeIds: string[]; connectionIds: string[] };
      setActiveWorkflow: (id: string, name?: string) => void;
      selectNodes: (nodeIds: string[], replace?: boolean) => void;
      selectConnections: (connectionIds: string[], replace?: boolean) => void;
    };
  }
}

// Initialize global API object (will be populated by UI)
window.VibeflowUI = window.VibeflowUI || {
  getActiveWorkflow: () => ({ id: null, name: null }),
  getSelection: () => ({ nodeIds: [], connectionIds: [] }),
  setActiveWorkflow: () => {},
  selectNodes: () => {},
  selectConnections: () => {},
};

export {};
