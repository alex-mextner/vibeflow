/**
 * Execution Context - implements IExecuteFunctions and IWebhookFunctions
 */

import type {
  IExecuteFunctions,
  IWebhookFunctions,
  INode,
  INodeExecutionData,
  IRunExecutionData,
  WorkflowExecuteMode,
  IWorkflowExecuteAdditionalData,
  NodeParameterValueType,
  IGetNodeParameterOptions,
  NodeConnectionType,
  IExecuteResponseData,
  ChunkType,
  StructuredChunk,
} from '../types/index.ts';
import {
  hasExpression,
  createExpressionContext,
  resolveValue,
} from './expression-evaluator.ts';
import { getSecretOrEnv } from '../../secrets-client.ts';

export class ExecutionContext implements IExecuteFunctions, IWebhookFunctions {
  private runIndex: number = 0;

  constructor(
    private node: INode,
    private inputData: INodeExecutionData[],
    private runExecutionData: IRunExecutionData,
    private additionalData: IWorkflowExecuteAdditionalData,
    private mode: WorkflowExecuteMode,
    private webhookData?: {
      body: any;
      headers: Record<string, string>;
      params: Record<string, string>;
      query: Record<string, string>;
      request: Request;
    },
    private aiConnectionData?: Map<string, any>
  ) {}

  getMode(): WorkflowExecuteMode {
    return this.mode;
  }

  getNode(): INode {
    return this.node;
  }

  getWorkflow() {
    return { id: 'workflow-1', name: 'Workflow' };
  }

  getExecutionId(): string | undefined {
    return this.additionalData.executionId;
  }

  getNodeParameter(
    parameterName: string,
    itemIndex?: number,
    fallbackValue?: any,
    options?: IGetNodeParameterOptions
  ): NodeParameterValueType {
    const value = this.node.parameters[parameterName];

    if (value === undefined) {
      if (fallbackValue !== undefined) {
        return fallbackValue;
      }
      throw new Error(`Parameter "${parameterName}" not found in node "${this.node.name}"`);
    }

    // Handle expressions ={{...}}
    if (hasExpression(value)) {
      const context = createExpressionContext(
        this.inputData,
        itemIndex || 0,
        this.runExecutionData,
        (nodeName) => this.getNodeOutputData(nodeName)
      );

      return resolveValue(value, context);
    }

    return value;
  }

  getInputData(inputIndex = 0, connectionType: NodeConnectionType = 'main'): INodeExecutionData[] {
    // TODO: Handle different connection types and indices
    return this.inputData;
  }

  getExecutionCancelSignal(): AbortSignal | undefined {
    return undefined; // TODO: Implement cancellation
  }

  onExecutionCancellation(handler: () => unknown): void {
    // TODO: Implement cancellation handlers
  }

  evaluateExpression(expression: string, itemIndex: number): NodeParameterValueType {
    // TODO: Implement expression evaluation
    // For now, just return the expression as-is
    return expression;
  }

  // IExecuteFunctions specific
  async putExecutionToWait(waitTill: Date): Promise<void> {
    this.runExecutionData.waitTill = waitTill;
    // The execution store will handle persisting this
  }

  sendResponse(response: IExecuteResponseData): void {
    // Will be implemented when we integrate with Bun server
    console.log('Response:', response);
  }

  sendMessageToUI(message: string | object): void {
    console.log('UI Message:', message);
  }

  continueOnFail(): boolean {
    return this.node.parameters.continueOnFail === true;
  }

  /**
   * Send streaming chunk for real-time updates (AI agent iterations, etc.)
   */
  async sendChunk(
    type: ChunkType,
    itemIndex: number,
    content?: string | { [key: string]: any }
  ): Promise<void> {
    const node = this.getNode();
    const metadata = {
      nodeId: node.id || node.name,
      nodeName: node.name,
      itemIndex,
      runIndex: this.runIndex,
      timestamp: Date.now(),
      executionId: this.getExecutionId(),
    };

    const parsedContent = typeof content === 'string' ? content : JSON.stringify(content);

    const chunk: StructuredChunk = {
      type,
      content: parsedContent,
      metadata,
    };

    // Call chunk handler from additionalData if available (SSE stream)
    if (this.additionalData.chunkHandler) {
      this.additionalData.chunkHandler(chunk);
    }
  }

  /**
   * Check if streaming is available
   */
  isStreaming(): boolean {
    return !!this.additionalData.chunkHandler;
  }

  /**
   * Get data from another node by name
   */
  getNodeOutputData(nodeName: string): INodeExecutionData[] {
    const runData = this.runExecutionData.resultData?.runData?.[nodeName];
    if (!runData || !runData[0]) {
      return [];
    }

    const nodeData = runData[0].data?.main?.[0];
    return nodeData || [];
  }

  /**
   * Get AI connection data (LLM models, tools, etc.)
   * This is called by AI Agent nodes to get connected LLM models
   */
  async getInputConnectionData(
    inputName: NodeConnectionType,
    itemIndex: number
  ): Promise<any> {
    if (!this.aiConnectionData) {
      return undefined;
    }

    const connectionKey = `${inputName}_${itemIndex}`;
    const data = this.aiConnectionData.get(connectionKey);

    // For AI connections, we might have multiple connections
    // Return array if multiple, single value if one
    if (Array.isArray(data)) {
      return data.length === 1 ? data[0] : data;
    }

    return data;
  }

