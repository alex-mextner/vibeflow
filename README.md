# Vibeflow

Monorepo для flow-based системы с n8n-совместимым конфиг-сервером.

## Структура

```
vibeflow/
├── packages/
│   ├── config/     # Абстракция поверх n8n-совместимого конфига workflow
│   ├── core/       # Раннер конфигов (workflow execution engine)
│   ├── ui/         # UI для отображения конфигов
│   └── cli/        # CLI утилиты
```

## Архитектура

**@repo/config** - Конфиг-сервер с HTTP API и WebSocket для управления n8n-совместимыми workflow конфигами.

**@repo/core** - Workflow execution engine, выполняет конфиги с поддержкой n8n-нод.

**@repo/ui** - React UI для визуального отображения workflow конфигов.

## Packages

### [@repo/config](./packages/config)

N8n-compatible workflow config server с HTTP API и WebSocket уведомлениями.

**Возможности:**

- ✅ Read/write/validate workflow конфигов
- ✅ Watch изменений с уведомлением по WebSocket
- ✅ CRUD операции для нод (POST/GET/PATCH/DELETE `/nodes/:id`)
- ✅ Управление связями (POST/GET/DELETE `/edges/:from/:to`)
- ✅ Валидация структуры workflow
- ✅ Проверка ссылок на несуществующие ноды
- ✅ Детекция циклов в графе

**Быстрый старт:**

```bash
cd packages/config
CONFIG_PATH=/path/to/workflow.json PORT=3000 bun start
```

**API примеры:**

```bash
# Получить workflow
curl http://localhost:3000/config

# Сохранить workflow
curl -X POST http://localhost:3000/config \
  -H "Content-Type: application/json" \
  -d @workflow.json

# Создать ноду
curl -X POST http://localhost:3000/nodes \
  -H "Content-Type: application/json" \
  -d '{"name":"MyNode","type":"custom.node","typeVersion":1,"position":[100,100],"parameters":{}}'

# Создать связь
curl -X POST http://localhost:3000/edges/NodeA/NodeB \
  -H "Content-Type: application/json" \
  -d '{"outputIndex":0,"inputIndex":0}'

# Валидировать workflow
curl -X POST http://localhost:3000/validate \
  -H "Content-Type: application/json" \
  -d @workflow.json
```

Подробности в [packages/config/README.md](./packages/config/README.md)

## Development

```bash
# Установка зависимостей
bun install

# Запуск config-сервера
cd packages/config && bun dev
```

## Tech Stack

- **Runtime:** [Bun](https://bun.sh)
- **Language:** TypeScript
- **Validation:** Встроенная (с проверкой структуры, ссылок, циклов)
- **WebSocket:** Native Bun WebSocket support

## License

Private
