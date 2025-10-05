# Vibeflow Core

**Универсальный движок выполнения workflow, совместимый с n8n конфигами.**

## Что это?

Vibeflow Core - это lightweight execution engine для воркфлоу, который:

- ✅ **Совместим с n8n** - читает и выполняет n8n workflow JSON
- 🚀 **Работает на Bun** - быстрый, современный runtime
- 🔗 **Поддерживает Wait/Webhook** - паузит и возобновляет воркфлоу через webhook
- 📦 **Модульная архитектура** - ноды как отдельные пакеты (в будущем)

## Архитектура

```
packages/core/
├── src/
│   ├── types/           # n8n-совместимые типы
│   ├── engine/          # Execution Engine
│   │   ├── workflow-executor.ts
│   │   ├── node-executor.ts
│   │   ├── execution-context.ts
│   │   ├── webhook-registry.ts
│   │   └── execution-store.ts
│   └── server/          # Bun HTTP Server
└── contrib/nodes/       # Базовые ноды
    ├── base/            # Node, WebhookNode
    └── wait/            # Wait нода (из n8n)
```

## Быстрый старт

### 1. Установка

```bash
cd packages/core
bun install
```

### 2. Запуск примера

```bash
bun run dev
```

Это запустит сервер на `http://localhost:3000` с примером Wait-ноды.

### 3. Использование API

#### Выполнить workflow

```bash
curl -X POST http://localhost:3000/execute \
  -H "Content-Type: application/json" \
  -d '{
    "workflow": {
      "nodes": [{
        "id": "wait-01",
        "name": "Wait for Input",
        "type": "n8n-nodes-base.wait",
        "typeVersion": 1,
        "position": [100, 100],
        "parameters": {
          "resume": "webhook",
          "options": {
            "webhookSuffix": "/step1"
          }
        }
      }],
      "connections": {}
    }
  }'
```

**Ответ:**

```json
{
  "executionId": "exec_1759661199836_2ohzb5mxj",
  "result": [[]],
  "webhooks": [{
    "path": "exec_1759661199836_2ohzb5mxj/step1",
    "url": "http://localhost:3000/webhook/exec_1759661199836_2ohzb5mxj/step1",
    "info": {
      "executionId": "exec_1759661199836_2ohzb5mxj",
      "workflowId": "default",
      "nodeName": "Wait for Input"
    }
  }]
}
```

#### Продолжить через webhook

```bash
curl -X POST http://localhost:3000/webhook/exec_1759661199836_2ohzb5mxj/step1 \
  -H "Content-Type: application/json" \
  -d '{"answer": "yes", "data": 123}'
```

**Ответ:**

```json
{
  "status": "success"
}
```

#### Проверить статус сервера

```bash
curl http://localhost:3000/status
```

**Ответ:**

```json
{
  "status": "running",
  "executions": 1,
  "webhooks": 1
}
```

## Программное использование

```typescript
import { VibeflowServer, Wait } from 'core';

// Создать сервер с registry нод
const server = new VibeflowServer(
  {
    'n8n-nodes-base.wait': Wait,
    // Добавь свои ноды здесь
  },
  {
    port: 3000,
    baseUrl: 'http://localhost:3000'
  }
);

// Запустить
server.start();

// Получить доступ к компонентам
const executor = server.getExecutor();
const store = server.getExecutionStore();
const registry = server.getWebhookRegistry();
```

## Supported Nodes

### Core Nodes (n8n-nodes-base)

Реализованы базовые ноды для выполнения большинства workflow:

| Node | Type | Description | Status |
|------|------|-------------|--------|
| **Wait** | trigger/control | Pause workflow (webhook/time) | ✅ Full |
| **IF** | transform | Conditional routing (true/false) | ✅ Full |
| **Code** | transform | Execute JavaScript | ✅ Full |
| **HTTP Request** | action | Make HTTP requests | ✅ Full |
| **Switch** | transform | Multi-branch routing | ✅ Basic |
| **Split Out** | transform | Split arrays to items | ✅ Full |
| **Webhook** | trigger | Receive webhooks | ✅ Full |

### Node Examples

#### Wait Node

Пауза workflow с поддержкой:

- **Webhook mode** - ждет POST запроса
- **Time interval** - ждет N времени
- **Specific time** - ждет до даты

**Параметры:**

