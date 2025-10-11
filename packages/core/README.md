# VibeFlow Core

**Universal n8n-compatible workflow execution engine.**

## What is it?

VibeFlow Core is a lightweight execution engine for workflows that:

- ✅ **n8n Compatible** - Reads and executes n8n workflow JSON
- 🚀 **Runs on Bun** - Fast, modern runtime
- 🔗 **Wait/Webhook Support** - Pause and resume workflows via webhooks
- 📦 **Modular Architecture** - Nodes as separate packages
- 🤖 **AI Integration** - Built-in LangChain nodes

## Architecture

```
packages/core/
├── src/
│   ├── types/           # n8n-compatible types
│   ├── engine/          # Execution Engine
│   │   ├── workflow-executor.ts
│   │   ├── node-executor.ts
│   │   ├── execution-context.ts
│   │   ├── webhook-registry.ts
│   │   └── execution-store.ts
│   ├── server/          # Bun HTTP Server
│   └── database/        # SQLite persistence
└── contrib/nodes/       # Built-in nodes
    ├── base/            # Node, WebhookNode
    ├── langchain/       # LangChain nodes
    └── ...
```

## Quick Start

### 1. Installation

```bash
cd packages/core
bun install
```

### 2. Configuration

Create `.env` file:

```bash
PORT=7576
CONFIG_API=http://localhost:7575
INTERNAL_API_KEY=your-shared-secret
TELEGRAM_BOT_TOKEN=your_token
OPENROUTER_API_KEY=your_key
```

### 3. Run Server

```bash
bun run dev
```

Server starts at `http://localhost:7576`

### 4. Test API

```bash
# Check server status
curl http://localhost:7576/status

# List available nodes
curl http://localhost:7576/nodes
```

## Supported Nodes

### Built-in Nodes (15+)

#### Core Nodes (n8n-nodes-base)

| Node | Type | Description | Status |
|------|------|-------------|--------|
| **Webhook** | trigger | Receive HTTP webhooks | ✅ Full |
| **Wait** | control | Pause workflow (webhook/time) | ✅ Full |
| **Code** | transform | Execute JavaScript | ✅ Full |
| **HTTP Request** | action | Make HTTP requests | ✅ Full |
| **If** | transform | Conditional routing | ✅ Full |
| **Switch** | transform | Multi-branch routing | ✅ Full |
| **Split Out** | transform | Split arrays to items | ✅ Full |
| **Split In Batches** | transform | Process items in batches | ✅ Full |
| **Telegram** | action | Send Telegram messages | ✅ Full |
| **Markdown** | transform | Convert Markdown ↔ HTML | ✅ Full |
| **Execute Workflow** | action | Call sub-workflows | ✅ Full |
| **Execute Workflow Trigger** | trigger | Start from parent workflow | ✅ Full |

#### LangChain Nodes (@n8n/n8n-nodes-langchain)

| Node | Description | Status |
|------|-------------|--------|
| **OpenRouter LLM** | OpenRouter API integration | ✅ Full |
| **Agent** | LangChain agent executor | ✅ Full |
| **Output Parser Structured** | Parse LLM output to JSON | ✅ Full |
| **Document Loader** | Load documents for RAG | ✅ Full |
| **Vector Store (In-Memory)** | Store embeddings | ✅ Full |
| **Embeddings (HuggingFace)** | Generate embeddings | ✅ Full |
| **Text Splitter** | Split text into chunks | ✅ Full |

#### External Nodes (Auto-loaded)

- **Brave Search** - `@brave/n8n-nodes-brave-search`
- **Playwright** - `n8n-nodes-playwright-scripts`
- Any n8n community node with `n8n.nodes` in package.json

## Node Examples

### Code Node

Execute JavaScript with access to workflow data:

```typescript
{
  "type": "n8n-nodes-base.code",
  "parameters": {
    "mode": "runOnceForAllItems",
    "language": "javaScript",
    "jsCode": `
      // Access all input items
      const items = $input.all();

      // Transform data
      return items.map(item => ({
        json: {
          ...item.json,
          processed: true,
          timestamp: Date.now()
        }
      }));
    `
  }
}
```

**Sandbox Context:**

- `$input.all()` - All input items
- `$items` - Array of items
- `$json` - JSON of current item
- `$node["Node Name"]` - Direct access to another node's data
  - `.json` - JSON data
  - `.binary` - Binary data
- `$('Node Name')` - Access with methods
  - `.all()` - All items from node
  - `.first()` - First item
  - `.last()` - Last item
  - `.item` - Item at current index
  - `.itemMatching(index)` - Item with matching pairedItem
