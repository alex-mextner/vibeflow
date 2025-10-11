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
import type { DatabaseService } from '../database/database-service.ts';
import type { ExecutionRecord, NodeStateRecord } from '../database/types.ts';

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
  private database?: DatabaseService;

  constructor(database?: DatabaseService) {
    this.database = database;
  }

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
  createActiveExecution(id: string, workflowId?: string, workflow?: IWorkflowBase): void {
    const startTime = Date.now();
    this.activeExecutions.set(id, {
      id,
      workflowId,
      nodeStates: new Map(),
      startTime,
    });

    // Save to database
    if (this.database) {
      try {
        const record: ExecutionRecord = {
          id,
          workflow_id: workflowId,
          status: 'running',
          start_time: startTime,
          workflow_data: workflow ? JSON.stringify(workflow) : undefined,
          created_at: startTime,
        };
        this.database.createExecution(record);
      } catch (error: any) {
        // Ignore foreign key errors for sub-workflows (workflow_id may not exist in DB)
        if (error.code !== 'SQLITE_CONSTRAINT_FOREIGNKEY') {
          throw error;
        }
        // Sub-workflow executions are tracked in-memory only
        console.log(`[ExecutionStore] Skipping DB save for execution ${id} (sub-workflow)`);
      }
    }
  }

  deleteActiveExecution(id: string): void {
    this.activeExecutions.delete(id);
    // Don't delete from DB - keep for history
  }

  /**
   * Complete execution (update status in DB)
   */
  completeExecution(id: string, status: 'completed' | 'error', endTime?: number): void {
    if (this.database) {
      this.database.updateExecutionStatus(id, status, endTime || Date.now());
    }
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
    }

    // Fallback to stored execution
    const execution = this.executions.get(executionId);
    if (execution) {
      execution.nodeStates.set(nodeState.nodeId, nodeState);
    }

    // Save to database
    if (this.database) {
      const record: NodeStateRecord = {
        execution_id: executionId,
        node_id: nodeState.nodeId,
        node_name: nodeState.nodeName,
        status: this.mapNodeStatusToDb(nodeState.status),
        input_data: nodeState.input ? JSON.stringify(nodeState.input) : undefined,
        output_data: nodeState.output ? JSON.stringify(nodeState.output) : undefined,
        start_time: nodeState.startTime,
        end_time: nodeState.endTime,
        error_message: nodeState.error?.message,
        error_stack: nodeState.error?.stack,
        created_at: Date.now(),
      };
      this.database.saveNodeState(record);
    }
  }

  private mapNodeStatusToDb(
    status: NodeExecutionStatus
  ): 'idle' | 'executing' | 'success' | 'error' | 'paused' {
    // Map NodeExecutionStatus to DB status
    if (status === 'executing') return 'executing';
    if (status === 'success') return 'success';
    if (status === 'error') return 'error';
    return 'idle';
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
