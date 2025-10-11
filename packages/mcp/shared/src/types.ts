/**
 * Shared types for MCP servers
 */

export interface N8nNode {
  id: string;
  name: string;
  type: string;
  typeVersion: number;
  position: [number, number];
  parameters?: Record<string, any>;
  credentials?: Record<string, any>;
}

export interface N8nConnection {
  node: string;
  type: string;
  index: number;
}

export interface N8nConnections {
  [sourceNode: string]: {
    [outputType: string]: N8nConnection[][];
  };
}

export interface N8nWorkflow {
  id: string;
  name: string;
  nodes: N8nNode[];
  connections: N8nConnections;
  active?: boolean;
  settings?: Record<string, any>;
  staticData?: Record<string, any>;
  pinData?: Record<string, any>;
  versionId?: string;
  meta?: {
    instanceId?: string;
  };
  tags?: string[];
}

export interface NodeDefaults {
  defaults: Record<string, any>;
  properties: NodeProperty[];
  description?: {
    displayName: string;
    name: string;
    icon?: string;
    group?: string[];
    version?: number;
    description?: string;
    defaults?: Record<string, any>;
    inputs?: string[];
    outputs?: string[];
    properties?: NodeProperty[];
  };
}

export interface NodeProperty {
  name: string;
  displayName?: string;
  type: string;
  default?: any;
  required?: boolean;
  description?: string;
  options?: Array<{ name: string; value: any; description?: string }>;
  typeOptions?: Record<string, any>;
  [key: string]: any;
}

export interface ExecutionState {
  executionId: string;
  workflowId: string;
  status: 'running' | 'completed' | 'error' | 'stopped';
  startedAt: string;
  finishedAt?: string;
  currentNode?: string;
  progress?: number;
}

export interface NodeState {
  id?: number;
  node_id: string;
  node_name: string;
  status: string;
  input_data?: string;
  output_data?: string;
  error_message?: string;
}

export interface ExecutionResult {
  executionId: string;
  result: any;
  nodeStates: NodeState[];
}

export interface ValidationError {
  path: string;
  message: string;
  severity: 'error' | 'warning';
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
  warnings: ValidationError[];
}

// MCP Protocol types
export interface McpResource {
  uri: string;
  name: string;
  description?: string;
  mimeType?: string;
}

export interface McpTool {
  name: string;
  description: string;
  inputSchema: {
    type: 'object';
    properties: Record<string, any>;
    required?: string[];
  };
}

export interface McpPrompt {
  name: string;
  description: string;
  arguments?: Array<{
    name: string;
    description: string;
    required?: boolean;
  }>;
}