- `$workflow` - Workflow info
- `items(data)` - Helper to create items

**Examples:**

```javascript
// Simple access (n8n style)
const aiOutput = $node["AI Agent"].json.output;
const apiResponse = $node["HTTP Request"].json.body;

// Function access
const allResults = $('HTTP Request').all();
const firstResult = $('HTTP Request').first();

// Combining data
return $input.all().map((item, index) => ({
  json: {
    ...item.json,
    aiOutput: $node["AI Agent"].json.output,
    apiData: $('HTTP Request').itemMatching(index)?.json
  }
}));
```

### HTTP Request Node

```typescript
{
  "type": "n8n-nodes-base.httpRequest",
  "parameters": {
    "method": "POST",
    "url": "https://api.example.com/data",
    "sendHeaders": true,
    "headerParameters": {
      "parameters": [
        {"name": "Authorization", "value": "Bearer {{$json.token}}"}
      ]
    },
    "sendBody": true,
    "bodyParameters": {
      "parameters": [
        {"name": "data", "value": "={{$json.value}}"}
      ]
    },
    "responseFormat": "json"
  }
}
```

### Wait Node

Pause workflow with support for:

- **Webhook mode** - Wait for POST request
- **Time interval** - Wait N seconds/minutes/hours/days
- **Specific time** - Wait until specific date/time

```typescript
{
  "type": "n8n-nodes-base.wait",
  "parameters": {
    "resume": "webhook",  // "webhook" | "timeInterval" | "specificTime"

    // For webhook:
    "options": {
      "webhookSuffix": "/step1"  // URL suffix
    },

    // For timeInterval:
    "amount": 5,
    "unit": "seconds",  // "seconds" | "minutes" | "hours" | "days"

    // For specificTime:
    "dateTime": "2025-12-31T23:59:59Z"
  }
}
```

### Webhook Node

Start workflow from HTTP trigger:

```typescript
{
  "type": "n8n-nodes-base.webhook",
  "parameters": {
    "path": "my-webhook",
    "httpMethod": "POST",
    "responseMode": "lastNode",  // or "onReceived"
    "responseData": "allEntries"
  }
}
```

**Activation:** Workflows with Webhook nodes are automatically activated when `active: true`.

**Access:** `POST http://localhost:7576/webhook/my-webhook`

## Expression Evaluation

VibeFlow supports n8n expressions in node parameters using `={{...}}` syntax:

### Syntax

```typescript
{
  "parameters": {
    "url": "={{$json.apiUrl}}",
    "body": "={{$node['Previous Node'].json.data}}"
  }
}
```

### Available Variables

- `$json` - JSON data of current item
- `$input.all()` - All input items
- `$input.first()` - First item
- `$input.item` - Current item
- `$node['Node Name']` - Data from another node
- `$workflow.id` - Workflow ID
- `$items` - Array of all items

### Examples

```typescript
// Simple values
"url": "={{$json.baseUrl}}/users"

// String interpolation
"message": "Hello {{$json.name}}, order #{{$json.orderId}} is ready"

// Access other nodes
"data": "={{$node['HTTP Request'].json.response}}"

// Conditions
"status": "={{$json.count > 10 ? 'high' : 'low'}}"

// JavaScript functions
"timestamp": "={{new Date().toISOString()}}"
"upper": "={{$json.name.toUpperCase()}}"
```

## API Reference

### Webhook Endpoints

| Method | Path | Description |
|--------|------|-------------|
| POST/GET | `/webhook/{path}` | Trigger workflow via activation webhook |
| POST/GET | `/webhook-test/{path}` | Test webhook with pinData |
| POST | `/webhook/{executionId}/{suffix}` | Resume paused workflow (Wait node) |

