import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { configApi, type N8nWorkflow } from "../api/config";
import { CONFIG_API_URL } from "../config/api";

export interface Flow {
  id: string;
  name: string;
  active: boolean;
  createdAt?: number;
  updatedAt?: number;
  belongsTo?: string; // Parent workflow ID if this is a subflow
}

// Convert N8nWorkflow to Flow
const workflowToFlow = (workflow: N8nWorkflow & { createdAt?: number; updatedAt?: number }): Flow => ({
  id: workflow.id,
  name: workflow.name,
  active: workflow.active,
  createdAt: workflow.createdAt,
  updatedAt: workflow.updatedAt,
  belongsTo: workflow.belongsTo,
});

// React Query hooks
export const useFlows = () => {
  return useQuery({
    queryKey: ["workflows"],
    queryFn: async ({ signal }) => {
      const workflows = await configApi.getWorkflows(undefined, signal);
      return workflows.map(workflowToFlow);
    },
    refetchOnMount: true, // Always fetch fresh data when FlowsPage mounts
  });
};

export const useFlow = (id: string) => {
  return useQuery({
    queryKey: ["workflow", id],
    queryFn: ({ signal }) => configApi.getWorkflow(id, signal),
    enabled: !!id,
  });
};

export const useUpdateFlow = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, workflow }: { id: string; workflow: N8nWorkflow }) =>
      configApi.updateWorkflow(id, workflow),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["workflows"] });
    },
  });
};

export const useValidateFlow = () => {
  return useMutation({
    mutationFn: ({ id, workflow }: { id: string; workflow?: N8nWorkflow }) =>
      configApi.validateWorkflow(id, workflow),
  });
};

export const useDeleteFlow = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => configApi.deleteWorkflow(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["workflows"] });
    },
  });
};

export const useGitStatus = (workflowId?: string) => {
  return useQuery({
    queryKey: workflowId ? ["git-status", workflowId] : ["git-status"],
    queryFn: async () => {
      if (workflowId) {
        // Get status for specific workflow
        const response = await fetch(`${CONFIG_API_URL}/status/${workflowId}`);
        if (!response.ok) {
          throw new Error("Failed to fetch git status");
        }
        return response.json();
      }
      // Get global status
      return configApi.getStatus();
    },
    // No polling - data comes from WebSocket
    staleTime: Infinity, // Never automatically refetch
    enabled: false, // Disabled - data only comes from WebSocket
    initialData: workflowId ? { workflowId, hasChanges: false } : { status: "", hasChanges: false },
  });
};

// Available nodes from Core
export const useAvailableNodes = () => {
  return useQuery({
    queryKey: ["available-nodes"],
    queryFn: () => configApi.getAvailableNodes(),
    staleTime: 5 * 60 * 1000, // Cache for 5 minutes
  });
};

// Add node to workflow
export const useAddNode = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      workflowId,
      nodeData,
    }: {
      workflowId: string;
      nodeData: {
        name: string;
        type: string;
        position: [number, number];
        parameters?: Record<string, any>;
        typeVersion?: number;
      };
    }) => configApi.addNode(workflowId, nodeData),
    onSuccess: (_, variables) => {
      // Invalidate workflow query to trigger refetch
      queryClient.invalidateQueries({ queryKey: ["workflow", variables.workflowId] });
    },
  });
};

// Helper functions for computed values (for backwards compatibility)
export const getActiveFlows = (flows: Flow[]) => flows.filter((f) => f.active);
export const getInactiveFlows = (flows: Flow[]) => flows.filter((f) => !f.active);
export const getFlowsCount = (flows: Flow[]) => flows.length;
export const getLastFlows = (flows: Flow[]) => flows.slice(-3);
export const getFlowById = (flows: Flow[], id: string) => flows.find((f) => f.id === id);
