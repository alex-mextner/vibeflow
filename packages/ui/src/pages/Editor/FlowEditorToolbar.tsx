import { useParams, useNavigate, useLocation } from "react-router-dom";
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
import { WorkflowHistoryButton } from "./components/WorkflowHistoryButton";

interface FlowEditorToolbarProps {
  position: "left" | "right";
  flowName?: string;
  commitState?: "idle" | "loading" | "editing";
  commitMessage?: string;
  onCommitMessageChange?: (message: string) => void;
  onSave?: () => void;
  onCancelCommit?: () => void;
  onHistoryOpenChange?: (open: boolean) => void;
}

export const FlowEditorToolbar: React.FC<FlowEditorToolbarProps> = ({
  position,
  flowName,
  commitState = "idle",
  commitMessage = "",
  onCommitMessageChange,
  onSave,
  onCancelCommit,
  onHistoryOpenChange,
}) => {
  const { flowId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { data: workflow } = useFlow(flowId || "");
  const updateFlowMutation = useUpdateFlow();
  const { data: gitStatus } = useGitStatus(flowId);

  // Get parent workflow info from navigation state
  const parentWorkflowId = (location.state as any)?.parentWorkflowId;
  const parentWorkflowName = (location.state as any)?.parentWorkflowName;

  const [showCancelDialog, setShowCancelDialog] = useState(false);

  const hasChanges = gitStatus?.hasChanges ?? false;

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
    // Subflows are always active, don't show toggle
    const isSubflow = !!workflow?.belongsTo;

    return (
      <>
        {/* Show back button if we have parent workflow info from navigation */}
        {parentWorkflowId && (
          <>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate(`/flows/${parentWorkflowId}`)}
              className="text-sm"
            >
              ← Back to {parentWorkflowName || "parent workflow"}
            </Button>
            <div className="h-4 w-px bg-gray-300 dark:bg-gray-600" />
          </>
        )}
        {!isSubflow && (
          <Toggle checked={workflow?.active ?? false} onChange={handleToggleActive} />
        )}
        <InlineEdit
          value={workflow?.name ?? flowName ?? "Untitled flow"}
          onChange={handleNameChange}
          className="flow-title"
          placeholder="Untitled flow"
          minWidth={200}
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
        <Button className="rounded-full" onClick={handleSaveClick} disabled={commitState === "loading"}>
          {commitState === "loading" ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <HiOutlineCheck className="w-4 h-4" />
          )}
          <span>{commitState === "editing" ? "Commit" : "Save"}</span>
        </Button>
      )}

      <WorkflowHistoryButton workflowId={flowId || ""} onOpenChange={onHistoryOpenChange} />

      <AlertDialog open={showCancelDialog} onOpenChange={setShowCancelDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel Save?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to cancel? The prepared commit message will be deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setShowCancelDialog(false)}>Continue Editing</AlertDialogCancel>
            <AlertDialogAction onClick={handleCancelCommit}>Cancel Save</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};
