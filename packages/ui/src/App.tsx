import { Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { Toaster } from "./components/ui/sonner";
import { FlowEditor } from "./pages/Editor/FlowEditor";
import { FlowsPage } from "./pages/FlowsPage";
import { TriggersPage } from "./pages/TriggersPage";
import "./index.css";
import "./pages/Editor/VibeFlow.css";

export function App() {
  return (
    <>
      <Toaster />
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<div>Dashboard Page</div>} />
          <Route path="flows">
            <Route index element={<FlowsPage />} />
            <Route path="new" element={<div>New Flow</div>} />
            <Route path="inactive" element={<div>Inactive Flows</div>} />
            <Route path="archived" element={<div>Archived Flows</div>} />
            <Route path=":flowId" element={<FlowEditor />} />
          </Route>
          <Route path="executions" element={<div>Executions Page</div>} />
          <Route path="data-views" element={<div>Data Views Page</div>} />
          <Route path="triggers">
            <Route index element={<TriggersPage />} />
            <Route path="new" element={<div>New Trigger</div>} />
          </Route>
          <Route path="connections" element={<div>Connections Page</div>} />
          <Route path="variables" element={<div>Variables Page</div>} />
          <Route path="ai-agents" element={<div>AI Agents Page</div>} />
          <Route path="secrets" element={<div>Secrets Page</div>} />
          <Route path="node-store" element={<div>Node Store Page</div>} />
          <Route path="templates" element={<div>Templates Page</div>} />
          <Route path="settings" element={<div>Settings Page</div>} />
        </Route>
      </Routes>
    </>
  );
}

export default App;
