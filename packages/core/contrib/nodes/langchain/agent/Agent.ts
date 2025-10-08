/**
 * AI Agent Node - with streaming support for iteration tracking
 * Based on n8n's AI Agent
 */

import type { AIMessageChunk, MessageContentText } from "@langchain/core/messages";
import { HumanMessage, AIMessage, ToolMessage, SystemMessage } from "@langchain/core/messages";
import type { StreamEvent } from "@langchain/core/types/stream";
import type { IExecuteFunctions, INodeExecutionData, INodeTypeDescription } from "../../../../src/types/index.ts";
import { Node } from "../../base/Node.ts";

/**
 * Intermediate step captured during agent execution
 */
interface IntermediateStep {
  action: {
    tool: string;
    toolInput: Record<string, unknown>;
    log: string;
    toolCallId: string;
  };
  observation?: string;
}

/**
 * Result from processing event stream
 */
interface AgentResult {
  output: string;
  intermediateSteps?: IntermediateStep[];
}

/**
 * Process langchain event stream and send chunks via SSE
 */
async function processEventStream(
  context: IExecuteFunctions,
  eventStream: AsyncIterable<StreamEvent>,
  itemIndex: number,
  returnIntermediateSteps: boolean = false,
): Promise<AgentResult> {
  const agentResult: AgentResult = {
    output: "",
  };

  if (returnIntermediateSteps) {
    agentResult.intermediateSteps = [];
  }

  // Signal beginning of agent execution
  if (context.sendChunk) {
    await context.sendChunk("begin", itemIndex);
  }

  try {
    for await (const event of eventStream) {

      switch (event.event) {
        case "on_chat_model_stream": {
          // Stream LLM tokens as they arrive
          const chunk = event.data?.chunk as AIMessageChunk;
          if (chunk?.content) {
            const chunkContent = chunk.content;
            let chunkText = "";

            if (Array.isArray(chunkContent)) {
              for (const message of chunkContent) {
                if (message?.type === "text") {
                  chunkText += (message as MessageContentText)?.text;
                }
              }
            } else if (typeof chunkContent === "string") {
              chunkText = chunkContent;
            }

            if (chunkText && context.sendChunk) {
              await context.sendChunk("item", itemIndex, chunkText);
            }

            agentResult.output += chunkText;
          }
          break;
        }

        case "on_chat_model_end":
          // Capture tool calls from LLM response
          if (returnIntermediateSteps && event.data) {
            const chatModelData = event.data as {
              output?: { tool_calls?: any[]; content?: string };
            };
            const output = chatModelData.output;

            if (output?.tool_calls && output.tool_calls.length > 0) {
              for (const toolCall of output.tool_calls) {
                agentResult.intermediateSteps!.push({
                  action: {
                    tool: toolCall.name,
                    toolInput: toolCall.args,
                    log: output.content || `Calling ${toolCall.name}`,
                    toolCallId: toolCall.id || "unknown",
                  },
                });

                // Send tool call info via SSE
                if (context.sendChunk) {
                  await context.sendChunk("item", itemIndex, {
                    type: "tool_call",
                    tool: toolCall.name,
                    input: toolCall.args,
                  });
                }
              }
            }
          }
          break;

        case "on_tool_end":
          // Capture tool execution results
          if (returnIntermediateSteps && event.data && agentResult.intermediateSteps!.length > 0) {
            const toolData = event.data as { output?: string };
            const matchingStep = agentResult.intermediateSteps!.find(
              (step) => !step.observation && step.action.tool === event.name,
            );

            if (matchingStep) {
              matchingStep.observation = toolData.output || "";

              // Send tool result via SSE
              if (context.sendChunk) {
                await context.sendChunk("item", itemIndex, {
                  type: "tool_result",
                  tool: event.name,
                  result: toolData.output,
                });
              }
            }
          }
          break;
      }
    }
  } catch (error) {
    // Send error via SSE
    if (context.sendChunk) {
      await context.sendChunk("error", itemIndex, {
        error: error instanceof Error ? error.message : String(error),
      });
    }
    throw error;
  } finally {
    // Signal end of agent execution
    if (context.sendChunk) {
      await context.sendChunk("end", itemIndex);
    }
  }

  return agentResult;
}

