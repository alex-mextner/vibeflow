/**
 * AgentIterationPanel - displays AI agent iterations in real-time
 */

import React, { useEffect, useRef } from 'react';
import { useAgentSSE } from '../hooks/useAgentSSE';
import { processChunk, getAgentExecution } from '../store/agent-iterations';
import type { AgentIteration } from '../types/agent-iterations';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Badge } from './ui/badge';
import { ScrollArea } from './ui/scroll-area';

interface AgentIterationPanelProps {
  executionId: string | null;
  nodeId?: string;
  nodeName?: string;
}

const IterationItem: React.FC<{ iteration: AgentIteration }> = ({ iteration }) => {
  const getTypeColor = (type: AgentIteration['type']) => {
    switch (type) {
      case 'thinking':
        return 'bg-blue-500/10 text-blue-700 border-blue-500/20';
      case 'tool_call':
        return 'bg-purple-500/10 text-purple-700 border-purple-500/20';
      case 'tool_result':
        return 'bg-green-500/10 text-green-700 border-green-500/20';
      case 'output':
        return 'bg-gray-500/10 text-gray-700 border-gray-500/20';
      default:
        return 'bg-gray-500/10 text-gray-700 border-gray-500/20';
    }
  };

  const formatTimestamp = (timestamp: number) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('en-US', {
      hour12: false,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      fractionalSecondDigits: 3,
    });
  };

  return (
    <div className="mb-3 animate-in fade-in slide-in-from-bottom-2 duration-200">
      <div className="flex items-start gap-2">
        <div className="flex-shrink-0 mt-1">
          <Badge
            variant="outline"
            className={`text-xs font-mono ${getTypeColor(iteration.type)}`}
          >
            {iteration.type}
          </Badge>
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline gap-2 mb-1">
            <span className="text-xs text-muted-foreground font-mono">
              {formatTimestamp(iteration.timestamp)}
            </span>
            {iteration.tool && (
              <span className="text-xs text-muted-foreground">
                → {iteration.tool}
              </span>
            )}
          </div>
          <div className="text-sm whitespace-pre-wrap break-words">
            {iteration.content}
          </div>
          {iteration.toolInput && (
            <details className="mt-2">
              <summary className="text-xs text-muted-foreground cursor-pointer hover:text-foreground">
                Tool Input
              </summary>
              <pre className="mt-1 p-2 bg-muted rounded text-xs overflow-x-auto">
                {JSON.stringify(iteration.toolInput, null, 2)}
              </pre>
            </details>
          )}
          {iteration.toolResult && (
            <div className="mt-2 p-2 bg-muted/50 rounded text-xs">
              <div className="text-muted-foreground mb-1">Result:</div>
              <div className="whitespace-pre-wrap">{iteration.toolResult}</div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export const AgentIterationPanel: React.FC<AgentIterationPanelProps> = ({
  executionId,
  nodeId,
  nodeName,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const agentState = executionId ? getAgentExecution.value(executionId) : undefined;

  // Auto-scroll to bottom when new iterations arrive
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [agentState?.iterations.length]);

  // Connect to SSE
  const { connected } = useAgentSSE({
    executionId,
    onChunk: processChunk,
    onError: (error) => {
      console.error('[AgentIterationPanel] SSE error:', error);
    },
    enabled: !!executionId,
  });

  if (!executionId) {
    return (
      <Card className="h-full">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium">Agent Iterations</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-sm text-muted-foreground">
            No active execution. Run a workflow with an AI Agent node to see iterations.
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!agentState) {
    return (
      <Card className="h-full">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium">Agent Iterations</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <div className="h-2 w-2 rounded-full bg-blue-500 animate-pulse" />
              {connected ? 'Waiting for agent execution...' : 'Connecting to execution stream...'}
            </div>
            <div className="text-xs text-muted-foreground">
              <div>Execution ID: <code className="text-xs bg-muted px-1 py-0.5 rounded">{executionId}</code></div>
              <div className="mt-1">Connection: {connected ? '✓ Connected' : '⏳ Connecting'}</div>
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  const statusColor = {
    running: 'bg-blue-500 animate-pulse',
    completed: 'bg-green-500',
    error: 'bg-red-500',
  }[agentState.status];

  const duration = agentState.endTime
    ? ((agentState.endTime - agentState.startTime) / 1000).toFixed(2)
    : null;

  return (
    <Card className="h-full flex flex-col">
      <CardHeader className="pb-3 flex-shrink-0">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-medium">
            {agentState.nodeName || nodeId}
          </CardTitle>
          <div className="flex items-center gap-2">
            {duration && (
              <span className="text-xs text-muted-foreground">{duration}s</span>
            )}
            <div className={`h-2 w-2 rounded-full ${statusColor}`} />
            <Badge variant="outline" className="text-xs">
              {connected ? 'Live' : 'Disconnected'}
            </Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex-1 min-h-0">
        <ScrollArea className="h-full" ref={scrollRef}>
          <div className="pr-4">
            {agentState.iterations.length === 0 ? (
              <div className="text-sm text-muted-foreground">
                Waiting for agent to start...
              </div>
            ) : (
              agentState.iterations.map((iteration, index) => (
                <IterationItem key={index} iteration={iteration} />
              ))
            )}
            {agentState.error && (
              <div className="mt-4 p-3 bg-destructive/10 border border-destructive/20 rounded-md">
                <div className="text-sm font-medium text-destructive mb-1">
                  Execution Error
                </div>
                <div className="text-sm text-destructive/80">{agentState.error}</div>
              </div>
            )}
            {agentState.status === 'completed' && agentState.output && (
              <div className="mt-4 p-3 bg-muted rounded-md">
                <div className="text-xs text-muted-foreground mb-2 font-medium">
                  Final Output
                </div>
                <div className="text-sm whitespace-pre-wrap">{agentState.output}</div>
              </div>
            )}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  );
};
