# VibeFlow MCP Tools Integration

This package provides integration between VibeFlow AI Agent and Model Context Protocol (MCP) servers, enabling AI agents to manage workflows, edit nodes, and execute operations using natural language.

## Overview

The MCP Tool integration allows AI Agents to access **45+ tools** across three MCP servers:

- **FlowEditor** (15 tools): Workflow structure management
- **NodeEditor** (16 tools): Node parameter and code editing
- **Executor** (14 tools): Workflow execution and monitoring

## Architecture

```
┌─────────────────────────────────────┐
│       AI Agent Node                 │
│  (with enableMcpTools=true)         │
└──────────────┬──────────────────────┘
               │
               │ Loads MCPToolManager
               ▼
┌─────────────────────────────────────┐
│      MCPToolManager                 │
│  - Connects to MCP servers          │
│  - Discovers tools                  │
│  - Wraps as LangChain tools         │
└──────────────┬──────────────────────┘
               │
               │ STDIO Protocol
               ▼
┌──────────────────────────────────────┐
│    VibeFlow MCP Servers              │
│  - vibeflow-flow-editor   (Port -)  │
│  - vibeflow-node-editor   (Port -)  │
│  - vibeflow-executor      (Port -)  │
└──────────────┬───────────────────────┘
               │
               │ HTTP API
               ▼
┌──────────────────────────────────────┐
│  @repo/config (Port 7575)           │
│  @repo/core   (Port 7576)           │
└──────────────────────────────────────┘
```

## Usage

### 1. In AI Agent Node

Enable MCP tools in the AI Agent node configuration:

```typescript
// In workflow JSON
{
  "nodes": [
    {
      "name": "AI Agent",
      "type": "@n8n/n8n-nodes-langchain.agent",
      "parameters": {
        "enableMcpTools": true,
        "mcpToolsConfig": "vibeflow",  // or "flow-editor", "node-editor", "executor"
        "text": "Create a new workflow with a code node that says hello"
      }
    }
  ]
}
```

### 2. As Standalone MCP Tool Node

You can also use the MCPTool node directly to expose MCP tools to other AI Agent nodes:

```typescript
{
  "nodes": [
    {
      "name": "MCP Tool",
      "type": "@vibeflow/mcp-tool",
      "parameters": {
        "serverConfig": "vibeflow"
      }
    },
    {
      "name": "AI Agent",
      "type": "@n8n/n8n-nodes-langchain.agent",
      "parameters": {
        "text": "List all workflows"
      }
    }
  ],
  "connections": {
    "MCP Tool": {
      "ai_tool": [[{
        "node": "AI Agent",
        "type": "ai_tool",
        "index": 0
      }]]
    }
  }
}
```

## Available Tools

### FlowEditor Tools (15)

Workflow structure management:

- `create_workflow` - Create a new workflow
- `get_workflow` - Get workflow by ID
- `update_workflow` - Update workflow (partial)
- `delete_workflow` - Delete a workflow
- `list_workflows` - List all workflows
- `add_node` - Add node to workflow
- `delete_node` - Delete node from workflow
- `move_node` - Move node position
- `rename_node` - Rename a node
- `duplicate_node` - Duplicate a node
- `add_connection` - Connect two nodes
- `delete_connection` - Delete connection
- `get_connections` - Get all connections
- `auto_layout` - Auto-arrange nodes
- `get_node_position` - Get node position

### NodeEditor Tools (16)

Node parameter and content editing:

- `get_node_parameters` - Get node parameters
- `update_node_parameter` - Update single parameter
- `update_node_parameters` - Update multiple parameters
- `reset_parameter_to_default` - Reset to default
- `get_parameter_schema` - Get parameter schema
- `validate_node` - Validate node configuration
- `get_node_code` - Get Code node JavaScript
- `update_node_code` - Update Code node JavaScript
- `get_node_content` - Get StickyNote content
- `update_node_content` - Update StickyNote content
- `pin_node_data` - Pin test data
- `unpin_node_data` - Remove pinned data
- `get_pinned_data` - Get pinned data
- `evaluate_expression` - Evaluate n8n expression
- `validate_expression` - Validate expression
- `suggest_completions` - Get autocomplete suggestions

### Executor Tools (14)

Workflow execution and monitoring:

- `execute_workflow` - Execute a workflow
- `execute_node` - Execute single node (test)
- `stop_execution` - Stop running execution
- `resume_execution` - Resume paused execution
- `get_execution_status` - Get execution status
- `get_execution_result` - Get execution result
- `get_node_output` - Get node output data
- `list_executions` - List recent executions
- `get_execution_logs` - Get execution logs
- `test_node_with_input` - Test node with data
- `dry_run_workflow` - Validate workflow (dry run)
- `list_available_nodes` - List all node types
- `get_node_definition` - Get node definition
- `search_nodes` - Search for node types

## Example Prompts

### Create Workflow

```
Create a new workflow called "Data Pipeline" with:
1. A Webhook node to receive data
2. A Code node to process the data
3. Connect them together
```

### Modify Workflow

```
In workflow "data-pipeline":
1. Add an HTTP Request node after the Code node
2. Set the HTTP Request URL to https://api.example.com
3. Connect Code → HTTP Request
```

### Execute and Monitor

```
Execute workflow "data-pipeline" and monitor it until completion.
If it fails, show me the logs.
```

### Debug Workflow

```
Validate workflow "data-pipeline" without executing it.
Check for any configuration errors or missing connections.
```

## Configuration

### Environment Variables

Required in `/Users/ultra/xp/vibeflow/packages/core/.env`:

