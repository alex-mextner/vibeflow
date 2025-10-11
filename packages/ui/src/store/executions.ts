import { signal } from "@preact/signals-react";

export interface Execution {
  id: string;
  workflow_id?: string;
  workflow_name?: string;
  status: "running" | "completed" | "error" | "paused";
  start_time: number;
  end_time?: number;
  created_at: number;
}

export interface ExecutionWithDetails extends Execution {
  chunks?: any[];
  nodeStates?: any[];
}

// Signals
export const executions = signal<Execution[]>([]);
export const selectedExecution = signal<string | null>(null);
export const isLoading = signal(false);

// Actions
export const fetchExecutions = async (limit = 50, offset = 0, abortSignal?: AbortSignal) => {
  isLoading.value = true;
  try {
    const response = await fetch(
      `http://localhost:7576/api/executions?limit=${limit}&offset=${offset}`,
      { signal: abortSignal }
    );
    if (response.ok) {
      const data = await response.json();
      executions.value = data;
    }
  } catch (error: any) {
    if (error.name !== "AbortError") {
      console.error("Failed to fetch executions:", error);
    }
  } finally {
    isLoading.value = false;
  }
};

export const fetchExecutionDetails = async (
  id: string
): Promise<ExecutionWithDetails | null> => {
  try {
    const response = await fetch(`http://localhost:7576/api/executions/${id}`);
    if (response.ok) {
      return await response.json();
    }
  } catch (error) {
    console.error("Failed to fetch execution details:", error);
  }
  return null;
};

export const selectExecution = (id: string | null) => {
  selectedExecution.value = id;
};

export const stopExecution = async (id: string): Promise<boolean> => {
  try {
    const response = await fetch(`http://localhost:7576/api/executions/${id}/stop`, {
      method: "POST",
    });
    if (response.ok) {
      // Refresh executions list
      await fetchExecutions();
      return true;
    }
  } catch (error) {
    console.error("Failed to stop execution:", error);
  }
  return false;
};

export const deleteExecution = async (id: string): Promise<boolean> => {
  try {
    const response = await fetch(`http://localhost:7576/api/executions/${id}`, {
      method: "DELETE",
    });
    if (response.ok) {
      // Refresh executions list
      await fetchExecutions();
      return true;
    }
  } catch (error) {
    console.error("Failed to delete execution:", error);
  }
  return false;
};

export const formatDuration = (startTime: number, endTime?: number): string => {
  const end = endTime || Date.now();
  const duration = Math.floor((end - startTime) / 1000);

  if (duration < 60) {
    return `${duration}s`;
  }

  const minutes = Math.floor(duration / 60);
  const seconds = duration % 60;
  return `${minutes}m ${seconds}s`;
};

export const formatDate = (timestamp: number): string => {
  const date = new Date(timestamp);
  const now = new Date();
  const diff = now.getTime() - date.getTime();

  // Less than 1 minute
  if (diff < 60000) {
    return "Just now";
  }

  // Less than 1 hour
  if (diff < 3600000) {
    const minutes = Math.floor(diff / 60000);
    return `${minutes}m ago`;
  }

  // Less than 24 hours
  if (diff < 86400000) {
    const hours = Math.floor(diff / 3600000);
    return `${hours}h ago`;
  }

  // Same year
  if (date.getFullYear() === now.getFullYear()) {
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  // Different year
  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
};