```typescript
{
  "type": "n8n-nodes-base.wait",
  "parameters": {
    "resume": "webhook",  // "webhook" | "timeInterval" | "specificTime"

    // Для webhook:
    "options": {
      "webhookSuffix": "/step1"  // URL suffix
    },

    // Для timeInterval:
    "amount": 5,
    "unit": "seconds",  // "seconds" | "minutes" | "hours" | "days"

    // Для specificTime:
    "dateTime": "2024-12-31T23:59:59Z"
  }
}
```

#### Code Node

Execute JavaScript с доступом к items:

```typescript
{
  "type": "n8n-nodes-base.code",
  "parameters": {
    "mode": "runOnceForAllItems",  // or "runOnceForEachItem"
    "jsCode": `
      // Access all items
      const items = $input.all();

      // Transform data
      return items.map(item => ({
        json: {
          ...item.json,
          processed: true
        }
      }));
    `
  }
}
```

**Sandbox context:**

- `$input.all()` - все items из входа
- `$items` - массив items
- `$json` - json текущего item
- `$node["Node Name"]` - прямой доступ к item другой ноды
  - `.json` - json data
  - `.binary` - binary data
- `$('Node Name')` - доступ с методами
  - `.all()` - все items ноды
  - `.first()` - первый item
  - `.last()` - последний item
  - `.item` - item текущего индекса
  - `.itemMatching(index)` - item с matching pairedItem
- `$workflow` - workflow info
- `items(data)` - helper для создания items

**Примеры доступа к другим нодам:**

```javascript
// Простой доступ (n8n стиль)
const rawOutput = $node["AI Agent01"].json.output;
const apiResponse = $node["HTTP Request"].json.body;

// Доступ через функцию
const allResults = $('HTTP Request').all();
const firstResult = $('HTTP Request').first();

// Комбинирование
return $input.all().map((item, index) => ({
  json: {
    ...item.json,
    aiOutput: $node["AI Agent01"].json.output,
    apiData: $('HTTP Request').itemMatching(index)?.json
  }
}));
```

#### HTTP Request Node

Make HTTP requests per item:

```typescript
{
  "type": "n8n-nodes-base.httpRequest",
  "parameters": {
    "method": "POST",
    "url": "https://api.example.com/data",
    "sendHeaders": true,
    "headerParameters": {
      "parameters": [
        {"name": "Authorization", "value": "Bearer token"}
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

#### IF Node

Conditional routing:

```typescript
{
  "type": "n8n-nodes-base.if",
  "parameters": {
    "conditions": {
      // Filter conditions
    }
  }
}
```

**Outputs:** `[trueItems, falseItems]`

## Expression Evaluation

Vibeflow поддерживает n8n expressions в параметрах нод через синтаксис `={{...}}`:

### Синтаксис

```typescript
{
  "parameters": {
    "url": "={{$json.apiUrl}}",
    "body": "={{$node['Previous Node'].json.data}}"
  }
}
```

### Доступные переменные в expressions

- `$json` - JSON data текущего item
- `$input.all()` - все input items
- `$input.first()` - первый item
- `$input.item` - текущий item
- `$node['Node Name']` - данные другой ноды
- `$workflow.id` - ID workflow
- `$items` - массив всех items

### Примеры

```typescript
// Простые значения
"url": "={{$json.baseUrl}}/users"

// Комбинирование
"message": "Hello {{$json.name}}, your order #{{$json.orderId}} is ready"

// Доступ к другим нодам
"data": "={{$node['HTTP Request'].json.response}}"

// Условия
"status": "={{$json.count > 10 ? 'high' : 'low'}}"

