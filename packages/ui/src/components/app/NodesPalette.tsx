import { useState, useMemo } from "react";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";
import { useAvailableNodes } from "@/store/flows";

interface NodesPaletteProps {
  onSelectNode: (nodeType: string) => void;
}

// Parse node type to extract display name
const parseNodeType = (type: string) => {
  // Extract last part after last dot
  const parts = type.split(".");
  const name = parts[parts.length - 1];

  // Convert camelCase to Title Case
  const displayName = name
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (str) => str.toUpperCase())
    .trim();

  return { displayName, type };
};

// Group nodes by category
const categorizeNodes = (nodes: string[]) => {
  const categories: Record<string, string[]> = {
    Triggers: [],
    Actions: [],
    AI: [],
    Utils: [],
    Other: [],
  };

  nodes.forEach((node) => {
    const lower = node.toLowerCase();

    if (lower.includes("webhook") || lower.includes("trigger") || lower.includes("timer")) {
      categories.Triggers.push(node);
    } else if (lower.includes("langchain") || lower.includes("agent") || lower.includes("llm")) {
      categories.AI.push(node);
    } else if (lower.includes("code") || lower.includes("function") || lower.includes("if") || lower.includes("switch")) {
      categories.Utils.push(node);
    } else if (lower.includes("http") || lower.includes("telegram") || lower.includes("brave")) {
      categories.Actions.push(node);
    } else {
      categories.Other.push(node);
    }
  });

  // Remove empty categories
  return Object.entries(categories).filter(([, nodes]) => nodes.length > 0);
};

export const NodesPalette: React.FC<NodesPaletteProps> = ({ onSelectNode }) => {
  const [searchTerm, setSearchTerm] = useState("");
  const { data, isLoading, error } = useAvailableNodes();

  const nodes = data?.nodes ?? [];

  const filteredAndCategorized = useMemo(() => {
    const filtered = nodes.filter((node) => {
      const { displayName } = parseNodeType(node);
      return (
        displayName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        node.toLowerCase().includes(searchTerm.toLowerCase())
      );
    });

    return categorizeNodes(filtered);
  }, [nodes, searchTerm]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-full text-sm text-muted-foreground">
        Loading nodes...
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-full text-sm text-destructive">
        Failed to load nodes
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <div className="p-4 border-b">
        <Input
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Search nodes..."
          className="w-full"
          autoFocus
        />
      </div>

      <ScrollArea className="flex-1">
        <div className="p-4 space-y-6">
          {filteredAndCategorized.length === 0 && (
            <div className="text-sm text-muted-foreground text-center py-8">
              No nodes found
            </div>
          )}

          {filteredAndCategorized.map(([category, categoryNodes]) => (
            <div key={category}>
              <h3 className="text-xs font-semibold text-muted-foreground uppercase mb-2">
                {category}
              </h3>
              <div className="space-y-1">
                {categoryNodes.map((node) => {
                  const { displayName } = parseNodeType(node);
                  return (
                    <button
                      key={node}
                      onClick={() => onSelectNode(node)}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData("application/vibeflow-node", node);
                        e.dataTransfer.effectAllowed = "copy";
                      }}
                      className={cn(
                        "w-full text-left px-3 py-2 rounded-md text-sm",
                        "hover:bg-accent hover:text-accent-foreground",
                        "transition-colors cursor-grab active:cursor-grabbing",
                        "focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2"
                      )}
                      type="button"
                    >
                      <div className="font-medium">{displayName}</div>
                      <div className="text-xs text-muted-foreground truncate">
                        {node}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </ScrollArea>
    </div>
  );
};
