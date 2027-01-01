# @repo/config

N8n-compatible workflow configuration server with HTTP API and WebSocket notifications.

Supports **managing multiple workflow configs** simultaneously.

## Features

- ✅ **Multiple Configs** - Manage multiple workflow configurations
- ✅ **Read/Write/Validate** - Read, write, and validate n8n workflows
- ✅ **File Watch** - Track file changes with WebSocket notifications
- ✅ **Node Operations** - CRUD operations for nodes
- ✅ **Edge Operations** - Manage connections between nodes
- ✅ **Validation** - Check structure, duplicates, non-existent references, cycles

## Quick Start

```bash
# Install dependencies (if not installed)
bun install

# Development with hot reload (listens on 127.0.0.1 only)
bun dev

# Production (listens on all network interfaces; other machines can reach it)
bun start

# With custom config directory
CONFIGS_DIR=/path/to/configs PORT=3000 bun start
```

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `CONFIGS_DIR` | `./configs` | Directory with workflow JSON files |
| `PORT` | `3000` | HTTP server port |

**Important:** All JSON files in `CONFIGS_DIR` will be loaded on startup. Workflows are identified by the `id` field inside JSON.

## API Reference

### HTTP Endpoints

#### Workflow Operations

**GET /configs** - Get list of all workflows

```bash
curl http://localhost:3000/configs
```

**GET /configs/:id** - Get specific workflow

```bash
curl http://localhost:3000/configs/sample
```

**PATCH /configs/:id** - Save workflow (with automatic validation)

```bash
curl -X PATCH http://localhost:3000/configs/sample \
  -H "Content-Type: application/json" \
  -d @workflow.json
```

**POST /configs/:id/validate** - Validate workflow without saving

```bash
# Validate current workflow from file
curl -X POST http://localhost:3000/configs/sample/validate

# Validate provided workflow
curl -X POST http://localhost:3000/configs/sample/validate \
  -H "Content-Type: application/json" \
  -d @workflow.json
```

Response:

```json
{
  "valid": false,
  "errors": [
    {
      "field": "connections.NonExistentNode",
      "message": "Connection references non-existent node: NonExistentNode"
    }
  ]
}
```

#### Node Operations

**GET /configs/:workflowId/nodes/:nodeId** - Get node by ID

```bash
curl http://localhost:3000/configs/sample/nodes/status-01-1
```

**POST /configs/:workflowId/nodes** - Create new node

```bash
curl -X POST http://localhost:3000/configs/sample/nodes \
  -H "Content-Type: application/json" \
  -d '{
    "name": "My Custom Node",
    "type": "n8n-nodes-base.code",
    "typeVersion": 2,
    "position": [500, 200],
    "parameters": {
      "jsCode": "return { value: 42 };"
    }
  }'
```

**PATCH /configs/:workflowId/nodes/:nodeId** - Update node

```bash
curl -X PATCH http://localhost:3000/configs/sample/nodes/status-01-1 \
  -H "Content-Type: application/json" \
  -d '{
    "position": [600, 300],
    "parameters": {
      "jsCode": "console.log(\"updated\");"
    }
  }'
```

**DELETE /configs/:workflowId/nodes/:nodeId** - Delete node (automatically cleans up connections)

```bash
curl -X DELETE http://localhost:3000/configs/sample/nodes/status-01-1
```

#### Edge Operations

**GET /configs/:workflowId/edges/:fromNode/:toNode** - Get connection

```bash
curl http://localhost:3000/configs/sample/edges/Status%2002/Load%20Prompt%2002
```

**POST /configs/:workflowId/edges/:fromNode/:toNode** - Create connection

```bash
curl -X POST http://localhost:3000/configs/sample/edges/NodeA/NodeB \
  -H "Content-Type: application/json" \
  -d '{
    "outputIndex": 0,
    "inputIndex": 0
  }'
```

**DELETE /configs/:workflowId/edges/:fromNode/:toNode** - Delete connection

```bash
curl -X DELETE http://localhost:3000/configs/sample/edges/NodeA/NodeB
```

### WebSocket

**Endpoint:** `ws://localhost:3000/ws`

**Server events:**

