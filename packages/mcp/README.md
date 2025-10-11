# VibeFlow MCP Servers

MCP (Model Context Protocol) серверы для AI-assisted управления workflow в VibeFlow.

## Архитектура

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              AI Client                                      │
│                        (Claude, Claude Code, etc.)                          │
└──────────────┬────────────────────────┬─────────────────────┬───────────────┘
               │                        │                     │
               │ MCP Protocol          │ MCP Protocol        │ MCP Protocol
               │ (STDIO/SSE)           │ (STDIO/SSE)         │ (STDIO/SSE)
               ▼                        ▼                     ▼
  ┌────────────────────┐  ┌────────────────────┐  ┌────────────────────┐
  │  FlowEditor MCP    │  │  NodeEditor MCP    │  │  Executor MCP      │
  │  - Workflow struct │  │  - Node params     │  │  - Execute control │
  │  - Nodes & Connect │  │  - Code & Content  │  │  - Monitoring      │
  │  - Layout          │  │  - Pin Data        │  │  - Node Registry   │
  └─────────┬──────────┘  └─────────┬──────────┘  └─────────┬──────────┘
            │                       │                        │
            │  HTTP API            │  HTTP API             │  HTTP API
            ▼                       ▼                        │
  ┌─────────────────────────────────────────────┐           │
  │     @repo/config (Port 7575)                │←──────────┘
  │     Workflow Configuration Server           │
  └──────────────────┬──────────────────────────┘
                     │
                     │  HTTP API
                     ▼
  ┌─────────────────────────────────────────────┐
  │      @repo/core (Port 7576)                 │←──────────┐
  │      Workflow Execution Engine              │           │
  └─────────────────────────────────────────────┘           │
                                                  HTTP API ──┘
```

## Пакеты

### 1. [@vibeflowapp/mcp-shared](./shared/)
Общие типы и утилиты для всех MCP серверов.

### 2. [@vibeflowapp/mcp-flow-editor](./flow-editor/)
**FlowEditor MCP Server** - управление структурой workflow:
- 15 Tools: create/update workflow, add/delete nodes, connections, layout
- 2 Resources: workflows list, workflow details
- 4 Prompts: create_http_workflow, add_code_node_after, connect_nodes, organize_workflow

### 3. [@vibeflowapp/mcp-node-editor](./node-editor/)
**NodeEditor MCP Server** - управление параметрами и содержимым нод:
- 16 Tools: get/update parameters, code, content, pin data, expressions, validation
- 1 Resource: node defaults
- 4 Prompts: update_code_node, set_node_parameter, validate_workflow_nodes, create_test_data

### 4. [@vibeflowapp/mcp-executor](./executor/)
**Executor MCP Server** - выполнение и мониторинг workflow:
- 14 Tools: execute workflow/node, stop/resume, status/result/logs, test, validate, node registry
- 3 Resources: executions list, execution details, available nodes
- 4 Prompts: run_workflow, test_node, debug_execution, validate_workflow

## Быстрый старт

### 1. Установка зависимостей

```bash
cd /Users/ultra/xp/vibeflow
bun install
```

### 2. Запуск backend серверов

**Terminal 1 - Config Server:**
```bash
cd packages/config
bun run dev
# Запустится на http://localhost:7575
```

**Terminal 2 - Core Server:**
```bash
cd packages/core
bun run dev
# Запустится на http://localhost:7576
```

### 3. Тестирование MCP серверов

**FlowEditor:**
```bash
cd packages/mcp/flow-editor
bun test  # Запустить тесты
bun run dev  # Запустить сервер в dev mode
```

**NodeEditor:**
```bash
cd packages/mcp/node-editor
bun test  # Запустить тесты
bun run dev  # Запустить сервер в dev mode
```

**Executor:**
```bash
cd packages/mcp/executor
bun test  # Запустить тесты
bun run dev  # Запустить сервер в dev mode
```

### 4. Сборка для production

```bash
cd packages/mcp/flow-editor
bun run build  # → build/index.js

cd packages/mcp/node-editor
bun run build  # → build/index.js

