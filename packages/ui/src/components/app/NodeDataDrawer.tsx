import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "../ui/sheet";
import type { NodeExecutionStatus } from "../../hooks/useExecutionWebSocket";

interface NodeData {
  id: string;
  name: string;
  type: string;
  status?: NodeExecutionStatus;
  input?: any;
  output?: any;
}

interface NodeDataDrawerProps {
  node: NodeData | null;
  onClose: () => void;
}

export function NodeDataDrawer({ node, onClose }: NodeDataDrawerProps) {
  const isExecuting = node?.status === "executing";
  const hasOutput = node?.status === "success" || node?.status === "error";

  console.log('NodeDataDrawer render:', { node, open: !!node });

  return (
    <Sheet open={!!node} onOpenChange={(open) => !open && onClose()}>
      <SheetContent side="right" className="w-[400px] sm:w-[540px] overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{node?.name || "Node Data"}</SheetTitle>
          <SheetDescription>{node?.type || ""}</SheetDescription>
        </SheetHeader>

        <div className="mt-6 space-y-6">
          {/* Status Badge */}
          {node?.status && (
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-foreground/70">Status:</span>
              <span
                className={`px-2 py-1 text-xs font-medium rounded-full ${
                  node.status === "executing"
                    ? "bg-orange-500/20 text-orange-400"
                    : node.status === "success"
                    ? "bg-green-500/20 text-green-400"
                    : node.status === "error"
                    ? "bg-red-500/20 text-red-400"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {node.status}
              </span>
            </div>
          )}

          {/* Input Data */}
          {node?.input && (
            <div>
              <h3 className="text-sm font-semibold text-foreground mb-2">
                Input Data
              </h3>
              <div className="bg-muted/50 rounded-lg p-3 border border-border">
                <pre className="text-xs text-muted-foreground whitespace-pre-wrap break-words font-mono">
                  {JSON.stringify(node.input, null, 2)}
                </pre>
              </div>
            </div>
          )}

          {/* Output Data (only if completed) */}
          {hasOutput && node?.output && (
            <div>
              <h3 className="text-sm font-semibold text-foreground mb-2">
                Output Data
              </h3>
              <div className="bg-muted/50 rounded-lg p-3 border border-border">
                <pre className="text-xs text-muted-foreground whitespace-pre-wrap break-words font-mono">
                  {JSON.stringify(node.output, null, 2)}
                </pre>
              </div>
            </div>
          )}

          {/* Executing message */}
          {isExecuting && !hasOutput && (
            <div className="text-sm text-muted-foreground italic">
              Node is currently executing...
            </div>
          )}

          {/* No data message */}
          {!node?.input && !node?.output && !isExecuting && (
            <div className="text-sm text-muted-foreground italic">
              No execution data available yet
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
