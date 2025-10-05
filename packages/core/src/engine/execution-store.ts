/**
 * Execution Store - manages waiting/paused executions
 */

import type {
  IWorkflowBase,
  IRunExecutionData,
  INodeExecutionData,
  IWorkflowExecuteAdditionalData,
} from '../types/index.ts';

export interface StoredExecution {
  id: string;
  workflow: IWorkflowBase;
  runExecutionData: IRunExecutionData;
  additionalData: IWorkflowExecuteAdditionalData;
  currentNodeName: string;
  waitTill: Date;
  inputData: INodeExecutionData[];
}

export class ExecutionStore {
  private executions = new Map<string, StoredExecution>();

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
  }
}