### Execution Management

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/executions` | List all executions (with pagination) |
| GET | `/api/executions/:id` | Get execution details with chunks |
| GET | `/api/executions/:id/chunks` | Get execution chunks (LLM output) |
| POST | `/api/executions/:id/stop` | Stop running execution |
| DELETE | `/api/executions/:id` | Delete execution |
| POST | `/api/executions/:id/pin-node` | Pin node output as test data |

### Real-time Updates

| Method | Path | Description |
|--------|------|-------------|
| WS | `/ws/execution` | WebSocket for execution status |
| GET | `/sse/execution/:id` | Server-Sent Events for LLM streaming |

### Information

| Method | Path | Description |
|--------|------|-------------|
| GET | `/status` | Server status (executions, webhooks, nodes) |
| GET | `/nodes` | List all available node types |
| GET | `/nodes/{type}/defaults` | Get default parameters for node type |
| GET | `/triggers` | List all activation webhooks |

## How It Works

### Webhook Flow

1. **Activate** → Workflow with Webhook node is activated (`active: true`)
2. **Register** → Webhook path registered in WebhookRegistry
3. **Trigger** → HTTP request to `/webhook/{path}` starts execution
4. **Execute** → Workflow runs from webhook node
5. **Response** → Result returned to HTTP client

### Wait Flow

1. **Execute** → Workflow reaches Wait node with `resume: "webhook"`
2. **Pause** → Execution saved in ExecutionStore
3. **Register** → Webhook registered in WebhookRegistry
4. **Return** → Webhook URL returned to client
5. **Resume** → POST to webhook URL continues execution
6. **Cleanup** → Execution and webhook cleaned up

### Time-based Wait

- **< 65 seconds**: Simple `setTimeout`, execution stays active
- **> 65 seconds**: `putExecutionToWait()`, saved to store for later resume

## External Nodes Support

VibeFlow automatically loads and supports external n8n nodes from npm packages.

### How It Works

1. **NodeLoader** scans `node_modules` for packages with `n8n.nodes` field in `package.json`
2. Automatically imports and registers found nodes
3. Nodes become available in workflows alongside built-in ones

### Installation

```bash
# Brave Search
bun add @brave/n8n-nodes-brave-search

# Playwright
bun add n8n-nodes-playwright-scripts

# Server automatically loads them on startup
```

### Usage in Code

```typescript
import { VibeflowServer } from 'core';

const server = new VibeflowServer(
  builtinNodes,
  {
    port: 7576,
    autoLoadExternalNodes: true, // Default: true
  }
);

// Initialize (loads external nodes)
await server.init();

// Start server
server.start();

// Check loaded packages
console.log(server.getLoadedNodes());
```

### Disable Auto-loading

```typescript
const server = new VibeflowServer(
  builtinNodes,
  {
    autoLoadExternalNodes: false,
  }
);
```

### n8n Package Structure

External package must have in `package.json`:

```json
{
  "name": "@my/custom-nodes",
  "n8n": {
    "nodes": [
      "dist/nodes/MyNode/MyNode.node.js"
    ],
    "credentials": [
      "dist/credentials/MyNodeApi.credentials.js"
    ]
  }
}
```

### Tested Packages

✅ **Verified:**

- `@brave/n8n-nodes-brave-search` - Brave Search API
- `n8n-nodes-playwright-scripts` - Playwright automation

✅ **Should work with any n8n community nodes:**

- Any package with `n8n.nodes` field in package.json
- Compatible with n8n node API

## n8n Compatibility

### What Works

- ✅ Basic workflow structure (nodes, connections)
- ✅ Expression evaluation (`={{...}}`)
- ✅ Webhook triggers
- ✅ Wait node (webhook/time modes)
- ✅ Code node with sandbox
- ✅ HTTP Request node
- ✅ Execution context (getNodeParameter, getInputData)
- ✅ Sub-workflow execution
- ✅ LangChain integration

### What's Not Implemented

- ❌ Some advanced node features
- ❌ Workflow templates
- ❌ Built-in scheduler (use external cron + webhook)

## Development

```bash
# Run with hot reload
bun run dev

# Run without reload
bun run start

# Tests (coming soon)
bun test
```

## Workflow Structure

Example n8n-compatible workflow:

```json
{
  "id": "workflow-id",
  "name": "My Workflow",
  "active": true,
  "nodes": [
    {
      "id": "unique-id",
      "name": "Node Name",
      "type": "n8n-nodes-base.code",
      "typeVersion": 1,
      "position": [250, 300],
      "parameters": {
        "jsCode": "return [{json: {value: 42}}];"
      }
    }
  ],
  "connections": {
    "Node Name": {
      "main": [[{
        "node": "Next Node",
        "type": "main",
        "index": 0
      }]]
    }
  }
}
```

## Troubleshooting

### Port Already in Use

```bash
# Find process
lsof -ti:7576

# Kill process
kill $(lsof -ti:7576)
```

### Nodes Not Loading

Check packages are installed:

```bash
ls node_modules/@brave/n8n-nodes-brave-search
ls node_modules/n8n-nodes-playwright-scripts
```

### "Module not found" Error

```bash
# Reinstall dependencies
rm -rf node_modules
bun install
```

### Server logs all loading errors

```plain
⚠ Failed to load 1 package(s):
  - @brave/n8n-nodes-brave-search: Cannot find module...
```

## License

Licensed under Elastic License 2.0. See [LICENSE](../../LICENSE) for details.
