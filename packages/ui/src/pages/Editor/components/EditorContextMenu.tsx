import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import { Copy, Scissors, Trash2, Files, Plus, ClipboardPaste } from "lucide-react";
import type { ReactNode } from "react";

export interface EditorContextMenuProps {
  children: ReactNode;
  readonly?: boolean;
  contextType: "node" | "canvas";
  onDelete?: () => void;
  onCut?: () => void;
  onCopy?: () => void;
  onDuplicate?: () => void;
  onPaste?: () => void;
  onAddNode?: () => void;
  onDeleteConnection?: () => void;
  onOpenChange?: (open: boolean) => void;
  hasSelection?: boolean;
  canPaste?: boolean;
  connectionUnderCursor?: string | null;
  disabled?: boolean; // Disable context menu during pan/zoom
}

export function EditorContextMenu({
  children,
  readonly = false,
  contextType,
  onDelete,
  onCut,
  onCopy,
  onDuplicate,
  onPaste,
  onAddNode,
  onDeleteConnection,
  onOpenChange,
  hasSelection = false,
  canPaste = false,
  connectionUnderCursor = null,
  disabled = false,
}: EditorContextMenuProps) {
  // Don't render context menu wrapper in readonly mode or when disabled
  // This completely removes ContextMenu from DOM to prevent event interception
  if (readonly || disabled) {
    return <>{children}</>;
  }

  return (
    <ContextMenu onOpenChange={onOpenChange}>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent className="w-56">
        {/* Node context menu */}
        {contextType === "node" && hasSelection && (
          <>
            <ContextMenuItem onClick={onCopy} className="gap-2">
              <Copy className="w-4 h-4" />
              <span>Copy</span>
              <span className="ml-auto text-xs text-muted-foreground">⌘C</span>
            </ContextMenuItem>
            <ContextMenuItem onClick={onCut} className="gap-2">
              <Scissors className="w-4 h-4" />
              <span>Cut</span>
              <span className="ml-auto text-xs text-muted-foreground">⌘X</span>
            </ContextMenuItem>
            <ContextMenuItem onClick={onDuplicate} className="gap-2">
              <Files className="w-4 h-4" />
              <span>Duplicate</span>
              <span className="ml-auto text-xs text-muted-foreground">⌘D</span>
            </ContextMenuItem>
            <ContextMenuSeparator />
            <ContextMenuItem onClick={onDelete} className="gap-2 text-destructive focus:text-destructive">
              <Trash2 className="w-4 h-4" />
              <span>Delete</span>
              <span className="ml-auto text-xs text-muted-foreground">⌫</span>
            </ContextMenuItem>
          </>
        )}

        {/* Canvas context menu */}
        {contextType === "canvas" && (
          <>
            {/* Show Delete connection if cursor is over a connection */}
            {connectionUnderCursor && (
              <>
                <ContextMenuItem onClick={onDeleteConnection} className="gap-2 text-destructive focus:text-destructive">
                  <Trash2 className="w-4 h-4" />
                  <span>Delete connection</span>
                  <span className="ml-auto text-xs text-muted-foreground">⌫</span>
                </ContextMenuItem>
                <ContextMenuSeparator />
              </>
            )}
            {canPaste && (
              <>
                <ContextMenuItem onClick={onPaste} className="gap-2">
                  <ClipboardPaste className="w-4 h-4" />
                  <span>Paste</span>
                  <span className="ml-auto text-xs text-muted-foreground">⌘V</span>
                </ContextMenuItem>
                <ContextMenuSeparator />
              </>
            )}
            <ContextMenuItem onClick={onAddNode} className="gap-2">
              <Plus className="w-4 h-4" />
              <span>Add node</span>
              <span className="ml-auto text-xs text-muted-foreground">A</span>
            </ContextMenuItem>
          </>
        )}
      </ContextMenuContent>
    </ContextMenu>
  );
}