```javascript
// On connect - list of all workflows
{
  "type": "initial",
  "data": [
    { "id": "sample", "name": "My Workflow", /* ... */ },
    { "id": "other", "name": "Other Workflow", /* ... */ }
  ]
}

// After subscription - current workflow state
{
  "type": "config",
  "workflowId": "sample",
  "data": { /* full workflow */ }
}

// On change (via API or file)
{
  "type": "config-updated",
  "workflowId": "sample",
  "data": { /* updated workflow */ }
}
```

**Client commands:**

```javascript
// Subscribe to specific workflow changes
{
  "type": "subscribe",
  "workflowId": "sample"
}

// Unsubscribe from changes
{
  "type": "unsubscribe",
  "workflowId": "sample"
}
```

**Client example:**

```typescript
const ws = new WebSocket('ws://localhost:3000/ws');

ws.onopen = () => {
  // Subscribe to workflow
  ws.send(JSON.stringify({
    type: 'subscribe',
    workflowId: 'sample'
  }));
};

ws.onmessage = (event) => {
  const { type, workflowId, data } = JSON.parse(event.data);

  if (type === 'initial') {
    console.log('Available workflows:', data);
  }

  if (type === 'config') {
    console.log(`Workflow ${workflowId}:`, data);
  }

  if (type === 'config-updated') {
    console.log(`Workflow ${workflowId} updated:`, data);
  }
};
```

## Validation Rules

### Node Validation

- ✅ `id` - unique, required
- ✅ `name` - unique, required
- ✅ `type` - required
- ✅ `position` - must be `[x, y]` array
- ✅ `parameters` - must be object

### Connection Validation

- ✅ Source node exists
- ✅ Target node exists
- ✅ Proper structure (`main` array)
- ✅ Required fields: `node`, `type`, `index`
- ✅ No circular dependencies

### Example Validation Error

```json
{
  "valid": false,
  "errors": [
    {
      "field": "nodes[2].name",
      "message": "Duplicate node name: Status 01"
    },
    {
      "field": "connections.FakeNode.main[0][0].node",
      "message": "Connection target node does not exist: NonExistent"
    },
    {
      "field": "connections",
      "message": "Workflow contains circular dependencies"
    }
  ]
}
```

## File Format

N8n workflow JSON structure:

```typescript
{
  "id": string,              // workflow ID
  "name": string,            // workflow name
  "nodes": [                 // array of nodes
    {
      "id": string,
      "name": string,
      "type": string,
      "typeVersion": number,
      "position": [x, y],
      "parameters": object
    }
  ],
  "connections": {           // node connections
    "[nodeName]": {
      "main": [              // output groups
        [                    // connections in group
          {
            "node": string,  // target node name
            "type": "main",
            "index": number  // input index
          }
        ]
      ]
    }
  },
  "active": boolean,
  "settings": object,
  "pinData": object,
  "tags": string[]
}
```

## Architecture

```plaintext
┌─────────────┐
│   Client    │
│  (Browser)  │
└──────┬──────┘
       │ HTTP/WS
       ↓
┌─────────────────────┐
│   Bun.serve()       │
│  ┌───────────────┐  │
│  │  HTTP Routes  │  │
│  │  /config      │  │
│  │  /nodes/:id   │  │
│  │  /edges/...   │  │
│  └───────────────┘  │
│  ┌───────────────┐  │
│  │  WebSocket    │  │
│  │  /ws          │  │
│  └───────────────┘  │
└──────────┬──────────┘
           │
           ↓
    ┌──────────────┐
    │ConfigManager │
    │  - read()    │
    │  - write()   │
    │  - validate()│
    │  - watch()   │
    └──────┬───────┘
           │
           ↓
    ┌──────────────┐
    │ workflow.json│
    └──────────────┘
```

## Development

```bash
# Run tests (coming soon)
bun test

# Type check
bun tsc --noEmit

# Format
bunx prettier --write .
```

## Known Limitations

1. **File watching** uses `node:fs.watch()` instead of native Bun API (not yet supported)
2. **Circular dependency detection** may block valid loops in some edge cases
3. **Node name vs ID** - connections use node **name**, not ID (n8n spec)

