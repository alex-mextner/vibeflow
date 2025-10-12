# VibeFlow - AI-Powered Workflow Runner

**ВАЖНО:** VibeFlow - это **не N8N**, а собственный n8n-совместимый workflow runner. Это независимый проект, использующий формат конфигов совместимый с n8n для переиспользования существующих нод, но с собственной реализацией.

VibeFlow is a comprehensive workflow runner interface built with React and TypeScript, inspired by N8N, NodeRED, and Make.com. It provides a visual, low-code platform for creating and managing AI-powered workflows.

## Architecture

**@repo/config** - Абстракция поверх n8n-совместимого конфига workflow. Предоставляет HTTP API и WebSocket для CRUD операций над нодами, связями, валидации графа. **Connections используют node names (не IDs) в качестве ключей** согласно n8n спецификации.

**@repo/core** - Workflow execution engine, который выполняет n8n-совместимые конфиги с поддержкой встроенных и внешних нод. Собственная реализация раннера.

**@repo/ui** - React-приложение с визуальным редактором workflow. Показывает ноды, связи, поддерживает real-time обновления через WebSocket от @repo/config.

## UI Guidelines

### Theme Support

The UI supports both light and dark themes using CSS `@media (prefers-color-scheme: dark)`:

- **Light theme**: Default, uses light backgrounds and dark text
- **Dark theme**: Automatically applied based on system preferences

When writing CSS, always provide both theme variants:

```css
/* Light theme (default) */
.element {
  background: rgba(255, 255, 255, 0.7);
  color: #000;
}

/* Dark theme */
@media (prefers-color-scheme: dark) {
  .element {
    background: rgba(28, 28, 30, 0.7);
    color: #fff;
  }
}
```

Common colors:

- Light theme backgrounds: `#fff`, `rgba(255, 255, 255, 0.7)`
- Dark theme backgrounds: `#1c1c1e`, `rgba(28, 28, 30, 0.7)`
- Use `backdrop-filter: blur(20px)` for frosted glass effects

Prefer using css variables and Tailwind classes for consistency.

### Styling Best Practices

**IMPORTANT:** Avoid excessive inline styles in React components. Extract styles to CSS files for better maintainability and reusability.

❌ **Bad - Too many inline styles:**
```tsx
<button
  style={{
    width: "40px",
    height: "40px",
    borderRadius: "50%",
    background: "linear-gradient(...)",
    border: "2px solid rgba(255,255,255,0.5)",
    cursor: "pointer",
    transition: "transform 0.1s, border 0.1s",
    // ... many more styles
  }}
>
```

✅ **Good - CSS classes:**
```tsx
// Component
<button className="color-picker-button random">

// CSS file
.color-picker-button {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  cursor: pointer;
  transition: transform 0.1s, border 0.1s;
}

.color-picker-button.random {
  background: linear-gradient(...);
  border: 2px solid rgba(255,255,255,0.5);
}
```

**When to use inline styles:**
- Dynamic values that change at runtime (e.g., `style={{ background: userColor }}`)
- One-off positioning adjustments
- Performance-critical animations

**When to use CSS files:**
- Reusable component styles
- Multiple style properties for the same element
- Hover, focus, active states
- Media queries and responsive design

### Dialogs and Alerts

**IMPORTANT:** Never use native `alert()`, `confirm()`, or `window.alert()`/`window.confirm()` in the UI.

Always use shadcn/ui `AlertDialog` component instead.

**Language:** All UI text, including dialog titles and descriptions, must be in **English**. Do not use Russian or other languages in the UI.

❌ **Bad - Russian text:**

```tsx
<AlertDialogTitle>Ошибка</AlertDialogTitle>
<AlertDialogDescription>
  Вы уверены что хотите отменить сохранение?
</AlertDialogDescription>
```

✅ **Good - English text:**

```tsx
<AlertDialogTitle>Error</AlertDialogTitle>
<AlertDialogDescription>
  Are you sure you want to cancel save?
</AlertDialogDescription>
```

**Example dialog patterns:**

