/**
 * UI API Server
 * Provides HTTP endpoints for UI state management
 * Used by MCP UI server to query/modify UI state
 */

// Simple in-memory state for UI
interface UIServerState {
  activeWorkflow: {
    id: string | null;
    name: string | null;
  };
  selection: {
    nodeIds: string[];
    connectionIds: string[];
  };
}

const state: UIServerState = {
  activeWorkflow: { id: null, name: null },
  selection: { nodeIds: [], connectionIds: [] },
};

// HTTP server using Bun
const server = Bun.serve({
  hostname: "127.0.0.1",
  port: 7574,
  fetch(req) {
    const url = new URL(req.url);

    // CORS headers
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    };

    if (req.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    // GET /api/ui/active-workflow
    if (url.pathname === '/api/ui/active-workflow' && req.method === 'GET') {
      return Response.json(state.activeWorkflow, { headers: corsHeaders });
    }

    // POST /api/ui/active-workflow - set active workflow
    if (url.pathname === '/api/ui/active-workflow' && req.method === 'POST') {
      req.json().then((body: { workflowId: string; workflowName?: string }) => {
        state.activeWorkflow.id = body.workflowId;
        state.activeWorkflow.name = body.workflowName || null;
        console.log('[UI API] Active workflow set:', body.workflowId);
      });
      return Response.json({ success: true }, { headers: corsHeaders });
    }

    // GET /api/ui/selection
    if (url.pathname === '/api/ui/selection' && req.method === 'GET') {
      return Response.json(state.selection, { headers: corsHeaders });
    }

    // POST /api/ui/selection - set selection
    if (url.pathname === '/api/ui/selection' && req.method === 'POST') {
      req.json().then((body: { type: 'nodes' | 'connections'; ids: string[]; replace?: boolean }) => {
        const replace = body.replace ?? true;

        if (body.type === 'nodes') {
          state.selection.nodeIds = replace ? body.ids : [...state.selection.nodeIds, ...body.ids];
          if (replace) state.selection.connectionIds = [];
        } else {
          state.selection.connectionIds = replace ? body.ids : [...state.selection.connectionIds, ...body.ids];
          if (replace) state.selection.nodeIds = [];
        }

        console.log('[UI API] Selection updated:', state.selection);
      });
      return Response.json({ success: true }, { headers: corsHeaders });
    }

    return new Response('Not found', { status: 404, headers: corsHeaders });
  },
});

console.log(`[UI API] Server running at ${server.url}`);