cd packages/mcp/executor
bun run build  # → build/index.js
```

## Интеграция с Claude Desktop

### Конфигурация

Откройте конфигурационный файл Claude Desktop:

**macOS/Linux:**
```bash
code ~/Library/Application\ Support/Claude/claude_desktop_config.json
```

**Windows:**
```powershell
code $env:AppData\Claude\claude_desktop_config.json
```

### Добавьте серверы:

```json
{
  "mcpServers": {
    "vibeflow-flow-editor": {
      "command": "bun",
      "args": [
        "run",
        "/Users/ultra/xp/vibeflow/packages/mcp/flow-editor/src/index.ts"
      ],
      "env": {
        "CONFIG_API_URL": "http://localhost:7575"
      }
    },
    "vibeflow-node-editor": {
      "command": "bun",
      "args": [
        "run",
        "/Users/ultra/xp/vibeflow/packages/mcp/node-editor/src/index.ts"
      ],
      "env": {
        "CONFIG_API_URL": "http://localhost:7575",
        "CORE_API_URL": "http://localhost:7576"
      }
    },
    "vibeflow-executor": {
      "command": "bun",
      "args": [
        "run",
        "/Users/ultra/xp/vibeflow/packages/mcp/executor/src/index.ts"
      ],
      "env": {
        "CORE_API_URL": "http://localhost:7576",
        "CONFIG_API_URL": "http://localhost:7575"
      }
    }
  }
}
```

**Для production (после build):**

```json
{
  "mcpServers": {
    "vibeflow-flow-editor": {
      "command": "node",
      "args": [
        "/Users/ultra/xp/vibeflow/packages/mcp/flow-editor/build/index.js"
      ],
      "env": {
        "CONFIG_API_URL": "http://localhost:7575"
      }
    },
    "vibeflow-node-editor": {
      "command": "node",
      "args": [
        "/Users/ultra/xp/vibeflow/packages/mcp/node-editor/build/index.js"
      ],
      "env": {
        "CONFIG_API_URL": "http://localhost:7575",
        "CORE_API_URL": "http://localhost:7576"
      }
    },
    "vibeflow-executor": {
      "command": "node",
      "args": [
        "/Users/ultra/xp/vibeflow/packages/mcp/executor/build/index.js"
      ],
      "env": {
        "CORE_API_URL": "http://localhost:7576",
        "CONFIG_API_URL": "http://localhost:7575"
      }
    }
  }
}
```

### Перезапустите Claude Desktop

После сохранения конфига, полностью закройте и перезапустите Claude Desktop.

## Использование

### Примеры с FlowEditor

**Создать новый workflow:**
```
Create a new workflow named "Data Processing Pipeline"
```

**Добавить ноды:**
```
In workflow "workflow-123":
1. Add a Webhook node at position (250, 300)
2. Add a Code node at position (250, 450)
3. Connect Webhook to Code
```

**Использовать промпт:**
```
Use the "create_http_workflow" prompt to create a workflow that fetches data from https://api.github.com/users/octocat
```

### Примеры с NodeEditor

**Обновить параметр ноды:**
```
In workflow "workflow-123", node "Code1", set parameter "mode" to "runOnceForAllItems"
```

**Обновить код:**
```
Update the code in node "Code1" to:
return items.map(item => ({
  json: { ...item.json, processed: true }
}));
```

**Validation:**
```
Validate all parameters in node "HTTP Request" in workflow "workflow-123"
```

### Примеры с Executor

**Выполнить workflow:**
```
Execute workflow "workflow-123" and monitor its progress
```

**Использовать промпт:**
```
Use the "run_workflow" prompt to execute workflow "abc123" and monitor it until completion
```

**Тестировать ноду:**
```
Test the Code node in workflow "workflow-123" with input data: [{"json": {"value": 100}}]
```

**Отладить failed execution:**
```
Use the "debug_execution" prompt to analyze what went wrong in execution "exec-456"
```

**Валидировать перед запуском:**
```
Validate workflow "workflow-123" before executing it
```

## Тестирование

### Запуск всех тестов

```bash
# Все MCP пакеты
cd packages/mcp/flow-editor && bun test
cd packages/mcp/node-editor && bun test
cd packages/mcp/executor && bun test

