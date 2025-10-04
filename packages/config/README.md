# @repo/config

N8n-compatible workflow config server с HTTP API и WebSocket уведомлениями.

## Features

- ✅ **Read/Write/Validate** — чтение, запись и валидация n8n workflow
- ✅ **File Watch** — отслеживание изменений файла с уведомлениями по WebSocket
- ✅ **Node Operations** — CRUD операции для нод
- ✅ **Edge Operations** — управление связями между нодами
- ✅ **Validation** — проверка структуры, дубликатов, несуществующих ссылок, циклов

## Quick Start

```bash
# Установка (если не установлено)
bun install

# Development с hot reload
bun dev

# Production
bun start

# С кастомным конфигом
CONFIG_PATH=/path/to/workflow.json PORT=3000 bun start
```

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `CONFIG_PATH` | `./sample.json` | Путь к workflow JSON файлу |
| `PORT` | `3000` | HTTP server port |

## API Reference

### HTTP Endpoints

#### Workflow Operations

**GET /config** — Получить текущий workflow

```bash
curl http://localhost:3000/config
```

**PATCH /config** — Сохранить workflow (с автоматической валидацией)

```bash
curl -X PATCH http://localhost:3000/config \
  -H "Content-Type: application/json" \
  -d @workflow.json
```

**POST /validate** — Валидировать workflow без сохранения

```bash
curl -X POST http://localhost:3000/validate \
  -H "Content-Type: application/json" \
  -d @workflow.json
```

Ответ:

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

**GET /nodes/:id** — Получить ноду по ID

```bash
curl http://localhost:3000/nodes/status-01-1
```

**POST /nodes** — Создать новую ноду

```bash
curl -X POST http://localhost:3000/nodes \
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

**PATCH /nodes/:id** — Обновить ноду

```bash
curl -X PATCH http://localhost:3000/nodes/status-01-1 \
  -H "Content-Type: application/json" \
  -d '{
    "position": [600, 300],
    "parameters": {
      "jsCode": "console.log(\"updated\");"
    }
  }'
```

**DELETE /nodes/:id** — Удалить ноду (автоматически очищает связи)

```bash
curl -X DELETE http://localhost:3000/nodes/status-01-1
```

#### Edge Operations

**GET /edges/:fromNode/:toNode** — Получить связь

```bash
curl http://localhost:3000/edges/Status%2002/Load%20Prompt%2002
```

**POST /edges/:fromNode/:toNode** — Создать связь

```bash
curl -X POST http://localhost:3000/edges/NodeA/NodeB \
  -H "Content-Type: application/json" \
  -d '{
    "outputIndex": 0,
    "inputIndex": 0
  }'
```

**DELETE /edges/:fromNode/:toNode** — Удалить связь

```bash
curl -X DELETE http://localhost:3000/edges/NodeA/NodeB
```

### WebSocket

**Endpoint:** `ws://localhost:3000/ws`

**События от сервера:**

```json
// При подключении
{
  "type": "initial",
  "data": { /* полный workflow */ }
}

// При изменении (через API или файл)
{
  "type": "config-updated",
  "data": { /* обновленный workflow */ }
}
```

**Пример клиента:**

```typescript
const ws = new WebSocket('ws://localhost:3000/ws');

ws.onmessage = (event) => {
  const { type, data } = JSON.parse(event.data);

  if (type === 'initial') {
    console.log('Initial workflow:', data);
  }

  if (type === 'config-updated') {
    console.log('Config updated:', data);
  }
};
```

## Validation Rules

### Node Validation

- ✅ `id` — уникальный, required
- ✅ `name` — уникальный, required
- ✅ `type` — required
- ✅ `position` — must be `[x, y]` array
- ✅ `parameters` — must be object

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

```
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
# Run tests (когда будут)
bun test

# Type check
bun tsc --noEmit

# Format
bunx prettier --write .
```

## Known Limitations

1. **File watching** использует `node:fs.watch()` вместо нативного Bun API (пока не поддерживается)
2. **Circular dependency detection** может блокировать валидные петли в некоторых edge cases
3. **Node name vs ID** — connections используют node **name**, а не ID (n8n spec)

## License

Private
