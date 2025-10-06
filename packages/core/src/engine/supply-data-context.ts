/**
 * Supply Data Context - for AI nodes that supply data (LLMs, tools, etc.)
 */

import type {
  ISupplyDataFunctions,
  INode,
  INodeExecutionData,
  IRunExecutionData,
  WorkflowExecuteMode,
  IWorkflowExecuteAdditionalData,
  NodeParameterValueType,
  IGetNodeParameterOptions,
  NodeConnectionType,
} from '../types/index.ts';
import {
  hasExpression,
  createExpressionContext,
  resolveValue,
} from './expression-evaluator.ts';
import { getSecretOrEnv } from '../../secrets-client.ts';

export class SupplyDataContext implements ISupplyDataFunctions {
  constructor(
    private node: INode,
    private inputData: INodeExecutionData[],
    private runExecutionData: IRunExecutionData,
    private additionalData: IWorkflowExecuteAdditionalData,
    private mode: WorkflowExecuteMode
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
    return this.inputData;
  }

  getExecutionCancelSignal(): AbortSignal | undefined {
    return undefined;
  }

  onExecutionCancellation(handler: () => unknown): void {
    // Not implemented
  }

  evaluateExpression(expression: string, itemIndex: number): NodeParameterValueType {
    return expression;
  }

  continueOnFail(): boolean {
    return this.node.parameters.continueOnFail === true;
  }

  async getCredentials(type: string): Promise<{ [key: string]: any }> {
    // Check if credentials are configured
    const credentialName = this.node.credentials?.[type]?.name;
    if (!credentialName) {
      throw new Error(`No credentials configured for type "${type}" on node "${this.node.name}"`);
    }

    // Convert camelCase to SCREAMING_SNAKE_CASE: openRouterApi -> OPEN_ROUTER
    const envPrefix = type
      .replace(/Api$/, '')  // Remove "Api" suffix
      .replace(/([a-z])([A-Z])/g, '$1_$2')  // Add underscore between lowercase and uppercase
      .toUpperCase();

    // Try to get API key from secrets server, fallback to env
    const apiKey = await getSecretOrEnv(`${envPrefix}_API_KEY`) ||
                   await getSecretOrEnv('OPENROUTER_API_KEY') ||
                   '';

    const url = await getSecretOrEnv(`${envPrefix}_URL`) ||
                'https://openrouter.ai/api/v1';

    return {
      apiKey,
      url,
    };
  }

  async getInputConnectionData(
    inputName: NodeConnectionType,
    itemIndex: number
  ): Promise<any> {
    // This is not used in supplyData context
    // AI connections are resolved by the workflow executor
    return undefined;
  }

  addInputData(
    connectionType: NodeConnectionType,
    data: INodeExecutionData[][],
    runIndex?: number
  ): { index: number } {
    // Store input data for this connection type
    // Not implemented yet
    return { index: 0 };
  }

  addOutputData(
    connectionType: NodeConnectionType,
    currentNodeRunIndex: number,
    data: INodeExecutionData[][] | Error,
    metadata?: any,
    sourceNodeRunIndex?: number
  ): void {
    // Store output data for this connection type
    // Not implemented yet
  }

  getNextRunIndex(): number {
    return 0;
  }

  getNodeOutputData(nodeName: string): INodeExecutionData[] {
    const runData = this.runExecutionData.resultData?.runData?.[nodeName];
    if (!runData || !runData[0]) {
      return [];
    }

    const nodeData = runData[0].data?.main?.[0];
    return nodeData || [];
  }

  helpers = {
    async httpRequest(options: any): Promise<any> {
      throw new Error('httpRequest not implemented yet');
    },
  };
}