export class Agent extends Node {
  /**
   * Run agent loop with tool calling
   */
  private async runAgentLoop(
    context: IExecuteFunctions,
    model: any,
    messages: any[],
    tools: any[],
    maxIterations: number,
    useStreaming: boolean,
    itemIndex: number
  ): Promise<AgentResult> {
    const result: AgentResult = {
      output: "",
      intermediateSteps: [],
    };

    // Create tool lookup map and log tool details
    const toolMap = new Map<string, any>();
    console.log(`[Agent] Registering ${tools.length} tools:`);
    for (const tool of tools) {
      const toolName = tool.name || tool.constructor?.name || "unknown_tool";
      const toolDescription = tool.description || "No description";
      console.log(`[Agent]   - ${toolName}: ${toolDescription}`);

      // Log tool schema if available
      if (tool.schema) {
        console.log(`[Agent]     Schema fields:`, Object.keys(tool.schema.shape || {}));
      }

      toolMap.set(toolName, tool);
    }

    // Signal beginning
    if (context.sendChunk) {
      await context.sendChunk("begin", itemIndex);
    }

    try {
      for (let iteration = 0; iteration < maxIterations; iteration++) {
        console.log(`[Agent] Iteration ${iteration + 1}/${maxIterations}`);

        // Invoke model
        console.log(`[Agent] Invoking model with ${messages.length} messages`);
        const response = await model.invoke(messages);

        // Debug: log full response structure
        console.log(`[Agent] Response structure:`, {
          hasContent: !!response.content,
          contentType: typeof response.content,
          hasToolCalls: !!response.tool_calls,
          toolCallsType: typeof response.tool_calls,
          responseKeys: Object.keys(response),
        });

        // Check for tool calls
        const toolCalls = response.tool_calls || [];

        console.log(`[Agent] Response tool_calls:`, toolCalls.length > 0 ? toolCalls.map((tc: any) => tc.name) : "none");

        if (toolCalls.length === 0 && response.content) {
          console.log(`[Agent] Response content preview:`,
            typeof response.content === 'string'
              ? response.content.substring(0, 200)
              : JSON.stringify(response.content).substring(0, 200)
          );
        }

        if (toolCalls.length === 0) {
          // No more tool calls - we're done
          const finalContent = typeof response.content === "string"
            ? response.content
            : JSON.stringify(response.content);

          result.output = finalContent;

          // Stream final response if enabled
          if (context.sendChunk && finalContent) {
            await context.sendChunk("item", itemIndex, finalContent);
          }

          break;
        }

        // Add AI message to history
        messages.push(new AIMessage({
          content: response.content || "",
          tool_calls: toolCalls,
        }));

        // Execute each tool call
        for (const toolCall of toolCalls) {
          const toolName = toolCall.name;
          const toolInput = toolCall.args;
          const toolCallId = toolCall.id || `call_${Date.now()}`;

          console.log(`[Agent] Calling tool: ${toolName} with input:`, toolInput);

          // Record intermediate step
          result.intermediateSteps!.push({
            action: {
              tool: toolName,
              toolInput,
              log: `Calling ${toolName}`,
              toolCallId,
            },
          });

          // Send tool call info via SSE
          if (context.sendChunk) {
            await context.sendChunk("item", itemIndex, {
              type: "tool_call",
              tool: toolName,
              input: toolInput,
            });
          }

          // Execute tool
          let toolOutput: string;
          try {
            const tool = toolMap.get(toolName);
            if (!tool) {
              throw new Error(`Tool "${toolName}" not found`);
            }

            const toolResult = await tool.invoke(toolInput);
            toolOutput = typeof toolResult === "string" ? toolResult : JSON.stringify(toolResult);

            console.log(`[Agent] Tool ${toolName} returned:`, toolOutput.substring(0, 200));

            // Record observation
            const lastStep = result.intermediateSteps![result.intermediateSteps!.length - 1];
            if (lastStep) {
              lastStep.observation = toolOutput;
            }

            // Send tool result via SSE
            if (context.sendChunk) {
              await context.sendChunk("item", itemIndex, {
                type: "tool_result",
                tool: toolName,
                result: toolOutput.substring(0, 500), // Truncate for SSE
              });
            }
          } catch (error) {
            toolOutput = `Error executing tool: ${error instanceof Error ? error.message : String(error)}`;
            console.error(`[Agent] Tool ${toolName} failed:`, error);
          }

          // Add tool message to history
          messages.push(new ToolMessage({
            content: toolOutput,
            tool_call_id: toolCallId,
          }));
        }

        // Check if we've reached max iterations
        if (iteration === maxIterations - 1) {
          result.output = "Maximum iterations reached. Agent stopped.";
          if (context.sendChunk) {
            await context.sendChunk("item", itemIndex, result.output);
          }
          break;
        }
      }
    } catch (error) {
      if (context.sendChunk) {
        await context.sendChunk("error", itemIndex, {
          error: error instanceof Error ? error.message : String(error),
        });
      }
      throw error;
    } finally {
      if (context.sendChunk) {
        await context.sendChunk("end", itemIndex);
      }
    }

    return result;
  }

