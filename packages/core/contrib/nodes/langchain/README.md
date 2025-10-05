# LangChain Nodes for Vibeflow

LangChain integration based on n8n's implementation, adapted for Vibeflow with **optional** Langfuse tracing.

## Features

- **LLM Providers**: OpenRouter (100+ models), HuggingFace
- **Optional Langfuse**: Works with or without tracing
- **Chain Support**: Basic LLM chains with template variables

## Available Nodes

### LLM Nodes

#### OpenRouter LLM

Connect to 100+ models via OpenRouter API:

- OpenAI (GPT-4, GPT-3.5)
- Anthropic (Claude 3)
- Google (Gemini)
- Meta (Llama)
- And many more

**Configuration:**

- Model selection
- Temperature (0-2), Max Tokens, Top P
- Frequency/Presence penalties
- Response format (text/JSON)
- Timeout & retries

#### HuggingFace LLM

Connect to HuggingFace Inference API:

- Mistral, Llama models
- Custom inference endpoints

**Configuration:**

- Model ID (e.g., `mistralai/Mistral-7B-v0.1`)
- Custom endpoint URL support
- Temperature, Max Tokens, Top P, Top K

### Chain Nodes

#### Basic LLM Chain

Send prompts to connected LLM

**Inputs:**

- `main`: Input items
- `ai_languageModel`: LLM model connection

**Features:**

- Template variables: `{{$json.fieldName}}`
- System message support
- Error handling with continueOnFail

## Usage Example

```typescript
import { OpenRouterLlm, ChainLlm } from './contrib/nodes/langchain';

// Workflow structure
const workflow = {
  nodes: [
    { id: '1', name: 'Input', type: 'manualTrigger' },
    {
      id: '2',
      name: 'OpenRouter LLM',
      type: 'openRouterLlm',
      parameters: { model: 'openai/gpt-4-turbo' },
      credentials: { openRouterApi: { id: 'cred-1' } }
    },
    {
      id: '3',
      name: 'LLM Chain',
      type: 'chainLlm',
      parameters: {
        prompt: 'Summarize: {{$json.text}}',
        options: { systemMessage: 'You are a helpful assistant.' }
      }
    }
  ],
  connections: {
    'Input': {
      main: [[{ node: 'LLM Chain', type: 'main', index: 0 }]]
    },
    'OpenRouter LLM': {
      ai_languageModel: [[{ node: 'LLM Chain', type: 'ai_languageModel', index: 0 }]]
    }
  }
};
```

## Langfuse Integration (OPTIONAL)

Langfuse is **NOT required** - nodes work perfectly without it.

### Option 1: Disabled (Default)

No configuration needed! Just use the nodes without Langfuse:

```bash
# Explicitly disable if needed:
LANGFUSE_TRACING_ENABLED=false
```

### Option 2: Cloud Langfuse (Easiest for tracing)

1. Sign up at [cloud.langfuse.com](https://cloud.langfuse.com) (free tier available)
2. Get API keys from dashboard
3. Set environment variables:

```bash
LANGFUSE_PUBLIC_KEY=pk-lf-...
LANGFUSE_SECRET_KEY=sk-lf-...
# LANGFUSE_HOST is optional - defaults to cloud.langfuse.com
```

### Option 3: Self-hosted Langfuse (Full control + privacy)

Run Langfuse locally in Docker:

```bash
# Start Langfuse stack
docker compose -f docker-compose.langfuse.yml up -d

# Access UI at http://localhost:3000
# Create account and get API keys

# Configure vibeflow
LANGFUSE_HOST=http://localhost:3000
LANGFUSE_PUBLIC_KEY=<from UI>
LANGFUSE_SECRET_KEY=<from UI>
```

**Production recommendations:**

- Change secrets in `docker-compose.langfuse.yml` (NEXTAUTH_SECRET, SALT, ENCRYPTION_KEY)
- Use managed PostgreSQL with backups
- See [Langfuse docs](https://langfuse.com/self-hosting) for Kubernetes setup

### What Langfuse Tracks (when enabled)

- ✅ All prompts & responses
- ✅ Token usage & estimated costs
- ✅ Latency & performance metrics
- ✅ Errors with full context
- ✅ Custom metadata per trace
- ✅ Multi-step chains visualization

## Dependencies

```bash
bun add langchain @langchain/core @langchain/openai @langchain/community @langfuse/langchain
```

- `langchain` - Core LangChain library
- `@langchain/core` - LangChain types
- `@langchain/openai` - OpenAI-compatible models (for OpenRouter)
- `@langchain/community` - HuggingFace integration
- `@langfuse/langchain` - Optional tracing (gracefully disabled if not configured)

## Credentials Setup

### OpenRouter API

1. Sign up at [openrouter.ai](https://openrouter.ai)
2. Create API key
3. Add credential in vibeflow with:
   - **API Key**: Your OpenRouter key
   - **Base URL**: `https://openrouter.ai/api/v1` (auto-filled)

### HuggingFace API

1. Get token from [huggingface.co/settings/tokens](https://huggingface.co/settings/tokens)
2. Add credential with API key

## File Structure

```
packages/core/contrib/nodes/langchain/
├── chain/
│   └── ChainLlm.ts           # Basic LLM Chain node
├── credentials/
│   ├── HuggingFaceApi.ts     # HuggingFace credentials
│   └── OpenRouterApi.ts      # OpenRouter credentials
├── llm/
│   ├── HuggingFaceLlm.ts     # HuggingFace LLM node
│   └── OpenRouterLlm.ts      # OpenRouter LLM node
├── utils/
│   └── LangfuseTracing.ts    # Optional Langfuse callback
├── example.ts                # Usage examples
├── index.ts                  # Exports
└── README.md                 # This file
```

## Differences from n8n

| Feature | n8n | Vibeflow |
|---------|-----|----------|
| Tracing | N8nLlmTracing (mandatory) | **LangfuseTracing (optional)** |
| Providers | 15+ LLM providers | **OpenRouter + HuggingFace only** |
| Vector Stores | ✅ Pinecone, Qdrant, etc | ❌ Not implemented |
| Agents | ✅ Full agent support | ❌ Not implemented |
| Tools | ✅ 10+ tools | ❌ Not implemented |
| Memory | ✅ Multiple backends | ❌ Not implemented |
| Complexity | High (150+ nodes) | **Minimal (core features only)** |

## Roadmap

Copy from n8n when needed:

- [ ] **Agents** - AI agents with tool usage
- [ ] **Tools** - Calculator, HTTP Request, Workflow
- [ ] **Memory** - Buffer, Redis, PostgreSQL
- [ ] **Vector Stores** - Pinecone, Qdrant, In-Memory
- [ ] **Document Loaders** - PDF, CSV, JSON
- [ ] **Text Splitters** - Recursive, Token-based
- [ ] **Output Parsers** - Structured, Auto-fixing
- [ ] **More Providers** - Anthropic direct, Gemini, Azure

## Credits

Based on n8n's `@n8n/n8n-nodes-langchain`:

- Repository: [n8n-io/n8n](https://github.com/n8n-io/n8n)
- Architecture and patterns copied
- Simplified and made Langfuse optional
