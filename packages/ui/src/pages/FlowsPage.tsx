import { useEffect, useState, useMemo } from "react";
import { Link } from "react-router-dom";
import { useHotkeys } from "react-hotkeys-hook";
import { useLayout } from "@/components/Layout";
import { Toggle } from "@/components/ui/toggle";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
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

type SortOption = "name" | "created" | "updated";
type GroupOption = "status" | "none";

export function FlowsPage() {
  const { setAppBarLeftContent, setAppBarRightContent } = useLayout();
  const { data: flows = [], isLoading, error } = useFlows();
  const updateFlow = useUpdateFlow();
  const deleteFlow = useDeleteFlow();
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [pendingFlowId, setPendingFlowId] = useState<string | null>(null);

  // Search, sort, and grouping state
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("name");
  const [groupBy, setGroupBy] = useState<GroupOption>("status");

  // Filter and sort flows
  const filteredAndSortedFlows = useMemo(() => {
    let result = [...flows];

    // Apply search filter
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      result = result.filter((flow) => flow.name.toLowerCase().includes(query));
    }

    // Apply sorting
    result.sort((a, b) => {
      switch (sortBy) {
        case "name":
          return a.name.localeCompare(b.name);
        case "created":
          // Sort by creation time, newest first
          return (b.createdAt || 0) - (a.createdAt || 0);
        case "updated":
          // Sort by update time, newest first
          return (b.updatedAt || 0) - (a.updatedAt || 0);
        default:
          return 0;
      }
    });

    return result;
  }, [flows, searchQuery, sortBy]);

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

    setAppBarRightContent(
      <div className="flex items-center gap-3">
        {/* Search */}
        <Input
          type="text"
          placeholder="Search flows..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-64"
          style={{
            fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
            fontSize: "15px",
          }}
        />

        {/* Sort dropdown */}
        <Select value={sortBy} onValueChange={(value) => setSortBy(value as SortOption)}>
          <SelectTrigger
            className="w-[180px]"
            style={{
              fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
            }}
          >
            <SelectValue placeholder="Sort by..." />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="name">Sort: Name</SelectItem>
            <SelectItem value="created">Sort: Created</SelectItem>
            <SelectItem value="updated">Sort: Updated</SelectItem>
          </SelectContent>
        </Select>

        {/* Group dropdown */}
        <Select value={groupBy} onValueChange={(value) => setGroupBy(value as GroupOption)}>
          <SelectTrigger
            className="w-[180px]"
            style={{
              fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
            }}
          >
            <SelectValue placeholder="Group by..." />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="status">Group: Status</SelectItem>
            <SelectItem value="none">Group: None</SelectItem>
          </SelectContent>
        </Select>
      </div>,
    );

    // Cleanup function
    return () => {
      setAppBarLeftContent(null);
      setAppBarRightContent(null);
    };
  }, [setAppBarLeftContent, setAppBarRightContent, searchQuery, sortBy, groupBy]);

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

  const activeFlowsList = getActiveFlows(filteredAndSortedFlows);
  const inactiveFlowsList = getInactiveFlows(filteredAndSortedFlows);

  const formatDate = (timestamp?: number) => {
    if (!timestamp) return "—";
    const date = new Date(timestamp);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    // Less than 1 hour: show minutes
    if (diffMins < 60) {
      return diffMins === 0 ? "Just now" : `${diffMins}m ago`;
    }
    // Less than 24 hours: show hours
    if (diffHours < 24) {
      return `${diffHours}h ago`;
    }
    // Less than 7 days: show days
    if (diffDays < 7) {
      return `${diffDays}d ago`;
    }
    // Otherwise: show date
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: date.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
    });
  };

  const renderFlowItem = (flow: Flow, isActive: boolean) => {
    const displayName = [flow.name, !flow.name.toLocaleLowerCase().includes("flow") ? "Flow" : ""].filter(Boolean);

    return (
      <div key={flow.id} className="flex items-start gap-2 w-full">
        <Toggle checked={isActive} onChange={(checked) => handleToggleActive(flow.id, checked)} />
        <Link
          to={`/flows/${flow.id}`}
          className="no-underline flex-1"
          style={{
            fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
          }}
        >
          <div className="flex flex-col gap-1">
            <div
              style={{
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
            </div>
            <div
              className="text-[#8C8C8C]"
              style={{
                fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
                fontSize: "13px",
                fontWeight: 400,
                lineHeight: "18px",
                letterSpacing: "-0.08px",
              }}
            >
              {flow.updatedAt && flow.createdAt && flow.updatedAt !== flow.createdAt ? (
                <>
                  Updated {formatDate(flow.updatedAt)} • Created {formatDate(flow.createdAt)}
                </>
              ) : flow.createdAt ? (
                <>Created {formatDate(flow.createdAt)}</>
              ) : (
                <>No timestamp data</>
              )}
            </div>
          </div>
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
        {groupBy === "status" ? (
          // Grouped by status (vertical layout)
          <>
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
                {activeFlowsList.length > 0 ? (
                  activeFlowsList.map((flow) => renderFlowItem(flow, true))
                ) : (
                  <p className="text-[#8C8C8C] text-sm">No active flows</p>
                )}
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
                {inactiveFlowsList.length > 0 ? (
                  inactiveFlowsList.map((flow) => renderFlowItem(flow, false))
                ) : (
                  <p className="text-[#8C8C8C] text-sm">No inactive flows</p>
                )}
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
          </>
        ) : (
          // No grouping - horizontal grid layout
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
              All Flows
            </h2>
            <div className="flows-grid">
              {filteredAndSortedFlows.length > 0 ? (
                filteredAndSortedFlows.map((flow) => renderFlowItem(flow, flow.active))
              ) : (
                <p className="text-[#8C8C8C] text-sm">No flows found</p>
              )}
            </div>
          </div>
        )}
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
