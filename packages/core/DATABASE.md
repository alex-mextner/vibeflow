# Database Persistence

VibeFlow Core теперь поддерживает SQLite персистентность для executions, chunks и node states.

## Возможности

- ✅ Автоматическое сохранение всех executions в БД
- ✅ Сохранение SSE chunks для AI Agent нод
- ✅ Сохранение состояний нод во время выполнения
- ✅ Восстановление состояния при перезагрузке сервера/браузера
- ✅ API для получения истории executions

## Конфигурация

При создании сервера можно указать путь к БД:

```typescript
import { VibeflowServer } from '@vibeflowapp/core';
import { builtinNodes } from '@vibeflowapp/core/contrib';

const server = new VibeflowServer(builtinNodes, {
  port: 7576,
  databasePath: 'custom/path/to/database.db', // По умолчанию: packages/core/data/vibeflow.db
});

await server.init();
server.start();
```

## API Endpoints

### GET /api/executions

Получить список всех executions с пагинацией.

**Query Parameters:**

- `limit` (optional, default: 50) - количество записей
- `offset` (optional, default: 0) - смещение

**Example:**

```bash
curl http://localhost:7576/api/executions?limit=10&offset=0
```

**Response:**

```json
[
  {
    "id": "exec_abc123",
    "workflow_id": "workflow-1",
    "status": "completed",
    "start_time": 1704067200000,
    "end_time": 1704067215000,
    "created_at": 1704067200000
  }
]
```

### GET /api/executions/:id

Получить детали execution со всеми chunks и node states.

**Example:**

```bash
curl http://localhost:7576/api/executions/exec_abc123
```

**Response:**

```json
{
  "id": "exec_abc123",
  "workflow_id": "workflow-1",
  "status": "completed",
  "start_time": 1704067200000,
  "end_time": 1704067215000,
  "chunks": [...],
  "nodeStates": [...]
}
```

### GET /api/executions/:id/chunks

Получить только chunks для execution (используется для восстановления UI).

**Example:**

```bash
curl http://localhost:7576/api/executions/exec_abc123/chunks
```

## SSE Streaming с историей

При подключении к SSE endpoint `/sse/execution/:id` клиент автоматически получает:

1. **Исторические chunks** из БД (в правильном порядке по timestamp)
2. **Новые chunks** в реальном времени

**Example:**

```javascript
const executionId = 'exec_abc123';
const eventSource = new EventSource(`http://localhost:7576/sse/execution/${executionId}`);

eventSource.addEventListener('chunk', (event) => {
  const chunk = JSON.parse(event.data);
  console.log('Chunk:', chunk);
  // Process chunk (может быть historical или live)
});
```

## База данных

### Схема

**executions** - основная информация о выполнениях

- `id` TEXT PRIMARY KEY
- `workflow_id` TEXT
- `status` TEXT ('running', 'completed', 'error', 'paused')
- `start_time` INTEGER
- `end_time` INTEGER
- `workflow_data` TEXT (JSON)
- `created_at` INTEGER

**execution_chunks** - SSE chunks для AI Agent

- `id` INTEGER PRIMARY KEY AUTOINCREMENT
- `execution_id` TEXT (FK)
- `chunk_type` TEXT ('begin', 'item', 'end', 'error')
- `content` TEXT (JSON)
- `node_id` TEXT
- `node_name` TEXT
- `run_index` INTEGER
- `item_index` INTEGER
- `timestamp` INTEGER
- `created_at` INTEGER

**node_states** - состояния нод

- `id` INTEGER PRIMARY KEY AUTOINCREMENT
- `execution_id` TEXT (FK)
- `node_id` TEXT
- `node_name` TEXT
- `status` TEXT ('idle', 'executing', 'success', 'error', 'paused')
- `input_data` TEXT (JSON)
- `output_data` TEXT (JSON)
- `start_time` INTEGER
- `end_time` INTEGER
- `error_message` TEXT
- `error_stack` TEXT
- `created_at` INTEGER

### Миграции

При старте сервера автоматически создаются таблицы и индексы если их нет.

### Backup

База SQLite - это обычный файл. Для бэкапа достаточно скопировать файл:

```bash
cp packages/core/data/vibeflow.db vibeflow-backup.db
```

### Cleanup

Для очистки старых executions:

```typescript
// В коде сервера
const database = new DatabaseService('path/to/db');
database.cleanupOldExecutions(30); // Удалить executions старше 30 дней
```

## Тестирование

Запустить тест персистентности:

```bash
bun packages/core/test-persistence.ts
```

## Примечания

- База создаётся автоматически при первом запуске сервера
- Все операции записи автоматические, не требуют ручного вызова
- Chunks сохраняются только если есть `executionId` в metadata
- При удалении execution автоматически удаляются все связанные chunks и node states (CASCADE)
