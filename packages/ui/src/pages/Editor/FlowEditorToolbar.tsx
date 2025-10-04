import { useParams } from "react-router-dom";
import { HiOutlineCheck } from "react-icons/hi2";
import { Button } from "@/components/ui/button";
import { Toggle } from "@/components/ui/toggle";
import { InlineEdit } from "@/components/ui/inline-edit";
import { useFlow, useUpdateFlow } from "@/store/flows";

interface FlowEditorToolbarProps {
  position: "left" | "right";
  flowName?: string;
}

export const FlowEditorToolbar: React.FC<FlowEditorToolbarProps> = ({
  position,
  flowName,
}) => {
  const { flowId } = useParams();
  const { data: workflow } = useFlow(flowId || "");
  const updateFlowMutation = useUpdateFlow();

  const handleToggleActive = (checked: boolean) => {
    if (!flowId || !workflow) return;
    updateFlowMutation.mutate({
      id: flowId,
      workflow: { ...workflow, active: checked },
    });
  };

  const handleNameChange = (newName: string) => {
    if (!flowId || !workflow) return;
    updateFlowMutation.mutate({
      id: flowId,
      workflow: { ...workflow, name: newName },
    });
  };

  if (position === "left") {
    return (
      <>
        <Toggle
          checked={workflow?.active ?? false}
          onChange={handleToggleActive}
        />
        <InlineEdit
          value={workflow?.name ?? flowName ?? "Untitled flow"}
          onChange={handleNameChange}
          className="flow-title"
          placeholder="Untitled flow"
        />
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
