# Execution Status WebSocket Protocol

## Обзор

WebSocket соединение для real-time обновлений статуса выполнения workflow между `@repo/core` (execution engine) и `@repo/ui` (визуальный редактор).

## Архитектура

```
┌─────────────┐                  ┌─────────────┐
│  @repo/ui   │ ←── WebSocket ───│ @repo/core  │
│  (client)   │                  │  (server)   │
└─────────────┘                  └─────────────┘
```

## WebSocket Endpoint

```
ws://localhost:7576/ws/execution
```

## Формат сообщений

### 1. Node Execution Started

Отправляется когда нода начинает выполняться.

```typescript
{
  type: "node.execution.started",
  executionId: string,
  nodeId: string,
  nodeName: string,
  timestamp: number
}
```

**Пример:**
```json
{
  "type": "node.execution.started",
  "executionId": "exec_1234567890_abc123",
  "nodeId": "code-1",
  "nodeName": "Process Data",
  "timestamp": 1704067200000
}
```

### 2. Node Execution Finished

Отправляется когда нода успешно завершила выполнение.

```typescript
{
  type: "node.execution.finished",
  executionId: string,
  nodeId: string,
  nodeName: string,
  timestamp: number,
  duration: number, // milliseconds
  outputData?: INodeExecutionData[][] // опционально, для превью
}
```

**Пример:**
```json
{
  "type": "node.execution.finished",
  "executionId": "exec_1234567890_abc123",
  "nodeId": "code-1",
  "nodeName": "Process Data",
  "timestamp": 1704067201500,
  "duration": 1500
}
```

### 3. Node Execution Error

Отправляется когда нода завершилась с ошибкой.

```typescript
{
  type: "node.execution.error",
  executionId: string,
  nodeId: string,
  nodeName: string,
  timestamp: number,
  error: {
    message: string,
    stack?: string
  }
}
```

**Пример:**
```json
{
  "type": "node.execution.error",
  "executionId": "exec_1234567890_abc123",
  "nodeId": "http-1",
  "nodeName": "API Request",
  "timestamp": 1704067202000,
  "error": {
    "message": "Request failed with status code 404",
    "stack": "Error: Request failed...\n  at ..."
  }
}
```

### 4. Workflow Execution Started

Отправляется когда workflow начинает выполняться.

```typescript
{
  type: "workflow.execution.started",
  executionId: string,
  workflowId?: string,
  timestamp: number
}
```

### 5. Workflow Execution Finished

Отправляется когда весь workflow завершился.

```typescript
{
  type: "workflow.execution.finished",
  executionId: string,
  workflowId?: string,
  timestamp: number,
  duration: number,
  status: "success" | "error" | "paused"
}
```

## Визуальные состояния нод в UI

### Цветовая схема

| Состояние | Цвет | CSS класс | Описание |
|-----------|------|-----------|----------|
| **Idle** | `#e5e7eb` (gray-200) | `node-idle` | Нода не выполнялась |
| **Executing** | `#fb923c` (orange-400) | `node-executing` | Нода выполняется (пульсация) |
| **Success** | `#22c55e` (green-500) | `node-success` | Нода завершена успешно |
| **Error** | `#ef4444` (red-500) | `node-error` | Нода завершена с ошибкой |
| **Paused** | `#3b82f6` (blue-500) | `node-paused` | Нода на паузе (Wait) |

### Анимации

#### Executing (пульсация)

```css
@keyframes node-pulse {
  0%, 100% {
    border-color: #fb923c;
    box-shadow: 0 0 0 0 rgba(251, 146, 60, 0.7);
  }
  50% {
    border-color: #f97316;
    box-shadow: 0 0 0 8px rgba(251, 146, 60, 0);
  }
}

.node-executing {
  animation: node-pulse 2s ease-in-out infinite;
  border-width: 2px;
}
```

#### Success (однократная вспышка)

```css
@keyframes node-success-flash {
  0% {
    border-color: #22c55e;
    box-shadow: 0 0 0 0 rgba(34, 197, 94, 0.7);
  }
  50% {
    box-shadow: 0 0 0 8px rgba(34, 197, 94, 0);
  }
  100% {
    border-color: #22c55e;
  }
}

.node-success {
  border-color: #22c55e;
  border-width: 2px;
  animation: node-success-flash 0.6s ease-out;
}
```

