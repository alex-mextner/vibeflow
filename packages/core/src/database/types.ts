/**
 * Database record types for SQLite persistence
 */

import type { IWorkflowBase } from '../types/index.ts';

export interface ExecutionRecord {
  id: string;
  workflow_id?: string;
  status: 'running' | 'completed' | 'error' | 'paused';
  start_time: number;
  end_time?: number;
  workflow_data?: string; // JSON
  created_at: number;
}

export interface StructuredChunk {
  type: 'begin' | 'item' | 'end' | 'error';
  content?: any;
  metadata: {
    executionId?: string;
    nodeId: string;
    nodeName: string;
    runIndex: number;
    itemIndex: number;
    timestamp: number;
  };
}

export interface ChunkRecord {
  id?: number;
  execution_id: string;
  chunk_type: 'begin' | 'item' | 'end' | 'error';
  content?: string; // JSON
  node_id: string;
  node_name: string;
  run_index: number;
  item_index: number;
  timestamp: number;
  created_at: number;
}

export interface NodeStateRecord {
  id?: number;
  execution_id: string;
  node_id: string;
  node_name: string;
  status: 'idle' | 'executing' | 'success' | 'error' | 'paused';
  input_data?: string; // JSON
  output_data?: string; // JSON
  start_time?: number;
  end_time?: number;
  error_message?: string;
  error_stack?: string;
  created_at: number;
}

export interface WorkflowRecord {
  id: string;
  name: string;
  active: number; // SQLite uses 0/1 for boolean
  created_at: number; // Unix timestamp in seconds
  updated_at: number; // Unix timestamp in seconds
}

export interface WorkflowMetadata {
  id: string;
  name: string;
  active: boolean;
  created_at: number; // Milliseconds
  updated_at: number; // Milliseconds
}
