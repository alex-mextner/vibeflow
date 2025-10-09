/**
 * DatabaseService - SQLite persistence for executions, chunks, and node states
 */

import { Database } from 'bun:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import type {
  ExecutionRecord,
  ChunkRecord,
  NodeStateRecord,
  StructuredChunk,
  WorkflowRecord,
  WorkflowMetadata,
} from './types.ts';

export class DatabaseService {
  private db: Database;
  private dbPath: string;

  constructor(dbPath: string = 'packages/core/data/vibeflow.db') {
    this.dbPath = dbPath;

    // Ensure directory exists
    const dir = dirname(dbPath);
    mkdirSync(dir, { recursive: true });

    this.db = new Database(dbPath, { create: true });
    this.init();
  }

  /**
   * Initialize database and run migrations
   */
  init(): void {
    // Enable foreign keys
    this.db.run('PRAGMA foreign_keys = ON');
    this.migrate();
  }

  /**
   * Create tables and indexes
   */
  migrate(): void {
    // Check if workflows table exists and has correct schema
    const tableInfo = this.db.query("SELECT name FROM sqlite_master WHERE type='table' AND name='workflows'").all();
    
    if (tableInfo.length === 0) {
      // Create workflows metadata table if it doesn't exist
      this.db.run(`
        CREATE TABLE workflows (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          active INTEGER NOT NULL DEFAULT 0,
          created_at INTEGER NOT NULL DEFAULT (unixepoch()),
          updated_at INTEGER NOT NULL DEFAULT (unixepoch())
        )
      `);

      this.db.run(
        'CREATE INDEX idx_workflows_updated_at ON workflows(updated_at DESC)'
      );
      this.db.run(
        'CREATE INDEX idx_workflows_created_at ON workflows(created_at DESC)'
      );
      this.db.run(
        'CREATE INDEX idx_workflows_active ON workflows(active)'
      );
      
      console.log('✅ Created workflows table');
    } else {
      // Check if table has all required columns
      const columns = this.db.query("PRAGMA table_info(workflows)").all() as Array<{ name: string }>;
      const columnNames = columns.map(c => c.name);
      
      if (!columnNames.includes('created_at') || !columnNames.includes('updated_at')) {
        console.log('⚠️  Workflows table exists but schema is incomplete. Recreating...');
        
        // Drop old table and recreate with correct schema
        this.db.run('DROP TABLE IF EXISTS workflows');
        
        this.db.run(`
          CREATE TABLE workflows (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            active INTEGER NOT NULL DEFAULT 0,
            created_at INTEGER NOT NULL DEFAULT (unixepoch()),
            updated_at INTEGER NOT NULL DEFAULT (unixepoch())
          )
        `);

        this.db.run(
          'CREATE INDEX idx_workflows_updated_at ON workflows(updated_at DESC)'
        );
        this.db.run(
          'CREATE INDEX idx_workflows_created_at ON workflows(created_at DESC)'
        );
        this.db.run(
          'CREATE INDEX idx_workflows_active ON workflows(active)'
        );
        
        console.log('✅ Recreated workflows table with correct schema');
      }
    }

    // Executions table
    this.db.run(`
      CREATE TABLE IF NOT EXISTS executions (
        id TEXT PRIMARY KEY,
        workflow_id TEXT,
        status TEXT NOT NULL,
        start_time INTEGER NOT NULL,
        end_time INTEGER,
        workflow_data TEXT,
        created_at INTEGER NOT NULL DEFAULT (unixepoch())
      )
    `);

    this.db.run(
      'CREATE INDEX IF NOT EXISTS idx_executions_workflow_id ON executions(workflow_id)'
    );
    this.db.run(
      'CREATE INDEX IF NOT EXISTS idx_executions_status ON executions(status)'
    );
    this.db.run(
      'CREATE INDEX IF NOT EXISTS idx_executions_start_time ON executions(start_time DESC)'
    );

    // Chunks table
    this.db.run(`
      CREATE TABLE IF NOT EXISTS execution_chunks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        execution_id TEXT NOT NULL,
        chunk_type TEXT NOT NULL,
        content TEXT,
        node_id TEXT NOT NULL,
        node_name TEXT NOT NULL,
        run_index INTEGER NOT NULL,
        item_index INTEGER NOT NULL,
        timestamp INTEGER NOT NULL,
        created_at INTEGER NOT NULL DEFAULT (unixepoch()),
        FOREIGN KEY (execution_id) REFERENCES executions(id) ON DELETE CASCADE
      )
    `);

    this.db.run(
      'CREATE INDEX IF NOT EXISTS idx_chunks_execution_id ON execution_chunks(execution_id)'
    );
    this.db.run(
      'CREATE INDEX IF NOT EXISTS idx_chunks_timestamp ON execution_chunks(timestamp)'
    );

    // Node states table
    this.db.run(`
      CREATE TABLE IF NOT EXISTS node_states (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        execution_id TEXT NOT NULL,
        node_id TEXT NOT NULL,
        node_name TEXT NOT NULL,
        status TEXT NOT NULL,
        input_data TEXT,
        output_data TEXT,
        start_time INTEGER,
        end_time INTEGER,
        error_message TEXT,
        error_stack TEXT,
        created_at INTEGER NOT NULL DEFAULT (unixepoch()),
        FOREIGN KEY (execution_id) REFERENCES executions(id) ON DELETE CASCADE
      )
    `);

    this.db.run(
      'CREATE INDEX IF NOT EXISTS idx_node_states_execution_id ON node_states(execution_id)'
    );
    this.db.run(
      'CREATE INDEX IF NOT EXISTS idx_node_states_node_id ON node_states(execution_id, node_id)'
    );
  }

