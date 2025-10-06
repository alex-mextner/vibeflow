/**
 * Secrets Server
 *
 * Provides two APIs:
 * 1. Public API (/api/secrets) - for frontend, returns masked secrets
 * 2. Internal API (/internal/secrets) - for packages/core, returns full secrets
 *
 * Security:
 * - Server listens only on 127.0.0.1 (localhost)
 * - Internal API requires X-Internal-Key header
 */

import { initStorage, listSecrets, getSecret, setSecret, deleteSecret } from "./storage";

const PORT = parseInt(process.env.PORT || "7577");
const INTERNAL_API_KEY = process.env.INTERNAL_API_KEY;

if (!INTERNAL_API_KEY) {
  console.error("INTERNAL_API_KEY is not set in .env");
  process.exit(1);
}

// Initialize storage
await initStorage();

function jsonResponse(data: any, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function errorResponse(message: string, status = 400) {
  return jsonResponse({ error: message }, status);
}

/**
 * Verify internal API key
 */
function verifyInternalKey(req: Request): boolean {
  const key = req.headers.get("X-Internal-Key");
  return key === INTERNAL_API_KEY;
}

/**
 * Verify request is from localhost
 */
function isLocalhost(req: Request): boolean {
  const url = new URL(req.url);
  return url.hostname === "localhost" || url.hostname === "127.0.0.1";
}

const server = Bun.serve({
  hostname: "127.0.0.1", // Only listen on localhost
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);
    const method = req.method;

    // CORS headers for frontend
    const headers = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, X-Internal-Key",
    };

    if (method === "OPTIONS") {
      return new Response(null, { status: 204, headers });
    }

    // ===== PUBLIC API (/api/secrets) =====

    // GET /api/secrets - list all secrets (masked)
    if (url.pathname === "/api/secrets" && method === "GET") {
      const secrets = await listSecrets();
      return new Response(JSON.stringify(secrets), {
        headers: { ...headers, "Content-Type": "application/json" },
      });
    }

    // POST /api/secrets - create/update secret
    if (url.pathname === "/api/secrets" && method === "POST") {
      try {
        const body = await req.json() as { key?: string; value?: string };

        if (!body.key || !body.value) {
          return errorResponse("Missing key or value");
        }

        if (!/^[A-Z_][A-Z0-9_]*$/.test(body.key)) {
          return errorResponse("Invalid key format. Use uppercase letters, numbers, and underscores only.");
        }

        await setSecret(body.key, body.value);
        const secrets = await listSecrets();
        const created = secrets.find(s => s.key === body.key);

        return new Response(JSON.stringify(created), {
          status: 201,
          headers: { ...headers, "Content-Type": "application/json" },
        });
      } catch (error) {
        return errorResponse("Invalid request body");
      }
    }

    // DELETE /api/secrets/:key - delete secret
    const publicDeleteMatch = url.pathname.match(/^\/api\/secrets\/([^/]+)$/);
    if (publicDeleteMatch && method === "DELETE") {
      const key = decodeURIComponent(publicDeleteMatch[1]);
      const deleted = await deleteSecret(key);

      if (!deleted) {
        return errorResponse("Secret not found", 404);
      }

      return new Response(null, { status: 204, headers });
    }

    // ===== INTERNAL API (/internal/secrets) =====

    // Verify internal API access
    if (url.pathname.startsWith("/internal/")) {
      if (!isLocalhost(req)) {
        return errorResponse("Forbidden: Internal API only accessible from localhost", 403);
      }

      if (!verifyInternalKey(req)) {
        return errorResponse("Unauthorized: Invalid internal API key", 401);
      }
    }

    // GET /internal/secrets/:key - get full secret value
    const internalGetMatch = url.pathname.match(/^\/internal\/secrets\/([^/]+)$/);
    if (internalGetMatch && method === "GET") {
      const key = decodeURIComponent(internalGetMatch[1]);
      const value = await getSecret(key);

      if (value === null) {
        return errorResponse("Secret not found", 404);
      }

      return new Response(JSON.stringify({ key, value }), {
        headers: { ...headers, "Content-Type": "application/json" },
      });
    }

    // GET /internal/secrets - get all secrets with full values
    if (url.pathname === "/internal/secrets" && method === "GET") {
      const secrets = await listSecrets();
      const fullSecrets = await Promise.all(
        secrets.map(async ({ key }) => ({
          key,
          value: await getSecret(key),
        }))
      );

      return new Response(JSON.stringify(fullSecrets), {
        headers: { ...headers, "Content-Type": "application/json" },
      });
    }

    return errorResponse("Not found", 404);
  },
});

console.log(`🔐 Secrets server listening on http://127.0.0.1:${PORT}`);
console.log(`   Public API:   /api/secrets`);
console.log(`   Internal API: /internal/secrets (requires X-Internal-Key)`);
