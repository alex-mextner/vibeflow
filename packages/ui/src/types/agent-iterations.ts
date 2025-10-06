/**
 * Types for AI Agent iteration tracking via SSE
 */

export type ChunkType = 'begin' | 'item' | 'end' | 'error';

export interface StructuredChunk {
  type: ChunkType;
  content?: string;
  metadata: {
    nodeId: string;
    nodeName: string;
    runIndex: number;
    itemIndex: number;
    timestamp: number;
    executionId?: string;
  };
}

export interface IntermediateStep {
  action: {
    tool: string;
    toolInput: Record<string, unknown>;
    log: string;
    toolCallId: string;
  };
  observation?: string;
}

export interface AgentIteration {
  timestamp: number;
  type: 'thinking' | 'tool_call' | 'tool_result' | 'output';
  content: string;
  tool?: string;
  toolInput?: Record<string, unknown>;
  toolResult?: string;
}

export interface AgentExecutionState {
  executionId: string;
  nodeId: string;
  nodeName: string;
  status: 'running' | 'completed' | 'error';
  iterations: AgentIteration[];
  output?: string;
  error?: string;
  startTime: number;
  endTime?: number;
}
