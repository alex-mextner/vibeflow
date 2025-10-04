# @repo/config

N8n-compatible workflow config server с HTTP API и WebSocket уведомлениями.

Поддерживает **работу с множеством конфигов** одновременно.

## Features

- ✅ **Multiple Configs** — управление множеством workflow конфигов
- ✅ **Read/Write/Validate** — чтение, запись и валидация n8n workflow
- ✅ **File Watch** — отслеживание изменений файлов с уведомлениями по WebSocket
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

# С кастомной директорией конфигов
CONFIGS_DIR=/path/to/configs PORT=3000 bun start
```

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `CONFIGS_DIR` | `./configs` | Директория с workflow JSON файлами |
| `PORT` | `3000` | HTTP server port |

**Важно:** Все JSON файлы в `CONFIGS_DIR` будут загружены при старте. Workflow идентифицируются по полю `id` внутри JSON.

## API Reference

### HTTP Endpoints

#### Workflow Operations

**GET /configs** — Получить список всех workflows

```bash
curl http://localhost:3000/configs
```

**GET /configs/:id** — Получить конкретный workflow

```bash
curl http://localhost:3000/configs/sample
```

**PATCH /configs/:id** — Сохранить workflow (с автоматической валидацией)

```bash
curl -X PATCH http://localhost:3000/configs/sample \
  -H "Content-Type: application/json" \
  -d @workflow.json
```

**POST /configs/:id/validate** — Валидировать workflow без сохранения

```bash
# Валидировать текущий workflow из файла
curl -X POST http://localhost:3000/configs/sample/validate

# Валидировать переданный workflow
curl -X POST http://localhost:3000/configs/sample/validate \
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

**GET /configs/:workflowId/nodes/:nodeId** — Получить ноду по ID

```bash
curl http://localhost:3000/configs/sample/nodes/status-01-1
```

**POST /configs/:workflowId/nodes** — Создать новую ноду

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

**PATCH /configs/:workflowId/nodes/:nodeId** — Обновить ноду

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

**DELETE /configs/:workflowId/nodes/:nodeId** — Удалить ноду (автоматически очищает связи)

```bash
curl -X DELETE http://localhost:3000/configs/sample/nodes/status-01-1
```

#### Edge Operations

**GET /configs/:workflowId/edges/:fromNode/:toNode** — Получить связь

```bash
curl http://localhost:3000/configs/sample/edges/Status%2002/Load%20Prompt%2002
```

**POST /configs/:workflowId/edges/:fromNode/:toNode** — Создать связь

```bash
curl -X POST http://localhost:3000/configs/sample/edges/NodeA/NodeB \
  -H "Content-Type: application/json" \
  -d '{
    "outputIndex": 0,
    "inputIndex": 0
  }'
```

**DELETE /configs/:workflowId/edges/:fromNode/:toNode** — Удалить связь

```bash
curl -X DELETE http://localhost:3000/configs/sample/edges/NodeA/NodeB
```

### WebSocket

**Endpoint:** `ws://localhost:3000/ws`

**События от сервера:**

```json
// При подключении - список всех workflows
{
  "type": "initial",
  "data": [
    { "id": "sample", "name": "My Workflow", /* ... */ },
    { "id": "other", "name": "Other Workflow", /* ... */ }
  ]
}

// После подписки - текущее состояние workflow
{
  "type": "config",
  "workflowId": "sample",
  "data": { /* полный workflow */ }
}

// При изменении (через API или файл)
{
  "type": "config-updated",
  "workflowId": "sample",
  "data": { /* обновленный workflow */ }
}
```

**Команды от клиента:**

```json
// Подписаться на изменения конкретного workflow
{
  "type": "subscribe",
  "workflowId": "sample"
}

// Отписаться от изменений
{
  "type": "unsubscribe",
  "workflowId": "sample"
}
```

**Пример клиента:**

```typescript
const ws = new WebSocket('ws://localhost:3000/ws');

ws.onopen = () => {
  // Подписка на workflow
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
