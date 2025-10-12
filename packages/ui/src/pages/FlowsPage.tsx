import { useCallback, useEffect, useState, useMemo } from "react";
import { Link } from "react-router-dom";
import { useHotkeys } from "react-hotkeys-hook";
import { useLayout } from "@/components/Layout";
import { Toggle } from "@/components/ui/toggle";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useFlows, useUpdateFlow, useDeleteFlow, type Flow } from "@/store/flows";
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

interface FlowTreeNode {
  flow: Flow;
  children: FlowTreeNode[];
  depth: number;
}

// Build tree structure from flows with belongsTo
function buildFlowTree(flows: Flow[]): FlowTreeNode[] {
  const flowMap = new Map<string, Flow>();
  const roots: FlowTreeNode[] = [];

  // Index all flows
  for (const flow of flows) {
    flowMap.set(flow.id, flow);
  }

  // Build tree recursively
  function buildNode(flow: Flow, depth: number): FlowTreeNode {
    const children = flows
      .filter(f => f.belongsTo === flow.id)
      .map(child => buildNode(child, depth + 1));

    return { flow, children, depth };
  }

  // Find root flows (no belongsTo or belongsTo not found)
  for (const flow of flows) {
    const belongsTo = flow.belongsTo;
    if (!belongsTo || !flowMap.has(belongsTo)) {
      roots.push(buildNode(flow, 0));
    }
  }

  return roots;
}

// Flatten tree to list with depth info
function flattenTree(tree: FlowTreeNode[], expanded: Set<string>): Array<FlowTreeNode & { hasChildren: boolean; isExpanded: boolean }> {
  const result: Array<FlowTreeNode & { hasChildren: boolean; isExpanded: boolean }> = [];

  function traverse(node: FlowTreeNode) {
    const hasChildren = node.children.length > 0;
    const isExpanded = expanded.has(node.flow.id);

    result.push({ ...node, hasChildren, isExpanded });

    if (isExpanded) {
      for (const child of node.children) {
        traverse(child);
      }
    }
  }

  for (const root of tree) {
    traverse(root);
  }

  return result;
}

export function FlowsPage() {
  const { setAppBarLeftContent, setAppBarRightContent } = useLayout();
  const { data: flows = [], isLoading, error } = useFlows();
  const updateFlow = useUpdateFlow();
  const deleteFlow = useDeleteFlow();
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [pendingFlowId, setPendingFlowId] = useState<string | null>(null);

  // Force re-render every minute to update relative timestamps
  const [, setNow] = useState(Date.now());

  useEffect(() => {
    const interval = setInterval(() => {
      setNow(Date.now());
    }, 60000); // Update every minute

    return () => clearInterval(interval);
  }, []);

  // Expand/collapse state for tree view
  const [expandedFlows, setExpandedFlows] = useState<Set<string>>(() => {
    // Load from localStorage
    const saved = localStorage.getItem('vibeflow-expanded-flows');
    return saved ? new Set(JSON.parse(saved)) : new Set();
  });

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

  // Toggle expand/collapse for a flow
  const toggleExpand = useCallback((flowId: string) => {
    setExpandedFlows(prev => {
      const next = new Set(prev);
      if (next.has(flowId)) {
        next.delete(flowId);
      } else {
        next.add(flowId);
      }
      // Save to localStorage
      localStorage.setItem('vibeflow-expanded-flows', JSON.stringify(Array.from(next)));
      return next;
    });
  }, []);

  // Build tree structure
  const flowTree = useMemo(() => buildFlowTree(filteredAndSortedFlows), [filteredAndSortedFlows]);

  // Flatten tree with expand/collapse state
  const flattenedFlows = useMemo(() => flattenTree(flowTree, expandedFlows), [flowTree, expandedFlows]);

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

  // Group flattened flows by active status
  // For active flows: check that all parent flows are also active
  const isFlowTrulyActive = (flow: Flow): boolean => {
    if (!flow.active) return false;
    if (!flow.belongsTo) return true;

    const parent = flows.find(f => f.id === flow.belongsTo);
    if (!parent) return true; // Parent not found, treat as active

    return isFlowTrulyActive(parent);
  };

  const activeFlowsList = flattenedFlows.filter(node => isFlowTrulyActive(node.flow));
  const inactiveFlowsList = flattenedFlows.filter(node => !isFlowTrulyActive(node.flow));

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

  const renderFlowItem = (
    flow: Flow,
    isActive: boolean,
    depth: number = 0,
    hasChildren: boolean = false,
    isExpanded: boolean = false
  ) => {
    const displayName = [flow.name, !flow.name.toLocaleLowerCase().includes("flow") ? "Flow" : ""].filter(Boolean);
    // Subflows are always active, don't show toggle
    const isSubflow = !!flow.belongsTo;

    return (
      <div key={flow.id} className="flex items-start gap-3 w-full" style={{ paddingLeft: `${depth * 24}px` }}>
        {hasChildren ? (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              toggleExpand(flow.id);
            }}
            className="flex items-center justify-center w-5 h-5 text-[#8C8C8C] hover:text-[var(--text-primary)] transition-colors mt-0.5"
            aria-label={isExpanded ? "Collapse" : "Expand"}
          >
            {isExpanded ? "▼" : "▶"}
          </button>
        ) : (
          // Spacer for alignment
          <div className="w-5" />
        )}
        {!isSubflow && (
          <Toggle checked={isActive} onChange={(checked) => handleToggleActive(flow.id, checked)} />
        )}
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
              {depth > 0 && <span className="text-[#8C8C8C] mr-1">􀉆</span>}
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
          className="flow-delete-button shrink-0"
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

      <div className="flows-container flex flex-col items-start gap-6" style={{ maxWidth: "900px" }}>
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
                  activeFlowsList.map((node) =>
                    renderFlowItem(node.flow, true, node.depth, node.hasChildren, node.isExpanded)
                  )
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
                  inactiveFlowsList.map((node) =>
                    renderFlowItem(node.flow, false, node.depth, node.hasChildren, node.isExpanded)
                  )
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
              {flattenedFlows.length > 0 ? (
                flattenedFlows.map((node) =>
                  renderFlowItem(node.flow, node.flow.active, node.depth, node.hasChildren, node.isExpanded)
                )
              ) : (
                <p className="text-[#8C8C8C] text-sm">No flows found</p>
              )}
            </div>
          </div>
        )}
      </div>
    </>
  );
}