#### Error (shake + red border)

```css
@keyframes node-error-shake {
  0%, 100% { transform: translateX(0); }
  25% { transform: translateX(-4px); }
  75% { transform: translateX(4px); }
}

.node-error {
  border-color: #ef4444;
  border-width: 2px;
  animation: node-error-shake 0.4s ease-in-out;
}
```

## Реализация

### Backend (@repo/core)

#### 1. Добавить WebSocket сервер в `VibeflowServer`

```typescript
// packages/core/src/server/index.ts

import type { ServerWebSocket } from "bun";

export class VibeflowServer {
  private wsClients = new Set<ServerWebSocket<unknown>>();

  start() {
    const server = Bun.serve({
      port: this.config.port || 3000,
      hostname: this.config.hostname || "localhost",

      fetch: async (req, server) => {
        const url = new URL(req.url);

        // WebSocket upgrade
        if (url.pathname === "/ws/execution") {
          const upgraded = server.upgrade(req);
          if (upgraded) return undefined;
        }

        // ... existing HTTP routes
      },

      websocket: {
        open(ws) {
          this.wsClients.add(ws);
          console.log("WebSocket client connected");
        },

        close(ws) {
          this.wsClients.delete(ws);
          console.log("WebSocket client disconnected");
        },

        message(ws, message) {
          // Handle incoming messages if needed
        }
      }
    });
  }

  // Broadcast execution status to all connected clients
  broadcastExecutionStatus(message: ExecutionStatusMessage) {
    const data = JSON.stringify(message);
    for (const ws of this.wsClients) {
      ws.send(data);
    }
  }
}
```

#### 2. Интегрировать broadcasts в `WorkflowExecutor`

```typescript
// packages/core/src/engine/workflow-executor.ts

export class WorkflowExecutor {
  constructor(
    private executionStore: ExecutionStore,
    private webhookRegistry: WebhookRegistry,
    private nodeRegistry: NodeRegistry,
    private broadcastFn?: (msg: ExecutionStatusMessage) => void
  ) {}

  async executeFromNode(...) {
    // Broadcast start
    this.broadcastFn?.({
      type: "node.execution.started",
      executionId: additionalData.executionId,
      nodeId: node.id,
      nodeName: node.name,
      timestamp: Date.now()
    });

    try {
      const result = await this.nodeExecutor.execute(...);

      // Broadcast success
      this.broadcastFn?.({
        type: "node.execution.finished",
        executionId: additionalData.executionId,
        nodeId: node.id,
        nodeName: node.name,
        timestamp: Date.now(),
        duration: Date.now() - startTime
      });

      return result;
    } catch (error) {
      // Broadcast error
      this.broadcastFn?.({
        type: "node.execution.error",
        executionId: additionalData.executionId,
        nodeId: node.id,
        nodeName: node.name,
        timestamp: Date.now(),
        error: {
          message: error.message,
          stack: error.stack
        }
      });

      throw error;
    }
  }
}
```

### Frontend (@repo/ui)

#### 1. WebSocket Hook

```typescript
// packages/ui/src/hooks/useExecutionWebSocket.ts

import { useEffect, useRef, useState } from "react";

export type ExecutionStatusMessage =
  | { type: "node.execution.started"; executionId: string; nodeId: string; nodeName: string; timestamp: number }
  | { type: "node.execution.finished"; executionId: string; nodeId: string; nodeName: string; timestamp: number; duration: number }
  | { type: "node.execution.error"; executionId: string; nodeId: string; nodeName: string; timestamp: number; error: { message: string; stack?: string } }
  | { type: "workflow.execution.started"; executionId: string; timestamp: number }
  | { type: "workflow.execution.finished"; executionId: string; timestamp: number; duration: number; status: string };

export type NodeExecutionStatus = "idle" | "executing" | "success" | "error" | "paused";

export function useExecutionWebSocket(url: string = "ws://localhost:7576/ws/execution") {
  const ws = useRef<WebSocket | null>(null);
  const [nodeStatuses, setNodeStatuses] = useState<Map<string, NodeExecutionStatus>>(new Map());
  const [isConnected, setIsConnected] = useState(false);

  useEffect(() => {
    ws.current = new WebSocket(url);

    ws.current.onopen = () => {
      console.log("WebSocket connected");
      setIsConnected(true);
    };

    ws.current.onclose = () => {
      console.log("WebSocket disconnected");
      setIsConnected(false);
    };

    ws.current.onmessage = (event) => {
      const message: ExecutionStatusMessage = JSON.parse(event.data);

      setNodeStatuses((prev) => {
        const next = new Map(prev);

        switch (message.type) {
          case "node.execution.started":
            next.set(message.nodeId, "executing");
            break;
          case "node.execution.finished":
            next.set(message.nodeId, "success");
            break;
          case "node.execution.error":
            next.set(message.nodeId, "error");
            break;
        }

        return next;
      });
    };

    return () => {
      ws.current?.close();
    };
  }, [url]);

  const resetStatuses = () => {
    setNodeStatuses(new Map());
  };

  return { nodeStatuses, isConnected, resetStatuses };
}
```

