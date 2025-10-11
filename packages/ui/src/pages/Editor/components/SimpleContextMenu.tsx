import { useEffect, useRef, useState, type ReactNode, memo, useCallback } from "react";
import { createPortal } from "react-dom";
import { Copy, Scissors, Trash2, Files, Plus, ClipboardPaste, CheckSquare, Keyboard, BoxSelect } from "lucide-react";

/**
 * SimpleContextMenu - Custom context menu implementation without Radix UI
 *
 * WHY CUSTOM IMPLEMENTATION?
 *
 * Problem with Radix ContextMenu:
 * - Even when closed, Radix's ContextMenu component intercepts and processes mouse events
 * - This causes severe performance issues during pan/zoom operations on the canvas
 * - Each node has its own context menu wrapper, so with 50+ nodes, you get 50+ event listeners
 * - These event listeners slow down every mouse move, wheel, and drag operation
 *
 * Solutions tried:
 * 1. Disabling menu with props - still intercepts events
 * 2. Conditional rendering - React memo issues with frequently changing props
 * 3. Various Radix props (onPointerDownOutside, etc.) - still has performance overhead
 *
 * This custom implementation:
 * - Only renders menu content when actually open (via early return when !isOpen)
 * - Uses React Portal to render menu outside transformed canvas (fixes positioning)
 * - Lightweight event handlers only when needed
 * - Global singleton pattern ensures only one menu open at a time
 * - Optimized with React.memo and useCallback to minimize re-renders
 * - No event interception when menu is closed
 *
 * Performance impact:
 * - Before: Pan/zoom stutters with 50+ nodes
 * - After: Smooth 60fps pan/zoom regardless of node count
 */

// Global registry to track open menus and ensure only one is open at a time
let openMenuCloseFn: (() => void) | null = null;

export interface SimpleContextMenuProps {
  children: ReactNode;
  readonly?: boolean;
  contextType: "node" | "canvas";
  onDelete?: () => void;
  onCut?: () => void;
  onCopy?: () => void;
  onDuplicate?: () => void;
  onPaste?: () => void;
  onAddNode?: () => void;
  onSelectAll?: () => void;
  onShowHotkeys?: () => void;
  onDeleteConnection?: () => void;
  onExtractToSubflow?: () => void;
  onOpenChange?: (open: boolean) => void;
  hasSelection?: boolean;
  canPaste?: boolean;
  connectionUnderCursor?: string | null;
  disabled?: boolean;
  canExtractToSubflow?: boolean;
}

interface MenuPosition {
  x: number;
  y: number;
}

