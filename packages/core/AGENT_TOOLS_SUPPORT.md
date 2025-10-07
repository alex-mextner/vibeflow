# AI Agent Tool Support Implementation

## Overview

Implemented full support for AI Agent nodes to use external tools (like Brave Search, calculators, APIs, etc.) through LangChain's tool calling mechanism.

## What Was Fixed

### Problem
Agent nodes were **not using connected tools** even though they were properly configured in workflows. The agent would only call the LLM directly without utilizing available tools.

**Root Cause:** Agent.ts only retrieved `ai_languageModel` connection and never checked for `ai_tool` connections, resulting in tools being ignored.

### Solution
Implemented complete tool calling loop following LangChain best practices:

1. **Retrieve all AI connections** (tools, output parsers, memory)
2. **Bind tools to model** using `.bindTools()`
3. **Run agent loop** with iterative tool calling
4. **Apply output parser** if connected

## Implementation Details

### Agent.ts Changes

#### 1. Get AI Connections
```typescript
const model = await context.getInputConnectionData("ai_languageModel", i);
const tools = await context.getInputConnectionData("ai_tool", i);
const outputParser = await context.getInputConnectionData("ai_outputParser", i);
const memory = await context.getInputConnectionData("ai_memory", i);
```

#### 2. Bind Tools to Model
```typescript
const toolsArray = tools ? (Array.isArray(tools) ? tools : [tools]) : [];
let workingModel = model;
if (toolsArray.length > 0) {
  workingModel = model.bindTools(toolsArray);
}
```

#### 3. Run Agent Loop
New method `runAgentLoop()`:
- Maintains message history (System, Human, AI, Tool messages)
- Invokes model and checks for `tool_calls`
- Executes each tool and adds results to message history
- Continues until max iterations or no more tool calls
- Sends real-time updates via SSE chunks

#### 4. Apply Output Parser
```typescript
if (outputParser && result.output) {
  const parsed = await outputParser.parse(result.output);
  result.output = typeof parsed === "string" ? parsed : JSON.stringify(parsed);
}
```

## Architecture

```
Workflow Config
     |
     v
WorkflowExecutor.prepareAIConnections()  <-- Already collected tools correctly
     |
     v
ExecutionContext.getInputConnectionData()  <-- Already returned tools correctly
     |
     v
Agent.execute()  <-- NOW USES TOOLS! (was ignoring them before)
     |
     v
Agent.runAgentLoop()  <-- NEW: Tool calling loop
     |
     +---> model.bindTools(toolsArray)
     |
     +---> for each iteration:
           +---> model.invoke(messages)
           +---> if tool_calls exist:
                 +---> execute each tool
                 +---> add ToolMessage to history
                 +---> continue loop
           +---> else: done
```

## Supported Tools

Any n8n-compatible tool node, including:

- **Brave Search** (`@brave/n8n-nodes-brave-search`)
- **Playwright** (`n8n-nodes-playwright-scripts`)
- **Custom tools** with `supplyData()` method

Tools are auto-loaded from `node_modules` if they have `n8n.nodes` field in package.json.

## Example Workflow

```json
{
  "nodes": [
    {
      "id": "llm-1",
      "type": "@n8n/n8n-nodes-langchain.lmChatOpenRouter",
      "parameters": { "model": "qwen/qwq-32b-preview:free" }
    },
    {
      "id": "brave-1",
      "type": "@brave/n8n-nodes-brave-search.braveSearchTool",
      "parameters": { "count": 5 }
    },
    {
      "id": "agent-1",
      "type": "@n8n/n8n-nodes-langchain.agent",
      "parameters": {
        "text": "Search for {{ $json.topic }} and summarize findings",
        "options": { "maxIterations": 10 }
      }
    }
  ],
  "connections": {
    "OpenRouter Chat Model": {
      "ai_languageModel": [[{ "node": "AI Agent", "type": "ai_languageModel" }]]
    },
    "Brave Search": {
      "ai_tool": [[{ "node": "AI Agent", "type": "ai_tool" }]]
    }
  }
}
```

## Testing

### Unit Test
```bash
bun run test-agent-unit.ts
```

Verifies:
- ✅ Tools are retrieved from connections
- ✅ Tools are bound to model
- ✅ Agent loop starts iteration
- ✅ Tool calling mechanism works

### Integration Test
See `test-agent-with-tools.ts` for full workflow test with real API calls.

## Streaming Support

Agent sends real-time updates during execution:

```typescript
// Beginning of execution
await context.sendChunk("begin", itemIndex);

// Tool call
await context.sendChunk("item", itemIndex, {
  type: "tool_call",
  tool: toolName,
  input: toolInput,
});

// Tool result
await context.sendChunk("item", itemIndex, {
  type: "tool_result",
  tool: toolName,
  result: toolOutput,
});

// Final output
await context.sendChunk("item", itemIndex, finalContent);

// End of execution
await context.sendChunk("end", itemIndex);
```

## Output Metadata

Agent now includes detailed metadata:

```json
{
  "output": "Final agent response...",
  "intermediateSteps": [
    {
      "action": {
        "tool": "brave_search",
        "toolInput": { "query": "langchain" },
        "log": "Calling brave_search",
        "toolCallId": "call_123"
      },
      "observation": "{\"results\": [...]}"
    }
  ],
  "metadata": {
    "model": "ChatOpenAI",
    "maxIterations": 10,
    "streamingEnabled": true,
    "toolsConnected": 1,
    "toolsUsed": 1,
    "hasOutputParser": false,
    "hasMemory": false
  }
}
```

## Next Steps

- [ ] Add Memory support (`ai_memory` connections)
- [ ] Implement streaming for tool execution results
- [ ] Add retry logic for failed tool calls
- [ ] Support parallel tool execution
- [ ] Add tool call cost tracking

## References

- [LangChain Tool Calling](https://js.langchain.com/docs/modules/agents/agent_types/)
- [N8N AI Agent Documentation](https://docs.n8n.io/integrations/builtin/cluster-nodes/root-nodes/n8n-nodes-langchain.agent/)
- [Brave Search N8N Node](https://www.npmjs.com/package/@brave/n8n-nodes-brave-search)
