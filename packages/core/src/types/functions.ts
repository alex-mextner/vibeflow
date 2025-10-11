/**
 * Function context types compatible with n8n
 */

import type {
  INode,
  INodeExecutionData,
  NodeConnectionType,
  WorkflowExecuteMode,
  IExecuteWorkflowInfo,
  ExecuteWorkflowData,
  IExecuteWorkflowOptions,
  IRunExecutionData,
} from "./workflow.ts";

/**
 * Streaming chunk types for real-time updates (e.g., AI agent iterations)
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

export type NodeParameterValue = string | number | boolean | undefined | null;
export type NodeParameterValueType =
  | NodeParameterValue
  | NodeParameterValue[]
  | { [key: string]: any };

export interface IGetNodeParameterOptions {
  extractValue?: boolean;
  rawExpressions?: boolean;
}

/**
 * Base context available in all execution functions
 */
export interface IExecuteFunctionsBase {
  getMode(): WorkflowExecuteMode;
  getNode(): INode;
  getWorkflow(): { id?: string; name?: string };
  getExecutionId(): string | undefined;

  getNodeParameter(
    parameterName: string,
    itemIndex?: number,
    fallbackValue?: any,
    options?: IGetNodeParameterOptions
  ): NodeParameterValueType;

  getInputData(
    inputIndex?: number,
    connectionType?: NodeConnectionType
  ): INodeExecutionData[];

  getExecutionCancelSignal?(): AbortSignal | undefined;
  onExecutionCancellation?(handler: () => unknown): void;

  evaluateExpression?(
    expression: string,
    itemIndex: number
  ): NodeParameterValueType;
}

/**
 * Main execution context for nodes
 */
export interface IExecuteFunctions extends IExecuteFunctionsBase {
  putExecutionToWait(waitTill: Date): Promise<void>;

  sendResponse?(response: IExecuteResponseData): void;
  sendMessageToUI?(message: string | object): void;

  continueOnFail(): boolean;

  getInputConnectionData?(
    inputName: NodeConnectionType,
    itemIndex: number
  ): Promise<any>;

  /** Send streaming chunk for real-time updates (e.g., AI agent iterations) */
  sendChunk?(
    type: ChunkType,
    itemIndex: number,
    content?: string | { [key: string]: any }
  ): Promise<void>;

  /** Check if streaming is available */
  isStreaming?(): boolean;

  /** Execute another workflow (sub-workflow) */
  executeWorkflow(
    workflowInfo: IExecuteWorkflowInfo,
    inputData: INodeExecutionData[],
    runExecutionData?: IRunExecutionData,
    options?: IExecuteWorkflowOptions
  ): Promise<ExecuteWorkflowData>;

  /** Get execution data by ID (for fetching results of async executions) */
  getExecutionDataById?(executionId: string): Promise<IRunExecutionData | undefined>;

  helpers: {
    httpRequest?(options: IHttpRequestOptions): Promise<any>;
    [key: string]: any;
  };
}

/**
 * Webhook execution context
 */
export interface IWebhookFunctions extends IExecuteFunctionsBase {
  getBodyData(): { [key: string]: any };
  getHeaderData(): { [key: string]: string };
  getParamsData(): { [key: string]: string };
  getQueryData(): { [key: string]: string };
  getRequestObject(): Request;
  getWebhookName(): string;
  getNodeWebhookUrl(name: string): string | undefined;

  helpers: {
    httpRequest?(options: IHttpRequestOptions): Promise<any>;
    [key: string]: any;
  };
}

export interface IExecuteResponseData {
  statusCode?: number;
  headers?: { [key: string]: string };
  body?: any;
}

export interface IHttpRequestOptions {
  url: string;
  method?: "GET" | "POST" | "PUT" | "DELETE" | "PATCH";
  headers?: { [key: string]: string };
  body?: any;
  qs?: { [key: string]: any };
  json?: boolean;
}

/**
 * Webhook response data
 */
export interface IWebhookResponseData {
  workflowData?: INodeExecutionData[][];
  webhookResponse?: any;
  noWebhookResponse?: boolean;
}

/**
 * Node type description - simplified version of n8n
 */
export interface INodeTypeDescription {
  displayName: string;
  name: string;
  icon?: string;
  iconColor?: string;
  group: string[];
  version: number | number[];
  description: string;
  defaults: {
    name: string;
    color?: string;
  };
  inputs: string[] | NodeConnectionType[];
  outputs: string[] | NodeConnectionType[];
  webhooks?: IWebhookDescription[];
  properties: INodeProperties[];
  credentials?: INodeCredentialDescription[];
}

export interface IWebhookDescription {
  name: string;
  httpMethod: string | string[];
  responseMode?: string;
  responseData?: string;
  path?: string;
  restartWebhook?: boolean;
  isFullPath?: boolean;
  nodeType?: string;
}

export interface INodeProperties {
  displayName: string;
  name: string;
  type: string;
  default: any;
  description?: string;
  required?: boolean;
  options?: Array<
    { name: string; value: any; description?: string } | INodeProperties
  >;
  displayOptions?: {
    show?: { [key: string]: any[] };
    hide?: { [key: string]: any[] };
  };
  [key: string]: any;
}

export interface INodeCredentialDescription {
  name: string;
  required?: boolean;
  displayOptions?: {
    show?: { [key: string]: any[] };
    hide?: { [key: string]: any[] };
  };
}

/**
 * Credential types for authentication
 */
export interface ICredentialType {
  name: string;
  displayName: string;
  documentationUrl?: string;
  properties: INodeProperties[];
  authenticate?: IAuthenticateGeneric;
  test?: ICredentialTestRequest;
}

export interface IAuthenticateGeneric {
  type: "generic";
  properties: {
    headers?: { [key: string]: string };
    body?: { [key: string]: any };
    qs?: { [key: string]: any };
  };
}

export interface ICredentialTestRequest {
  request: {
    baseURL?: string;
    url: string;
    method?: "GET" | "POST" | "PUT" | "DELETE";
  };
}

/**
 * Supply data functions for LLM/AI nodes
 */
export interface ISupplyDataFunctions extends IExecuteFunctionsBase {
  getCredentials(type: string): Promise<{ [key: string]: any }>;
  getInputConnectionData(
    inputName: NodeConnectionType,
    itemIndex: number
  ): Promise<any>;
  addInputData(
    connectionType: NodeConnectionType,
    data: INodeExecutionData[][],
    runIndex?: number
  ): { index: number };
  addOutputData(
    connectionType: NodeConnectionType,
    currentNodeRunIndex: number,
    data: INodeExecutionData[][] | Error,
    metadata?: any,
    sourceNodeRunIndex?: number
  ): void;
  getNextRunIndex(): number;
  continueOnFail(): boolean;
}

/**
 * Supply data response
 */
export interface SupplyData {
  response: any;
  closeFunction?(): Promise<void>;
}