# Или из корня (если настроен workspace script)
bun test:mcp
```

### Покрытие тестами

**FlowEditor:**
- ✅ FlowManager: 4 теста (create, get, add node, generate name)
- ✅ Все core operations покрыты

**NodeEditor:**
- ✅ ParameterManager: 7 тестов (get, update, validate, schema, reset)
- ✅ NodeManager: 8 тестов (code, content, pin data)
- ✅ ExpressionEvaluator: 18 тестов (evaluate, validate, suggest, edge cases)
- **Total: 33 теста, все проходят**

**Executor:**
- ✅ ExecutionManager: 17 tests (execute, stop, resume, status, result, logs, test, validate, registry)

**Total: 54 tests (4 + 33 + 17), all passing ✅**

### Ручное тестирование через MCP Inspector

```bash
# Установить MCP Inspector (если еще не установлен)
npm install -g @modelcontextprotocol/inspector

# Запустить с FlowEditor
mcp-inspector bun run /Users/ultra/xp/vibeflow/packages/mcp/flow-editor/src/index.ts

# Запустить с NodeEditor
mcp-inspector bun run /Users/ultra/xp/vibeflow/packages/mcp/node-editor/src/index.ts

# Запустить с Executor
mcp-inspector bun run /Users/ultra/xp/vibeflow/packages/mcp/executor/src/index.ts
```

## Отладка

### Логирование

MCP серверы используют **stderr для логирования** (stdout зарезервирован для MCP протокола):

```typescript
// ✅ Правильно
console.error('Server started');
console.error('Processing request:', request);

// ❌ Неправильно - сломает MCP протокол
console.log('Server started');
```

### Проверка статуса серверов

```bash
# Config Server
curl http://localhost:7575/health

# Core Server
curl http://localhost:7576/status

# Список workflows
curl http://localhost:7575/configs

