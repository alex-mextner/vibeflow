import { useState } from "react";
import { useParams } from "react-router-dom";
import { HiOutlineCheck } from "react-icons/hi2";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useComputed, signal } from "@preact/signals-react";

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

interface FlowEditorToolbarProps {
  position: "left" | "right";
}

export const FlowEditorToolbar: React.FC<FlowEditorToolbarProps> = ({ position }) => {
  const [flowEnabled, setFlowEnabled] = useState(true);
  const { flowId } = useParams();
  const currentFlow = useComputed(() => {
    const flow = flows.value.find((f) => f.id.toString() === flowId);
    return flow ? flow.name : "Untitled flow";
  });

  if (position === "left") {
    return (
      <>
        <ToggleSwitch enabled={flowEnabled} onChange={setFlowEnabled} />
        <h1 className="flow-title">{currentFlow}</h1>
      </>
    );
  }

  return (
    <Button className="rounded-full">
      <HiOutlineCheck className="w-4 h-4" />
      <span>Commit</span>
    </Button>
  );
};