// Функции JavaScript
"timestamp": "={{new Date().toISOString()}}"
"upper": "={{$json.name.toUpperCase()}}"
```

### Пример в HTTP Request

```json
{
  "type": "n8n-nodes-base.httpRequest",
  "parameters": {
    "method": "POST",
    "url": "={{$json.apiEndpoint}}",
    "sendHeaders": true,
    "headerParameters": {
      "parameters": [
        {
          "name": "Authorization",
          "value": "={{`Bearer ${$node['Get Token'].json.token}`}}"
        }
      ]
    },
    "sendBody": true,
    "bodyParameters": {
      "parameters": [
        {
          "name": "userId",
          "value": "={{$json.id}}"
        },
        {
          "name": "timestamp",
          "value": "={{Date.now()}}"
        }
      ]
    }
  }
}
```

## API Routes

| Method | Path | Description |
|--------|------|-------------|
| POST | `/execute` | Выполнить workflow |
| POST | `/webhook/:executionId/:suffix` | Продолжить паузнутый workflow |
| GET | `/status` | Статус сервера (executions, webhooks) |

## Как это работает

### Webhook Flow

1. **Execute** → Воркфлоу доходит до Wait ноды с `resume: "webhook"`
2. **Pause** → Execution сохраняется в ExecutionStore
3. **Register** → Webhook регистрируется в WebhookRegistry
4. **Wait** → Возвращается webhook URL клиенту
5. **Resume** → POST на webhook URL продолжает execution
6. **Cleanup** → Execution и webhook удаляются

### Time-based Flow

- **< 65 сек**: Простой `setTimeout`, execution остается активным
- **> 65 сек**: `putExecutionToWait()`, сохраняется в store для resume позже

## Совместимость с n8n

### Что работает

- ✅ Базовая структура workflow (nodes, connections)
- ✅ Wait node в webhook режиме
- ✅ Execution context (getNodeParameter, getInputData)
- ✅ Webhook механизм

### Что пока не реализовано

- ❌ Credentials system
- ❌ Expression evaluation (`={{...}}`)
- ❌ Complex node connections (parallel execution)
- ❌ Error handling & retry logic
- ❌ Execution history & persistence

## Roadmap

- [ ] Expression evaluator
- [ ] Database persistence (SQLite через Bun)
- [ ] Parallel node execution
- [ ] Credentials system (optional)
- [ ] Custom vibeflow.* namespace для наших нод
- [ ] NPM packages для contrib nodes
- [ ] UI для визуализации (интеграция с packages/ui)

## Разработка

```bash
# Запуск с hot reload
bun run dev

# Запуск без reload
bun run start

