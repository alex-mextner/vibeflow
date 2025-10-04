# VibeFlow - AI-Powered Workflow Runner

VibeFlow is a comprehensive workflow runner interface built with React and TypeScript, similar to N8N, NodeRED, and Make.com. It provides a visual, low-code platform for creating and managing AI-powered workflows.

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

```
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

## Testing

Use `bun test` to run tests.

```ts#index.test.ts
import { test, expect } from "bun:test";

test("hello world", () => {
  expect(1).toBe(1);
});
```

## Frontend

Use HTML imports with `Bun.serve()`. Don't use `vite`. HTML imports fully support React, CSS, Tailwind.

Server:

```ts#index.ts
import index from "./index.html"

Bun.serve({
  routes: {
    "/": index,
    "/api/users/:id": {
      GET: (req) => {
        return new Response(JSON.stringify({ id: req.params.id }));
      },
    },
  },
  // optional websocket support
  websocket: {
    open: (ws) => {
      ws.send("Hello, world!");
    },
    message: (ws, message) => {
      ws.send(message);
    },
    close: (ws) => {
      // handle close
    }
  },
  development: {
    hmr: true,
    console: true,
  }
})
```

HTML files can import .tsx, .jsx or .js files directly and Bun's bundler will transpile & bundle automatically. `<link>` tags can point to stylesheets and Bun's CSS bundler will bundle.

```html#index.html
<html>
  <body>
    <h1>Hello, world!</h1>
    <script type="module" src="./frontend.tsx"></script>
  </body>
</html>
```

With the following `frontend.tsx`:

```tsx#frontend.tsx
import React from "react";

// import .css files directly and it works
import './index.css';

import { createRoot } from "react-dom/client";

const root = createRoot(document.body);

export default function Frontend() {
  return <h1>Hello, world!</h1>;
}

root.render(<Frontend />);
```

Then, run index.ts

```sh
bun --hot ./index.ts
```

For more information, read the Bun API docs in `node_modules/bun-types/docs/**.md`.
