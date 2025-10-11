/**
 * Nodes store using TanStack Query - Node Store management
 */

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { nodesApi, type NpmPackageInfo } from "@/api/nodes";

const INSTALLED_QUERY_KEY = ["nodes", "installed"];
const SEARCH_QUERY_KEY_BASE = ["nodes", "search"];

/**
 * Get list of installed n8n node packages
 */
export function useInstalledNodes() {
  return useQuery({
    queryKey: INSTALLED_QUERY_KEY,
    queryFn: ({ signal }) => nodesApi.getInstalled(signal),
  });
}

/**
 * Search for n8n node packages on npm
 */
export function useSearchNodes(query: string = "", size = 50) {
  return useQuery({
    queryKey: [...SEARCH_QUERY_KEY_BASE, query, size],
    queryFn: ({ signal }) => nodesApi.search(query, size, signal),
  });
}

/**
 * Install an n8n node package
 */
export function useInstallNode() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (packageName: string) => nodesApi.install(packageName),
    onSuccess: () => {
      // Invalidate both installed and search queries
      queryClient.invalidateQueries({ queryKey: INSTALLED_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: SEARCH_QUERY_KEY_BASE });
    },
  });
}

/**
 * Uninstall an n8n node package
 */
export function useUninstallNode() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (packageName: string) => nodesApi.uninstall(packageName),
    onSuccess: () => {
      // Invalidate both installed and search queries
      queryClient.invalidateQueries({ queryKey: INSTALLED_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: SEARCH_QUERY_KEY_BASE });
    },
  });
}

/**
 * Update an n8n node package to latest version
 */
export function useUpdateNode() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (packageName: string) => nodesApi.update(packageName),
    onSuccess: () => {
      // Invalidate both installed and search queries
      queryClient.invalidateQueries({ queryKey: INSTALLED_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: SEARCH_QUERY_KEY_BASE });
    },
  });
}

export type { NpmPackageInfo };
