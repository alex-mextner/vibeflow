/**
 * Nodes API client - Node Store management
 */

import { CONFIG_API_URL } from "@/config/api";

const NODES_API_URL = `${CONFIG_API_URL}/api/nodes`;

export interface NpmPackageInfo {
  name: string;
  version: string;
  latestVersion: string;
  description?: string;
  author?: string;
  npmUrl: string;
  repositoryUrl?: string;
  weeklyDownloads?: number;
  githubStars?: number;
  lastCommitDate?: string;
  isInstalled: boolean;
}

export const nodesApi = {
  /**
   * Get list of installed n8n node packages
   */
  async getInstalled(signal?: AbortSignal): Promise<NpmPackageInfo[]> {
    const response = await fetch(`${NODES_API_URL}/installed`, { signal });
    if (!response.ok) {
      throw new Error("Failed to fetch installed nodes");
    }
    return response.json();
  },

  /**
   * Search for n8n node packages on npm
   */
  async search(query?: string, size = 20, signal?: AbortSignal): Promise<NpmPackageInfo[]> {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    params.set("size", size.toString());

    const response = await fetch(`${NODES_API_URL}/search?${params}`, { signal });
    if (!response.ok) {
      throw new Error("Failed to search nodes");
    }
    return response.json();
  },

  /**
   * Install an n8n node package
   */
  async install(packageName: string): Promise<void> {
    const response = await fetch(`${NODES_API_URL}/install`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ packageName }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || "Failed to install node");
    }
  },

  /**
   * Uninstall an n8n node package
   */
  async uninstall(packageName: string): Promise<void> {
    const response = await fetch(`${NODES_API_URL}/uninstall`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ packageName }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || "Failed to uninstall node");
    }
  },

  /**
   * Update an n8n node package to latest version
   */
  async update(packageName: string): Promise<void> {
    const response = await fetch(`${NODES_API_URL}/update`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ packageName }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || "Failed to update node");
    }
  },
};
