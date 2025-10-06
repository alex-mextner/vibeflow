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
import { configApi } from "@/api/config";
import { toast } from "sonner";

interface FlowEditorToolbarProps {
  position: "left" | "right";
  flowName?: string;
}

export const FlowEditorToolbar: React.FC<FlowEditorToolbarProps> = ({ position, flowName }) => {
  const { flowId } = useParams();
  const { data: workflow } = useFlow(flowId || "");
  const updateFlowMutation = useUpdateFlow();
  const { data: gitStatus } = useGitStatus();

  const [commitState, setCommitState] = useState<"idle" | "loading" | "editing">("idle");
  const [commitMessage, setCommitMessage] = useState("");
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

  const handleSaveClick = async () => {
    if (commitState === "editing") {
      // Approve commit
      try {
        await configApi.approveCommit(commitMessage);
        toast.success("Changes committed successfully");
        setCommitState("idle");
        setCommitMessage("");
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Failed to commit");
      }
    } else {
      // Prepare commit
      setCommitState("loading");
      try {
        const result = await configApi.prepareCommit();
        setCommitMessage(result.message);
        setCommitState("editing");
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Failed to prepare commit");
        setCommitState("idle");
      }
    }
  };

  const handleCancelCommit = async () => {
    await configApi.cancelCommit();
    setCommitState("idle");
    setCommitMessage("");
    setShowCancelDialog(false);
  };

  const handleEscape = (e: React.KeyboardEvent) => {
    if (e.key === "Escape" && commitState === "editing") {
      setShowCancelDialog(true);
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
          onChange={(e) => setCommitMessage(e.target.value)}
          onKeyDown={handleEscape}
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
