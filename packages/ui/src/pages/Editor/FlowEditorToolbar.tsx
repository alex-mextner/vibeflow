import { useState } from "react";
import { useParams } from "react-router-dom";
import { HiOutlineCheck } from "react-icons/hi2";
import { Button } from "@/components/ui/button";
import { Toggle } from "@/components/ui/toggle";
import { InlineEdit } from "@/components/ui/inline-edit";
import { useComputed } from "@preact/signals-react";
import { flows, toggleFlowActive, updateFlow } from "@/store/flows";

interface FlowEditorToolbarProps {
  position: "left" | "right";
  flowName?: string;
}

export const FlowEditorToolbar: React.FC<FlowEditorToolbarProps> = ({
  position,
  flowName,
}) => {
  const { flowId } = useParams();
  const currentFlow = useComputed(() => {
    const flow = flows.value.find((f) => f.id === flowId);
    return flow || null;
  });

  if (position === "left") {
    return (
      <>
        <Toggle
          checked={currentFlow.value?.active ?? false}
          onChange={(checked) => flowId && toggleFlowActive(flowId, checked)}
        />
        <InlineEdit
          value={currentFlow.value?.name ?? flowName ?? "Untitled flow"}
          onChange={(newName) => flowId && updateFlow(flowId, { name: newName })}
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
