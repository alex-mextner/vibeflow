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

export type HistorySource = 'local' | 'remote' | 'commit' | 'external' | 'ai';

export interface HistoryVersion {
  id: number;
  workflow_id: string;
  hash: string;
  created_at: number; // seconds
  source: HistorySource;
  commit_message?: string;
}

export interface HistoryVersionWithContent extends HistoryVersion {
  content_json: string; // Stringified workflow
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
        current_history_id INTEGER,
        created_at INTEGER NOT NULL DEFAULT (unixepoch()),
        updated_at INTEGER NOT NULL DEFAULT (unixepoch())
      )
    `);

    this.db.run('CREATE INDEX IF NOT EXISTS idx_workflows_updated_at ON workflows(updated_at DESC)');
    this.db.run('CREATE INDEX IF NOT EXISTS idx_workflows_created_at ON workflows(created_at DESC)');
    this.db.run('CREATE INDEX IF NOT EXISTS idx_workflows_active ON workflows(active)');

    // Migration: Add current_history_id column if it doesn't exist
    try {
      this.db.run('ALTER TABLE workflows ADD COLUMN current_history_id INTEGER');
      console.log('[ConfigDatabase] Added current_history_id column to workflows table');
    } catch (e) {
      // Column already exists, ignore error
    }

    // Create workflow history table
    this.db.run(`
      CREATE TABLE IF NOT EXISTS workflow_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        workflow_id TEXT NOT NULL,
        hash TEXT NOT NULL,
        content_json TEXT NOT NULL,
        created_at INTEGER NOT NULL DEFAULT (unixepoch()),
        source TEXT NOT NULL,
        commit_message TEXT,
        FOREIGN KEY (workflow_id) REFERENCES workflows(id) ON DELETE CASCADE
      )
    `);

    this.db.run('CREATE INDEX IF NOT EXISTS idx_history_workflow ON workflow_history(workflow_id, created_at DESC)');
    this.db.run('CREATE INDEX IF NOT EXISTS idx_history_hash ON workflow_history(workflow_id, hash)');
    this.db.run('CREATE INDEX IF NOT EXISTS idx_history_commits ON workflow_history(workflow_id) WHERE source = "commit"');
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
   * Check if workflow content already exists in history (by hash)
   * Returns true if duplicate exists
   */
  checkDuplicateHash(workflowId: string, hash: string): boolean {
    const stmt = this.db.prepare(`
      SELECT id FROM workflow_history
      WHERE workflow_id = ? AND hash = ?
      LIMIT 1
    `);
    const result = stmt.get(workflowId, hash);
    return result !== null && result !== undefined;
  }

  /**
   * Calculate SHA-256 hash for workflow content
   */
  calculateHash(workflowContent: unknown): string {
    const contentStr = JSON.stringify(workflowContent);
    return new Bun.CryptoHasher("sha256").update(contentStr).digest("hex");
  }

  /**
   * Add version to workflow history (with deduplication by hash)
   * Returns version ID or null if duplicate
   */
  addHistoryVersion(workflowId: string, workflowContent: unknown, source: HistorySource, commitMessage?: string): number | null {
    // Calculate hash
    const contentStr = JSON.stringify(workflowContent);
    const hash = this.calculateHash(workflowContent);

    console.log(`[DB] Checking duplicate: workflowId=${workflowId}, hash=${hash.slice(0, 12)}, source=${source}, description="${commitMessage}"`);

    // Check for duplicate by hash
    const isDuplicate = this.checkDuplicateHash(workflowId, hash);
    console.log(`[DB] checkDuplicateHash returned: ${isDuplicate}`);

    if (isDuplicate) {
      console.log(`[DB] Skipping duplicate - same content already in history`);
      return null; // Duplicate
    }

    // Insert new version
    try {
      const stmt = this.db.prepare(`
        INSERT INTO workflow_history (workflow_id, hash, content_json, source, commit_message)
        VALUES (?, ?, ?, ?, ?)
      `);

      const result = stmt.run(workflowId, hash, contentStr, source, commitMessage || null);
      console.log(`[DB] Inserted version ${result.lastInsertRowid}`);
      return result.lastInsertRowid as number;
    } catch (error) {
      console.error(`[ConfigDatabase] Failed to insert history version:`, error);
      return null;
    }
  }

  /**
   * Get history versions (metadata only, no content)
   */
  getHistoryVersions(workflowId: string, limit = 50, offset = 0): HistoryVersion[] {
    const stmt = this.db.prepare(`
      SELECT id, workflow_id, hash, created_at, source, commit_message
      FROM workflow_history
      WHERE workflow_id = ?
      ORDER BY created_at DESC
      LIMIT ? OFFSET ?
    `);

    const results = stmt.all(workflowId, limit, offset) as HistoryVersion[];
    return results;
  }

  /**
   * Get single history version with full content
   */
  getHistoryVersion(versionId: number): HistoryVersionWithContent | null {
    const stmt = this.db.prepare(`
      SELECT id, workflow_id, hash, content_json, created_at, source, commit_message
      FROM workflow_history
      WHERE id = ?
    `);

    const result = stmt.get(versionId) as HistoryVersionWithContent | undefined;
    return result || null;
  }

  /**
   * Get latest history version for workflow
   */
  getLatestHistoryVersion(workflowId: string): HistoryVersionWithContent | null {
    const stmt = this.db.prepare(`
      SELECT id, workflow_id, hash, content_json, created_at, source, commit_message
      FROM workflow_history
      WHERE workflow_id = ?
      ORDER BY created_at DESC
      LIMIT 1
    `);

    const result = stmt.get(workflowId) as HistoryVersionWithContent | undefined;
    return result || null;
  }

  /**
   * Get only commit versions (save points)
   */
  getHistoryCommits(workflowId: string): HistoryVersion[] {
    const stmt = this.db.prepare(`
      SELECT id, workflow_id, hash, created_at, source, commit_message
      FROM workflow_history
      WHERE workflow_id = ? AND source = 'commit'
      ORDER BY created_at DESC
    `);

    const results = stmt.all(workflowId) as HistoryVersion[];
    return results;
  }

  /**
   * Count history versions for workflow
   */
  countHistoryVersions(workflowId: string): number {
    const stmt = this.db.prepare(`
      SELECT COUNT(*) as count
      FROM workflow_history
      WHERE workflow_id = ?
    `);

    const result = stmt.get(workflowId) as { count: number };
    return result.count;
  }

  /**
   * Delete old history versions (keep only last N)
   */
  cleanupHistory(workflowId: string, keepCount = 1000): number {
    const stmt = this.db.prepare(`
      DELETE FROM workflow_history
      WHERE workflow_id = ?
      AND id NOT IN (
        SELECT id FROM workflow_history
        WHERE workflow_id = ?
        ORDER BY created_at DESC
        LIMIT ?
      )
    `);

    const result = stmt.run(workflowId, workflowId, keepCount);
    return result.changes;
  }

  /**
   * Delete all history for workflow
   */
  deleteHistory(workflowId: string): number {
    const stmt = this.db.prepare('DELETE FROM workflow_history WHERE workflow_id = ?');
    const result = stmt.run(workflowId);
    return result.changes;
  }

  /**
   * Set current history position for workflow (for undo/redo navigation)
   */
  setCurrentHistoryPosition(workflowId: string, historyId: number | null): void {
    const stmt = this.db.prepare(`
      UPDATE workflows
      SET current_history_id = ?
      WHERE id = ?
    `);
    stmt.run(historyId, workflowId);
  }

  /**
   * Get current history position for workflow
   */
  getCurrentHistoryPosition(workflowId: string): number | null {
    const stmt = this.db.prepare(`
      SELECT current_history_id FROM workflows WHERE id = ?
    `);
    const result = stmt.get(workflowId) as { current_history_id: number | null } | undefined;
    return result?.current_history_id ?? null;
  }

  /**
   * Close database connection
   */
  close(): void {
    this.db.close();
  }
}
