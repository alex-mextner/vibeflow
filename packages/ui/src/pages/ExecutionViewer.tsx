import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useLayout } from "@/components/Layout";
import { FlowEditor } from "./Editor/FlowEditor";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

interface ExecutionData {
  id: string;
  workflow_id: string;
  workflow_name: string;
  status: string;
  start_time: number;
  end_time?: number;
  workflow_data: string;
  nodeStates: Array<{
    node_id: string;
    node_name: string;
    status: string;
    input_data?: string;
    output_data?: string;
    error_message?: string;
    error_stack?: string;
  }>;
}

export function ExecutionViewer() {
  const { executionId } = useParams<{ executionId: string }>();
  const navigate = useNavigate();
  const { setAppBarLeftContent, setAppBarRightContent } = useLayout();
  const [execution, setExecution] = useState<ExecutionData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!executionId) {
      setError("No execution ID provided");
      setLoading(false);
      return;
    }

    // Fetch execution details
    fetch(`http://localhost:7576/api/executions/${executionId}`)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => {
        setExecution(data);
        setLoading(false);
      })
      .catch((err) => {
        console.error("Failed to load execution:", err);
        setError(err.message || "Failed to load execution");
        setLoading(false);
        toast.error("Failed to load execution");
      });
  }, [executionId]);

  useEffect(() => {
    if (execution) {
      setAppBarLeftContent(
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate("/executions")}
            className="text-sm"
          >
            ← Back to Executions
          </Button>
          <div className="h-4 w-px bg-gray-300" />
          <h1
            className="text-black dark:text-white"
            style={{
              fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
              fontSize: "22px",
              fontWeight: 400,
              lineHeight: "28px",
              letterSpacing: "-0.26px",
            }}
          >
            Execution: {execution.workflow_name || execution.workflow_id}
          </h1>
          <span
            className={`px-2 py-1 rounded text-xs font-medium ${
              execution.status === "completed"
                ? "bg-green-100 text-green-800"
                : execution.status === "error"
                  ? "bg-red-100 text-red-800"
                  : execution.status === "running"
                    ? "bg-blue-100 text-blue-800"
                    : "bg-gray-100 text-gray-800"
            }`}
          >
            {execution.status}
          </span>
        </div>,
      );
    }

    return () => {
      setAppBarLeftContent(null);
      setAppBarRightContent(null);
    };
  }, [execution, navigate, setAppBarLeftContent, setAppBarRightContent]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-gray-500">Loading execution...</p>
      </div>
    );
  }

  if (error || !execution) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-4">
        <p className="text-red-500">
          {error || "Execution not found"}
        </p>
        <Button onClick={() => navigate("/executions")}>
          Back to Executions
        </Button>
      </div>
    );
  }

  // Parse workflow data
  let workflow;
  try {
    workflow = JSON.parse(execution.workflow_data);
  } catch (err) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-4">
        <p className="text-red-500">Failed to parse workflow data</p>
        <Button onClick={() => navigate("/executions")}>
          Back to Executions
        </Button>
      </div>
    );
  }

  return (
    <div className="h-full w-full">
      <FlowEditor
        readonly={true}
        workflowData={workflow}
        executionData={{
          nodeStates: execution.nodeStates,
        }}
        executionMode={{
          executionId: execution.id,
          workflowId: execution.workflow_id,
        }}
      />
    </div>
  );
}
