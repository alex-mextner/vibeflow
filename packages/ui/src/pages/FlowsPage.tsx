import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useHotkeys } from "react-hotkeys-hook";
import { useLayout } from "@/components/Layout";
import { Toggle } from "@/components/ui/toggle";
import { useFlows, useUpdateFlow, useDeleteFlow, type Flow, getActiveFlows, getInactiveFlows } from "@/store/flows";
import { configApi } from "@/api/config";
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
import "./FlowsPage.css";

export function FlowsPage() {
  const { setAppBarLeftContent, setAppBarRightContent } = useLayout();
  const { data: flows = [], isLoading, error } = useFlows();
  const updateFlow = useUpdateFlow();
  const deleteFlow = useDeleteFlow();
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [pendingFlowId, setPendingFlowId] = useState<string | null>(null);

  useEffect(() => {
    // Set app bar content
    setAppBarLeftContent(
      <div className="flex items-center gap-4">
        <h1
          style={{
            fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
            fontSize: "22px",
            fontWeight: 400,
            lineHeight: "28px",
            letterSpacing: "-0.26px",
            color: "var(--text-primary)",
          }}
        >
          All Flows
        </h1>
      </div>,
    );

    // Cleanup function
    return () => {
      setAppBarLeftContent(null);
      setAppBarRightContent(null);
    };
  }, [setAppBarLeftContent, setAppBarRightContent]);

  const handleToggleActive = async (id: string, checked: boolean) => {
    const flow = flows.find((f) => f.id === id);
    if (!flow) return;

    try {
      // Get the full workflow from the server
      const workflow = await configApi.getWorkflow(id);

      // Update the workflow's active state
      workflow.active = checked;

      // Save to config server (updates the JSON file)
      // Config server will notify core server via WebSocket
      // Using mutation automatically invalidates cache and updates UI
      await updateFlow.mutateAsync({ id, workflow });

      console.log(`✓ Workflow ${checked ? "activated" : "deactivated"}: ${flow.name}`);
    } catch (error) {
      console.error("Failed to toggle workflow:", error);
    }
  };

  const handleDeleteFlow = (e: React.MouseEvent, flowId: string) => {
    e.preventDefault();
    e.stopPropagation();
    setPendingFlowId(flowId);
    setDeleteDialogOpen(true);
  };

  const confirmDeleteFlow = async () => {
    if (pendingFlowId) {
      await deleteFlow.mutateAsync(pendingFlowId);
      setPendingFlowId(null);
      setDeleteDialogOpen(false);
    }
  };

  // Confirm delete in dialog: Cmd+Backspace
  useHotkeys(
    "mod+backspace",
    (e) => {
      e.preventDefault();
      if (deleteDialogOpen) {
        confirmDeleteFlow();
      }
    },
    { enableOnFormTags: true },
    [deleteDialogOpen, pendingFlowId],
  );

  if (isLoading) {
    return <div className="p-4">Loading flows...</div>;
  }

  if (error) {
    return <div className="p-4 text-red-500">Error loading flows: {error.message}</div>;
  }

  const activeFlowsList = getActiveFlows(flows);
  const inactiveFlowsList = getInactiveFlows(flows);

  const renderFlowItem = (flow: Flow, isActive: boolean) => {
    const displayName = [flow.name, !flow.name.toLocaleLowerCase().includes("flow") ? "Flow" : ""].filter(Boolean);

    return (
      <div key={flow.id} className="flex items-end gap-2 w-full">
        <Toggle checked={isActive} onChange={(checked) => handleToggleActive(flow.id, checked)} />
        <Link
          to={`/flows/${flow.id}`}
          className="no-underline flex-1"
          style={{
            fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
            fontSize: "17px",
            fontWeight: 400,
            lineHeight: "22px",
            letterSpacing: "-0.43px",
          }}
        >
          {displayName.length > 1 ? (
            <>
              <span style={{ color: "var(--text-primary)" }}>{displayName[0]}</span>
              {displayName[1] && <span className="text-[#8C8C8C]"> {displayName[1]}</span>}
            </>
          ) : (
            <span style={{ color: "var(--text-primary)" }}>{displayName[0]}</span>
          )}
        </Link>
        <button
          type="button"
          onClick={(e) => handleDeleteFlow(e, flow.id)}
          className="flow-delete-button"
          title="Delete flow"
        >
          ✕
        </button>
      </div>
    );
  };

  return (
    <>
      {/* Delete Flow Dialog */}
      <AlertDialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Flow</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this flow? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDeleteFlow}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <div
        className="flex flex-col items-start gap-6"
        style={{
          position: "absolute",
          left: "226px",
          top: "90px",
          width: "766px",
          height: "418px",
        }}
      >
        {/* Active Flows Section */}
        <div className="w-full">
          <h2
            className="mb-6"
            style={{
              fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
              fontSize: "20px",
              fontWeight: 400,
              lineHeight: "25px",
              letterSpacing: "-0.45px",
              color: "var(--text-primary)",
            }}
          >
            Active 􀆊
          </h2>
          <div className="flex flex-col items-start gap-4 w-full">
            {activeFlowsList.map((flow) => renderFlowItem(flow, true))}
          </div>
        </div>

        {/* Inactive Flows Section */}
        <div className="w-full">
          <h2
            className="mb-6"
            style={{
              fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
              fontSize: "20px",
              fontWeight: 400,
              lineHeight: "25px",
              letterSpacing: "-0.45px",
              color: "var(--text-primary)",
            }}
          >
            Inactive 􀆊
          </h2>
          <div className="flex flex-col items-start gap-4 w-full">
            {inactiveFlowsList.map((flow) => renderFlowItem(flow, false))}
          </div>
        </div>

        {/* Archived Section */}
        <div className="w-full">
          <h2
            style={{
              fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
              fontSize: "20px",
              fontWeight: 400,
              lineHeight: "25px",
              letterSpacing: "-0.45px",
              color: "var(--text-primary)",
            }}
          >
            Archived 􀆊
          </h2>
        </div>

        {/* Deleted Section */}
        <div className="w-full">
          <h2
            style={{
              fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
              fontSize: "20px",
              fontWeight: 400,
              lineHeight: "25px",
              letterSpacing: "-0.45px",
              color: "var(--text-primary)",
            }}
          >
            Deleted 􀆊
          </h2>
        </div>
      </div>

      {/* Bottom Toolbar */}
      <div
        className="inline-flex justify-end items-center gap-8"
        style={{
          position: "fixed",
          right: "0px",
          bottom: "0px",
          width: "fit-content",
          height: "90px",
          padding: "4px 16px 36px 16px",
          background: "var(--bg-secondary)",
        }}
      >
        <div
          className="flex items-center"
          style={{
            width: "315px",
            borderRadius: "100px",
          }}
        >
          <div
            className="flex items-center flex-1"
            style={{
              padding: "11px",
              borderRadius: "100px",
              background: "rgba(120, 120, 128, 0.16)",
            }}
          >
            <div className="flex items-center gap-2 flex-1">
              <span
                className="text-[#999]"
                style={{
                  fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
                  fontSize: "17px",
                  fontWeight: 400,
                  lineHeight: "22px",
                  letterSpacing: "-0.08px",
                }}
              >
                􀆿
              </span>
              <span
                className="text-[#999]"
                style={{
                  fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
                  fontSize: "17px",
                  fontWeight: 400,
                  lineHeight: "22px",
                  letterSpacing: "-0.08px",
                }}
              >
                Create flow
              </span>
            </div>
            <span
              className="text-[#999]"
              style={{
                fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
                fontSize: "17px",
                fontWeight: 400,
                lineHeight: "22px",
                letterSpacing: "-0.08px",
              }}
            >
              􀊱
            </span>
          </div>
        </div>
        <Link
          to="/flows/new"
          className="flex justify-center items-center border-none cursor-pointer no-underline"
          style={{
            width: "50px",
            height: "50px",
            borderRadius: "500px",
            background: "#08F",
          }}
        >
          <span
            className="text-white"
            style={{
              fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
              fontSize: "17px",
              fontWeight: 400,
              lineHeight: "22px",
              letterSpacing: "-0.43px",
            }}
          >
            􀅼
          </span>
        </Link>
      </div>
    </>
  );
}