export const SimpleContextMenu = memo(function SimpleContextMenu({
  children,
  readonly = false,
  contextType,
  onDelete,
  onCut,
  onCopy,
  onDuplicate,
  onPaste,
  onAddNode,
  onSelectAll,
  onShowHotkeys,
  onDeleteConnection,
  onExtractToSubflow,
  onOpenChange,
  canPaste = false,
  connectionUnderCursor = null,
  disabled = false,
  canExtractToSubflow = false,
}: SimpleContextMenuProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [position, setPosition] = useState<MenuPosition>({ x: 0, y: 0 });
  const menuRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  // Don't show menu in readonly mode or when disabled
  const shouldShowMenu = !readonly && !disabled;

  const closeMenu = useCallback(() => {
    setIsOpen(false);
    onOpenChange?.(false);
    // Unregister this menu as the open one
    if (openMenuCloseFn === closeMenu) {
      openMenuCloseFn = null;
    }
  }, [onOpenChange]);

  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    if (!shouldShowMenu) return;

    e.preventDefault();
    e.stopPropagation();

    // Close any other open menu first (singleton pattern)
    // This ensures only one context menu is visible at a time
    if (openMenuCloseFn && openMenuCloseFn !== closeMenu) {
      openMenuCloseFn();
    }

    // Use clientX/clientY for fixed positioning
    // These are viewport coordinates, which work correctly with React Portal
    setPosition({ x: e.clientX, y: e.clientY });

    // Call onOpenChange BEFORE setIsOpen so parent can update selection
    // This allows nodes to be selected before the menu renders
    onOpenChange?.(true);
    setIsOpen(true);

    // Register this menu as the currently open one
    openMenuCloseFn = closeMenu;
  }, [shouldShowMenu, onOpenChange, closeMenu]);

  const handleItemClick = useCallback((action?: () => void) => {
    if (action) {
      action();
    }
    closeMenu();
  }, [closeMenu]);

  // Close menu on click outside
  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        closeMenu();
      }
    };

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeMenu();
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [isOpen]);

  // Auto-close when disabled becomes true
  useEffect(() => {
    if (disabled && isOpen) {
      closeMenu();
    }
  }, [disabled, isOpen]);

  // PERFORMANCE OPTIMIZATION: Early return when menu is closed
  // This prevents rendering all the menu JSX (buttons, icons, etc.) when not needed
  // With 50+ nodes, this saves rendering 50+ sets of menu items on every canvas update
  if (!isOpen) {
    return (
      <>
        {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions, jsx-a11y/click-events-have-key-events */}
        <div ref={containerRef} onContextMenu={handleContextMenu}>
          {children}
        </div>
      </>
    );
  }

  // When menu is open, render both wrapper and menu
  // Menu is rendered via Portal to document.body to avoid transform issues
  return (
    <>
      {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions, jsx-a11y/click-events-have-key-events */}
      <div ref={containerRef} onContextMenu={handleContextMenu}>
        {children}
      </div>

      {/* Render menu via Portal to document.body for correct positioning
          Portal ensures menu is outside the transformed canvas container,
          so clientX/clientY coordinates work correctly */}
      {shouldShowMenu && createPortal(
        <div
          ref={menuRef}
          className="fixed z-50 min-w-[14rem] rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
          style={{
            left: `${position.x}px`,
            top: `${position.y}px`,
          }}
        >
          {/* Node context menu */}
          {contextType === "node" && (
            <>
              <button
                onClick={() => handleItemClick(onCopy)}
                className="relative flex w-full cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-hidden select-none hover:bg-accent hover:text-accent-foreground"
              >
                <Copy className="w-4 h-4" />
                <span>Copy</span>
                <span className="ml-auto text-xs text-muted-foreground">⌘C</span>
              </button>
              <button
                onClick={() => handleItemClick(onCut)}
                className="relative flex w-full cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-hidden select-none hover:bg-accent hover:text-accent-foreground"
              >
                <Scissors className="w-4 h-4" />
                <span>Cut</span>
                <span className="ml-auto text-xs text-muted-foreground">⌘X</span>
              </button>
              <button
                onClick={() => handleItemClick(onDuplicate)}
                className="relative flex w-full cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-hidden select-none hover:bg-accent hover:text-accent-foreground"
              >
                <Files className="w-4 h-4" />
                <span>Duplicate</span>
                <span className="ml-auto text-xs text-muted-foreground">⌘D</span>
              </button>
              {canExtractToSubflow && (
                <>
                  <div className="h-px bg-border -mx-1 my-1" />
                  <button
                    onClick={() => handleItemClick(onExtractToSubflow)}
                    className="relative flex w-full cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-hidden select-none hover:bg-accent hover:text-accent-foreground"
                  >
                    <BoxSelect className="w-4 h-4" />
                    <span>Extract to Subflow</span>
                    <span className="ml-auto text-xs text-muted-foreground">⌘⇧G</span>
                  </button>
                </>
              )}
              <div className="h-px bg-border -mx-1 my-1" />
              <button
                onClick={() => handleItemClick(onDelete)}
                className="relative flex w-full cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-hidden select-none text-destructive hover:bg-destructive/10 hover:text-destructive"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete</span>
                <span className="ml-auto text-xs text-muted-foreground">⌫</span>
              </button>
            </>
          )}

          {/* Canvas context menu */}
          {contextType === "canvas" && (
            <>
              {connectionUnderCursor && (
                <>
                  <button
                    onClick={() => handleItemClick(onDeleteConnection)}
                    className="relative flex w-full cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-hidden select-none text-destructive hover:bg-destructive/10 hover:text-destructive"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>Delete connection</span>
                    <span className="ml-auto text-xs text-muted-foreground">⌫</span>
                  </button>
                  <div className="h-px bg-border -mx-1 my-1" />
                </>
              )}
              {canPaste && (
                <>
                  <button
                    onClick={() => handleItemClick(onPaste)}
                    className="relative flex w-full cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-hidden select-none hover:bg-accent hover:text-accent-foreground"
                  >
                    <ClipboardPaste className="w-4 h-4" />
                    <span>Paste</span>
                    <span className="ml-auto text-xs text-muted-foreground">⌘V</span>
                  </button>
                  <div className="h-px bg-border -mx-1 my-1" />
                </>
              )}
              <button
                onClick={() => handleItemClick(onSelectAll)}
                className="relative flex w-full cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-hidden select-none hover:bg-accent hover:text-accent-foreground"
              >
                <CheckSquare className="w-4 h-4" />
                <span>Select all</span>
                <span className="ml-auto text-xs text-muted-foreground">⌘A</span>
              </button>
              <button
                onClick={() => handleItemClick(onAddNode)}
                className="relative flex w-full cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-hidden select-none hover:bg-accent hover:text-accent-foreground"
              >
                <Plus className="w-4 h-4" />
                <span>Add node</span>
                <span className="ml-auto text-xs text-muted-foreground">A</span>
              </button>
              <div className="h-px bg-border -mx-1 my-1" />
              <button
                onClick={() => handleItemClick(onShowHotkeys)}
                className="relative flex w-full cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-hidden select-none hover:bg-accent hover:text-accent-foreground"
              >
                <Keyboard className="w-4 h-4" />
                <span>Keyboard shortcuts</span>
                <span className="ml-auto text-xs text-muted-foreground">?</span>
              </button>
            </>
          )}
        </div>,
        document.body
      )}
    </>
  );
});
