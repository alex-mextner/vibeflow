import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { HiOutlineClock, HiOutlineArrowUturnLeft } from "react-icons/hi2";
import { useWorkflowHistory } from "@/hooks/useWorkflowHistory";
import ToolbarButton from "@/components/app/ToolbarButton";

const CONFIG_API = import.meta.env.VITE_CONFIG_API_URL || "http://localhost:7575";

function formatTimeAgo(timestamp: number): string {
  const now = Date.now();
  const diff = now - timestamp;
  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (seconds < 60) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString();
}

interface WorkflowHistoryButtonProps {
  workflowId: string;
}

export const WorkflowHistoryButton: React.FC<WorkflowHistoryButtonProps> = ({ workflowId }) => {
  const [open, setOpen] = useState(false);
  const { history, currentHistoryId, canUndo, canRedo, refreshHistory } = useWorkflowHistory({ workflowId });
  const [restoringId, setRestoringId] = useState<string | null>(null);

  const handleRestore = async (entryId: string) => {
    setRestoringId(entryId);
    try {
      const response = await fetch(`${CONFIG_API}/history/${workflowId}/restore/${entryId}`, {
        method: "POST",
      });

      if (!response.ok) {
        console.error("Failed to restore history entry");
        return;
      }

      // Refresh history after restore
      await refreshHistory();
    } catch (error) {
      console.error("Failed to restore:", error);
    } finally {
      setRestoringId(null);
    }
  };

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <ToolbarButton>
          <HiOutlineClock className="w-5 h-5" />
        </ToolbarButton>
      </SheetTrigger>
      <SheetContent side="right" className="w-[400px] sm:w-[540px] flex flex-col p-0">
        <SheetHeader className="shrink-0 px-6 pt-6 pb-4">
          <SheetTitle>Flow History</SheetTitle>
          <SheetDescription>
            {history.length === 0
              ? "No history entries yet"
              : `Total entries: ${history.length}`}
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-2 overflow-y-auto flex-1 px-6">
          {history.length === 0 ? (
            <div className="text-center text-muted-foreground py-8">
              <HiOutlineClock className="w-12 h-12 mx-auto mb-2 opacity-20" />
              <p>No history entries yet</p>
            </div>
          ) : (
            [...history].reverse().map((entry) => {
              const isCurrentVersion = entry.id === currentHistoryId;
              const isGitCommit = entry.source === 'git';
              const canRestore = !isGitCommit && entry.snapshot;

              return (
                <div
                  key={entry.id}
                  className={`p-3 rounded-lg border ${
                    isCurrentVersion
                      ? "border-primary bg-primary/5"
                      : isGitCommit
                      ? "border-border bg-muted/20"
                      : "border-border hover:bg-muted/50"
                  } transition-colors`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium">
                          {entry.description || "Flow change"}
                        </span>
                        {isCurrentVersion && (
                          <span className="text-xs bg-primary text-primary-foreground px-2 py-0.5 rounded">
                            Current
                          </span>
                        )}
                        {isGitCommit && (
                          <span className="text-xs bg-muted text-muted-foreground px-2 py-0.5 rounded">
                            Git
                          </span>
                        )}
                      </div>
                      {entry.author && (
                        <div className="text-xs text-muted-foreground mt-1">
                          by {entry.author}
                        </div>
                      )}
                      <div className="text-xs text-muted-foreground mt-1">
                        {formatTimeAgo(entry.timestamp)}
                      </div>
                      {entry.snapshot && (
                        <div className="text-xs text-muted-foreground mt-1">
                          Nodes: {entry.snapshot.nodes?.length || 0}, Connections:{" "}
                          {Object.keys(entry.snapshot.connections || {}).length}
                        </div>
                      )}
                    </div>
                    {!isCurrentVersion && canRestore && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleRestore(entry.id)}
                        disabled={restoringId === entry.id}
                        className="shrink-0"
                      >
                        <HiOutlineArrowUturnLeft className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {history.length > 0 && (
          <div className="px-6 pb-6 pt-4 border-t text-xs text-muted-foreground shrink-0">
            <p>History is saved automatically on each flow change</p>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
};
