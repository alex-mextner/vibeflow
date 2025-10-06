# Secrets Management Setup Guide

## Quick Start

### 1. Start Secrets Server

```bash
cd packages/secrets
bun run dev
```

Server runs on `http://127.0.0.1:7577`

### 2. Start Config Server

```bash
cd packages/config
bun run dev
```

Server runs on `http://localhost:7573` (or PORT from .env)

### 3. Start Core (Workflow Execution Engine)

```bash
cd packages/core
bun run dev
```

Server runs on `http://localhost:7576`

### 4. Start UI

```bash
cd packages/ui
bun run dev
```

Open `http://localhost:7574` in browser

## Managing Secrets

### Via UI

1. Open `http://localhost:7574/secrets`
2. Add common secrets (Telegram, OpenRouter, HuggingFace, Brave Search)
3. Or add custom secrets with uppercase names (e.g., `MY_API_KEY`)

### Via API

```bash
# Create secret
curl -X POST http://127.0.0.1:7577/api/secrets \
  -H "Content-Type: application/json" \
  -d '{"key":"TELEGRAM_BOT_TOKEN","value":"123456:abcdef"}'

# List secrets (masked)
curl http://127.0.0.1:7577/api/secrets

# Delete secret
curl -X DELETE http://127.0.0.1:7577/api/secrets/TELEGRAM_BOT_TOKEN
```

## How It Works

1. **Secrets Server** (`packages/secrets`) stores secrets in `user_data/secrets.env`
2. **Core Engine** (`packages/core`) fetches secrets via internal API when executing workflows
3. **UI** (`packages/ui`) shows masked secrets (`sk-••••••••xyz`) on `/secrets` page
4. **Security**: Internal API requires `X-Internal-Key` header + localhost-only

## Configuration

### packages/secrets/.env

```bash
SECRETS_DIR=./user_data
PORT=7577
INTERNAL_API_KEY=<generated-key>
```

### packages/core/.env

```bash
SECRETS_SERVER_URL=http://127.0.0.1:7577
INTERNAL_API_KEY=<same-as-secrets-server>
```

**IMPORTANT**: Both `INTERNAL_API_KEY` values must match!

## Migration from Old Setup

Old secrets in `packages/core/.env`:

```bash
TELEGRAM_BOT_TOKEN=123456:abcdef
OPENROUTER_API_KEY=sk-or-v1-...
```

Move them to Secrets UI or via API:

```bash
curl -X POST http://127.0.0.1:7577/api/secrets \
  -H "Content-Type: application/json" \
  -d '{"key":"TELEGRAM_BOT_TOKEN","value":"123456:abcdef"}'

curl -X POST http://127.0.0.1:7577/api/secrets \
  -H "Content-Type: application/json" \
  -d '{"key":"OPENROUTER_API_KEY","value":"sk-or-v1-..."}'
```

Then remove from `packages/core/.env` (fallback still works for backward compatibility).

## Troubleshooting

### Error: "Cannot fetch secret: INTERNAL_API_KEY not configured"

- Check `packages/core/.env` has `INTERNAL_API_KEY`
- Check it matches `packages/secrets/.env`

### Error: "Unauthorized: Invalid internal API key"

- Keys don't match between core and secrets
- Regenerate: `openssl rand -base64 32`
- Update both `.env` files

### Secrets not showing in UI

- Check secrets server is running on port 7577
- Check CORS (should work on localhost)
- Open browser console for errors

## Security Notes

⚠️ **Production Setup**:

1. Use Docker network isolation (internal API not exposed)
2. Rotate `INTERNAL_API_KEY` periodically
3. Never commit `.env` files
4. Use HTTPS reverse proxy for UI/public APIs
5. Consider external vault (HashiCorp Vault, AWS Secrets Manager)
