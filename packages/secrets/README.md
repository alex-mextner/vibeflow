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

## Integration

### Frontend (packages/ui)

```tsx
import { useSecrets, useCreateSecret, useDeleteSecret } from "@/store/secrets";

function SecretsPage() {
  const { data: secrets } = useSecrets();
  const createSecret = useCreateSecret();

  // secrets = [{ key: "TELEGRAM_BOT_TOKEN", maskedValue: "84••••••••vk" }]
}
```

### Backend (packages/core)

```ts
import { getSecret, getSecretOrEnv } from './secrets-client';

// Get secret from secrets server, fallback to process.env
const token = await getSecretOrEnv('TELEGRAM_BOT_TOKEN');

// Get secret only from secrets server
const apiKey = await getSecret('OPENROUTER_API_KEY');
```

## Security Notes

⚠️ **IMPORTANT**:

- Never commit `.env` file to git
- Never log secret values
- Rotate `INTERNAL_API_KEY` periodically
- Use HTTPS in production (reverse proxy)
- In Docker: use internal network + shared secret

## Future Enhancements

- [ ] Encryption at rest (AES-256)
- [ ] Secret rotation with versioning
- [ ] Audit log (who accessed what when)
- [ ] Integration with external vaults (HashiCorp Vault, AWS Secrets Manager)
- [ ] RBAC (Role-Based Access Control)
- [ ] Metadata (created_at, last_used, expires_at)

## License

Licensed under Elastic License 2.0. See [LICENSE](../../LICENSE) for details.