# Тесты (coming soon)
bun test
```

## Структура Workflow

Пример n8n-совместимого workflow:

```json
{
  "nodes": [
    {
      "id": "unique-id",
      "name": "Node Name",
      "type": "n8n-nodes-base.wait",
      "typeVersion": 1,
      "position": [x, y],
      "parameters": { /* node-specific */ }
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

# External n8n Nodes Support

Vibeflow автоматически загружает и поддерживает внешние n8n ноды из npm пакетов.

## Как это работает

1. **NodeLoader** сканирует `node_modules` в поисках пакетов с полем `n8n.nodes` в `package.json`
2. Автоматически импортирует и регистрирует найденные ноды
3. Ноды становятся доступны в workflow наравне со встроенными

## Установка внешних нод

### Brave Search

```bash
bun add @brave/n8n-nodes-brave-search
```

### Playwright Scripts

```bash
bun add n8n-nodes-playwright-scripts
```

## Тестирование

### 1. Установите тестовые пакеты

```bash
cd packages/core
bun add @brave/n8n-nodes-brave-search
bun add n8n-nodes-playwright-scripts
```

### 2. Запустите тестовый сервер

```bash
bun run test-external-nodes.ts
```

### 3. Проверьте загруженные ноды

```bash
# Список всех нод
curl http://localhost:3001/nodes

# Статус сервера (включая количество загруженных внешних нод)
curl http://localhost:3001/status
```

## Использование в коде

```typescript
import { VibeflowServer } from '@vibeflow/core';

const server = new VibeflowServer(
  {
    // Ваши встроенные ноды
    'n8n-nodes-base.if': If,
    'n8n-nodes-base.code': Code,
  },
  {
    port: 3000,
    autoLoadExternalNodes: true, // По умолчанию true
  }
);

// Инициализация загружает внешние ноды
await server.init();

// Запуск сервера
server.start();

// Проверка загруженных пакетов
console.log(server.getLoadedNodes());
```

## Отключение автозагрузки

```typescript
const server = new VibeflowServer(
  builtinNodes,
  {
    autoLoadExternalNodes: false, // Отключить автозагрузку
  }
);
```

## Структура n8n пакета

Внешний пакет должен иметь в `package.json`:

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

## Поддерживаемые пакеты

✅ **Протестировано:**

- `@brave/n8n-nodes-brave-search` - Brave Search API
- `n8n-nodes-playwright-scripts` - Playwright automation

✅ **Должно работать с любыми n8n community nodes:**

- Любой пакет с полем `n8n.nodes` в package.json
- Совместимость с n8n node API

## Troubleshooting

### Нода не загружается

1. Проверьте, что пакет установлен: `ls node_modules/@brave/`
2. Проверьте `package.json` пакета на наличие поля `n8n.nodes`
3. Посмотрите логи при запуске сервера

### Ошибки при инициализации

Сервер логирует все ошибки загрузки:

```
⚠ Failed to load 1 package(s):
  - @brave/n8n-nodes-brave-search: Cannot find module...
```

## API Endpoints

### GET /nodes

Возвращает список всех доступных нод:

```json
{
  "nodes": [
    "n8n-nodes-base.code",
    "n8n-nodes-base.if",
    "@brave/n8n-nodes-brave-search.braveSearch"
  ],
  "externalPackages": [
    "@brave/n8n-nodes-brave-search",
    "n8n-nodes-playwright-scripts"
  ]
}
```

### GET /status

Включает информацию о загруженных нодах:

```json
{
  "status": "running",
  "executions": 0,
  "webhooks": 0,
  "nodes": {
    "total": 15,
    "external": [
      "@brave/n8n-nodes-brave-search",
      "n8n-nodes-playwright-scripts"
    ]
  }
}
```

# 🚀 Vibeflow Quick Start

## Запуск сервера

### 1. Установка зависимостей

```bash
bun install
```

### 2. Настройка окружения

Скопируйте `.env.example` в `.env` или используйте существующий `.env`:

```bash
# Уже настроено в .env
PORT=7576
TELEGRAM_BOT_TOKEN=your_token_here
HUGGINGFACE_API_KEY=your_key_here
BRAVE_SEARCH_API_KEY=your_key_here
```

### 3. Запуск сервера

```bash
cd packages/core
bun run run-big.ts
```

Вы увидите:

```
✓ Loaded environment variables from .env
🚀 Initializing Vibeflow server...
✓ Loaded 2 external node package(s):
  - n8n-nodes-playwright-scripts
  - @brave/n8n-nodes-brave-search
🚀 Vibeflow server running at http://localhost:7576
```

## Выполнение workflow

### Вариант 1: Выполнить big.json (уже загружен)

```bash
curl -X POST http://localhost:7576/execute \
  -H "Content-Type: application/json" \
  -d @packages/config/configs/big.json
```

### Вариант 2: Выполнить свой workflow

```bash
curl -X POST http://localhost:7576/execute \
  -H "Content-Type: application/json" \
  -d '{
    "workflow": {
      "nodes": [
        {
          "id": "code-1",
          "name": "Code",
          "type": "n8n-nodes-base.code",
          "typeVersion": 1,
          "position": [250, 300],
          "parameters": {
            "jsCode": "return [{json: {message: \"Hello from Vibeflow!\"}}];"
          }
        }
      ],
      "connections": {}
    }
  }'
```

### Вариант 3: Использовать файл

Создайте `my-workflow.json`:

```json
{
  "workflow": {
    "nodes": [
      {
        "id": "code-1",
        "name": "Code",
        "type": "n8n-nodes-base.code",
        "typeVersion": 1,
        "position": [250, 300],
        "parameters": {
          "jsCode": "return [{json: {result: 2 + 2}}];"
        }
      }
    ],
    "connections": {}
  }
}
```

Выполните:

```bash
curl -X POST http://localhost:7576/execute \
  -H "Content-Type: application/json" \
  -d @my-workflow.json
```

## Проверка статуса

### Список доступных нод

```bash
curl http://localhost:7576/nodes | jq
```

Ответ:

```json
{
  "nodes": [
    "braveSearch",
    "n8n-nodes-base.code",
    "n8n-nodes-base.httpRequest",
    "n8n-nodes-base.if",
    "n8n-nodes-base.markdown",
    "n8n-nodes-base.splitInBatches",
    "n8n-nodes-base.splitOut",
    "n8n-nodes-base.switch",
    "n8n-nodes-base.telegram",
    "n8n-nodes-base.wait",
    "n8n-nodes-base.webhook",
    "playwright"
  ],
  "externalPackages": [
    "n8n-nodes-playwright-scripts",
    "@brave/n8n-nodes-brave-search"
  ]
}
```

### Статус сервера

```bash
curl http://localhost:7576/status | jq
```

Ответ:

```json
{
  "status": "running",
  "executions": 0,
  "webhooks": 0,
  "nodes": {
    "total": 12,
    "external": [
      "n8n-nodes-playwright-scripts",
      "@brave/n8n-nodes-brave-search"
    ]
  }
}
```

## Примеры workflow

### Hello World

```json
{
  "workflow": {
    "nodes": [
      {
        "id": "code-1",
        "name": "Hello World",
        "type": "n8n-nodes-base.code",
        "typeVersion": 1,
        "position": [250, 300],
        "parameters": {
          "jsCode": "return [{json: {message: 'Hello World!'}}];"
        }
      }
    ],
    "connections": {}
  }
}
```

### HTTP Request

```json
{
  "workflow": {
    "nodes": [
      {
        "id": "http-1",
        "name": "Get IP",
        "type": "n8n-nodes-base.httpRequest",
        "typeVersion": 1,
        "position": [250, 300],
        "parameters": {
          "url": "https://api.ipify.org?format=json",
          "method": "GET"
        }
      }
    ],
    "connections": {}
  }
}
```

### Telegram Message

```json
{
  "workflow": {
    "nodes": [
      {
        "id": "telegram-1",
        "name": "Send Message",
        "type": "n8n-nodes-base.telegram",
        "typeVersion": 1,
        "position": [250, 300],
        "parameters": {
          "resource": "message",
          "operation": "sendMessage",
          "chatId": "YOUR_CHAT_ID",
          "text": "Hello from Vibeflow!"
        }
      }
    ],
    "connections": {}
  }
}
```

### Markdown Conversion

```json
{
  "workflow": {
    "nodes": [
      {
        "id": "code-1",
        "name": "Create Data",
        "type": "n8n-nodes-base.code",
        "typeVersion": 1,
        "position": [250, 300],
        "parameters": {
          "jsCode": "return [{json: {text: '# Hello\\n**Bold text**'}}];"
        }
      },
      {
        "id": "markdown-1",
        "name": "Convert to HTML",
        "type": "n8n-nodes-base.markdown",
        "typeVersion": 1,
        "position": [450, 300],
        "parameters": {
          "operation": "markdownToHtml",
          "inputField": "text",
          "outputField": "html"
        }
      }
    ],
    "connections": {
      "Create Data": {
        "main": [
          [
            {
              "node": "Convert to HTML",
              "type": "main",
              "index": 0
            }
          ]
        ]
      }
    }
  }
}
```

## Webhook workflow

### 1. Создайте workflow с Wait node

```json
{
  "workflow": {
    "nodes": [
      {
        "id": "wait-1",
        "name": "Wait for Input",
        "type": "n8n-nodes-base.wait",
        "typeVersion": 1,
        "position": [250, 300],
        "parameters": {
          "resume": "webhook",
          "httpMethod": "POST",
          "options": {
            "webhookSuffix": "/user-input"
          }
        },
        "webhookId": "wait-webhook-001"
      }
    ],
    "connections": {}
  }
}
```

### 2. Выполните workflow

```bash
curl -X POST http://localhost:7576/execute \
  -H "Content-Type: application/json" \
  -d @wait-workflow.json
```

Получите ответ с webhook URL:

```json
{
  "executionId": "exec_1234567890_abc123",
  "result": [[]],
  "webhooks": [
    {
      "path": "exec_1234567890_abc123/user-input",
      "url": "http://localhost:7576/webhook/exec_1234567890_abc123/user-input"
    }
  ]
}
```

### 3. Продолжите выполнение через webhook

```bash
curl -X POST http://localhost:7576/webhook/exec_1234567890_abc123/user-input \
  -H "Content-Type: application/json" \
  -d '{"answer": "yes"}'
```

## Остановка сервера

```bash
# Найти процесс
lsof -ti:7576

# Остановить
kill $(lsof -ti:7576)
```

## Полезные команды

### Установить внешние ноды

```bash
# Brave Search
bun add @brave/n8n-nodes-brave-search

# Playwright
bun add n8n-nodes-playwright-scripts

# Сервер автоматически загрузит их при запуске
```

### Проверить логи

```bash
# Запустить в foreground для просмотра логов
cd packages/core
bun run run-big.ts
```

### Изменить порт

Отредактируйте `.env`:

```bash
PORT=8080
```

## Troubleshooting

### Порт занят

```bash
# Освободить порт 7576
lsof -ti:7576 | xargs kill -9
```

### Ноды не загружаются

Проверьте что пакеты установлены:

```bash
ls node_modules/@brave/n8n-nodes-brave-search
ls node_modules/n8n-nodes-playwright-scripts
```

### Ошибка "Module not found"

```bash
# Переустановите зависимости
rm -rf node_modules
bun install
```

# Лицензия

MIT