  // ============= EXECUTIONS =============

  /**
   * Create new execution record
   */
  createExecution(execution: ExecutionRecord): void {
    const stmt = this.db.prepare(`
      INSERT INTO executions (id, workflow_id, status, start_time, end_time, workflow_data, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      execution.id,
      execution.workflow_id || null,
      execution.status,
      execution.start_time,
      execution.end_time || null,
      execution.workflow_data || null,
      execution.created_at
    );
  }

  /**
   * Update execution status and end time
   */
  updateExecutionStatus(
    id: string,
    status: string,
    endTime?: number
  ): void {
    const stmt = this.db.prepare(`
      UPDATE executions
      SET status = ?, end_time = ?
      WHERE id = ?
    `);

    stmt.run(status, endTime || null, id);
  }

  /**
   * Get execution by ID
   */
  getExecution(id: string): ExecutionRecord | null {
    const stmt = this.db.prepare('SELECT * FROM executions WHERE id = ?');
    return stmt.get(id) as ExecutionRecord | null;
  }

  /**
   * Get all active (running/paused) executions
   */
  getActiveExecutions(): ExecutionRecord[] {
    const stmt = this.db.prepare(
      "SELECT * FROM executions WHERE status IN ('running', 'paused') ORDER BY start_time DESC"
    );
    return stmt.all() as ExecutionRecord[];
  }

  /**
   * Get all executions with pagination
   */
  getAllExecutions(limit: number = 50, offset: number = 0): ExecutionRecord[] {
    const stmt = this.db.prepare(
      'SELECT * FROM executions ORDER BY start_time DESC LIMIT ? OFFSET ?'
    );
    return stmt.all(limit, offset) as ExecutionRecord[];
  }

  /**
   * Delete execution and all related data (cascades to chunks and node states)
   */
  deleteExecution(id: string): void {
    const stmt = this.db.prepare('DELETE FROM executions WHERE id = ?');
    stmt.run(id);
  }

  /**
   * Cleanup old executions
   */
  cleanupOldExecutions(daysToKeep: number): void {
    const cutoffTime = Date.now() - daysToKeep * 24 * 60 * 60 * 1000;
    const stmt = this.db.prepare(
      "DELETE FROM executions WHERE status IN ('completed', 'error') AND start_time < ?"
    );
    stmt.run(cutoffTime);
  }

  // ============= CHUNKS =============

  /**
   * Save chunk to database
   */
  saveChunk(chunk: StructuredChunk): void {
    if (!chunk.metadata.executionId) {
      return; // Skip chunks without executionId
    }

    const stmt = this.db.prepare(`
      INSERT INTO execution_chunks
      (execution_id, chunk_type, content, node_id, node_name, run_index, item_index, timestamp, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const now = Date.now();
    stmt.run(
      chunk.metadata.executionId,
      chunk.type,
      chunk.content ? JSON.stringify(chunk.content) : null,
      chunk.metadata.nodeId,
      chunk.metadata.nodeName,
      chunk.metadata.runIndex,
      chunk.metadata.itemIndex,
      chunk.metadata.timestamp,
      now
    );
  }

  /**
   * Get all chunks for execution (ordered by timestamp)
   */
  getChunks(executionId: string): StructuredChunk[] {
    const stmt = this.db.prepare(
      'SELECT * FROM execution_chunks WHERE execution_id = ? ORDER BY timestamp ASC'
    );
    const records = stmt.all(executionId) as ChunkRecord[];

    return records.map((record) => ({
      type: record.chunk_type,
      content: record.content ? JSON.parse(record.content) : undefined,
      metadata: {
        executionId: record.execution_id,
        nodeId: record.node_id,
        nodeName: record.node_name,
        runIndex: record.run_index,
        itemIndex: record.item_index,
        timestamp: record.timestamp,
      },
    }));
  }

  /**
   * Delete all chunks for execution
   */
  deleteChunks(executionId: string): void {
    const stmt = this.db.prepare(
      'DELETE FROM execution_chunks WHERE execution_id = ?'
    );
    stmt.run(executionId);
  }

  // ============= NODE STATES =============

  /**
   * Save node state
   */
  saveNodeState(state: NodeStateRecord): void {
    const stmt = this.db.prepare(`
      INSERT INTO node_states
      (execution_id, node_id, node_name, status, input_data, output_data,
       start_time, end_time, error_message, error_stack, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const now = Date.now();
    stmt.run(
      state.execution_id,
      state.node_id,
      state.node_name,
      state.status,
      state.input_data || null,
      state.output_data || null,
      state.start_time || null,
      state.end_time || null,
      state.error_message || null,
      state.error_stack || null,
      now
    );
  }

  /**
   * Get all node states for execution
   */
  getNodeStates(executionId: string): NodeStateRecord[] {
    const stmt = this.db.prepare(
      'SELECT * FROM node_states WHERE execution_id = ? ORDER BY created_at ASC'
    );
    return stmt.all(executionId) as NodeStateRecord[];
  }

  /**
   * Update existing node state
   */
  updateNodeState(
    executionId: string,
    nodeId: string,
    updates: Partial<NodeStateRecord>
  ): void {
    // Build dynamic update query
    const fields: string[] = [];
    const values: (string | number | null)[] = [];

    if (updates.status !== undefined) {
      fields.push('status = ?');
      values.push(updates.status);
    }
    if (updates.output_data !== undefined) {
      fields.push('output_data = ?');
      values.push(updates.output_data);
    }
    if (updates.end_time !== undefined) {
      fields.push('end_time = ?');
      values.push(updates.end_time);
    }
    if (updates.error_message !== undefined) {
      fields.push('error_message = ?');
      values.push(updates.error_message);
    }
    if (updates.error_stack !== undefined) {
      fields.push('error_stack = ?');
      values.push(updates.error_stack);
    }

    if (fields.length === 0) return;

    values.push(executionId, nodeId);

    const stmt = this.db.prepare(`
      UPDATE node_states
      SET ${fields.join(', ')}
      WHERE execution_id = ? AND node_id = ?
    `);

    stmt.run(...values);
  }

  // ============= WORKFLOWS =============

  /**
   * Upsert workflow metadata (create or update)
   */
  upsertWorkflow(id: string, name: string, active: boolean): void {
    const stmt = this.db.prepare(`
      INSERT INTO workflows (id, name, active, created_at, updated_at)
      VALUES (?, ?, ?, unixepoch(), unixepoch())
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        active = excluded.active,
        updated_at = unixepoch()
    `);

    stmt.run(id, name, active ? 1 : 0);
  }

  /**
   * Get workflow metadata by ID
   */
  getWorkflow(id: string): WorkflowMetadata | null {
    const stmt = this.db.prepare('SELECT * FROM workflows WHERE id = ?');
    const result = stmt.get(id) as WorkflowRecord | undefined;
    
    if (!result) return null;
    
    return {
      id: result.id,
      name: result.name,
      active: result.active === 1,
      created_at: result.created_at * 1000, // Convert to milliseconds
      updated_at: result.updated_at * 1000, // Convert to milliseconds
    };
  }

  /**
   * Get all workflows with metadata
   */
  getAllWorkflows(): WorkflowMetadata[] {
    const stmt = this.db.prepare('SELECT * FROM workflows ORDER BY updated_at DESC');
    const results = stmt.all() as WorkflowRecord[];
    
    return results.map(result => ({
      id: result.id,
      name: result.name,
      active: result.active === 1,
      created_at: result.created_at * 1000, // Convert to milliseconds
      updated_at: result.updated_at * 1000, // Convert to milliseconds
    }));
  }

  /**
   * Update workflow updated_at timestamp
   */
  touchWorkflow(id: string): void {
    const stmt = this.db.prepare(`
      UPDATE workflows
      SET updated_at = unixepoch()
      WHERE id = ?
    `);
    stmt.run(id);
  }

  /**
   * Delete workflow metadata
   */
  deleteWorkflow(id: string): void {
    const stmt = this.db.prepare('DELETE FROM workflows WHERE id = ?');
    stmt.run(id);
  }

  /**
   * Close database connection
   */
  close(): void {
    this.db.close();
  }
}
