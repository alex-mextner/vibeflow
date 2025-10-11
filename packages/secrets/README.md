# Vibeflow Secrets Server

Secure secrets management service for Vibeflow workflow engine.

## Features

- 🔐 **Secure Storage** - Secrets stored in encrypted `.env` file
- 🎭 **Masked Values** - Frontend never sees full secrets (e.g., `sk-••••••••xyz`)
- 🔒 **Internal API** - Service-to-service API protected by shared key + localhost-only
- 🌐 **Public API** - CRUD operations for frontend with masked values

## Quick Start

```bash
# Install dependencies
bun install

# Configure
cp .env.example .env
# Edit .env with your INTERNAL_API_KEY

# Run server
bun run dev
```

Server starts at `http://127.0.0.1:7577`

## Architecture

### Security Model

1. **Localhost-only** - Server binds to `127.0.0.1` (no external access)
2. **Shared Secret** - Internal API requires `X-Internal-Key` header
3. **IP Whitelist** - Future: Docker network isolation
4. **No Leakage** - Public API never returns full secret values

### APIs

#### Public API (`/api/secrets`)

For frontend (packages/ui):

```bash
# List secrets (masked)
GET /api/secrets
# Returns: [{"key": "TELEGRAM_BOT_TOKEN", "maskedValue": "84••••••••vk"}]

# Create/update secret
POST /api/secrets
# Body: {"key": "TELEGRAM_BOT_TOKEN", "value": "123456:abcdef"}
# Returns: {"key": "TELEGRAM_BOT_TOKEN", "maskedValue": "12••••••••ef"}

# Delete secret
DELETE /api/secrets/TELEGRAM_BOT_TOKEN
```

#### Internal API (`/internal/secrets`)

For packages/core (workflow execution):

```bash
# Get full secret value
GET /internal/secrets/TELEGRAM_BOT_TOKEN
# Headers: X-Internal-Key: <shared-secret>
# Returns: {"key": "TELEGRAM_BOT_TOKEN", "value": "123456:abcdef"}

# Get all secrets (full values)
GET /internal/secrets
# Headers: X-Internal-Key: <shared-secret>
```

## Configuration

### Environment Variables

```bash
# Directory where secrets are stored
SECRETS_DIR=./user_data

# Server port
PORT=7577

# Internal API key for service-to-service communication
# Must match the key in packages/core/.env
INTERNAL_API_KEY=your-internal-key-here
```

### Storage Format

Secrets stored in `${SECRETS_DIR}/secrets.env`:

```bash
# Secrets - managed by Vibeflow Secrets Server

TELEGRAM_BOT_TOKEN=X:Y
OPENROUTER_API_KEY=sk-xxxxxxxxxyz
HUGGINGFACE_API_KEY=hf_xxxxxxxxxx
BRAVE_SEARCH_API_KEY=x_y
```

## How It Works

1. **Secrets Server** (`packages/secrets`) stores secrets in `user_data/secrets.env`
2. **Core Engine** (`packages/core`) fetches secrets via internal API when executing workflows
3. **UI** (`packages/ui`) shows masked secrets (`sk-••••••••xyz`) on `/secrets` page
4. **Security**: Internal API requires `X-Internal-Key` header + localhost-only binding

## Integration

### Frontend (packages/ui)

Navigate to `http://localhost:7574/secrets` to manage secrets via UI.

```tsx
import { useSecrets, useCreateSecret, useDeleteSecret } from "@/store/secrets";

function SecretsPage() {
  const { data: secrets } = useSecrets();
  const createSecret = useCreateSecret();

  const handleCreate = (key: string, value: string) => {
    createSecret.mutate({ key, value });
  };

  // secrets = [{ key: "TELEGRAM_BOT_TOKEN", maskedValue: "84••••••••vk" }]
}
```

### Backend (packages/core)

Configure in `packages/core/.env`:

```bash
SECRETS_SERVER_URL=http://127.0.0.1:7577
INTERNAL_API_KEY=<same-as-secrets-server>
```

**IMPORTANT**: Both `INTERNAL_API_KEY` values must match!

```ts
import { getSecret, getSecretOrEnv } from './secrets-client';

// Get secret from secrets server, fallback to process.env
const token = await getSecretOrEnv('TELEGRAM_BOT_TOKEN');

// Get secret only from secrets server
const apiKey = await getSecret('OPENROUTER_API_KEY');
```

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

## Migration from Old Setup

If you have secrets in `packages/core/.env`:

```bash
TELEGRAM_BOT_TOKEN=123456:abcdef
OPENROUTER_API_KEY=sk-or-v1-...
```

Move them to Secrets Server via API:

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

⚠️ **IMPORTANT**:

- Never commit `.env` file to git
- Never log secret values
- Rotate `INTERNAL_API_KEY` periodically
- Use HTTPS in production (reverse proxy)
- In Docker: use internal network + shared secret

⚠️ **Production Setup**:

1. Use Docker network isolation (internal API not exposed)
2. Rotate `INTERNAL_API_KEY` periodically
3. Never commit `.env` files
4. Use HTTPS reverse proxy for UI/public APIs
5. Consider external vault (HashiCorp Vault, AWS Secrets Manager)

## Future Enhancements

- [ ] Encryption at rest (AES-256)
- [ ] Secret rotation with versioning
- [ ] Audit log (who accessed what when)
- [ ] Integration with external vaults (HashiCorp Vault, AWS Secrets Manager)
- [ ] RBAC (Role-Based Access Control)
- [ ] Metadata (created_at, last_used, expires_at)

## License

Licensed under Elastic License 2.0. See [LICENSE](../../LICENSE) for details.
