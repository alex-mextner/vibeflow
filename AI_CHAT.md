# AI Chat - Complete Guide

AI Chat is a standalone chat assistant powered by Claude 3.5 Sonnet with access to 45+ VibeFlow MCP tools for workflow automation.

## Quick Start

### 1. Add Anthropic API Key

Create/edit `packages/core/.env`:

```bash
ANTHROPIC_API_KEY=sk-ant-api03-your-key-here
```

Get your key from: https://console.anthropic.com/settings/keys

### 2. Check Servers Are Running

```bash
# Config server (port 7575)
curl http://localhost:7575/configs

# Core server (port 7576)
curl http://localhost:7576/status
```

If not running, start them:

```bash
# Terminal 1: Config server
cd packages/config && bun dev

# Terminal 2: Core server
cd packages/core && bun dev

# Terminal 3: UI
cd packages/ui && bun dev
```

### 3. Test from Terminal

```bash
curl -N http://localhost:7576/api/chat \
  -H "Content-Type: application/json" \
  -d '{
    "messages": [
      {"role": "user", "content": "List all workflows"}
    ],
    "enableMcpTools": true
  }'
```

You should see an SSE stream with Claude's response.

### 4. Use in UI

1. Open http://localhost:5173
2. Open any workflow
3. Find AI chat in the bottom-right corner
4. Try these commands:
   - "List all workflows"
   - "Create a workflow called Test"
   - "Add a code node"
   - "What nodes are available?"

## What AI Chat Can Do

AI Chat has access to **45 MCP tools** across 3 servers:

### Flow Editor (15 tools)
- Create/delete workflows
- Add/remove nodes
- Manage connections between nodes
- Auto-layout
- Get workflow structure

### Node Editor (16 tools)
- Edit node parameters
- Update code in Code nodes
- Validate configurations
- Pin/unpin test data
- Get node parameter schemas

### Executor (14 tools)
- Execute workflows
- Monitor execution status
- Get execution results
- Dry run validation
- List available node types

## Example Commands

### Workflow Management
```
"Create a new workflow called Data Pipeline"
"List all my workflows"
"Delete workflow test-flow"
"Show me the structure of workflow data-pipeline"
```

### Node Operations
```
"Add a webhook node to workflow data-pipeline"
"Connect webhook to code node"
"Update the code in node Code1 to return hello world"
"Change sticky note color to red"
"What parameters does the HTTP Request node have?"
```

### Execution
```
"Execute workflow data-pipeline"
"Show execution status"
"What's the output from node Code1?"
"Get the latest execution result"
```

### Discovery
```
"What node types are available?"
"Search for HTTP nodes"
"Show me the definition of the telegram node"
```

## Architecture

```
UI (React)
  ↓ SSE POST /api/chat
Core Server (Port 7576)
  ↓
AIChatService (Claude 3.5 Sonnet)
  ↓
MCPToolManager
  ↓ STDIO
3 MCP Servers
  ├─ vibeflow-flow-editor
  ├─ vibeflow-node-editor
  └─ vibeflow-executor
  ↓ HTTP
Config Server (7575) + Core Server (7576)
```

## UI Features

The AI Chat component includes:

- **Resizable panel** - Drag top-left corner to resize (5 width × 10 height presets)
- **Chat history** - Access previous conversations via hamburger menu
- **Tool call details** - Click on tool badges to view input/output
- **Smart hints** - Shows suggested actions when chat is empty
- **Keyboard shortcuts** - Cmd+C/V disabled on canvas when chat is open
- **Auto-save** - Chat history persists in localStorage

## Integration Example

