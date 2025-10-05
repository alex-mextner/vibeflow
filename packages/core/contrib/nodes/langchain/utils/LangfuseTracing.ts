import { BaseCallbackHandler } from '@langchain/core/callbacks/base';
import type { LLMResult } from '@langchain/core/outputs';
import type { ISupplyDataFunctions } from '../../../../src/types/index.ts';

/**
 * Langfuse tracing callback for LLM nodes (OPTIONAL)
 *
 * Wraps Langfuse's CallbackHandler if available
 * Falls back to no-op if Langfuse is not configured or disabled
 *
 * To enable:
 * 1. Set LANGFUSE_PUBLIC_KEY and LANGFUSE_SECRET_KEY env vars
 * 2. Ensure LANGFUSE_TRACING_ENABLED is not set to "false"
 *
 * To disable:
 * - Set LANGFUSE_TRACING_ENABLED=false
 * - Or don't set LANGFUSE_PUBLIC_KEY/SECRET_KEY
 */
export class LangfuseTracing extends BaseCallbackHandler {
  name = 'LangfuseTracing';

  awaitHandlers = true;

  private langfuseHandler: any | null = null;
  private executionFunctions: ISupplyDataFunctions;
  private enabled: boolean = false;

  constructor(
    executionFunctions: ISupplyDataFunctions,
    options?: {
      publicKey?: string;
      secretKey?: string;
      baseUrl?: string;
      sessionId?: string;
      userId?: string;
      metadata?: Record<string, any>;
    }
  ) {
    super();
    this.executionFunctions = executionFunctions;

    // Check if tracing is enabled
    const tracingEnabled = process.env.LANGFUSE_TRACING_ENABLED !== 'false';
    const hasKeys = (options?.publicKey || process.env.LANGFUSE_PUBLIC_KEY) &&
                    (options?.secretKey || process.env.LANGFUSE_SECRET_KEY);

    if (!tracingEnabled || !hasKeys) {
      console.log('[LangfuseTracing] Disabled - set LANGFUSE_PUBLIC_KEY and LANGFUSE_SECRET_KEY to enable');
      return;
    }

    try {
      // Dynamically import Langfuse (optional dependency)
      import('@langfuse/langchain').then(({ CallbackHandler }) => {
        this.langfuseHandler = new CallbackHandler({
          publicKey: options?.publicKey || process.env.LANGFUSE_PUBLIC_KEY,
          secretKey: options?.secretKey || process.env.LANGFUSE_SECRET_KEY,
          baseUrl: options?.baseUrl || process.env.LANGFUSE_HOST || 'https://cloud.langfuse.com',
          sessionId: options?.sessionId,
          userId: options?.userId,
          metadata: options?.metadata,
        });
        this.enabled = true;
        console.log('[LangfuseTracing] Enabled and initialized');
      }).catch((error) => {
        console.warn('[LangfuseTracing] Failed to load @langfuse/langchain:', error.message);
        console.warn('[LangfuseTracing] Tracing disabled - install @langfuse/langchain to enable');
      });
    } catch (error) {
      console.warn('[LangfuseTracing] Initialization failed:', error);
    }
  }

  async handleLLMStart(llm: any, prompts: string[], runId: string) {
    if (this.enabled && this.langfuseHandler) {
      await this.langfuseHandler.handleLLMStart?.(llm, prompts, runId);
    }
  }

  async handleLLMEnd(output: LLMResult, runId: string) {
    if (this.enabled && this.langfuseHandler) {
      await this.langfuseHandler.handleLLMEnd?.(output, runId);
    }
  }

  async handleLLMError(error: Error, runId: string) {
    if (this.enabled && this.langfuseHandler) {
      await this.langfuseHandler.handleLLMError?.(error, runId);
    }
  }

  async handleChainStart(chain: any, inputs: any, runId: string) {
    if (this.enabled && this.langfuseHandler) {
      await this.langfuseHandler.handleChainStart?.(chain, inputs, runId);
    }
  }

  async handleChainEnd(outputs: any, runId: string) {
    if (this.enabled && this.langfuseHandler) {
      await this.langfuseHandler.handleChainEnd?.(outputs, runId);
    }
  }

  async handleChainError(error: Error, runId: string) {
    if (this.enabled && this.langfuseHandler) {
      await this.langfuseHandler.handleChainError?.(error, runId);
    }
  }

  async handleToolStart(tool: any, input: string, runId: string) {
    if (this.enabled && this.langfuseHandler) {
      await this.langfuseHandler.handleToolStart?.(tool, input, runId);
    }
  }

  async handleToolEnd(output: string, runId: string) {
    if (this.enabled && this.langfuseHandler) {
      await this.langfuseHandler.handleToolEnd?.(output, runId);
    }
  }

  async handleToolError(error: Error, runId: string) {
    if (this.enabled && this.langfuseHandler) {
      await this.langfuseHandler.handleToolError?.(error, runId);
    }
  }

  /**
   * Flush all pending Langfuse events
   * Call this at the end of workflow execution
   */
  async flush() {
    if (this.enabled && this.langfuseHandler) {
      await this.langfuseHandler.flush?.();
    }
  }

  /**
   * Shutdown the handler and flush all events
   */
  async shutdown() {
    if (this.enabled && this.langfuseHandler) {
      await this.langfuseHandler.shutdown?.();
    }
  }
}
