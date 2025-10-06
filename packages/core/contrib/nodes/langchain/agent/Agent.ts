/**
 * AI Agent Node - with streaming support for iteration tracking
 * Based on n8n's AI Agent
 */

import type { AIMessageChunk, MessageContentText } from "@langchain/core/messages";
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
    inputs: ["main"],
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

      // Get connected LLM model
      const model = context.getInputConnectionData ? await context.getInputConnectionData("ai_languageModel", i) : null;

      if (!model) {
        throw new Error(
          "AI Agent requires a connected Language Model. Please connect an LLM node to the ai_languageModel input.",
        );
      }

      // Prepare input prompt
      const input = promptType === "define" ? text : JSON.stringify(items[i].json);

      if (!input) {
        throw new Error("Input prompt is required. Please provide text or connect previous node data.");
      }

      // Check if streaming is available
      const streamingEnabled = context.isStreaming && context.isStreaming();
      const hasStreamEvents = typeof model.streamEvents === 'function';

      let result: AgentResult;

      if (streamingEnabled && hasStreamEvents) {
        // Use streaming with iteration tracking
        // streamEvents expects input directly, not wrapped in object
        const eventStream = model.streamEvents(input, { version: "v2" });

        result = await processEventStream(context, eventStream, i, options?.returnIntermediateSteps ?? true);
      } else {
        // Fallback to simple invoke (no streaming)
        const response = await model.invoke(input);

        result = {
          output: typeof response.content === "string" ? response.content : JSON.stringify(response.content),
        };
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
          },
        },
      };

      returnData.push(item);
    }

    return [returnData];
  }
}
