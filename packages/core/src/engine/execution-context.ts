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
} from '../types/index.ts';
import {
  hasExpression,
  createExpressionContext,
  resolveValue,
} from './expression-evaluator.ts';

export class ExecutionContext implements IExecuteFunctions, IWebhookFunctions {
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
    }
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
      // TODO: Implement HTTP request helper
      throw new Error('httpRequest not implemented yet');
    },
  };
}