```tsx
import { AIChat } from '@/components/app/AIChat';

function FlowEditor() {
  return (
    <AIChat
      workflowId={workflow?.id}
      workflowName={workflow?.name}
      selectedNodeId={selectedNode?.id}
      selectedNodeName={selectedNode?.name}
      selectedNodeType={selectedNode?.type}
      onWorkflowChange={() => {
        // Refetch workflow when AI makes changes
        queryClient.invalidateQueries({ queryKey: ['workflow', workflow?.id] });
      }}
      onOpenNodesPalette={() => setNodesPaletteOpen(true)}
      onExpandedChange={setIsAIChatExpanded}
      className="ai-chat-container"
    />
  );
}
```

## Important: Parameter Schema

AI Chat now follows a strict rule:

**Before modifying ANY node parameter**, it MUST call `get_node_parameters` to understand:
- Available parameter names and paths
- Parameter types (string, number, boolean, enum)
- Valid value ranges (min/max for numbers)
- Enum options (e.g., color choices)
- Default values
- Required fields

This prevents the AI from using incorrect parameter names or values.

## Troubleshooting

### "ANTHROPIC_API_KEY is required"
Add your API key to `packages/core/.env` and restart Core server.

### "You have reached your API usage limits"
Check your Anthropic console:
1. Visit https://console.anthropic.com/settings/limits
2. Increase spending limits if needed
3. Check if date is correct (may be a bug in their system)

### Chat not responding
1. Check browser console for errors
2. Check Core server logs
3. Ensure Config server is running on port 7575

### Tools not working
You should see in Core server logs:
```
[AI Chat] MCP tools initialized: [ 'vibeflow-flow-editor', 'vibeflow-node-editor', 'vibeflow-executor' ]
```

If not, check:
- Config server is running
- MCP server executables are built
- No STDIO connection errors in logs

### Copy/paste not working in chat
This is by design - Cmd+C/V are disabled on canvas when chat is open, but should work inside chat messages and input. If not working, check that `isAIChatExpanded` state is properly tracked.

## Cost Estimates

Claude 3.5 Sonnet pricing (January 2025):
- Input: ~$3 per 1M tokens
- Output: ~$15 per 1M tokens

Typical usage:
- Simple chat message: 500-2000 tokens
- Tool call: +200-500 tokens per tool
- Average conversation: $0.01-0.05

Budget recommendations:
- Development: $10-20/month
- Production: Scale based on usage

## File Locations

**Backend:**
- Service: `packages/core/src/services/ai-chat.ts`
- API Endpoint: `packages/core/src/server/index.ts` (line 1016)
- MCP Tools: `packages/core/contrib/nodes/langchain/tool/MCPTool.ts`

**Frontend:**
- Component: `packages/ui/src/components/app/AIChat.tsx`
- Styles: `packages/ui/src/components/app/AIChat.css`
- Integration: `packages/ui/src/pages/Editor/FlowEditor.tsx` (line 3800)

**MCP Servers:**
- Flow Editor: `packages/mcp/flow-editor/src/index.ts`
- Node Editor: `packages/mcp/node-editor/src/index.ts`
- Executor: `packages/mcp/executor/src/index.ts`
- Shared: `packages/mcp/shared/src/types.ts`

## Development Tips

### Adding New MCP Tools

1. Add tool to appropriate MCP server (`packages/mcp/*/src/index.ts`)
2. Restart Core server to pick up changes
3. Test with curl or in UI

### Debugging Tool Calls

Click on tool call badges in chat to view:
- Input parameters (what AI sent)
- Output result (what tool returned)
- Status (success/error/pending)

### Testing System Prompt Changes

Edit `packages/core/src/services/ai-chat.ts` line 133+ and restart Core server.

### Customizing UI

All styles in `packages/ui/src/components/app/AIChat.css`:
- Resize icon, chat colors, animations
- Tool call badges, message bubbles
- History panel, header buttons

## Related Documentation

- [Main README](./README.md) - VibeFlow overview
- [Core Engine](./packages/core/README.md) - Execution engine details
- [Config Server](./packages/config/README.md) - API documentation
- [UI Components](./packages/ui/README.md) - Frontend architecture

---

**Ready to use!** 🎉

Open your workflow editor and start chatting with AI to automate your workflows.
