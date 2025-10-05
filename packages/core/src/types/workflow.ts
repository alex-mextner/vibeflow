/**
 * Core workflow types compatible with n8n
 */

export type NodeConnectionType = 'main' | 'ai' | string;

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
  nodes: INode[];
  connections: { [nodeName: string]: IConnections };
  meta?: {
    instanceId?: string;
    templateCredsSetupCompleted?: boolean;
  };
  pinData?: { [nodeName: string]: INodeExecutionData[] };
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
}

export type WorkflowExecuteMode = 'integrated' | 'cli' | 'trigger' | 'webhook' | 'manual';

export const WAIT_INDEFINITELY = new Date('2099-12-31T23:59:59.000Z');
