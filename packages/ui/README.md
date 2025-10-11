# VibeFlow UI

**Visual workflow editor** - Modern React interface for building and managing AI-powered workflows.

## Features

- 🎨 **Canvas Editor** - Drag-and-drop node-based workflow builder
- 🔄 **Real-time Sync** - WebSocket updates across multiple clients
- 💻 **Code Editor** - Monaco editor for node parameters
- 🔍 **Execution Monitor** - Live execution status and debugging
- 📊 **Git Integration** - Commit workflows with AI-generated messages
- 🎭 **Theme Support** - Light and dark mode
- 🚀 **Hot Reload** - Instant updates during development

## Tech Stack

- **React 19** - Latest React with concurrent features
- **TypeScript** - Type-safe development
- **TailwindCSS 4** - Modern utility-first CSS
- **shadcn/ui** - Beautiful, accessible component primitives
- **Preact Signals** - High-performance reactive state
- **Zustand** - Lightweight state management
- **Monaco Editor** - VS Code editor for code nodes
- **React Flow** - Node-based workflow visualization (future)

## Quick Start

### 1. Installation

```bash
cd packages/ui
bun install
```

### 2. Configuration

Create `.env` file:

```bash
VITE_CONFIG_API=http://localhost:7575
VITE_CORE_API=http://localhost:7576
VITE_SECRETS_API=http://localhost:7577
```

### 3. Run Development Server

```bash
bun dev
```

Open browser at `http://localhost:7574`

## Project Structure

```
packages/ui/
├── src/
│   ├── components/
│   │   ├── app/              # Main app components
│   │   │   ├── FlowEditor.tsx
│   │   │   ├── NodeEditor.tsx
│   │   │   └── Canvas.tsx
│   │   ├── ui/               # shadcn/ui components
│   │   └── VibeFlow.tsx      # Main layout
│   ├── store/                # Zustand stores
│   │   ├── flows.ts
│   │   ├── executions.ts
│   │   └── secrets.ts
│   ├── lib/                  # Utilities
│   │   ├── api.ts
│   │   └── websocket.ts
│   └── App.tsx
├── index.html
└── vite.config.ts
```

## Key Components

### FlowEditor

Main workflow canvas with node editor:

```tsx
import { FlowEditor } from "@/components/app/FlowEditor";

function App() {
  return <FlowEditor flowId="my-workflow" />;
}
```

**Features:**

- Canvas-based node placement
- Connection lines between nodes
- Real-time collaboration
- Undo/redo support
- Auto-save

### NodeEditor

Edit node parameters with Monaco editor:

```tsx
import { NodeEditor } from "@/components/app/NodeEditor";

function EditNode() {
  return (
    <NodeEditor
      nodeId="node-123"
      nodeType="n8n-nodes-base.code"
      parameters={parameters}
      onChange={handleChange}
    />
  );
}
```

**Features:**

- Syntax highlighting
- Auto-completion
- Type checking (TypeScript)
- Multi-line editing

### ExecutionMonitor

Monitor workflow executions in real-time:

```tsx
import { ExecutionMonitor } from "@/components/app/ExecutionMonitor";

function Monitor() {
  return <ExecutionMonitor executionId="exec_123" />;
}
```

**Features:**

- Live execution status
- Node output preview
- Error highlighting
- LLM streaming output

## State Management

### Zustand Stores

#### Flows Store

```tsx
import { useFlows, useCreateFlow, useUpdateFlow } from "@/store/flows";

function FlowsList() {
  const { data: flows, isLoading } = useFlows();
  const createFlow = useCreateFlow();

  const handleCreate = () => {
    createFlow.mutate({ name: "New Workflow" });
  };

  return (
    <div>
      {flows?.map(flow => (
        <div key={flow.id}>{flow.name}</div>
      ))}
    </div>
  );
}
```

#### Executions Store

```tsx
import { useExecutions, useExecutionDetails } from "@/store/executions";

function ExecutionsList() {
  const { data: executions } = useExecutions();
  const { data: details } = useExecutionDetails("exec_123");

  return (
    <div>
      {executions?.map(exec => (
        <div key={exec.id}>{exec.status}</div>
      ))}
    </div>
  );
}
```

#### Secrets Store

```tsx
import { useSecrets, useCreateSecret } from "@/store/secrets";

function SecretsPage() {
  const { data: secrets } = useSecrets();
  const createSecret = useCreateSecret();

  const handleCreate = (key: string, value: string) => {
    createSecret.mutate({ key, value });
  };

  return (
    <div>
      {secrets?.map(secret => (
        <div key={secret.key}>
          {secret.key}: {secret.maskedValue}
        </div>
      ))}
    </div>
  );
}
```

### Preact Signals

For high-performance reactive state:

```tsx
import { signal } from "@preact/signals-react";
import { useSignals } from "@preact/signals-react/runtime";

const count = signal(0);

function Counter() {
  useSignals();
  return (
    <div>
      <p>Count: {count.value}</p>
      <button onClick={() => count.value++}>Increment</button>
    </div>
  );
}
```

## WebSocket Integration

### Real-time Updates

```tsx
import { useWebSocket } from "@/lib/websocket";

function WorkflowEditor({ flowId }: { flowId: string }) {
  useWebSocket(`ws://localhost:7575/ws`, {
    onMessage: (event) => {
      const { type, workflowId, data } = JSON.parse(event.data);

      if (type === "config-updated" && workflowId === flowId) {
        // Update UI with new config
        console.log("Workflow updated:", data);
      }
    },
    onOpen: (ws) => {
      // Subscribe to workflow changes
      ws.send(JSON.stringify({
        type: "subscribe",
        workflowId: flowId
      }));
    }
  });

  return <div>Workflow Editor</div>;
}
```

### Execution Streaming

```tsx
function ExecutionStream({ executionId }: { executionId: string }) {
  const [chunks, setChunks] = useState<string[]>([]);

  useEffect(() => {
    const eventSource = new EventSource(
      `http://localhost:7576/sse/execution/${executionId}`
    );

    eventSource.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (data.type === "chunk") {
        setChunks(prev => [...prev, data.chunk]);
      }
    };

    return () => eventSource.close();
  }, [executionId]);

  return <div>{chunks.join("")}</div>;
}
```

## Styling

### TailwindCSS

Use Tailwind utility classes:

```tsx
<div className="flex items-center gap-2 p-4 bg-background">
  <Button variant="outline" size="sm">Click me</Button>
</div>
```

### Theme Support

Automatically adapts to system theme:

```css
/* Light theme (default) */
.card {
  background: rgba(255, 255, 255, 0.7);
  color: #000;
}

/* Dark theme */
@media (prefers-color-scheme: dark) {
  .card {
    background: rgba(28, 28, 30, 0.7);
    color: #fff;
  }
}
```

### CSS Variables

```css
:root {
  --background: 0 0% 100%;
  --foreground: 222.2 84% 4.9%;
  --primary: 222.2 47.4% 11.2%;
}

@media (prefers-color-scheme: dark) {
  :root {
    --background: 222.2 84% 4.9%;
    --foreground: 210 40% 98%;
    --primary: 210 40% 98%;
  }
}
```

## Building for Production

```bash
# Build
bun run build

# Preview production build
bun run preview
```

Output in `dist/` directory.

## Development

### Hot Module Replacement

Vite provides instant HMR - changes reflect immediately without full reload.

### Type Checking

```bash
# Run TypeScript type checker
bun run tsc --noEmit
```

### Linting

```bash
# ESLint (if configured)
bun run lint
```

## API Integration

### Config API (Port 7575)

```typescript
import { api } from "@/lib/api";

// Get workflows
const workflows = await api.get("/configs");

// Update workflow
await api.patch(`/configs/${flowId}`, { nodes: [...] });

// Create node
await api.post(`/configs/${flowId}/nodes`, nodeData);
```

### Core API (Port 7576)

```typescript
// Get executions
const executions = await api.get("/api/executions");

// Get execution details
const details = await api.get(`/api/executions/${executionId}`);

// Stop execution
await api.post(`/api/executions/${executionId}/stop`);
```

### Secrets API (Port 7577)

```typescript
// List secrets (masked)
const secrets = await api.get("/api/secrets");

// Create secret
await api.post("/api/secrets", { key, value });

// Delete secret
await api.delete(`/api/secrets/${key}`);
```

## Keyboard Shortcuts

| Shortcut | Action |
|----------|--------|
| `Cmd/Ctrl + S` | Save workflow |
| `Cmd/Ctrl + Z` | Undo |
| `Cmd/Ctrl + Shift + Z` | Redo |
| `Delete` | Delete selected node |
| `Cmd/Ctrl + Backspace` | Confirm deletion |
| `Esc` | Cancel/close dialog |

## Troubleshooting

### Port Already in Use

```bash
# Kill process on port 7574
lsof -ti:7574 | xargs kill -9
```

### API Connection Failed

Check that backend services are running:

```bash
# Check config server
curl http://localhost:7575/status

# Check core server
curl http://localhost:7576/status

# Check secrets server
curl http://localhost:7577/api/secrets
```

### WebSocket Connection Refused

Ensure WebSocket server is accessible:

```bash
# Test WebSocket
wscat -c ws://localhost:7575/ws
```

## License

Licensed under Elastic License 2.0. See [LICENSE](../../LICENSE) for details.
