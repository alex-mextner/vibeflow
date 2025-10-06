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
  console.log('[AgentStore] Processing chunk:', { type: chunk.type, executionId, hasCurrent: !!current });

  switch (chunk.type) {
    case 'begin':
      // Start new execution
      console.log('[AgentStore] Creating new execution:', executionId);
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
      let newIteration: AgentIteration;

      try {
        // Try to parse as JSON for structured data (tool calls, etc.)
        const parsed = JSON.parse(content);

        if (parsed.type === 'tool_call') {
          newIteration = {
            timestamp: chunk.metadata.timestamp,
            type: 'tool_call',
            content: `Calling ${parsed.tool}`,
            tool: parsed.tool,
            toolInput: parsed.input,
          };
        } else if (parsed.type === 'tool_result') {
          newIteration = {
            timestamp: chunk.metadata.timestamp,
            type: 'tool_result',
            content: parsed.result || 'Tool completed',
            tool: parsed.tool,
            toolResult: parsed.result,
          };
        } else {
          // Unknown structured content
          newIteration = {
            timestamp: chunk.metadata.timestamp,
            type: 'thinking',
            content: JSON.stringify(parsed),
          };
        }
      } catch {
        // Plain text content (LLM output)
        newIteration = {
          timestamp: chunk.metadata.timestamp,
          type: 'thinking',
          content,
        };
      }

      // Check if we should merge with last iteration (same type)
      const lastIteration = current.iterations[current.iterations.length - 1];
      let iterations: AgentIteration[];

      // Check if content contains </think> - this marks end of thinking
      const hasThinkEnd = newIteration.type === 'thinking' && newIteration.content.includes('</think>');

      if (lastIteration && lastIteration.type === newIteration.type && !hasThinkEnd) {
        // Merge with last iteration of the same type
        const merged: AgentIteration = {
          ...lastIteration,
          content: lastIteration.content + newIteration.content,
        };
        iterations = [...current.iterations.slice(0, -1), merged];
      } else {
        // Add as new iteration (different type or has </think>)
        iterations = [...current.iterations, newIteration];
      }

      agentExecutions.value = new Map(agentExecutions.value).set(executionId, {
        ...current,
        iterations,
      });
      break;

    case 'end':
      if (!current) {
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
