/**
 * Secrets Client for packages/core
 * Fetches secrets from secrets server using internal API
 */

const SECRETS_SERVER_URL = process.env.SECRETS_SERVER_URL || "http://127.0.0.1:7577";
const INTERNAL_API_KEY = process.env.INTERNAL_API_KEY;

if (!INTERNAL_API_KEY) {
  console.warn("INTERNAL_API_KEY not set - secrets integration disabled");
}

/**
 * Get a secret value from secrets server
 */
export async function getSecret(key: string): Promise<string | null> {
  if (!INTERNAL_API_KEY) {
    console.warn(`Cannot fetch secret ${key}: INTERNAL_API_KEY not configured`);
    return null;
  }

  try {
    const response = await fetch(
      `${SECRETS_SERVER_URL}/internal/secrets/${encodeURIComponent(key)}`,
      {
        headers: {
          "X-Internal-Key": INTERNAL_API_KEY,
        },
      }
    );

    if (response.status === 404) {
      return null;
    }

    if (!response.ok) {
      console.error(`Failed to fetch secret ${key}: ${response.statusText}`);
      return null;
    }

    const data = await response.json();
    return data.value;
  } catch (error) {
    console.error(`Error fetching secret ${key}:`, error);
    return null;
  }
}

/**
 * Get all secrets from secrets server
 */
export async function getAllSecrets(): Promise<Record<string, string>> {
  if (!INTERNAL_API_KEY) {
    console.warn("Cannot fetch secrets: INTERNAL_API_KEY not configured");
    return {};
  }

  try {
    const response = await fetch(`${SECRETS_SERVER_URL}/internal/secrets`, {
      headers: {
        "X-Internal-Key": INTERNAL_API_KEY,
      },
    });

    if (!response.ok) {
      console.error(`Failed to fetch secrets: ${response.statusText}`);
      return {};
    }

    const data = await response.json();
    const secrets: Record<string, string> = {};

    for (const { key, value } of data) {
      if (value) {
        secrets[key] = value;
      }
    }

    return secrets;
  } catch (error) {
    console.error("Error fetching secrets:", error);
    return {};
  }
}

/**
 * Get secret with fallback to environment variable
 */
export async function getSecretOrEnv(key: string): Promise<string | undefined> {
  const secretValue = await getSecret(key);
  if (secretValue) {
    return secretValue;
  }

  // Fallback to process.env
  return process.env[key];
}
