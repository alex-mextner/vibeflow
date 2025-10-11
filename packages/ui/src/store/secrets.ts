/**
 * Secrets store using TanStack Query
 */

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { secretsApi, type Secret } from "@/api/secrets";

const QUERY_KEY = ["secrets"];

export function useSecrets() {
  return useQuery({
    queryKey: QUERY_KEY,
    queryFn: ({ signal }) => secretsApi.list(signal),
  });
}

export function useCreateSecret() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ key, value }: { key: string; value: string }) =>
      secretsApi.create(key, value),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
  });
}

export function useDeleteSecret() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (key: string) => secretsApi.delete(key),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
  });
}

export type { Secret };