  /**
   * Execute another workflow (sub-workflow)
   * This is called by ExecuteWorkflow node
   */
  async executeWorkflow(
    workflowInfo: any,
    inputData: INodeExecutionData[],
    runExecutionData?: IRunExecutionData,
    options?: any
  ): Promise<any> {
    // This method needs access to WorkflowExecutor, which we don't have here
    // We'll pass this through additionalData
    if (!this.additionalData.executeWorkflow) {
      throw new Error('executeWorkflow is not available in this context');
    }

    return await this.additionalData.executeWorkflow(
      workflowInfo,
      inputData,
      runExecutionData,
      options
    );
  }

  // IWebhookFunctions specific
  getBodyData(): any {
    if (!this.webhookData) throw new Error('Not in webhook context');
    return this.webhookData.body;
  }

  getHeaderData(): Record<string, string> {
    if (!this.webhookData) throw new Error('Not in webhook context');
    return this.webhookData.headers;
  }

  getParamsData(): Record<string, string> {
    if (!this.webhookData) throw new Error('Not in webhook context');
    return this.webhookData.params;
  }

  getQueryData(): Record<string, string> {
    if (!this.webhookData) throw new Error('Not in webhook context');
    return this.webhookData.query;
  }

  getRequestObject(): Request {
    if (!this.webhookData) throw new Error('Not in webhook context');
    return this.webhookData.request;
  }

  getWebhookName(): string {
    return 'default';
  }

  getNodeWebhookUrl(name: string): string | undefined {
    const executionId = this.getExecutionId();
    const baseUrl = this.additionalData.webhookWaitingBaseUrl || 'http://localhost:3000';
    const suffix = this.node.parameters.options?.webhookSuffix || '';

    return `${baseUrl}/webhook/${executionId}${suffix}`;
  }

  // Helpers
  helpers = {
    async httpRequest(options: any): Promise<any> {
      let { method = 'GET', url, body, json = false, headers = {}, qs, returnFullResponse = false } = options;

      // Replace host.docker.internal with localhost if REPLACE_DOCKER_HOST is set
      if (process.env.REPLACE_DOCKER_HOST === 'true') {
        url = url.replace(/host\.docker\.internal/g, 'localhost');
      }

      // Add query string parameters if provided
      if (qs) {
        const params = new URLSearchParams();
        for (const [key, value] of Object.entries(qs)) {
          if (value !== undefined && value !== null) {
            params.append(key, String(value));
          }
        }
        const queryString = params.toString();
        if (queryString) {
          url = `${url}?${queryString}`;
        }
      }

      const fetchOptions: RequestInit = {
        method,
        headers: {
          ...headers,
          ...(json && body ? { 'Content-Type': 'application/json' } : {}),
        },
      };

      if (body) {
        fetchOptions.body = json ? JSON.stringify(body) : body;
      }

      const response = await fetch(url, fetchOptions);
      const responseData = json ? await response.json() : await response.text();

      if (!response.ok) {
        throw new Error(`HTTP request failed: ${response.status} ${response.statusText}`);
      }

      console.log('[httpRequest] Response preview:', typeof responseData,
        typeof responseData === 'string' ? responseData.substring(0, 200) : JSON.stringify(responseData).substring(0, 200));

      // If returnFullResponse is true, return full response object (like n8n)
      if (returnFullResponse) {
        return {
          body: responseData,
          statusCode: response.status,
          statusMessage: response.statusText,
          headers: Object.fromEntries(response.headers.entries()),
        };
      }

      return responseData;
    },
    async httpRequestWithAuthentication(this: ExecutionContext, credentialsType: string, requestOptions: any): Promise<any> {
      // Get credentials
      const credentials = await this.helpers.getCredentials(credentialsType);

      // Add authentication headers (Brave uses X-Subscription-Token)
      const headers = requestOptions.headers || {};
      if (credentials.apiKey) {
        headers['X-Subscription-Token'] = credentials.apiKey;
      }

      console.log('[httpRequestWithAuthentication]', {
        url: requestOptions.url,
        qs: requestOptions.qs,
        method: requestOptions.method || 'GET',
        hasApiKey: !!credentials.apiKey,
        body: requestOptions.body ? JSON.stringify(requestOptions.body).substring(0, 200) : undefined,
      });

      return this.helpers.httpRequest({
        ...requestOptions,
        method: requestOptions.method || 'GET', // Default to GET if not specified
        headers,
      });
    },
    getCredentials: async (type: string): Promise<{ [key: string]: any }> => {
      const credentialName = this.node.credentials?.[type]?.name;
      if (!credentialName) {
        throw new Error(`No credentials configured for type "${type}" on node "${this.node.name}"`);
      }

      // Convert camelCase to SCREAMING_SNAKE_CASE
      // telegramApi -> TELEGRAM
      const envPrefix = type
        .replace(/Api$/, '')
        .replace(/([a-z])([A-Z])/g, '$1_$2')
        .toUpperCase();

      // For telegram, return botToken
      if (type === 'telegramApi') {
        const botToken = await getSecretOrEnv(`${envPrefix}_BOT_TOKEN`) ||
                        await getSecretOrEnv('TELEGRAM_BOT_TOKEN') ||
                        '';
        return {
          botToken,
        };
      }

      // Generic fallback - try secrets server first, then env
      const apiKey = await getSecretOrEnv(`${envPrefix}_API_KEY`) || '';
      const url = await getSecretOrEnv(`${envPrefix}_URL`) || '';

      return {
        apiKey,
        url,
      };
    },
    returnJsonArray(items: any[]): any[] {
      // Convert items to n8n format with json property
      return items.map((item) => {
        if (item && typeof item === 'object' && 'json' in item) {
          return item;
        }
        return { json: item };
      });
    },
  };
}
