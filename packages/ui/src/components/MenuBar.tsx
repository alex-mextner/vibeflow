import { computed, signal } from "@preact/signals-react";
import { For } from "@preact/signals-react/utils";
import { HiEllipsisHorizontal, HiOutlineBars3, HiPlus } from "react-icons/hi2";
import { NavLink } from "react-router-dom";
import { cn } from "@/lib/utils";

interface MenuBarProps {
  collapsed: boolean;
  onToggle: () => void;
}

const flows = signal([
  { id: 1, name: "My First flow", updatedAt: "2024-10-04T12:00:00Z" },
  { id: 2, name: "My flow 1" },
  { id: 3, name: "My flow 2" },
  { id: 4, name: "My flow 3" },
  { id: 5, name: "My flow 4" },
  { id: 6, name: "My flow 5" },
  { id: 7, name: "My flow 6" },
  { id: 8, name: "My flow 7" },
  { id: 9, name: "My flow 8" },
  { id: 10, name: "My flow 9" },
]);

const lastUpdatedFlows = computed(() =>
  [...flows.value].sort((a, b) => {
    const dateA = a.updatedAt ? new Date(a.updatedAt).getTime() : -Infinity;
    const dateB = b.updatedAt ? new Date(b.updatedAt).getTime() : -Infinity;
    return dateA - dateB;
  })
);
const flowsCount = computed(() => flows.value.length);
const lastFlows = computed(() => lastUpdatedFlows.value.slice(-3));

export const MenuBar: React.FC<MenuBarProps> = ({ collapsed, onToggle }) => {
  return (
    <div className={cn("menu-bar", collapsed && "collapsed")}>
      <div className="logo-section">
        <div className="logo-text">VibeFlow</div>
        {/** biome-ignore lint/a11y/noStaticElementInteractions: doesn't matter here */}
        {/** biome-ignore lint/a11y/useKeyWithClickEvents: doesn't matter here */}
        <div
          className="logo-symbol"
          onClick={onToggle}
          style={{ cursor: "pointer" }}
        >
          <HiOutlineBars3 className="w-6 h-6" />
        </div>
      </div>
      <div className="app-menu">
        <NavLink
          to="/dashboard"
          className={({ isActive }) => cn("menu-item", isActive && "active")}
        >
          Dashboard
        </NavLink>
        <div className="flows-submenu">
          <NavLink to="/flows" className="flows-header">
            <span>Flows</span>
            <div className="badge">
              <span>{flowsCount}</span>
            </div>
          </NavLink>
          <For each={lastFlows} fallback={<div>No flows found</div>}>
            {(flow) => (
              <NavLink
                key={flow.id}
                to={`/flows/${flow.id}`}
                className={({ isActive }) =>
                  cn("submenu-item", isActive && "active")
                }
              >
                {flow.name}
              </NavLink>
            )}
          </For>
          <NavLink to="/flows/new" className="submenu-item">
            <HiPlus className="w-4 h-4 mr-[-4px]" /> New Flow
          </NavLink>
          <NavLink to="/flows/inactive" className="submenu-item">
            <HiEllipsisHorizontal className="w-4 h-4 mr-[-4px]" /> Inactive
          </NavLink>
          <NavLink to="/flows/archived" className="submenu-item">
            <HiEllipsisHorizontal className="w-4 h-4 mr-[-4px]" /> Archived
          </NavLink>
        </div>
        <NavLink
          to="/executions"
          className={({ isActive }) => cn("menu-item", isActive && "active")}
        >
          Executions
        </NavLink>
        <NavLink
          to="/data-views"
          className={({ isActive }) => cn("menu-item", isActive && "active")}
        >
          Data views
        </NavLink>
        <NavLink
          to="/triggers"
          className={({ isActive }) => cn("menu-item", isActive && "active")}
        >
          Triggers
        </NavLink>
        <NavLink
          to="/connections"
          className={({ isActive }) => cn("menu-item", isActive && "active")}
        >
          Connections
        </NavLink>
        <NavLink
          to="/variables"
          className={({ isActive }) => cn("menu-item", isActive && "active")}
        >
          Variables
        </NavLink>
        <NavLink
          to="/ai-agents"
          className={({ isActive }) => cn("menu-item", isActive && "active")}
        >
          AI Agents
        </NavLink>
        <NavLink
          to="/secrets"
          className={({ isActive }) => cn("menu-item", isActive && "active")}
        >
          Secrets
        </NavLink>
      </div>
      <div className="aux-menu">
        <NavLink
          to="/node-store"
          className={({ isActive }) => cn("menu-item", isActive && "active")}
        >
          Node Store
        </NavLink>
        <NavLink
          to="/templates"
          className={({ isActive }) => cn("menu-item", isActive && "active")}
        >
          Templates
        </NavLink>
        <NavLink
          to="/settings"
          className={({ isActive }) =>
            cn("menu-item settings", isActive && "active")
          }
        >
          Settings
        </NavLink>
      </div>
    </div>
  );
};
