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
              <span className="text-sm font-medium text-gray-700">Status:</span>
              <span
                className={`px-2 py-1 text-xs font-medium rounded-full ${
                  node.status === "executing"
                    ? "bg-orange-100 text-orange-700"
                    : node.status === "success"
                    ? "bg-green-100 text-green-700"
                    : node.status === "error"
                    ? "bg-red-100 text-red-700"
                    : "bg-gray-100 text-gray-700"
                }`}
              >
                {node.status}
              </span>
            </div>
          )}

          {/* Input Data */}
          {node?.input && (
            <div>
              <h3 className="text-sm font-semibold text-gray-900 mb-2">
                Input Data
              </h3>
              <div className="bg-gray-50 rounded-lg p-3 border border-gray-200">
                <pre className="text-xs text-gray-700 whitespace-pre-wrap break-words font-mono">
                  {JSON.stringify(node.input, null, 2)}
                </pre>
              </div>
            </div>
          )}

          {/* Output Data (only if completed) */}
          {hasOutput && node?.output && (
            <div>
              <h3 className="text-sm font-semibold text-gray-900 mb-2">
                Output Data
              </h3>
              <div className="bg-gray-50 rounded-lg p-3 border border-gray-200">
                <pre className="text-xs text-gray-700 whitespace-pre-wrap break-words font-mono">
                  {JSON.stringify(node.output, null, 2)}
                </pre>
              </div>
            </div>
          )}

          {/* Executing message */}
          {isExecuting && !hasOutput && (
            <div className="text-sm text-gray-500 italic">
              Node is currently executing...
            </div>
          )}

          {/* No data message */}
          {!node?.input && !node?.output && !isExecuting && (
            <div className="text-sm text-gray-500 italic">
              No execution data available yet
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