## Architecture Diagram

```plaintext
╔════════════════════════════════════════════════════════════════════════════════╗
║                         VIBEFLOW CONFIG SERVER                                 ║
║                          (packages/config/index.ts)                            ║
╚════════════════════════════════════════════════════════════════════════════════╝

┌─────────────────────────────────────────────────────────────────────────────────┐
│                              HTTP/WebSocket Server                              │
│                                (Bun.serve)                                      │
└──────────────────────┬──────────────────────────────────────────────────────────┘
                       │
                       ├─── HTTP API Endpoints ─—──┐
                       │                           │
    ┌──────────────────┼───────────────────────────┼──────────────────────────┐
    │                  │                           │                          │
    ▼                  ▼                           ▼                          ▼
┌─────────┐     ┌─────────┐              ┌──────────────┐          ┌──────────────┐
│ POST    │     │ PATCH   │              │ POST/DELETE  │          │ GET/POST     │
│ /nodes  │     │ /nodes  │              │ /edges       │          │ /history     │
└────┬────┘     └────┬────┘              └──────┬───────┘          └──────┬───────┘
     │               │                          │                         │
     │  1. setPendingDescription("Added X")     │                         │
     │  ┌───────────┴──────────────────────—────┴─────┐                   │
     │  │                                             │                   │
     │  ▼                                             ▼                   │
     │  ╔══════════════════════════════════════════════════╗              │
     │  ║  getHistoryWatcher(workflowId)                   ║              │
     │  ║  ────────────────────────────────────────────    ║              │
     │  ║  Returns WorkflowHistoryWatcher instance         ║              │
     │  ║  One watcher per workflow (stored in Map)        ║              │
     │  ╚═══════════════════════╤══════════════════════════╝              │
     │                          │                                         │
     │  2. manager.addNode() ───┼───> Writes to file                      │
     │                          │                                         │
     └──────────────────────────┼─────────────────────────────────────────┘
                                │
                                ▼
        ┌───────────────────────────────────────────────────────────┐
        │           ConfigManager (config-manager.ts)               │
        │  ─────────────────────────────────────────────────────    │
        │  • Read/Write workflow JSON files                         │
        │  • File watcher (fs.watch) with throttling                │
        │  • In-memory workflow cache                               │
        │  • Notify watchers on file changes                        │
        └─────┬──────────────────────────────┬──────────────────────┘
              │                              │
              │ Writes to                    │ File change detected
              │ ./configs/workflow-1.json    │ (throttled 500ms)
              │                              │
              ▼                              ▼
        ┌──────────┐              ┌──────────────────────────────┐
        │ File     │              │ manager.watch(workflowId,    │
        │ System   │              │   callback)                  │
        └──────────┘              └──────────┬───────────────────┘
                                             │
                      3. Triggers watcher    │
                         callback ───────────┘
                                             │
                                             ▼
        ╔═══════════════════════════════════════════════════════════════════╗
        ║        WorkflowHistoryWatcher (workflow-history-watcher.ts)       ║
        ║  ─────────────────────────────────────────────────────────────    ║
        ║                                                                   ║
        ║  State per workflow:                                              ║
        ║  • pendingDescription: string | null                              ║
        ║  • previousWorkflow: N8nWorkflow | null                           ║
        ║  • skipHistorySaveUntil: number | null                            ║
        ║  • processingQueue: Promise<void>  ◄─── QUEUE!                    ║
        ║  • isProcessing: boolean                                          ║
        ║                                                                   ║
        ║  Methods:                                                         ║
        ║  ┌────────────────────────────────────────────────────────┐       ║
        ║  │ handleWorkflowChange(workflow)                         │       ║
        ║  │   ↓                                                    │       ║
        ║  │   Add to queue (sequential processing)                 │       ║
        ║  │   ↓                                                    │       ║
        ║  │   processWorkflowChange(workflow) {                    │       ║
        ║  │     ┌─ Check: skipHistorySaveUntil?                    │       ║
        ║  │     │    YES → Skip, update cache, return              │       ║
        ║  │     │    NO  → Continue                                │       ║
        ║  │     ├─ Determine source:                               │       ║
        ║  │     │    pendingDescription exists? → 'local'          │       ║
        ║  │     │    pendingDescription null?   → 'external'       │       ║
        ║  │     ├─ Get description:                                │       ║
        ║  │     │    pendingDescription OR auto-generate           │       ║
        ║  │     ├─ Save to DB (with deduplication)                 │       ║
        ║  │     ├─ Update cursor position                          │       ║
        ║  │     └─ Clear pendingDescription                        │       ║
        ║  │   }                                                    │       ║
        ║  └────────────────────────────────────────────────────────┘       ║
        ╚═══════════════════════════╤═══════════════════════════════════════╝
                                    │
                                    │ 4. Save to history
                                    │
                                    ▼
        ┌───────────────────────────────────────────────────────────────────┐
        │              ConfigDatabase (database.ts)                         │
        │  ─────────────────────────────────────────────────────────────    │
        │                                                                   │
        │  Tables:                                                          │
        │  • workflows                                                      │
        │    - id, name, active, current_history_id                         │
        │  • workflow_history                                               │
        │    - id, workflow_id, hash, content_json,                         │
        │      source, commit_message, created_at                           │
        │                                                                   │
        │  Methods:                                                         │
        │  • addHistoryVersion(workflowId, content, source, description)    │
        │    ├─ Calculate SHA-256 hash                                      │
        │    ├─ Check duplicate by hash (return null if duplicate)          │
        │    └─ Insert new version                                          │
        │  • setCurrentHistoryPosition(workflowId, versionId)               │
        │  • getHistoryVersions(workflowId)                                 │
        │  • getHistoryVersion(versionId)                                   │
        │                                                                   │
        └────────────────────────────────┬──────────────────────────────────┘
                                         │
                                         ▼
                                ┌────────────────┐
                                │ SQLite DB      │
                                │ database.db    │
                                └────────────────┘


╔═══════════════════════════════════════════════════════════════════════════════╗
║                        WORKFLOW CHANGE FLOW (Local)                           ║
╚═══════════════════════════════════════════════════════════════════════════════╝

    Frontend                Config Server                WorkflowHistoryWatcher
       │                          │                              │
       │ POST /nodes {name:"X"}   │                              │
       ├─────────────────────────>│                              │
       │                          │ getHistoryWatcher("wf-1")    │
       │                          ├─────────────────────────────>│
       │                          │                              │
       │                          │ watcher.setPendingDescription│
       │                          │         ("Added X")          │
       │                          ├─────────────────────────────>│
       │                          │                              │ pendingDescription = "Added X"
       │                          │ manager.addNode()            │
       │                          │ (writes file)                │
       │                          ├─────────────┐                │
       │                          │             │                │
       │                          │             │ File change    │
       │                          │             └───────────────>│
       │                          │                              │
       │                          │     watcher.handleWorkflowChange()
       │                          │<─────────────────────────────┤
       │                          │                              │
       │                          │                              │ ┌─ Add to queue
       │                          │                              │ │
       │                          │                              │ ├─ processWorkflowChange()
       │                          │                              │ │  • source = 'local'
       │                          │                              │ │  • description = "Added X"
       │                          │                              │ │  • db.addHistoryVersion()
       │                          │                              │ │  • clear pendingDescription
       │                          │                              │ └─ Done
       │                          │                              │
       │<─────────────────────────┤                              │
       │   Response {node}        │                              │
       │                          │                              │


╔═══════════════════════════════════════════════════════════════════════════════╗
║                      WORKFLOW CHANGE FLOW (External - Git)                    ║
╚═══════════════════════════════════════════════════════════════════════════════╝

    Git/Editor              ConfigManager             WorkflowHistoryWatcher
       │                          │                              │
       │ Edit workflow-1.json     │                              │
       │ (outside browser)        │                              │
       ├─────────────────────────>│                              │
       │                          │                              │
       │                          │ fs.watch detects change      │
       │                          │ (throttled 500ms)            │
       │                          │                              │
       │                          │ Trigger watcher callback     │
       │                          ├─────────────────────────────>│
       │                          │                              │
       │                          │                              │ ┌─ Add to queue
       │                          │                              │ │
       │                          │                              │ ├─ processWorkflowChange()
       │                          │                              │ │  • pendingDescription = null
       │                          │                              │ │  • source = 'external'
       │                          │                              │ │  • description = generateWorkflowChangeDescription()
       │                          │                              │ │     → "Added Node3" (auto-generated)
       │                          │                              │ │  • db.addHistoryVersion()
       │                          │                              │ └─ Done
       │                          │                              │


╔═══════════════════════════════════════════════════════════════════════════════╗
║                         WORKFLOW HISTORY MAP                                  ║
╚═══════════════════════════════════════════════════════════════════════════════╝

    historyWatchers: Map<string, WorkflowHistoryWatcher>
    ┌──────────────────────────────────────────────────────────┐
    │                                                          │
    │  "workflow-1" ──> WorkflowHistoryWatcher {               │
    │                     workflowId: "workflow-1"             │
    │                     pendingDescription: null             │
    │                     processingQueue: Promise<void>       │◄─ QUEUE
    │                     isProcessing: false                  │
    │                   }                                      │
    │                                                          │
    │  "workflow-2" ──> WorkflowHistoryWatcher {               │
    │                     workflowId: "workflow-2"             │
    │                     pendingDescription: "Moved Node1"    │
    │                     processingQueue: Promise<void>       │◄─ QUEUE
    │                     isProcessing: true                   │
    │                   }                                      │
    │                                                          │
    │  "workflow-3" ──> WorkflowHistoryWatcher {               │
    │                     workflowId: "workflow-3"             │
    │                     pendingDescription: null             │
    │                     processingQueue: Promise<void>       │◄─ QUEUE
    │                     isProcessing: false                  │
    │                   }                                      │
    │                                                          │
    └──────────────────────────────────────────────────────────┘


╔═══════════════════════════════════════════════════════════════════════════════╗
║                        UNDO/REDO FLOW                                         ║
╚═══════════════════════════════════════════════════════════════════════════════╝

    Frontend                Config Server                WorkflowHistoryWatcher
       │                          │                              │
       │ POST /history/undo       │                              │
       ├─────────────────────────>│                              │
       │                          │                              │
       │                          │ watcher.skipHistoryUntil()   │
       │                          │ (Date.now() + 500)           │
       │                          ├─────────────────────────────>│
       │                          │                              │ skipHistorySaveUntil = 1234567890
       │                          │                              │
       │                          │ manager.write(oldVersion)    │
       │                          │ (triggers file watcher)      │
       │                          ├─────────────┐                │
       │                          │             └───────────────>│
       │                          │                              │
       │                          │                              │ ┌─ processWorkflowChange()
       │                          │                              │ │  • shouldSkipHistory() = true
       │                          │                              │ │  • Skip save
       │                          │                              │ │  • Update cache
       │                          │                              │ └─ Return early
       │                          │                              │
       │<─────────────────────────┤                              │
       │   Response {success}     │                              │
       │                          │                              │


╔═══════════════════════════════════════════════════════════════════════════════╗
║                         KEY COMPONENTS                                        ║
╚═══════════════════════════════════════════════════════════════════════════════╝

┌─────────────────────────────────────────────────────────────────────────────┐
│ ConfigManager                                                               │
│ • File I/O (read/write JSON)                                                │
│ • File watching with throttling                                             │
│ • In-memory cache                                                           │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│ WorkflowHistoryWatcher (ONE PER WORKFLOW)                                   │
│ • Sequential processing queue ◄─────── PREVENTS RACE CONDITIONS             │
│ • Pending description tracking                                              │
│ • Source detection (local vs external)                                      │
│ • Auto-description generation                                               │
│ • Undo/redo skip logic                                                      │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│ ConfigDatabase                                                              │
│ • SQLite storage                                                            │
│ • SHA-256 hash deduplication                                                │
│ • History versioning with cursor                                            │
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│ GitService                                                                  │
│ • Git integration (not shown in diagrams)                                   │
│ • Commit tracking                                                           │
└─────────────────────────────────────────────────────────────────────────────┘
```

## License

Licensed under Elastic License 2.0. See [LICENSE](../../LICENSE) for details.