```tsx
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

// For confirmation dialogs
<AlertDialog open={dialogOpen} onOpenChange={setDialogOpen}>
  <AlertDialogContent>
    <AlertDialogHeader>
      <AlertDialogTitle>Confirm Action</AlertDialogTitle>
      <AlertDialogDescription>
        Are you sure you want to proceed?
      </AlertDialogDescription>
    </AlertDialogHeader>
    <AlertDialogFooter>
      <AlertDialogCancel>Cancel</AlertDialogCancel>
      <AlertDialogAction onClick={handleConfirm}>Confirm</AlertDialogAction>
    </AlertDialogFooter>
  </AlertDialogContent>
</AlertDialog>

// For error/info dialogs
<AlertDialog open={errorDialogOpen} onOpenChange={setErrorDialogOpen}>
  <AlertDialogContent>
    <AlertDialogHeader>
      <AlertDialogTitle>Error</AlertDialogTitle>
      <AlertDialogDescription>{errorMessage}</AlertDialogDescription>
    </AlertDialogHeader>
    <AlertDialogFooter>
      <AlertDialogAction>OK</AlertDialogAction>
    </AlertDialogFooter>
  </AlertDialogContent>
</AlertDialog>
```

### Keyboard Shortcuts for Dialogs

All confirmation dialogs (delete, discard changes, etc.) should support `Cmd+Backspace` (or `Ctrl+Backspace` on Windows/Linux) to confirm the action:

```tsx
useHotkeys(
  "mod+backspace",
  (e) => {
    e.preventDefault();
    if (dialogOpen) {
      handleConfirm();
    }
  },
  { enableOnFormTags: true },
  [dialogOpen]
);
```

## Features

### 🎨 Modern UI Design

- Clean, professional interface matching the Figma design
- Responsive layout with proper component spacing
- Material Design-inspired components
- Custom CSS styling for precise visual control

### 🔧 Core Components

#### MenuBar

- Navigation sidebar with workflow organization
- Hierarchical menu structure (Dashboard, Flows, Executions, etc.)
- Badge notifications for active flows
- Settings and auxiliary menu sections

#### Workflow Canvas

- Visual node-based workflow editor
- Drag-and-drop node placement
- Connection lines between workflow nodes
- Dotted background grid for alignment

#### Node Types

1. **BasicNode** - Standard workflow nodes (Webhook, Timer, Send Message)
2. **AIAgentNode** - AI-powered processing nodes with multiple connection points
3. **Mashroom Connectors** - Input/output connection points with labels

#### AI Assistant Panel

- Floating AI assistant window
- Natural language workflow creation
- Search functionality with voice input
- Quick action suggestions

#### Toolbars

- Top app bar with flow controls and user actions
- Bottom toolbar with drawing tools and hotkeys
- Toggle switches for flow enable/disable
- Commit and version control buttons

### 🤖 AI Integration

- AI Agent nodes with multiple capabilities:
  - LLM integration
  - Memory/memo functionality
  - Tool connections
  - Format processing
  - Prompt handling

### 🔗 Workflow Features

- Visual connection system between nodes
- Multiple input/output points per node
- Badge notifications for data flow
- Real-time workflow execution status

### 🎯 Technical Implementation

#### Built With

- **React 19** - Modern React with hooks
- **TypeScript** - Type-safe development
- **Bun** - Fast runtime and package manager
- **Tailwind CSS** - Utility-first styling
- **Lucide React** - Icon system
- **Radix UI** - Accessible component primitives

#### Component Structure

```plain
src/components/
├── VibeFlow.tsx          # Main workflow interface
├── VibeFlow.css          # Component-specific styles
└── ui/                   # Reusable UI components
    ├── button.tsx
    ├── input.tsx
    ├── card.tsx
    └── ...
```

#### Key Features

- **Responsive Design** - Adapts to different screen sizes
- **Accessibility** - ARIA labels and keyboard navigation
- **Performance** - Optimized rendering and state management
- **Extensibility** - Modular component architecture

### 🚀 Usage

```tsx
import { VibeFlow } from './components/VibeFlow';

function App() {
  return <VibeFlow />;
}
```

### 🎨 Styling

The component uses a combination of:

- Custom CSS for precise layout control
- Beautiful system font stack (no Google Fonts dependency)
- Tailwind utilities for responsive design
- CSS variables for theming
- Modern CSS features (Grid, Flexbox, etc.)

**Font Stack:** Uses optimized system fonts for better performance:

