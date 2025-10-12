/**
 * This file is the entry point for the React app, it sets up the root
 * element and renders the App component to the DOM.
 *
 * It is included in `src/index.html`.
 */

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { App } from "./App";
import { UIStateProvider } from "./contexts/UIStateContext";
// Initialize Monaco Editor with workers
import './components/app/ExpressionEditor/customMonaco';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: Number.POSITIVE_INFINITY, // Never stale - rely on WebSocket updates
      refetchOnWindowFocus: false,
      refetchOnMount: false,
      refetchOnReconnect: false,
    },
  },
});

// biome-ignore lint/style/noNonNullAssertion: we know this element exists
const elem = document.getElementById("root")!;
const app = (
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <UIStateProvider>
          <App />
        </UIStateProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>
);

createRoot(elem).render(app);
