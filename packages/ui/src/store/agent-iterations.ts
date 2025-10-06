/**
 * Signal store for AI Agent iterations tracking
 */

import { signal, computed } from '@preact/signals-react';
import type {
  StructuredChunk,
  AgentIteration,
  AgentExecutionState,
} from '../types/agent-iterations';

// Store all agent execution states by executionId
const agentExecutions = signal<Map<string, AgentExecutionState>>(new Map());

/**
 * Get agent execution state by ID
 */
export const getAgentExecution = computed(() => {
  return (executionId: string): AgentExecutionState | undefined => {
    return agentExecutions.value.get(executionId);
  };
});

/**
 * Get all agent executions
 */
export const getAllAgentExecutions = computed(() => {
  return Array.from(agentExecutions.value.values());
});

/**
 * Process incoming chunk and update state
 */
export function processChunk(chunk: StructuredChunk) {
  const { executionId, nodeId, nodeName } = chunk.metadata;

  if (!executionId) {
    console.warn('[AgentStore] Chunk missing executionId:', chunk);
    return;
  }

  const current = agentExecutions.value.get(executionId);

  switch (chunk.type) {
    case 'begin':
      // Start new execution
      agentExecutions.value = new Map(agentExecutions.value).set(executionId, {
        executionId,
        nodeId,
        nodeName,
        status: 'running',
        iterations: [],
        startTime: chunk.metadata.timestamp,
      });
      break;

    case 'item':
      if (!current) {
        console.warn('[AgentStore] Received item chunk for unknown execution:', executionId);
        return;
      }

      // Parse content
      let content = chunk.content || '';
      let iteration: AgentIteration;

      try {
        // Try to parse as JSON for structured data (tool calls, etc.)
        const parsed = JSON.parse(content);

        if (parsed.type === 'tool_call') {
          iteration = {
            timestamp: chunk.metadata.timestamp,
            type: 'tool_call',
            content: `Calling ${parsed.tool}`,
            tool: parsed.tool,
            toolInput: parsed.input,
          };
        } else if (parsed.type === 'tool_result') {
          iteration = {
            timestamp: chunk.metadata.timestamp,
            type: 'tool_result',
            content: parsed.result || 'Tool completed',
            tool: parsed.tool,
            toolResult: parsed.result,
          };
        } else {
          // Unknown structured content
          iteration = {
            timestamp: chunk.metadata.timestamp,
            type: 'thinking',
            content: JSON.stringify(parsed),
          };
        }
      } catch {
        // Plain text content (LLM output)
        iteration = {
          timestamp: chunk.metadata.timestamp,
          type: 'thinking',
          content,
        };
      }

      // Update state
      agentExecutions.value = new Map(agentExecutions.value).set(executionId, {
        ...current,
        iterations: [...current.iterations, iteration],
      });
      break;

    case 'end':
      if (!current) {
        console.warn('[AgentStore] Received end chunk for unknown execution:', executionId);
        return;
      }

      // Mark as completed
      agentExecutions.value = new Map(agentExecutions.value).set(executionId, {
        ...current,
        status: 'completed',
        endTime: chunk.metadata.timestamp,
        output: current.iterations
          .filter((it) => it.type === 'thinking')
          .map((it) => it.content)
          .join(''),
      });
      break;

    case 'error':
      if (!current) {
        console.warn('[AgentStore] Received error chunk for unknown execution:', executionId);
        return;
      }

      let errorMessage = chunk.content || 'Unknown error';
      try {
        const parsed = JSON.parse(errorMessage);
        errorMessage = parsed.error || errorMessage;
      } catch {
        // Use raw content
      }

      // Mark as error
      agentExecutions.value = new Map(agentExecutions.value).set(executionId, {
        ...current,
        status: 'error',
        error: errorMessage,
        endTime: chunk.metadata.timestamp,
      });
      break;
  }
}

/**
 * Clear execution state
 */
export function clearAgentExecution(executionId: string) {
  const newMap = new Map(agentExecutions.value);
  newMap.delete(executionId);
  agentExecutions.value = newMap;
}

/**
 * Clear all executions
 */
export function clearAllAgentExecutions() {
  agentExecutions.value = new Map();
}
