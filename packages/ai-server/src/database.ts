/**
 * Database service for AI chat history storage
 */

import { Database } from 'bun:sqlite';

export interface ChatSession {
  id: string;
  userId?: string;
  workflowId?: string;
  workflowName?: string;
  createdAt: number;
  updatedAt: number;
}

export interface ChatMessage {
  id: string;
  sessionId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  toolCalls?: string; // JSON string
  timestamp: number;
}

export interface ToolCall {
  id: string;
  messageId: string;
  sessionId: string;
  tool: string;
  input: string; // JSON string
  result?: string; // JSON string
  status: 'pending' | 'success' | 'error';
  timestamp: number;
}

export class ChatDatabase {
  private db: Database;

  constructor(path: string = './data/ai-chat.db') {
    this.db = new Database(path, { create: true });
    this.init();
  }

  private init() {
    // Create tables
    this.db.run(`
      CREATE TABLE IF NOT EXISTS chat_sessions (
        id TEXT PRIMARY KEY,
        userId TEXT,
        workflowId TEXT,
        workflowName TEXT,
        createdAt INTEGER NOT NULL,
        updatedAt INTEGER NOT NULL
      )
    `);

    this.db.run(`
      CREATE TABLE IF NOT EXISTS chat_messages (
        id TEXT PRIMARY KEY,
        sessionId TEXT NOT NULL,
        role TEXT NOT NULL CHECK(role IN ('user', 'assistant', 'system')),
        content TEXT NOT NULL,
        toolCalls TEXT,
        timestamp INTEGER NOT NULL,
        FOREIGN KEY (sessionId) REFERENCES chat_sessions(id) ON DELETE CASCADE
      )
    `);

    this.db.run(`
      CREATE TABLE IF NOT EXISTS tool_calls (
        id TEXT PRIMARY KEY,
        messageId TEXT NOT NULL,
        sessionId TEXT NOT NULL,
        tool TEXT NOT NULL,
        input TEXT NOT NULL,
        result TEXT,
        status TEXT NOT NULL CHECK(status IN ('pending', 'success', 'error')),
        timestamp INTEGER NOT NULL,
        FOREIGN KEY (messageId) REFERENCES chat_messages(id) ON DELETE CASCADE,
        FOREIGN KEY (sessionId) REFERENCES chat_sessions(id) ON DELETE CASCADE
      )
    `);

    // Create indexes
    this.db.run('CREATE INDEX IF NOT EXISTS idx_messages_session ON chat_messages(sessionId, timestamp)');
    this.db.run('CREATE INDEX IF NOT EXISTS idx_tool_calls_session ON tool_calls(sessionId, timestamp)');
    this.db.run('CREATE INDEX IF NOT EXISTS idx_sessions_updated ON chat_sessions(updatedAt DESC)');

    console.log('✅ Database initialized');
  }

  // === Sessions ===

  createSession(session: Omit<ChatSession, 'createdAt' | 'updatedAt'>): ChatSession {
    const now = Date.now();
    const newSession: ChatSession = {
      ...session,
      createdAt: now,
      updatedAt: now,
    };

    this.db.run(
      'INSERT INTO chat_sessions (id, userId, workflowId, workflowName, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?)',
      [newSession.id, newSession.userId || null, newSession.workflowId || null, newSession.workflowName || null, newSession.createdAt, newSession.updatedAt]
    );

    return newSession;
  }

  getSession(id: string): ChatSession | null {
    return this.db.query('SELECT * FROM chat_sessions WHERE id = ?').get(id) as ChatSession | null;
  }

  listSessions(limit = 50): ChatSession[] {
    return this.db.query('SELECT * FROM chat_sessions ORDER BY updatedAt DESC LIMIT ?').all(limit) as ChatSession[];
  }

  updateSession(id: string, updates: Partial<Pick<ChatSession, 'workflowId' | 'workflowName'>>) {
    const fields = Object.keys(updates).map(k => `${k} = ?`).join(', ');
    const values = [...Object.values(updates), Date.now(), id];

    this.db.run(
      `UPDATE chat_sessions SET ${fields}, updatedAt = ? WHERE id = ?`,
      values
    );
  }

  deleteSession(id: string) {
    this.db.run('DELETE FROM chat_sessions WHERE id = ?', [id]);
  }

  // === Messages ===

  addMessage(message: Omit<ChatMessage, 'timestamp'>): ChatMessage {
    const newMessage: ChatMessage = {
      ...message,
      timestamp: Date.now(),
    };

    this.db.run(
      'INSERT INTO chat_messages (id, sessionId, role, content, toolCalls, timestamp) VALUES (?, ?, ?, ?, ?, ?)',
      [newMessage.id, newMessage.sessionId, newMessage.role, newMessage.content, newMessage.toolCalls || null, newMessage.timestamp]
    );

    // Update session updatedAt
    this.db.run('UPDATE chat_sessions SET updatedAt = ? WHERE id = ?', [newMessage.timestamp, newMessage.sessionId]);

    return newMessage;
  }

  getMessages(sessionId: string): ChatMessage[] {
    return this.db.query('SELECT * FROM chat_messages WHERE sessionId = ? ORDER BY timestamp ASC').all(sessionId) as ChatMessage[];
  }

  // === Tool Calls ===

  addToolCall(toolCall: Omit<ToolCall, 'timestamp'>): ToolCall {
    const newToolCall: ToolCall = {
      ...toolCall,
      timestamp: Date.now(),
    };

    this.db.run(
      'INSERT INTO tool_calls (id, messageId, sessionId, tool, input, result, status, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [newToolCall.id, newToolCall.messageId, newToolCall.sessionId, newToolCall.tool, newToolCall.input, newToolCall.result || null, newToolCall.status, newToolCall.timestamp]
    );

    return newToolCall;
  }

  updateToolCall(id: string, updates: Partial<Pick<ToolCall, 'result' | 'status'>>) {
    const fields = Object.keys(updates).map(k => `${k} = ?`).join(', ');
    const values = [...Object.values(updates), id];

    this.db.run(`UPDATE tool_calls SET ${fields} WHERE id = ?`, values);
  }

  getToolCalls(sessionId: string): ToolCall[] {
    return this.db.query('SELECT * FROM tool_calls WHERE sessionId = ? ORDER BY timestamp ASC').all(sessionId) as ToolCall[];
  }

  // === Cleanup ===

  close() {
    this.db.close();
  }
}