  description: INodeTypeDescription = {
    displayName: "AI Agent",
    name: "@n8n/n8n-nodes-langchain.agent",
    icon: "fa:robot",
    iconColor: "black",
    group: ["transform"],
    version: [1, 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, 1.9, 2, 2.1, 2.2, 3],
    description: "Generates an action plan and executes it. Can use external tools.",
    defaults: {
      name: "AI Agent",
    },
    inputs: [
      "main",
      { type: "ai_languageModel", displayName: "Model", required: true, maxConnections: 1 },
      { type: "ai_languageModel", displayName: "Fallback Model", required: false, maxConnections: 1 },
      { type: "ai_tool", displayName: "Tools", required: false },
      { type: "ai_outputParser", displayName: "Output Parser", required: false, maxConnections: 1 },
      { type: "ai_memory", displayName: "Memory", required: false, maxConnections: 1 },
    ],
    outputs: ["main"],
    properties: [
      {
        displayName: "Prompt Type",
        name: "promptType",
        type: "options",
        default: "define",
        options: [
          { name: "Define Below", value: "define" },
          { name: "Take from Previous Node", value: "auto" },
        ],
      },
      {
        displayName: "Text",
        name: "text",
        type: "string",
        default: "",
        description: "The prompt text for the agent",
      },
      {
        displayName: "Require Specific Output Format",
        name: "hasOutputParser",
        type: "boolean",
        default: false,
      },
      {
        displayName: "Enable Fallback Model",
        name: "needsFallback",
        type: "boolean",
        default: false,
      },
      {
        displayName: "Options",
        name: "options",
        type: "collection",
        default: {},
        options: [
          {
            name: "Max Iterations",
            value: "maxIterations",
            description: "Maximum number of iterations",
          },
          {
            name: "System Message",
            value: "systemMessage",
            description: "System message for the agent",
          },
        ],
      },
    ],
  };

