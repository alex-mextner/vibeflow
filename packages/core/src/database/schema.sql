-- SQLite schema for VibeFlow persistence
-- This file is for documentation purposes only
-- The actual schema is created by DatabaseService.migrate()

-- Workflows metadata
CREATE TABLE IF NOT EXISTS workflows (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 0, -- 0 = false, 1 = true
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE INDEX IF NOT EXISTS idx_workflows_updated_at ON workflows(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_workflows_created_at ON workflows(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_workflows_active ON workflows(active);

-- Main execution records
CREATE TABLE IF NOT EXISTS executions (
  id TEXT PRIMARY KEY,
  workflow_id TEXT,
  status TEXT NOT NULL, -- 'running', 'completed', 'error', 'paused'
  start_time INTEGER NOT NULL,
  end_time INTEGER,
  workflow_data TEXT, -- JSON with workflow
  created_at INTEGER NOT NULL DEFAULT (unixepoch())
);

CREATE INDEX IF NOT EXISTS idx_executions_workflow_id ON executions(workflow_id);
CREATE INDEX IF NOT EXISTS idx_executions_status ON executions(status);
CREATE INDEX IF NOT EXISTS idx_executions_start_time ON executions(start_time DESC);

-- SSE chunks for AI Agent iterations
CREATE TABLE IF NOT EXISTS execution_chunks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  execution_id TEXT NOT NULL,
  chunk_type TEXT NOT NULL, -- 'begin', 'item', 'end', 'error'
  content TEXT,
  node_id TEXT NOT NULL,
  node_name TEXT NOT NULL,
  run_index INTEGER NOT NULL,
  item_index INTEGER NOT NULL,
  timestamp INTEGER NOT NULL,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  FOREIGN KEY (execution_id) REFERENCES executions(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_chunks_execution_id ON execution_chunks(execution_id);
CREATE INDEX IF NOT EXISTS idx_chunks_timestamp ON execution_chunks(timestamp);

-- Node states during execution
CREATE TABLE IF NOT EXISTS node_states (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  execution_id TEXT NOT NULL,
  node_id TEXT NOT NULL,
  node_name TEXT NOT NULL,
  status TEXT NOT NULL, -- 'idle', 'executing', 'success', 'error', 'paused'
  input_data TEXT, -- JSON
  output_data TEXT, -- JSON
  start_time INTEGER,
  end_time INTEGER,
  error_message TEXT,
  error_stack TEXT,
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  FOREIGN KEY (execution_id) REFERENCES executions(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_node_states_execution_id ON node_states(execution_id);
CREATE INDEX IF NOT EXISTS idx_node_states_node_id ON node_states(execution_id, node_id);
