import { signal, useComputed } from "@preact/signals-react";
import { useState } from "react";
import {
  HiOutlineBars3,
  HiOutlineCheck,
  HiOutlineClock,
  HiOutlineMagnifyingGlass,
  HiOutlineUser,
} from "react-icons/hi2";
import { useParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import ToolbarButton from "./app/ToolbarButton";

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

interface ToggleSwitchProps {
  enabled: boolean;
  onChange: (enabled: boolean) => void;
}

const ToggleSwitch: React.FC<ToggleSwitchProps> = ({ enabled, onChange }) => {
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: doesn't matter here
    // biome-ignore lint/a11y/useKeyWithClickEvents: doesn't matter here
    <div
      className={cn("toggle-switch", enabled ? "enabled" : "disabled")}
      onClick={() => onChange(!enabled)}
    >
      <div className="toggle-knob"></div>
    </div>
  );
};

interface AppBarProps {
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
}

export const AppBar: React.FC<AppBarProps> = ({
  sidebarCollapsed,
  onToggleSidebar,
}) => {
  const [flowEnabled, setFlowEnabled] = useState(true);
  const { flowId } = useParams();
  const currentFlow = useComputed(() => {
    const flow = flows.value.find((f) => f.id.toString() === flowId);
    return flow ? flow.name : "Untitled flow";
  });

  return (
    <div className={cn("app-bar", sidebarCollapsed && "sidebar-collapsed")}>
      <div className="left-section">
        {sidebarCollapsed && (
          <>
            <div className="logo-text">VibeFlow</div>
            {/** biome-ignore lint/a11y/noStaticElementInteractions: doesn't matter here */}
            {/** biome-ignore lint/a11y/useKeyWithClickEvents: doesn't matter here */}
            <div
              className="logo-symbol"
              onClick={onToggleSidebar}
              style={{ cursor: "pointer" }}
            >
              <HiOutlineBars3 className="w-6 h-6" />
            </div>
          </>
        )}
        <ToggleSwitch enabled={flowEnabled} onChange={setFlowEnabled} />
        <h1 className="flow-title">{currentFlow}</h1>
      </div>
      <div className="right-section">
        <Button className="rounded-full">
          <HiOutlineCheck className="w-4 h-4" />
          <span>Commit</span>
        </Button>
        <ToolbarButton>
          <HiOutlineClock className="w-5 h-5" />
        </ToolbarButton>
        <ToolbarButton>
          <HiOutlineMagnifyingGlass className="w-5 h-5" />
        </ToolbarButton>
        <div className="user-avatar">
          <HiOutlineUser className="w-6 h-6" />
        </div>
      </div>
    </div>
  );
};
