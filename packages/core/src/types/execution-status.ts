/**
 * WebSocket execution status message types
 */

export type ExecutionStatusMessage =
  | NodeExecutionStarted
  | NodeExecutionFinished
  | NodeExecutionPinned
  | NodeExecutionError
  | WorkflowExecutionStarted
  | WorkflowExecutionFinished
  | ExecutionStateSnapshot;

export interface NodeExecutionStarted {
  type: "node.execution.started";
  executionId: string;
  nodeId: string;
  nodeName: string;
  timestamp: number;
  input?: any; // Input data for the node
}

export interface NodeExecutionFinished {
  type: "node.execution.finished";
  executionId: string;
  nodeId: string;
  nodeName: string;
  timestamp: number;
  duration: number;
  output?: any; // Output data from the node
}

export interface NodeExecutionPinned {
  type: "node.execution.pinned";
  executionId: string;
  nodeId: string;
  nodeName: string;
  timestamp: number;
  duration: number;
  output?: any; // Pinned data used instead of execution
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
  input?: any; // Input data that caused the error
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

export interface ExecutionStateSnapshot {
  type: "execution.state.snapshot";
  executionId: string;
  workflowId?: string;
  nodeStates: Array<{
    nodeId: string;
    nodeName: string;
    status: NodeExecutionStatus;
    input?: any;
    output?: any;
    startTime?: number;
    endTime?: number;
    error?: { message: string; stack?: string };
  }>;
  timestamp: number;
}