#### 2. Интегрировать в FlowEditor

```typescript
// packages/ui/src/pages/Editor/FlowEditor.tsx

import { useExecutionWebSocket } from "@/hooks/useExecutionWebSocket";

export const FlowEditor: React.FC = () => {
  const { nodeStatuses, isConnected } = useExecutionWebSocket();

  // ...

  return (
    <div className="flow-editor">
      {/* Render nodes with status */}
      {nodes.map(node => (
        <BasicNode
          key={node.id}
          {...node}
          status={nodeStatuses.get(node.id) || "idle"}
        />
      ))}
    </div>
  );
};
```

#### 3. Обновить компонент ноды

```typescript
// packages/ui/src/components/app/BasicNode.tsx

interface BasicNodeProps {
  id: string;
  name: string;
  status?: "idle" | "executing" | "success" | "error" | "paused";
  // ... other props
}

export const BasicNode: React.FC<BasicNodeProps> = ({
  id,
  name,
  status = "idle",
  // ...
}) => {
  return (
    <div className={cn(
      "basic-node",
      `node-${status}`
    )}>
      {/* node content */}
    </div>
  );
};
```

## Конфигурация

### Environment Variables

```bash
# .env
WS_EXECUTION_PORT=7576
WS_EXECUTION_PATH=/ws/execution
```

### UI Config

```typescript
// packages/ui/src/config/websocket.ts
export const WS_EXECUTION_URL =
  import.meta.env.VITE_WS_EXECUTION_URL ||
  "ws://localhost:7576/ws/execution";
```

## Тестирование

### Тест WebSocket соединения

```bash
# Используя websocat
websocat ws://localhost:7576/ws/execution

# Или wscat
wscat -c ws://localhost:7576/ws/execution
```

### Пример workflow для теста

```json
{
  "workflow": {
    "nodes": [
      {
        "id": "code-1",
        "name": "Step 1",
        "type": "n8n-nodes-base.code",
        "parameters": {
          "jsCode": "await new Promise(r => setTimeout(r, 2000)); return [{json: {result: 1}}];"
        }
      },
      {
        "id": "code-2",
        "name": "Step 2",
        "type": "n8n-nodes-base.code",
        "parameters": {
          "jsCode": "return [{json: {result: 2}}];"
        }
      }
    ],
    "connections": {
      "Step 1": {
        "main": [[{ "node": "Step 2", "type": "main", "index": 0 }]]
      }
    }
  }
}
```

Ожидаемое поведение:
1. Step 1 начинает мигать оранжевым (2 секунды)
2. Step 1 становится зеленым
3. Step 2 мигает оранжевым (быстро)
4. Step 2 становится зеленым

## Безопасность

- Не отправлять чувствительные данные (credentials, tokens) через WebSocket
- Опционально добавить аутентификацию через query param: `ws://host/ws/execution?token=...`
- Rate limiting для предотвращения abuse

## Roadmap

- [ ] Поддержка reconnect с exponential backoff
- [ ] Фильтрация сообщений по executionId
- [ ] Поддержка room/channel для multi-user scenarios
- [ ] Compression для больших payloads
- [ ] Heartbeat/ping-pong для keep-alive