```css
font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans", Helvetica, Arial, sans-serif, "Apple Color Emoji", "Segoe UI Emoji";
```

### 🔧 Customization

- Modify `VibeFlow.css` for visual customization
- Extend node types by adding new variants
- Customize the AI assistant panel functionality
- Add new toolbar actions and hotkeys

### 📱 Responsive Behavior

- Hides AI panel on smaller screens
- Adjusts canvas size dynamically
- Maintains usability across devices
- Proper touch support for mobile devices

### 🎯 Future Enhancements

- Real workflow execution engine
- Database integration for workflow storage
- Advanced AI model integration
- Collaborative editing features
- Plugin system for custom nodes
- Export/import functionality

This implementation provides a solid foundation for building a production-ready workflow automation platform with modern web technologies and AI capabilities.

## Code Style

### Dynamic Imports

**IMPORTANT:** Avoid using dynamic `await import()` unless absolutely necessary.

❌ **Bad - Unnecessary dynamic import:**
```ts
async function myFunction() {
  const { join } = await import('node:path');
  return join('a', 'b');
}
```

✅ **Good - Static import at the top:**
```ts
import { join } from 'node:path';

function myFunction() {
  return join('a', 'b');
}
```

**When dynamic imports ARE acceptable:**
- Loading external plugins/nodes at runtime (e.g., NodeLoader loading npm packages)
- Code splitting in frontend (lazy loading React components)
- Platform-specific modules that may not exist

**Why avoid dynamic imports:**
- Harder to track dependencies and dead code
- Breaks tree-shaking and bundler optimizations
- Performance overhead (module resolution at runtime)
- Type checking becomes less reliable

## Language

**IMPORTANT:** All documentation, code comments, and UI text must be in **English only**. Russian is only allowed in direct communication with the user (chat messages).

## Development Server

**IMPORTANT:** The dev server is always running in watch mode. NEVER attempt to start or restart the server yourself.

- DO NOT run `npm run dev`, `bun run dev`, or any other dev server commands
- The server automatically picks up file changes in watch mode
- If there are issues with the server, ask the programmer to restart it manually

## Use Bun instead of Node.js

- Use `bun <file>` instead of `node <file>` or `ts-node <file>`
- Use `bun test` instead of `jest` or `vitest`
- Use `bun build <file.html|file.ts|file.css>` instead of `webpack` or `esbuild`
- Use `bun install` instead of `npm install` or `yarn install` or `pnpm install`
- Use `bun run <script>` instead of `npm run <script>` or `yarn run <script>` or `pnpm run <script>`
- Bun automatically loads .env, so don't use dotenv.

## APIs

- `Bun.serve()` supports WebSockets, HTTPS, and routes. Don't use `express`.
- `bun:sqlite` for SQLite. Don't use `better-sqlite3`.
- `Bun.redis` for Redis. Don't use `ioredis`.
- `Bun.sql` for Postgres. Don't use `pg` or `postgres.js`.
- `WebSocket` is built-in. Don't use `ws`.
- Prefer `Bun.file` over `node:fs`'s readFile/writeFile
- Bun.$`ls` instead of execa.
- Use bun instead of node, npm, yarn, pnpm, jest, vitest, ts-node.

For more information, read the Bun API docs in `node_modules/bun-types/docs/**.md`.

## Testing

Use `bun test` to run tests.

```ts#index.test.ts
import { test, expect } from "bun:test";

test("hello world", () => {
  expect(1).toBe(1);
});
```

## Frontend

Use `vite`. HTML imports fully support React, CSS, Tailwind.

HTML files can import .tsx, .jsx or .js files directly and Bun's bundler will transpile & bundle automatically. `<link>` tags can point to stylesheets and Bun's CSS bundler will bundle.

## Signals stage manager

Signals
Signals is a performant state management library with two primary goals:

Make it as easy as possible to write business logic for small up to complex apps. No matter how complex your logic is, your app updates should stay fast without you needing to think about it. Signals automatically optimize state updates behind the scenes to trigger the fewest updates necessary. They are lazy by default and automatically skip signals that no one listens to.
Integrate into frameworks as if they were native built-in primitives. You don't need any selectors, wrapper functions, or anything else. Signals can be accessed directly and your component will automatically re-render when the signal's value changes.
Read the announcement post to learn more about which problems signals solves and how it came to be.

