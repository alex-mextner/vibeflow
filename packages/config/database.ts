/**
 * Simple database service for config metadata
 * Stores workflow metadata (created_at, updated_at)
 */

import { Database } from 'bun:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export interface WorkflowMetadata {
  id: string;
  name: string;
  active: boolean;
  created_at: number; // milliseconds
  updated_at: number; // milliseconds
}

interface WorkflowRecord {
  id: string;
  name: string;
  active: number; // 0 or 1
  created_at: number; // seconds
  updated_at: number; // seconds
}

export class ConfigDatabase {
  private db: Database;

  constructor(dbPath: string = './config-metadata.db') {
    // Ensure directory exists
    const dir = dirname(dbPath);
    mkdirSync(dir, { recursive: true });

    this.db = new Database(dbPath, { create: true });
    this.init();
  }

  private init(): void {
    // Create workflows metadata table
    this.db.run(`
      CREATE TABLE IF NOT EXISTS workflows (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL DEFAULT (unixepoch()),
        updated_at INTEGER NOT NULL DEFAULT (unixepoch())
      )
    `);

    this.db.run('CREATE INDEX IF NOT EXISTS idx_workflows_updated_at ON workflows(updated_at DESC)');
    this.db.run('CREATE INDEX IF NOT EXISTS idx_workflows_created_at ON workflows(created_at DESC)');
    this.db.run('CREATE INDEX IF NOT EXISTS idx_workflows_active ON workflows(active)');
  }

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
