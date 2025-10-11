/**
 * Secrets API client
 */

const SECRETS_API_URL = "http://localhost:7577/api/secrets";

export interface Secret {
  key: string;
  maskedValue: string;
}

export const secretsApi = {
  async list(signal?: AbortSignal): Promise<Secret[]> {
    const response = await fetch(SECRETS_API_URL, { signal });
    if (!response.ok) {
      throw new Error("Failed to fetch secrets");
    }
    return response.json();
  },

  async create(key: string, value: string, signal?: AbortSignal): Promise<Secret> {
    const response = await fetch(SECRETS_API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ key, value }),
      signal,
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || "Failed to create secret");
    }

    return response.json();
  },

  async delete(key: string, signal?: AbortSignal): Promise<void> {
    const response = await fetch(`${SECRETS_API_URL}/${encodeURIComponent(key)}`, {
      method: "DELETE",
      signal,
    });

    if (!response.ok) {
      throw new Error("Failed to delete secret");
    }
  },
};
