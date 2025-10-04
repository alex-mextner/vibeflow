import { Routes, Route, Navigate } from "react-router-dom";
import { VibeFlow } from "./pages/Editor/VibeFlow";
import "./index.css";

export function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route path="/dashboard" element={<VibeFlow />} />
      <Route path="/flows" element={<VibeFlow />}>
        <Route path="new" element={<VibeFlow />} />
        <Route path="inactive" element={<VibeFlow />} />
        <Route path="archived" element={<VibeFlow />} />
        <Route path=":flowId" element={<VibeFlow />} />
      </Route>
      <Route path="/executions" element={<VibeFlow />} />
      <Route path="/data-views" element={<VibeFlow />} />
      <Route path="/triggers" element={<VibeFlow />} />
      <Route path="/connections" element={<VibeFlow />} />
      <Route path="/variables" element={<VibeFlow />} />
      <Route path="/ai-agents" element={<VibeFlow />} />
      <Route path="/secrets" element={<VibeFlow />} />
      <Route path="/node-store" element={<VibeFlow />} />
      <Route path="/templates" element={<VibeFlow />} />
      <Route path="/settings" element={<VibeFlow />} />
    </Routes>
  );
}

export default App;