  override async execute(context: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = context.getInputData();
    const returnData: INodeExecutionData[] = [];

    for (let i = 0; i < items.length; i++) {
      const promptType = context.getNodeParameter("promptType", i, "define") as string;
      const text = context.getNodeParameter("text", i, "") as string;
      const options = context.getNodeParameter("options", i, {}) as any;

      // Get connected AI components
      const model = context.getInputConnectionData ? await context.getInputConnectionData("ai_languageModel", i, 0) : null;
      const fallbackModel = context.getInputConnectionData ? await context.getInputConnectionData("ai_languageModel", i, 1) : null;
      const tools = context.getInputConnectionData ? await context.getInputConnectionData("ai_tool", i) : null;
      const outputParser = context.getInputConnectionData ? await context.getInputConnectionData("ai_outputParser", i) : null;
      const memory = context.getInputConnectionData ? await context.getInputConnectionData("ai_memory", i) : null;
      const needsFallback = context.getNodeParameter("needsFallback", i, false) as boolean;

      if (!model) {
        throw new Error(
          "AI Agent requires a connected Language Model. Please connect an LLM node to the ai_languageModel input.",
        );
      }

      if (needsFallback && !fallbackModel) {
        throw new Error(
          "Fallback Model enabled but not connected. Please connect a fallback model or disable the fallback option.",
        );
      }

      // Ensure tools is an array
      const toolsArray = tools ? (Array.isArray(tools) ? tools : [tools]) : [];

      // Prepare input prompt
      const input = promptType === "define" ? text : JSON.stringify(items[i].json);

      if (!input) {
        throw new Error("Input prompt is required. Please provide text or connect previous node data.");
      }

      // Prepare model with tools first, then add fallback
      let workingModel = model;
      let fallbackWithTools = fallbackModel;
      let shouldUseTools = toolsArray.length > 0;

      // First, bind tools to both primary and fallback models
      if (shouldUseTools) {
        console.log(`[Agent] Binding ${toolsArray.length} tools to model`);
        console.log(`[Agent] Model: ${model.modelName || model.model}`);

        try {
          workingModel = model.bindTools(toolsArray);
          console.log(`[Agent] ✓ Tools bound to primary model`);

          // Also bind tools to fallback model if available
          if (needsFallback && fallbackModel) {
            try {
              fallbackWithTools = fallbackModel.bindTools(toolsArray);
              console.log(`[Agent] ✓ Tools bound to fallback model`);
            } catch (fbError) {
              console.warn(`[Agent] ⚠ Failed to bind tools to fallback model, using fallback without tools`);
              fallbackWithTools = fallbackModel;
            }
          }
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : String(error);
          console.warn(`[Agent] ⚠ Failed to bind tools:`, errorMessage);
          console.warn(`[Agent]   Continuing without tools`);
          workingModel = model;
          fallbackWithTools = fallbackModel;
          shouldUseTools = false;
        }
      }

      // Now add fallback after tools are bound
      if (needsFallback && fallbackWithTools) {
        console.log(`[Agent] Configuring fallback model:`, fallbackModel.modelName || fallbackModel.model);
        try {
          workingModel = workingModel.withFallbacks({ fallbacks: [fallbackWithTools] });
          console.log(`[Agent] ✓ Fallback model configured`);
        } catch (error) {
          console.warn(`[Agent] ⚠ Failed to configure fallback:`, error);
          console.warn(`[Agent]   Continuing with primary model only`);
        }
      }

      // Initialize message history
      const messages: any[] = [];

      // Add system message if provided
      const systemMessage = options?.systemMessage;
      if (systemMessage) {
        messages.push(new SystemMessage(systemMessage));
      }

      // Add initial user message
      messages.push(new HumanMessage(input));

      // Check if streaming is available
      const streamingEnabled = context.isStreaming && context.isStreaming();
      const hasStreamEvents = typeof workingModel.streamEvents === 'function';

      let result: AgentResult;

      // If we have tools and model supports them, run the agent loop
      if (shouldUseTools) {
        try {
          result = await this.runAgentLoop(
            context,
            workingModel,
            messages,
            toolsArray,
            options?.maxIterations || 10,
            !!(streamingEnabled && hasStreamEvents),
            i
          );
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : String(error);

          // Check for rate limit error
          if (errorMessage.includes('429') || errorMessage.includes('rate limit') || errorMessage.includes('RATE_LIMIT')) {
            console.error(`[Agent] ⚠ Rate limit error detected:`, errorMessage);
            if (needsFallback && fallbackModel) {
              console.log(`[Agent]   Fallback model should handle this automatically via withFallbacks()`);
            } else {
              console.log(`[Agent]   No fallback model configured - consider adding one to handle rate limits`);
            }
            throw error; // Re-throw to let user know about rate limit
          }

          // If error is about tools not being supported, retry without tools
          if (errorMessage.includes('No endpoints found that support tool use') ||
              errorMessage.includes('does not support tool use') ||
              errorMessage.includes('MODEL_NOT_FOUND')) {
            console.warn(`[Agent] ⚠ Model doesn't support tools (detected during execution)`);
            console.warn(`[Agent]   Retrying without tools...`);

            // Retry without tools, preserving fallback
            if (needsFallback && fallbackModel) {
              workingModel = model.withFallbacks({ fallbacks: [fallbackModel] });
            } else {
              workingModel = model;
            }
            shouldUseTools = false;

            // Fall through to simple LLM call below
            if (streamingEnabled && hasStreamEvents) {
              const eventStream = workingModel.streamEvents(messages, { version: "v2" });
              result = await processEventStream(context, eventStream, i, false);
            } else {
              const response = await workingModel.invoke(messages);
              result = {
                output: typeof response.content === "string" ? response.content : JSON.stringify(response.content),
              };
            }
          } else {
            // Other error - rethrow
            throw error;
          }
        }
      } else {
        // No tools - simple LLM call
        if (streamingEnabled && hasStreamEvents) {
          const eventStream = workingModel.streamEvents(messages, { version: "v2" });
          result = await processEventStream(context, eventStream, i, false);
        } else {
          try {
            const response = await workingModel.invoke(messages);
            result = {
              output: typeof response.content === "string" ? response.content : JSON.stringify(response.content),
            };
          } catch (error) {
            // Wrap the error with more context
            const errorMessage = error instanceof Error ? error.message : String(error);

            // Check for rate limit error
            if (errorMessage.includes('429') || errorMessage.includes('rate limit') || errorMessage.includes('RATE_LIMIT')) {
              console.error(`[Agent] ⚠ Rate limit error detected:`, errorMessage);
              if (needsFallback && fallbackModel) {
                console.log(`[Agent]   Fallback model should handle this automatically via withFallbacks()`);
              } else {
                console.log(`[Agent]   No fallback model configured - consider adding one to handle rate limits`);
              }
            }

            console.error(`[Agent] Error during simple invoke:`, errorMessage);
            throw new Error(`Agent execution failed: ${errorMessage}`);
          }
        }
      }

      // Apply output parser if connected
      let parserError: { message: string; rawOutput?: string } | undefined;
      if (outputParser && result.output) {
        try {
          const parsed = await outputParser.parse(result.output);
          result.output = typeof parsed === "string" ? parsed : JSON.stringify(parsed);
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : String(error);
          console.warn("[Agent] Output parser failed:", errorMessage);

          // Store error for frontend display
          parserError = {
            message: `Output parser failed: ${errorMessage}`,
            rawOutput: result.output.substring(0, 500) + (result.output.length > 500 ? '...' : ''),
          };
          // Continue with unparsed output
        }
      }

      const item: INodeExecutionData = {
        json: {
          output: result.output,
          input,
          intermediateSteps: result.intermediateSteps,
          metadata: {
            model: model.constructor?.name || "Unknown",
            maxIterations: options?.maxIterations || 10,
            streamingEnabled,
            toolsConnected: toolsArray.length,
            toolsUsed: result.intermediateSteps?.length || 0,
            hasOutputParser: !!outputParser,
            hasMemory: !!memory,
            parserError,
          },
        },
      };

      returnData.push(item);
    }

    return [returnData];
  }
}