Core API
signal(initialValue)
signal.peek()
computed(fn)
effect(fn)
batch(fn)
untracked(fn)
React Integration
Babel Transform
useSignals hook
Hooks
Using signals with React's SSR APIs
Rendering optimizations
Utility Components and Hooks
Show Component
For Component
Additional Hooks
useLiveSignal
useSignalRef
Limitations

### React Integration

The React integration can be installed via:

```bash
npm install @preact/signals-react
npm install @preact/signals-react
```

We have a couple of options for integrating Signals into React. The recommended approach is to use the Babel transform to automatically make your components that use signals reactive.

### Babel Transform

Install the Babel transform package (npm i --save-dev @preact/signals-react-transform) and add the following to your Babel config:

```json
{
 "plugins": [["module:@preact/signals-react-transform"]]
}
```

This will automatically transform your components to be reactive. You can then use signals directly inside your components.

```tsx
import { signal } from "@preact/signals-react";

const count = signal(0);

function CounterValue() {
 // Whenever the `count` signal is updated, we'll
 // re-render this component automatically for you
 return <p>Value: {count.value}</p>;
}
```

See the Readme for the Babel plugin for more details about how the transform works and configuring it.

### `useSignals` hook

If you can't use the Babel transform, you can directly call the `useSignals` hook to make your components reactive.

```tsx
import { useSignals } from "@preact/signals-react/runtime";

const count = signal(0);

function CounterValue() {
 useSignals();
 return <p>Value: {count.value}</p>;
}
```

### Hooks

If you need to instantiate new signals or create new side effects on signal changes inside your components, you can use the useSignal, useComputed and useSignalEffect hooks.

```tsx
import { useSignal, useComputed, useSignalEffect } from "@preact/signals-react";

function Counter() {
 const count = useSignal(0);
 const double = useComputed(() => count.value * 2);

 useSignalEffect(() => {
  console.log(`Value: ${count.value}, value x 2 = ${double.value}`);
 });

 return (
  <button onClick={() => count.value++}>
   Value: {count.value}, value x 2 = {double.value}
  </button>
 );
}
```

Using signals with React's SSR APIs
Components rendered using SSR APIs (e.g. renderToString) in a server environment (i.e. an environment without a global window object) will not track signals used during render. Components generally don't rerender when using SSR APIs so tracking signal usage is useless since changing these signals can't trigger a rerender.

Rendering optimizations
The React adapter ships with several optimizations it can apply out of the box to skip virtual-dom rendering entirely. If you pass a signal directly into JSX, it will bind directly to the DOM Text node that is created and update that whenever the signal changes.

```tsx
import { signal } from "@preact/signals-react";

const count = signal(0);

// Unoptimized: Will trigger the surrounding
// component to re-render
function Counter() {
 return <p>Value: {count.value}</p>;
}

// Optimized: Will update the text node directly
function Counter() {
 return (
  <p>
   <>Value: {count}</>
  </p>
 );
}
```

To opt into this optimization, simply pass the signal directly instead of accessing the .value property.

Note The content is wrapped in a React Fragment due to React 18's newer, more strict children types.

Utility Components and Hooks
The @preact/signals-react/utils package provides additional utility components and hooks to make working with signals even easier.

### `Show` Component

The Show component provides a declarative way to conditionally render content based on a signal's value.

```tsx
import { Show } from "@preact/signals-react/utils";
import { signal } from "@preact/signals-react";

const isVisible = signal(false);

function App() {
 return (
  <Show when={isVisible} fallback={<p>Nothing to see here</p>}>
   <p>Now you see me!</p>
  </Show>
 );
}

// You can also use a function to access the value
function App() {
 return <Show when={isVisible}>{value => <p>The value is {value}</p>}</Show>;
}
For Component
The For component helps you render lists from signal arrays with automatic caching of rendered items.

import { For } from "@preact/signals-react/utils";
import { signal } from "@preact/signals-react";

const items = signal(["A", "B", "C"]);

function App() {
 return (
  <For each={items} fallback={<p>No items</p>}>
   {(item, index) => <div key={index}>Item: {item}</div>}
  </For>
 );
}
```

