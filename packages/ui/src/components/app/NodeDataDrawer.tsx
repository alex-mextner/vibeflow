import { X } from "lucide-react";
import { Button } from "../ui/button";
import { ScrollArea } from "../ui/scroll-area";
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
  if (!node) return null;

  const isExecuting = node.status === "executing";
  const hasOutput = node.status === "success" || node.status === "error";

  return (
    <div className="fixed right-0 top-0 bottom-0 w-96 bg-white border-l border-gray-200 shadow-lg z-50 flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between p-4 border-b border-gray-200">
        <div className="flex-1">
          <h2 className="text-lg font-semibold text-gray-900">{node.name}</h2>
          <p className="text-sm text-gray-500">{node.type}</p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={onClose}
          className="h-8 w-8 p-0"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      {/* Content */}
      <ScrollArea className="flex-1">
        <div className="p-4 space-y-6">
          {/* Status Badge */}
          {node.status && (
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
          {node.input && (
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
          {hasOutput && node.output && (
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
          {!node.input && !node.output && !isExecuting && (
            <div className="text-sm text-gray-500 italic">
              No execution data available yet
            </div>
          )}
        </div>
      </ScrollArea>
    </div>
  );
}
