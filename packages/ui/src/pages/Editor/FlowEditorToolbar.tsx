import { useParams } from "react-router-dom";
import { useState } from "react";
import { HiOutlineCheck } from "react-icons/hi2";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Toggle } from "@/components/ui/toggle";
import { InlineEdit } from "@/components/ui/inline-edit";
import { Input } from "@/components/ui/input";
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
import { useFlow, useUpdateFlow, useGitStatus } from "@/store/flows";

interface FlowEditorToolbarProps {
  position: "left" | "right";
  flowName?: string;
  commitState?: "idle" | "loading" | "editing";
  commitMessage?: string;
  onCommitMessageChange?: (message: string) => void;
  onSave?: () => void;
  onCancelCommit?: () => void;
}

export const FlowEditorToolbar: React.FC<FlowEditorToolbarProps> = ({
  position,
  flowName,
  commitState = "idle",
  commitMessage = "",
  onCommitMessageChange,
  onSave,
  onCancelCommit,
}) => {
  const { flowId } = useParams();
  const { data: workflow } = useFlow(flowId || "");
  const updateFlowMutation = useUpdateFlow();
  const { data: gitStatus } = useGitStatus(flowId);

  const [showCancelDialog, setShowCancelDialog] = useState(false);

  const hasChanges = gitStatus?.hasChanges ?? false;

  // Debug logging
  console.log('[FlowEditorToolbar] gitStatus:', gitStatus);
  console.log('[FlowEditorToolbar] hasChanges:', hasChanges);
  console.log('[FlowEditorToolbar] commitState:', commitState);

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

  const handleSaveClick = () => {
    onSave?.();
  };

  const handleCancelCommit = () => {
    onCancelCommit?.();
    setShowCancelDialog(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape" && commitState === "editing") {
      setShowCancelDialog(true);
    } else if (e.key === "Enter" && commitState === "editing") {
      e.preventDefault();
      handleSaveClick();
    }
  };

  if (position === "left") {
    return (
      <>
        <Toggle checked={workflow?.active ?? false} onChange={handleToggleActive} />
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
    <>
      {commitState === "editing" && (
        <Input
          value={commitMessage}
          onChange={(e) => onCommitMessageChange?.(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="Commit message..."
          className="w-96 mr-2"
          autoFocus
        />
      )}
      {(hasChanges || commitState !== "idle") && (
        <Button
          className="rounded-full"
          onClick={handleSaveClick}
          disabled={commitState === "loading"}
        >
          {commitState === "loading" ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <HiOutlineCheck className="w-4 h-4" />
          )}
          <span>{commitState === "editing" ? "Commit" : "Save"}</span>
        </Button>
      )}

      <AlertDialog open={showCancelDialog} onOpenChange={setShowCancelDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Отменить сохранение?</AlertDialogTitle>
            <AlertDialogDescription>
              Вы уверены что хотите отменить сохранение? Подготовленное сообщение коммита будет удалено.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setShowCancelDialog(false)}>
              Продолжить редактирование
            </AlertDialogCancel>
            <AlertDialogAction onClick={handleCancelCommit}>
              Отменить сохранение
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
