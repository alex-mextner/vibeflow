import { useEffect } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { Toaster } from "./components/ui/sonner";
import { FlowEditor } from "./pages/Editor/FlowEditor";
import { FlowsPage } from "./pages/FlowsPage";
import { NewFlowPage } from "./pages/NewFlowPage";
import { TriggersPage } from "./pages/TriggersPage";
import { ExecutionsPage } from "./pages/ExecutionsPage";
import { ExecutionViewer } from "./pages/ExecutionViewer";
import { SecretsPage } from "./pages/SecretsPage";
import { NodeStorePage } from "./pages/NodeStorePage";
import "./index.css";
import "./pages/Editor/VibeFlow.css";

export function App() {
  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const updateTheme = (e: MediaQueryListEvent | MediaQueryList) => {
      if (e.matches) {
        document.documentElement.classList.add("dark");
      } else {
        document.documentElement.classList.remove("dark");
      }
    };

    updateTheme(mediaQuery);
    mediaQuery.addEventListener("change", updateTheme);

    return () => mediaQuery.removeEventListener("change", updateTheme);
  }, []);

  return (
    <>
      <Toaster />
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<div>Dashboard Page</div>} />
          <Route path="flows">
            <Route index element={<FlowsPage />} />
            <Route path="new" element={<NewFlowPage />} />
            <Route path=":flowId" element={<FlowEditor />} />
          </Route>
          <Route path="executions">
            <Route index element={<ExecutionsPage />} />
            <Route path=":executionId" element={<ExecutionViewer />} />
          </Route>
          <Route path="data-views" element={<div>Data Views Page</div>} />
          <Route path="triggers">
            <Route index element={<TriggersPage />} />
            <Route path="new" element={<div>New Trigger</div>} />
          </Route>
          <Route path="connections" element={<div>Connections Page</div>} />
          <Route path="variables" element={<div>Variables Page</div>} />
          <Route path="ai-agents" element={<div>AI Agents Page</div>} />
          <Route path="secrets" element={<SecretsPage />} />
          <Route path="node-store" element={<NodeStorePage />} />
          <Route path="templates" element={<div>Templates Page</div>} />
          <Route path="settings" element={<div>Settings Page</div>} />
        </Route>
      </Routes>
    </>
  );
}

export default App;
