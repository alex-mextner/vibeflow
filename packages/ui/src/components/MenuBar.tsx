import { useState, useMemo } from "react";
import { HiEllipsisHorizontal, HiOutlineBars3, HiPlus } from "react-icons/hi2";
import { NavLink } from "react-router-dom";
import { cn } from "@/lib/utils";
import { useFlows, getFlowsCount, type Flow } from "@/store/flows";

interface MenuBarProps {
  collapsed: boolean;
  onToggle: () => void;
}

interface FlowTreeNode {
  flow: Flow;
  children: FlowTreeNode[];
}

// Build tree structure from flows
function buildFlowTree(flows: Flow[]): FlowTreeNode[] {
  const flowMap = new Map<string, Flow>();
  const roots: FlowTreeNode[] = [];

  // Index all flows
  for (const flow of flows) {
    flowMap.set(flow.id, flow);
  }

  // Build tree recursively
  function buildNode(flow: Flow): FlowTreeNode {
    const children = flows.filter((f) => f.belongsTo === flow.id).map((child) => buildNode(child));

    return { flow, children };
  }

  // Find root flows (no belongsTo or belongsTo not found)
  for (const flow of flows) {
    const belongsTo = flow.belongsTo;
    if (!belongsTo || !flowMap.has(belongsTo)) {
      roots.push(buildNode(flow));
    }
  }

  return roots;
}

export const MenuBar: React.FC<MenuBarProps> = ({ collapsed, onToggle }) => {
  const { data: flows = [] } = useFlows();
  const flowsCount = getFlowsCount(flows);

  // Build tree and get last 3 root flows
  const flowTree = useMemo(() => buildFlowTree(flows), [flows]);
  const lastFlows = useMemo(() => flowTree.slice(-3), [flowTree]);

  // Track expanded flows
  const [expandedFlows, setExpandedFlows] = useState<Set<string>>(() => {
    const saved = localStorage.getItem("vibeflow-sidebar-expanded-flows");
    return saved ? new Set(JSON.parse(saved)) : new Set();
  });

  const toggleExpand = (flowId: string) => {
    setExpandedFlows((prev) => {
      const next = new Set(prev);
      if (next.has(flowId)) {
        next.delete(flowId);
      } else {
        next.add(flowId);
      }
      localStorage.setItem("vibeflow-sidebar-expanded-flows", JSON.stringify(Array.from(next)));
      return next;
    });
  };

  // Render flow node with children recursively
  const renderFlowNode = (
    node: FlowTreeNode,
    expanded: Set<string>,
    onToggle: (id: string) => void,
    depth: number = 0,
  ): React.ReactNode => {
    const hasChildren = node.children.length > 0;
    const isExpanded = expanded.has(node.flow.id);

    return (
      <div key={node.flow.id}>
        <NavLink
          to={`/flows/${node.flow.id}`}
          className={({ isActive }) => cn("submenu-item", isActive && "active", hasChildren && "has-children")}
          style={{ paddingLeft: `${depth * 16}px`, display: "flex", alignItems: "center", gap: "4px" }}
        >
          {hasChildren && (
            <button
              type="button"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onToggle(node.flow.id);
              }}
              className="text-xs"
              style={{ marginRight: "4px" }}
            >
              {isExpanded ? "▼" : "▶"}
            </button>
          )}
          {node.flow.name}
        </NavLink>
        {isExpanded && hasChildren && (
          <>{node.children.map((child) => renderFlowNode(child, expanded, onToggle, depth + 1))}</>
        )}
      </div>
    );
  };

  return (
    <div className={cn("menu-bar", collapsed && "collapsed")}>
      <div className="logo-section">
        <div className="logo-text">VibeFlow</div>
        {/** biome-ignore lint/a11y/noStaticElementInteractions: doesn't matter here */}
        {/** biome-ignore lint/a11y/useKeyWithClickEvents: doesn't matter here */}
        <div className="logo-symbol" onClick={onToggle} style={{ cursor: "pointer" }}>
          <HiOutlineBars3 className="w-6 h-6" />
        </div>
      </div>
      <div className="app-menu">
        {/* <NavLink
          to="/dashboard"
          className={({ isActive }) => cn("menu-item", isActive && "active")}
        >
          Dashboard
        </NavLink> */}
        <div className="flows-submenu">
          <NavLink to="/flows" className="flows-header">
            <span>Flows</span>
            <div className="badge">
              <span>{flowsCount}</span>
            </div>
          </NavLink>
          {lastFlows.length > 0 ? (
            lastFlows.map((node) => renderFlowNode(node, expandedFlows, toggleExpand))
          ) : (
            <div className="submenu-item text-gray-500">No flows found</div>
          )}
          <NavLink to="/flows/new" className="submenu-item">
            <HiPlus className="w-4 h-4 mr-[-4px]" /> New Flow
          </NavLink>
        </div>
        <NavLink to="/executions" className={({ isActive }) => cn("menu-item", isActive && "active")}>
          Executions
        </NavLink>
        <NavLink to="/data-views" className={({ isActive }) => cn("menu-item", isActive && "active")}>
          Data views
        </NavLink>
        <NavLink to="/triggers" className={({ isActive }) => cn("menu-item", isActive && "active")}>
          Triggers
        </NavLink>
        {/* <NavLink to="/connections" className={({ isActive }) => cn("menu-item", isActive && "active")}>
          Connections
        </NavLink> */}
        <NavLink to="/variables" className={({ isActive }) => cn("menu-item", isActive && "active")}>
          Variables
        </NavLink>
        {/* <NavLink to="/ai-agents" className={({ isActive }) => cn("menu-item", isActive && "active")}>
          AI Agents
        </NavLink> */}
        <NavLink to="/secrets" className={({ isActive }) => cn("menu-item", isActive && "active")}>
          Secrets
        </NavLink>
      </div>
      <div className="aux-menu">
        <NavLink to="/node-store" className={({ isActive }) => cn("menu-item", isActive && "active")}>
          Node Store
        </NavLink>
        <NavLink to="/templates" className={({ isActive }) => cn("menu-item", isActive && "active")}>
          Templates
        </NavLink>
        <NavLink to="/settings" className={({ isActive }) => cn("menu-item settings", isActive && "active")}>
          Settings
        </NavLink>
      </div>
    </div>
  );
};
