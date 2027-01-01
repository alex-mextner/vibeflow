# VibeFlow AI Server

Standalone AI chat server with SSE streaming, full conversation history storage, and MCP tools integration.

## Features

- **SSE Streaming**: Token-by-token streaming of AI responses
- **Full Chat History**: SQLite database stores complete conversation history
- **MCP Tools Integration**: Direct integration with VibeFlow MCP servers (flow-editor, node-editor, executor)
- **Session Management**: Track conversations by session and workflow
- **Tool Call Tracking**: Store all tool calls, inputs, and results

## Quick Start

```bash
# Install dependencies
bun install

# Configure environment
cp .env.example .env
# Edit .env with your ANTHROPIC_API_KEY

# Run server
bun run dev
```

`bun run dev` passes `--loopback`, so the server listens only on `http://127.0.0.1:7579`. `bun run start` listens on all network interfaces, so other machines can reach it.

## API Endpoints

### Health Check
```bash
GET /health
```

### Sessions

#### Create Session
```bash
POST /sessions
Content-Type: application/json

{
  "workflowId": "optional-workflow-id",
  "workflowName": "optional-workflow-name"
}
```

#### Get Session
```bash
GET /sessions/:sessionId
```

#### List Sessions
```bash
GET /sessions
```

#### Get Messages
```bash
GET /sessions/:sessionId/messages
```

### Chat (SSE Streaming)

```bash
POST /chat
Content-Type: application/json

{
  "sessionId": "session-id",
  "message": "Your message here",
  "workflowId": "optional-workflow-id",
  "workflowName": "optional-workflow-name"
}
```

**Response**: Server-Sent Events stream

Event types:
- `text_start` - Text block started
- `token` - Token received (data: `{text: string}`)
- `tool_start` - Tool call started (data: `{id, tool}`)
- `tool_call` - Tool call executed (data: `{id, tool, input}`)
- `tool_result` - Tool result received (data: `{id, tool, result}`)
- `tool_error` - Tool execution failed (data: `{id, tool, error}`)
- `done` - Stream completed
- `error` - Error occurred (data: `{error: string}`)

## Environment Variables

```bash
AI_SERVER_PORT=7579              # Server port
ANTHROPIC_API_KEY=sk-ant-...     # Required: Anthropic API key
AI_DB_PATH=./data/ai-chat.db     # SQLite database path
CONFIG_API_URL=http://localhost:7575  # Config API URL for MCP servers
```

## Database Schema

### chat_sessions
- id (TEXT PRIMARY KEY)
- userId (TEXT)
- workflowId (TEXT)
- workflowName (TEXT)
- createdAt (INTEGER)
- updatedAt (INTEGER)

### chat_messages
- id (TEXT PRIMARY KEY)
- sessionId (TEXT, FK)
- role (TEXT: user/assistant/system)
- content (TEXT)
- toolCalls (TEXT, JSON)
- timestamp (INTEGER)

### tool_calls
- id (TEXT PRIMARY KEY)
- messageId (TEXT, FK)
- sessionId (TEXT, FK)
- tool (TEXT)
- input (TEXT, JSON)
- result (TEXT, JSON)
- status (TEXT: pending/success/error)
- timestamp (INTEGER)

## MCP Tools

The AI server automatically connects to three MCP servers:

1. **vibeflow-flow-editor** - Workflow structure management
2. **vibeflow-node-editor** - Node parameter and content management
3. **vibeflow-executor** - Workflow execution and monitoring

All tools from these servers are available to the AI agent.

## Example Client (JavaScript)

```javascript
const eventSource = new EventSource('http://localhost:7579/chat', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    sessionId: 'my-session-123',
    message: 'Create a new workflow',
    workflowId: 'my-workflow-1'
  })
});

eventSource.addEventListener('token', (event) => {
  const data = JSON.parse(event.data);
  console.log('Token:', data.text);
});

eventSource.addEventListener('done', () => {
  console.log('Stream completed');
  eventSource.close();
});

eventSource.addEventListener('error', (event) => {
  const data = JSON.parse(event.data);
  console.error('Error:', data.error);
  eventSource.close();
});
```

## Testing

```bash
# Run test script
./test-ai-server.sh

# Manual test
curl -N -X POST http://localhost:7579/chat \
  -H "Content-Type: application/json" \
  -d '{
    "sessionId": "test-123",
    "message": "Hello, what can you do?"
  }'
```

## Development

```bash
# Watch mode
bun run dev

# Build
bun run build

# Type check
bunx tsc --noEmit
```

## Integration with VibeFlow UI

The AI server is designed to replace the embedded AI chat in `packages/core`. To integrate:

1. Update `AIChat.tsx` to use EventSource instead of fetch
2. Point to `http://localhost:7579/chat`
3. Handle SSE events for streaming tokens and tool calls
4. Store sessionId in localStorage for conversation persistence

## Architecture

```
┌─────────────┐
│  AI Server  │
│  (Port 7579)│
└──────┬──────┘
       │
       ├─ SQLite DB (chat history)
       │
       ├─ Anthropic API (Claude)
       │
       └─ MCP Servers (stdio)
           ├─ flow-editor
           ├─ node-editor
           └─ executor
```

## License

MIT
