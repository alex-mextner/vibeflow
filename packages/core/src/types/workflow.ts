/**
 * Core workflow types compatible with n8n
 */

export const NodeConnectionTypes = {
	AiAgent: 'ai_agent',
	AiChain: 'ai_chain',
	AiDocument: 'ai_document',
	AiEmbedding: 'ai_embedding',
	AiLanguageModel: 'ai_languageModel',
	AiMemory: 'ai_memory',
	AiOutputParser: 'ai_outputParser',
	AiRetriever: 'ai_retriever',
	AiReranker: 'ai_reranker',
	AiTextSplitter: 'ai_textSplitter',
	AiTool: 'ai_tool',
	AiVectorStore: 'ai_vectorStore',
	Main: 'main',
} as const;

export type NodeConnectionType = (typeof NodeConnectionTypes)[keyof typeof NodeConnectionTypes];

export interface IConnection {
  node: string;
  type: NodeConnectionType;
  index: number;
}

export interface IConnections {
  [outputType: string]: Array<Array<IConnection | null>>;
}

export interface INodeExecutionData {
  json: { [key: string]: any };
  binary?: { [key: string]: IBinaryData };
  pairedItem?: IPairedItemData | IPairedItemData[];
  error?: Error;
}

export interface IBinaryData {
  data: string;
  mimeType: string;
  fileName?: string;
  fileExtension?: string;
  fileSize?: string;
}

export interface IPairedItemData {
  item: number;
  input?: number;
}

export interface INodeParameters {
  [key: string]: any;
}

export interface INode {
  id: string;
  name: string;
  type: string;
  typeVersion: number;
  position: [number, number];
  parameters: INodeParameters;
  webhookId?: string;
  disabled?: boolean;
  notes?: string;
  credentials?: { [key: string]: { id: string; name: string } };
}

export interface IWorkflowBase {
  id?: string;
  name?: string;
  nodes: INode[];
  connections: { [nodeName: string]: IConnections };
  meta?: {
    instanceId?: string;
    templateCredsSetupCompleted?: boolean;
  };
  pinData?: { [nodeName: string]: INodeExecutionData[] };
  belongsTo?: string; // Parent workflow ID if this is a subflow
}

export interface IRunExecutionData {
  resultData?: {
    runData?: { [nodeName: string]: ITaskData[] };
    lastNodeExecuted?: string;
  };
  executionData?: {
    contextData: { [key: string]: any };
    nodeExecutionStack: IExecuteData[];
    waitingExecution: { [nodeName: string]: ITaskData };
  };
  waitTill?: Date;
}

export interface ITaskData {
  startTime: number;
  executionTime?: number;
  executionStatus?: 'success' | 'error' | 'waiting';
  data?: {
    main: INodeExecutionData[][];
  };
  error?: Error;
}

export interface IExecuteData {
  node: INode;
  data: {
    main: INodeExecutionData[][];
  };
  source: {
    main?: Array<{ previousNode: string; previousNodeOutput?: number }>;
  } | null;
}

export interface IWorkflowExecuteAdditionalData {
  executionId?: string;
  userId?: string;
  webhookWaitingBaseUrl?: string;
  webhookTestBaseUrl?: string;
  /** Callback for streaming chunks (SSE) - internal use only */
  chunkHandler?: (chunk: any) => void;
  /** Test mode - use pinned data instead of executing nodes */
  testMode?: boolean;
  /** Execute sub-workflow function - injected by WorkflowExecutor */
  executeWorkflow?: (
    workflowInfo: IExecuteWorkflowInfo,
    inputData: INodeExecutionData[],
    runExecutionData?: IRunExecutionData,
    options?: IExecuteWorkflowOptions
  ) => Promise<ExecuteWorkflowData>;
}

export type WorkflowExecuteMode = 'integrated' | 'cli' | 'trigger' | 'webhook' | 'manual';

export const WAIT_INDEFINITELY = new Date('2099-12-31T23:59:59.000Z');

/**
 * Execute workflow info - specifies workflow to execute
 */
export interface IExecuteWorkflowInfo {
  /** Workflow ID (load from database/config server) */
  id?: string;
  /** Workflow code (inline workflow definition) */
  code?: IWorkflowBase;
}

/**
 * Execute workflow result
 */
export interface ExecuteWorkflowData {
  /** Execution ID */
  executionId: string;
  /** Output data from executed workflow */
  data: INodeExecutionData[][] | null;
  /** Whether workflow is still running (for async executions) */
  finished: boolean;
}

/**
 * Execute workflow options
 */
export interface IExecuteWorkflowOptions {
  /** Don't wait for workflow to finish (fire and forget) */
  doNotWaitToFinish?: boolean;
  /** Parent execution info for tracking sub-workflow hierarchy */
  parentExecution?: {
    executionId: string;
    workflowId?: string;
  };
}
