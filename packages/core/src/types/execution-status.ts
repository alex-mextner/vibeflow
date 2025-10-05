/**
 * WebSocket execution status message types
 */

export type ExecutionStatusMessage =
  | NodeExecutionStarted
  | NodeExecutionFinished
  | NodeExecutionError
  | WorkflowExecutionStarted
  | WorkflowExecutionFinished;

export interface NodeExecutionStarted {
  type: "node.execution.started";
  executionId: string;
  nodeId: string;
  nodeName: string;
  timestamp: number;
}

export interface NodeExecutionFinished {
  type: "node.execution.finished";
  executionId: string;
  nodeId: string;
  nodeName: string;
  timestamp: number;
  duration: number;
}

export interface NodeExecutionError {
  type: "node.execution.error";
  executionId: string;
  nodeId: string;
  nodeName: string;
  timestamp: number;
  error: {
    message: string;
    stack?: string;
  };
}

export interface WorkflowExecutionStarted {
  type: "workflow.execution.started";
  executionId: string;
  workflowId?: string;
  timestamp: number;
}

export interface WorkflowExecutionFinished {
  type: "workflow.execution.finished";
  executionId: string;
  workflowId?: string;
  timestamp: number;
  duration: number;
  status: "success" | "error" | "paused";
}

export type NodeExecutionStatus =
  | "idle"
  | "executing"
  | "success"
  | "error"
  | "paused";
