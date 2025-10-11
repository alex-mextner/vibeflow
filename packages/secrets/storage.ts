/**
 * Secrets storage service
 * Manages reading/writing secrets to .env file
 */

import { join } from "node:path";

const SECRETS_DIR = process.env.SECRETS_DIR || "./user_data";
const SECRETS_FILE = join(SECRETS_DIR, "secrets.env");

export interface Secret {
  key: string;
  value: string;
}

export interface MaskedSecret {
  key: string;
  maskedValue: string;
}

/**
 * Mask secret value: show first 2-4 chars + bullets + last 3 chars
 * Examples:
 * - "sk-1234567890abcdef" → "sk-••••••••def"
 * - "xoxb-1234567890" → "xo••••••890"
 */
export function maskValue(value: string): string {
  if (value.length <= 8) {
    return "••••••";
  }

  const prefixLen = value.includes("-") ? value.indexOf("-") + 1 : 2;
  const prefix = value.slice(0, Math.min(prefixLen + 2, 4));
  const suffix = value.slice(-3);
  const bulletCount = Math.max(6, Math.min(value.length - prefix.length - suffix.length, 10));

  return `${prefix}${"•".repeat(bulletCount)}${suffix}`;
}

/**
 * Parse .env file content into key-value pairs
 */
function parseEnvFile(content: string): Map<string, string> {
  const secrets = new Map<string, string>();

  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;

    const eqIndex = trimmed.indexOf("=");
    if (eqIndex === -1) continue;

    const key = trimmed.slice(0, eqIndex).trim();
    const value = trimmed.slice(eqIndex + 1).trim();

    if (key) {
      secrets.set(key, value);
    }
  }

  return secrets;
}

/**
 * Serialize secrets map to .env file format
 */
function serializeEnvFile(secrets: Map<string, string>): string {
  const lines: string[] = ["# Secrets - managed by Vibeflow Secrets Server", ""];

  for (const [key, value] of secrets.entries()) {
    lines.push(`${key}=${value}`);
  }

  return lines.join("\n") + "\n";
}

/**
 * Initialize secrets storage
 */
export async function initStorage(): Promise<void> {
  try {
    // Check if file exists
    const file = Bun.file(SECRETS_FILE);
    const exists = await file.exists();

    if (!exists) {
      // File doesn't exist, create directory and file
      await Bun.$`mkdir -p ${SECRETS_DIR}`;
      await Bun.write(SECRETS_FILE, "# Secrets - managed by Vibeflow Secrets Server\n\n");
      console.log(`Created secrets file: ${SECRETS_FILE}`);
    } else {
      console.log(`Using existing secrets file: ${SECRETS_FILE}`);
    }
  } catch (error) {
    console.error("Failed to initialize secrets storage:", error);
    throw error;
  }
}

/**
 * List all secrets (masked values)
 */
export async function listSecrets(): Promise<MaskedSecret[]> {
  try {
    const file = Bun.file(SECRETS_FILE);
    const content = await file.text();
    const secrets = parseEnvFile(content);

    return Array.from(secrets.entries()).map(([key, value]) => ({
      key,
      maskedValue: maskValue(value),
    }));
  } catch (error) {
    if ((error as any).code === "ENOENT") {
      return [];
    }
    throw error;
  }
}

/**
 * Get a specific secret (full value) - internal use only
 */
export async function getSecret(key: string): Promise<string | null> {
  try {
    const file = Bun.file(SECRETS_FILE);
    const content = await file.text();
    const secrets = parseEnvFile(content);

    return secrets.get(key) || null;
  } catch (error) {
    if ((error as any).code === "ENOENT") {
      return null;
    }
    throw error;
  }
}

/**
 * Set a secret
 */
export async function setSecret(key: string, value: string): Promise<void> {
  const file = Bun.file(SECRETS_FILE);
  let content = "";

  try {
    content = await file.text();
  } catch (error) {
    // File doesn't exist yet
  }

  const secrets = parseEnvFile(content);
  secrets.set(key, value);

  await Bun.write(SECRETS_FILE, serializeEnvFile(secrets));
}

/**
 * Delete a secret
 */
export async function deleteSecret(key: string): Promise<boolean> {
  const file = Bun.file(SECRETS_FILE);
  let content = "";

  try {
    content = await file.text();
  } catch (error) {
    return false;
  }

  const secrets = parseEnvFile(content);
  const existed = secrets.has(key);
  secrets.delete(key);

  await Bun.write(SECRETS_FILE, serializeEnvFile(secrets));

  return existed;
}