```bash
# VibeFlow Internal APIs (for MCP servers)
CONFIG_API_URL=http://localhost:7575
CORE_API_URL=http://localhost:7576

# Optional: Anthropic API for Claude-powered agents
ANTHROPIC_API_KEY=your_key_here
```

### MCP Server Paths

The default configuration uses absolute paths to MCP server entry points:

```typescript
export const VIBEFLOW_MCP_SERVERS: MCPServerConfig[] = [
  {
    name: 'vibeflow-flow-editor',
    command: 'bun',
    args: ['run', '/Users/ultra/xp/vibeflow/packages/mcp/flow-editor/src/index.ts'],
    env: {
      CONFIG_API_URL: process.env.CONFIG_API_URL || 'http://localhost:7575',
    },
  },
  // ... other servers
];
```

To customize paths, edit `VIBEFLOW_MCP_SERVERS` in `MCPTool.ts` or use the `custom` configuration option.

## Testing

Run the integration test:

```bash
cd /Users/ultra/xp/vibeflow/packages/core
bun test-agent-with-mcp.ts
```

Expected output:
```
=== Testing MCP Tools Integration ===

Step 1: Connecting to MCP servers...
  ✓ Connected to vibeflow-flow-editor
  ✓ Connected to vibeflow-node-editor
  ✓ Connected to vibeflow-executor

Step 2: Discovering available tools...
  ✓ Found 45 tools total

Step 3: Testing list_workflows tool...
  ✓ Result: [...]

Step 4: Testing create_workflow tool...
  ✓ Workflow created: {...}
  ✓ Workflow ID: test-workflow-created-by-ai-agent

Step 5: Testing add_node tool...
  ✓ Node added: {...}

Step 6: Cleaning up - deleting test workflow...
  ✓ Test workflow deleted

=== MCP Tools Integration Test Complete ===
```

## Programmatic Usage

### Using MCPToolManager directly

```typescript
import { MCPToolManager, VIBEFLOW_MCP_SERVERS } from './tool/MCPTool.ts';

const manager = new MCPToolManager();

// Connect to all servers
for (const config of VIBEFLOW_MCP_SERVERS) {
  await manager.connect(config);
}

// Get all available tools
const tools = await manager.getAllTools();
console.log(`Loaded ${tools.length} tools`);

// Call a tool
const createWorkflowTool = tools.find(t => t.name === 'mcp__create_workflow');
const result = await createWorkflowTool.invoke({
  name: "My New Workflow"
});

// Cleanup
await manager.disconnectAll();
```

### Using with LangChain Agent

```typescript
import { Agent } from '../agent/Agent.ts';
import { MCPToolManager, VIBEFLOW_MCP_SERVERS } from '../tool/MCPTool.ts';

// Load MCP tools
const manager = new MCPToolManager();
await manager.connect(VIBEFLOW_MCP_SERVERS[0]); // FlowEditor only
const mcpTools = await manager.getTools('vibeflow-flow-editor');

// Use with AI Agent
const agent = new Agent();
// ... configure agent with mcpTools
```

## Troubleshooting

### MCP Server Connection Fails

**Error:** `Failed to connect to MCP server`

**Solution:**
1. Check that Config and Core servers are running:
   ```bash
   curl http://localhost:7575/configs
   curl http://localhost:7576/status
   ```
2. Verify MCP server paths in `VIBEFLOW_MCP_SERVERS`
3. Check environment variables in `.env`

### Tools Not Loading

**Error:** `Found 0 tools`

**Solution:**
1. Check MCP server logs (stderr output)
2. Verify server is responding to `listTools` request
3. Test MCP server independently:
   ```bash
   cd /Users/ultra/xp/vibeflow/packages/mcp/flow-editor
   bun test
   ```

### Tool Invocation Fails

**Error:** `Received tool input did not match expected schema`

**Solution:**
1. Check tool schema with `get_parameter_schema`
2. Ensure input matches expected format (object vs string)
3. Use proper argument structure:
   ```typescript
   // ✓ Correct
   tool.invoke({ name: "value" })

   // ✗ Incorrect
   tool.invoke(JSON.stringify({ name: "value" }))
   ```

### Rate Limiting

MCP tools may be rate-limited by the underlying APIs. Configure `maxIterations` in AI Agent options to prevent excessive calls:

```typescript
{
  "options": {
    "maxIterations": 50
  }
}
```

## Performance

- **Cold start:** ~2-3s (MCP server initialization)
- **Tool discovery:** ~100-200ms per server
- **Tool invocation:** ~10-100ms (depends on operation)
- **Concurrent tools:** Up to 3 servers simultaneously

## Security

- MCP servers run as child processes with restricted access
- Tools validate all input parameters against schemas
- No direct database or file system access (goes through APIs)
- Environment variables are not exposed to AI agents

## Limitations

1. **No streaming:** Tool results are returned as complete responses
2. **Synchronous only:** Tools must complete before agent continues
3. **No persistence:** Tool connections are session-scoped
4. **STDIO only:** Currently only supports STDIO transport (not HTTP/SSE)

## Roadmap

- [ ] HTTP/SSE transport support for web clients
- [ ] Streaming tool responses
- [ ] Tool result caching
- [ ] Persistent MCP connections
- [ ] Tool usage analytics
- [ ] Custom tool registration API

## Contributing

To add a new MCP server:

1. Create server in `packages/mcp/<server-name>/`
2. Follow MCP SDK structure (see existing servers)
3. Add server config to `VIBEFLOW_MCP_SERVERS` in `MCPTool.ts`
4. Test with `test-agent-with-mcp.ts`
5. Update this README with new tools

## License

See [LICENSE](../../../../LICENSE)