# Список доступных нод
curl http://localhost:7576/nodes
```

### Общие проблемы

**1. MCP сервер не подключается**
- Проверьте, что Config и Core серверы запущены
- Проверьте порты в env variables
- Проверьте логи в Claude Desktop (Help → Developer Tools → Console)

**2. "Workspace dependency not found"**
- Запустите `bun install` в корне проекта
- Проверьте, что `workspaces` в package.json включает `packages/mcp/*`

**3. Тесты падают**
- Проверьте, что все зависимости установлены: `bun install`
- Проверьте версию Bun: `bun --version` (должна быть >= 1.0.0)

## Расширение

### Добавление нового Tool

**1. Добавьте метод в Manager:**
```typescript
// FlowManager.ts
async myNewOperation(workflowId: string, param: string): Promise<Result> {
  // Implementation
}
```

**2. Добавьте тест:**
```typescript
// tests/FlowManager.test.ts
test('myNewOperation should work correctly', async () => {
  const result = await flowManager.myNewOperation('wf-1', 'test');
  expect(result).toBeDefined();
});
```

**3. Зарегистрируйте Tool в MCP:**
```typescript
// src/index.ts
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      // ... existing tools
      {
        name: 'my_new_operation',
        description: 'Description of what it does',
        inputSchema: {
          type: 'object',
          properties: {
            workflowId: { type: 'string' },
            param: { type: 'string' },
          },
          required: ['workflowId', 'param'],
        },
      },
    ],
  };
});

// Add handler
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  switch (request.params.name) {
    case 'my_new_operation': {
      const args = MyNewOperationSchema.parse(request.params.arguments);
      const result = await flowManager.myNewOperation(args.workflowId, args.param);
      return { content: [{ type: 'text', text: JSON.stringify(result) }] };
    }
    // ... other cases
  }
});
```

### Добавление нового Prompt

```typescript
server.setRequestHandler(ListPromptsRequestSchema, async () => {
  return {
    prompts: [
      // ... existing prompts
      {
        name: 'my_new_prompt',
        description: 'What this prompt does',
        arguments: [
          { name: 'arg1', description: 'First argument', required: true },
          { name: 'arg2', description: 'Second argument', required: false },
        ],
      },
    ],
  };
});

server.setRequestHandler(GetPromptRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  switch (name) {
    case 'my_new_prompt': {
      return {
        messages: [
          {
            role: 'user',
            content: {
              type: 'text',
              text: `Do something with ${args?.arg1}...`,
            },
          },
        ],
      };
    }
    // ... other cases
  }
});
```

## Publishing to npm

All MCP servers can be published to npm and used with `bunx` or `npx`.

### Prepare for Publishing

1. **Update repository URL** in all `package.json` files:
   ```json
   "repository": {
     "type": "git",
     "url": "https://github.com/YOUR_USERNAME/vibeflow.git",
     "directory": "packages/mcp/PACKAGE_NAME"
   }
   ```

2. **Build all packages**:
   ```bash
   cd packages/mcp/flow-editor && bun run build
   cd packages/mcp/node-editor && bun run build
   cd packages/mcp/executor && bun run build
   ```

3. **Run tests**:
   ```bash
   cd packages/mcp/flow-editor && bun test
   cd packages/mcp/node-editor && bun test
   cd packages/mcp/executor && bun test
   ```

### Publish to npm

**Important:** Publish `@vibeflowapp/mcp-shared` first, then the other packages.

```bash
# 1. Login to npm
npm login

# 2. Publish shared package
cd packages/mcp/shared
npm publish --access public

# 3. Publish MCP servers
cd ../flow-editor
npm publish --access public

cd ../node-editor
npm publish --access public

cd ../executor
npm publish --access public
```

### Using Published Packages

After publishing, users can run MCP servers with `bunx` or `npx`:

**With bunx (recommended, faster):**
```bash
bunx @vibeflowapp/mcp-flow-editor
bunx @vibeflowapp/mcp-node-editor
bunx @vibeflowapp/mcp-executor
```

**With npx:**
```bash
npx @vibeflowapp/mcp-flow-editor
npx @vibeflowapp/mcp-node-editor
npx @vibeflowapp/mcp-executor
```

**Local testing (before publishing):**

You can test locally with `npx` which will use the local workspace packages:
```bash
cd packages/mcp
npx @vibeflowapp/mcp-flow-editor
```

Note: `bunx` requires packages to be published to npm, while `npx` can run local packages.

**Claude Desktop config with bunx:**
```json
{
  "mcpServers": {
    "vibeflow-flow-editor": {
      "command": "bunx",
      "args": ["@vibeflowapp/mcp-flow-editor"],
      "env": {
        "CONFIG_API_URL": "http://localhost:7575"
      }
    },
    "vibeflow-node-editor": {
      "command": "bunx",
      "args": ["@vibeflowapp/mcp-node-editor"],
      "env": {
        "CONFIG_API_URL": "http://localhost:7575",
        "CORE_API_URL": "http://localhost:7576"
      }
    },
    "vibeflow-executor": {
      "command": "bunx",
      "args": ["@vibeflowapp/mcp-executor"],
      "env": {
        "CORE_API_URL": "http://localhost:7576",
        "CONFIG_API_URL": "http://localhost:7575"
      }
    }
  }
}
```

## Roadmap

### Near-term
- [x] Executor MCP Server (execution monitoring and control) ✅
- [ ] Subflow extraction tools
- [ ] Advanced validation rules
- [ ] Expression suggestions with AI
- [ ] Real-time execution updates via WebSocket

### Long-term
- [ ] SSE transport support (for web clients)
- [ ] Real-time collaboration tools
- [ ] Workflow templates library
- [ ] Visual diff for workflow changes

## Документация

- [FlowEditor README](./flow-editor/README.md) - Управление структурой workflow
- [NodeEditor README](./node-editor/README.md) - Управление параметрами нод
- [Executor README](./executor/README.md) - Выполнение и мониторинг
- [MCP Protocol Specification](https://spec.modelcontextprotocol.io/)
- [VibeFlow Core Docs](../../packages/core/README.md)

## Поддержка

При возникновении вопросов:
1. Проверьте логи в stderr
2. Запустите тесты: `bun test`
3. Проверьте статус backend серверов
4. Откройте issue в GitHub

## Лицензия

См. [LICENSE](../../LICENSE)
