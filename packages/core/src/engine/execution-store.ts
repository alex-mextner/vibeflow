/**
 * Execution Store - manages waiting/paused executions
 */

import type {
  IWorkflowBase,
  IRunExecutionData,
  INodeExecutionData,
  IWorkflowExecuteAdditionalData,
} from '../types/index.ts';
import type { NodeExecutionStatus } from '../types/execution-status.ts';

export interface NodeExecutionState {
  nodeId: string;
  nodeName: string;
  status: NodeExecutionStatus;
  input?: INodeExecutionData[];
  output?: INodeExecutionData[][];
  startTime?: number;
  endTime?: number;
  error?: { message: string; stack?: string };
}

export interface StoredExecution {
  id: string;
  workflow: IWorkflowBase;
  runExecutionData: IRunExecutionData;
  additionalData: IWorkflowExecuteAdditionalData;
  currentNodeName: string;
  waitTill: Date;
  inputData: INodeExecutionData[];
  // Track node execution states
  nodeStates: Map<string, NodeExecutionState>;
}

// In-memory active executions (not paused/waiting)
export interface ActiveExecution {
  id: string;
  workflowId?: string;
  nodeStates: Map<string, NodeExecutionState>;
  startTime: number;
}

export class ExecutionStore {
  private executions = new Map<string, StoredExecution>();
  private activeExecutions = new Map<string, ActiveExecution>();

  save(execution: StoredExecution): void {
    this.executions.set(execution.id, execution);
  }

  get(id: string): StoredExecution | undefined {
    return this.executions.get(id);
  }

  delete(id: string): void {
    this.executions.delete(id);
  }

  getWaitingExecutions(): StoredExecution[] {
    const now = new Date();
    return Array.from(this.executions.values()).filter(
      (exec) => exec.waitTill && exec.waitTill <= now
    );
  }

  getAllExecutions(): StoredExecution[] {
    return Array.from(this.executions.values());
  }

  clear(): void {
    this.executions.clear();
    this.activeExecutions.clear();
  }

  // Active execution management
  createActiveExecution(id: string, workflowId?: string): void {
    this.activeExecutions.set(id, {
      id,
      workflowId,
      nodeStates: new Map(),
      startTime: Date.now(),
    });
  }

  deleteActiveExecution(id: string): void {
    this.activeExecutions.delete(id);
  }

  getActiveExecution(id: string): ActiveExecution | undefined {
    return this.activeExecutions.get(id);
  }

  getAllActiveExecutions(): ActiveExecution[] {
    return Array.from(this.activeExecutions.values());
  }

  // Update node state for an execution (works for both stored and active)
  updateNodeState(executionId: string, nodeState: NodeExecutionState): void {
    // Try active execution first
    const activeExec = this.activeExecutions.get(executionId);
    if (activeExec) {
      activeExec.nodeStates.set(nodeState.nodeId, nodeState);
      return;
    }

    // Fallback to stored execution
    const execution = this.executions.get(executionId);
    if (execution) {
      execution.nodeStates.set(nodeState.nodeId, nodeState);
    }
  }

  // Get node state for an execution
  getNodeState(executionId: string, nodeId: string): NodeExecutionState | undefined {
    const activeExec = this.activeExecutions.get(executionId);
    if (activeExec) {
      return activeExec.nodeStates.get(nodeId);
    }

    const execution = this.executions.get(executionId);
    return execution?.nodeStates.get(nodeId);
  }

  // Get all node states for an execution
  getNodeStates(executionId: string): Map<string, NodeExecutionState> | undefined {
    const activeExec = this.activeExecutions.get(executionId);
    if (activeExec) {
      return activeExec.nodeStates;
    }

    const execution = this.executions.get(executionId);
    return execution?.nodeStates;
  }
}
