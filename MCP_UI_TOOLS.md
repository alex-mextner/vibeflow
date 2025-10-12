# MCP UI Tools Documentation

This document describes the available tools in the `vibeflow-ui` MCP server for interacting with the VibeFlow UI state.

## Available Tools

### get_active_workflow

Get currently active workflow information (id, name).

**Parameters:** None

**Returns:**
```json
{
  "id": "workflow-id",
  "name": "Workflow Name"
}
```

### get_selected_nodes

Get currently selected nodes and connections in the workflow editor.

**Parameters:** None

**Returns:**
```json
{
  "nodeIds": ["node-1", "node-2"],
  "connectionIds": ["conn-1"]
}
```

### get_opened_node

Get currently opened node in NodeEditor. Returns `null` if no node is currently opened.

**Parameters:** None

**Returns:**
```json
{
  "openedNodeId": "node-123"
}
```

Or when no node is opened:
```json
{
  "openedNodeId": null
}
```

**Use Case:** This tool is useful when you want to edit or inspect the currently opened node in the NodeEditor. For example, if the user says "change the code in this node" or "what's in this node", you can use this tool to find out which node is currently being edited.

### open_workflow

Open/switch to a specific workflow in the UI.

**Parameters:**
- `workflowId` (string, required): Workflow ID to open

**Returns:**
```json
{
  "success": true
}
```

### select_nodes

Select one or more nodes in the workflow editor.

**Parameters:**
- `nodeIds` (string[], required): Array of node IDs to select
- `replace` (boolean, optional): Replace current selection (default: true)

**Returns:**
```json
{
  "success": true
}
```

### select_connections

Select one or more connections in the workflow editor.

**Parameters:**
- `connectionIds` (string[], required): Array of connection IDs to select
- `replace` (boolean, optional): Replace current selection (default: true)

**Returns:**
```json
{
  "success": true
}
```

### select_all_nodes

Select all nodes in the currently active workflow.

**Parameters:** None

**Returns:**
```json
{
  "success": true
}
```

## UI State Tracking

The UI state is automatically synchronized from the frontend to the AI server via HTTP POST to `/ui-state` endpoint. The state includes:

- `activeWorkflowId`: Currently active workflow ID
- `activeWorkflowName`: Currently active workflow name
- `selectedNodeIds`: Array of selected node IDs
- `selectedConnectionIds`: Array of selected connection IDs
- `openedNodeId`: Currently opened node ID in NodeEditor (or null)

The state is debounced (300ms) to avoid excessive updates.

## Implementation Details

### Frontend (UI)

1. **Store** (`packages/ui/src/store/selection.ts`):
   - Signal `openedNodeId` tracks the currently opened node
   - Action `setOpenedNode(nodeId)` updates the signal

2. **NodeEditor** (`packages/ui/src/components/app/NodeEditor.tsx`):
   - Sets `openedNodeId` on mount
   - Clears `openedNodeId` on unmount

3. **UIStateContext** (`packages/ui/src/contexts/UIStateContext.tsx`):
   - Sends `openedNodeId` to AI server along with other UI state

### Backend

1. **Database** (`packages/ai-server/src/database.ts`):
   - `ui_state` table has `openedNodeId` column
   - Automatic migration adds column if it doesn't exist

2. **AI Server** (`packages/ai-server/src/index.ts`):
   - Receives `openedNodeId` in POST `/ui-state`
   - Returns `openedNodeId` in GET `/ui-state`

3. **MCP UI Server** (`packages/mcp/ui/src/index.ts`):
   - Provides `get_opened_node` tool
   - Fetches UI state from AI server
   - Returns `openedNodeId` to MCP client

## Testing

You can test the tool by:

1. Opening VibeFlow UI in browser
2. Opening any node in NodeEditor
3. Running:
   ```bash
   curl -s http://localhost:7579/ui-state | jq .openedNodeId
   ```
4. You should see the node ID (not null)

To test via MCP, the AI assistant can use the `get_opened_node` tool directly.