### Additional Hooks

#### `useLiveSignal`

The `useLiveSignal` hook allows you to create a local signal that stays synchronized with an external signal.

```tsx
import { useLiveSignal } from "@preact/signals-react/utils";
import { signal } from "@preact/signals-react";

const external = signal(0);

function Component() {
 const local = useLiveSignal(external);
 // local will automatically update when external changes
}
```

#### `useSignalRef`

The `useSignalRef` hook creates a signal that behaves like a React ref with a .current property.

```tsx
import { useSignalRef } from "@preact/signals-react/utils";

function Component() {
 const ref = useSignalRef(null);
 return <div ref={ref}>The ref's value is {ref.current}</div>;
}
```

### Limitations

This version of React integration does not support passing signals as DOM attributes. Support for this may be added at a later date.

Using signals in render props is not recommended. In this situation, the component that reads the signal is the component that calls the render prop, which may or may not be hooked up to track signals. For example:

```tsx
const count = signal(0);

function ShowCount({ getCount }) {
 return <div>{getCount()}</div>;
}

function App() {
 return <ShowCount getCount={() => count.value} />;
}
```

Here, the ShowCount component is the one that accesses count.value at runtime since it invokes getCount, so it needs to be hooked up to track signals. However, since it doesn't statically access the signal, the Babel transform won't transform it by default. One fix is to set mode: all in the Babel plugin's config, which will transform all components. Another workaround is put the return of the render prop into it's own component and then return that from your render prop. In the following example, the Count component statically accesses the signal, so it will be transformed by default.

```tsx
const count = signal(0);

function ShowCount({ getCount }) {
 return <div>{getCount()}</div>;
}

const Count = () => <>{count.value}</>;

function App() {
 return <ShowCount getCount={() => <Count />} />;
}
```

Similar issues exist with using object getters & setters. Since the it isn't easily statically analyzable that a getter or setter is backed by a signal, the Babel plugin may miss some components that use signals in this way. Similarly, setting Babel's plugin to mode: all will fix this issue.

---

## Vibeflow Core - Workflow Execution Engine

### Quick Start

```bash
# Install dependencies
bun install

# Configure environment
cd /Users/ultra/xp/vibeflow
# Edit .env with your API keys
PORT=7576
TELEGRAM_BOT_TOKEN=your_token
HUGGINGFACE_API_KEY=your_key
BRAVE_SEARCH_API_KEY=your_key

# Run server
cd packages/core
bun run dev
```

Server starts at `http://localhost:7576`

### Test Workflow

```bash
# Simple test
./test-simple.sh

# Expected output:
{
  "executionId": "exec_...",
  "result": [[{"json": {"message": "Hello from Vibeflow!"}}]]
}
```

### API Endpoints

- `POST /webhook/{path}` - Trigger activated workflow webhooks (e.g., `/webhook/proofpro-db`)
- `POST /webhook/{executionId}/{suffix}` - Resume paused workflows (Wait nodes)
- `GET /nodes` - List all available nodes
- `GET /status` - Server status

### Supported Nodes (12 total)

**Built-in (10):**

- code, httpRequest, if, markdown, splitInBatches, splitOut, switch, telegram, wait, webhook

**External (auto-loaded from npm):**

- braveSearch (`@brave/n8n-nodes-brave-search`)
- playwright (`n8n-nodes-playwright-scripts`)

### Example Workflow

```bash
curl -X POST http://localhost:7576/execute \
  -H "Content-Type: application/json" \
  -d '{
    "workflow": {
      "nodes": [{
        "id": "code-1",
        "name": "Hello",
        "type": "n8n-nodes-base.code",
        "typeVersion": 1,
        "position": [250, 300],
        "parameters": {
          "mode": "runOnceForAllItems",
          "language": "javaScript",
          "jsCode": "return [{json: {message: \"Hello!\"}}];"
        }
      }],
      "connections": {}
    }
  }'
```

### External Node Loading

NodeLoader automatically scans `node_modules` for packages with `n8n.nodes` field in package.json. Install any n8n community node:

```bash
bun add @brave/n8n-nodes-brave-search
bun add n8n-nodes-playwright-scripts
# Server auto-loads them on startup
```

### Development

See `packages/core/README.md` for detailed documentation.
