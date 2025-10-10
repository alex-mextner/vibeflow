import React, { useState, useEffect, useRef } from "react";
import Markdown from "react-markdown";
import "./StickyNote.css";

interface StickyNoteProps {
  content?: string;
  color?: number;
  width?: number;
  height?: number;
  x?: number;
  y?: number;
  nodeId?: string;
  workflowId?: string;
  zoom?: number;
  readonly?: boolean;
  onResize?: (width: number, height: number, deltaX: number, deltaY: number) => void;
}

const STICKY_COLORS_LIGHT = [
  "#FFF5D6", // 0: Yellow (default)
  "#FFF5D6", // 1: Yellow (default)
  "#F8E3C4", // 2: Orange
  "#FCD9DD", // 3: Red
  "#D7F5E6", // 4: Green
  "#DDEBF8", // 5: Blue
  "#E6E5F6", // 6: Purple
  "#FBFCFE", // 7: Grey
];

const STICKY_COLORS_DARK = [
  "#4A4020", // 0: Muted Yellow
  "#4A4020", // 1: Muted Yellow
  "#4A3828", // 2: Muted Orange
  "#4A2C2E", // 3: Muted Red
  "#2A3F38", // 4: Muted Green
  "#2E3A4A", // 5: Muted Blue
  "#3C3A4A", // 6: Muted Purple
  "#3A3A3C", // 7: Muted Grey
];

const MIN_WIDTH = 150;
const MIN_HEIGHT = 100;

type ResizeHandle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

export const StickyNote: React.FC<StickyNoteProps> = ({
  content = "",
  color = 0,
  width = 240,
  height = 160,
  x = 0,
  y = 0,
  nodeId,
  workflowId,
  readonly = false,
  zoom = 1,
  onResize,
}) => {
  const [isDarkMode, setIsDarkMode] = useState(() => window.matchMedia("(prefers-color-scheme: dark)").matches);

  const [currentWidth, setCurrentWidth] = useState(width);
  const [currentHeight, setCurrentHeight] = useState(height);
  const [isResizing, setIsResizing] = useState(false);

  const resizeHandleRef = useRef<ResizeHandle | null>(null);
  const startPosRef = useRef({ x: 0, y: 0 });
  const startSizeRef = useRef({ width: 0, height: 0 });
  const currentSizeRef = useRef({ width: width, height: height });
  const currentOffsetRef = useRef({ x: 0, y: 0 });

  // Temporary element ref for direct DOM manipulation during resize
  const noteRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    const handler = (e: MediaQueryListEvent) => setIsDarkMode(e.matches);

    mediaQuery.addEventListener("change", handler);
    return () => mediaQuery.removeEventListener("change", handler);
  }, []);

  useEffect(() => {
    setCurrentWidth(width);
    setCurrentHeight(height);
    // Also update DOM to match props (in case of server update)
    if (noteRef.current && !isResizing) {
      noteRef.current.style.width = `${width}px`;
      noteRef.current.style.height = `${height}px`;
    }
  }, [width, height, isResizing]);

  // Reset transform when wrapper position updates from server
  useEffect(() => {
    const offsetX = currentOffsetRef.current.x;
    const offsetY = currentOffsetRef.current.y;

    if (noteRef.current?.style.transform && (offsetX !== 0 || offsetY !== 0)) {
      console.log(
        "📍 Wrapper position updated from server, clearing transform. x:",
        x,
        "y:",
        y,
        "offset:",
        offsetX,
        offsetY,
      );
      noteRef.current.style.transform = "";
      currentOffsetRef.current = { x: 0, y: 0 };
    }
  }, [x, y]);

  const handleResizeStart = (e: React.MouseEvent, handle: ResizeHandle) => {
    console.log("🎯 Resize start:", handle, "current size:", currentWidth, "x", currentHeight);
    e.preventDefault();
    e.stopPropagation();
    // Also stop propagation on the native event to prevent node drag
    e.nativeEvent.stopImmediatePropagation();

    setIsResizing(true);
    resizeHandleRef.current = handle;
    startPosRef.current = { x: e.clientX, y: e.clientY };
    startSizeRef.current = { width: currentWidth, height: currentHeight };
    currentOffsetRef.current = { x: 0, y: 0 };

    document.addEventListener("mousemove", handleResizeMove);
    document.addEventListener("mouseup", handleResizeEnd);
  };

  const handleResizeMove = (e: MouseEvent) => {
    const handle = resizeHandleRef.current;
    if (!handle || !noteRef.current) {
      console.log("⚠️ No resize handle in move");
      return;
    }

    // Account for canvas zoom when calculating delta
    const dx = (e.clientX - startPosRef.current.x) / zoom;
    const dy = (e.clientY - startPosRef.current.y) / zoom;

    let newWidth = startSizeRef.current.width;
    let newHeight = startSizeRef.current.height;
    let offsetX = 0;
    let offsetY = 0;

    // Calculate new dimensions and offset based on handle direction
    if (handle.includes("e")) {
      newWidth = Math.max(MIN_WIDTH, startSizeRef.current.width + dx);
    }
    if (handle.includes("w")) {
      const targetWidth = startSizeRef.current.width - dx;
      if (targetWidth >= MIN_WIDTH) {
        newWidth = targetWidth;
        offsetX = dx;
      } else {
        newWidth = MIN_WIDTH;
        offsetX = startSizeRef.current.width - MIN_WIDTH;
      }
    }
    if (handle.includes("s")) {
      newHeight = Math.max(MIN_HEIGHT, startSizeRef.current.height + dy);
    }
    if (handle.includes("n")) {
      const targetHeight = startSizeRef.current.height - dy;
      if (targetHeight >= MIN_HEIGHT) {
        newHeight = targetHeight;
        offsetY = dy;
      } else {
        newHeight = MIN_HEIGHT;
        offsetY = startSizeRef.current.height - MIN_HEIGHT;
      }
    }

    console.log("📏 Resizing:", { handle, dx, dy, newWidth, newHeight, offsetX, offsetY, zoom });

    // Store in ref for immediate access in handleResizeEnd
    currentSizeRef.current = { width: newWidth, height: newHeight };
    currentOffsetRef.current = { x: offsetX, y: offsetY };

    // Direct DOM manipulation for smooth visual update
    noteRef.current.style.width = `${newWidth}px`;
    noteRef.current.style.height = `${newHeight}px`;
    noteRef.current.style.transform = `translate(${offsetX}px, ${offsetY}px)`;
  };

  const handleResizeEnd = async () => {
    // Use ref to get the actual final size and offset (state might be stale)
    const finalWidth = currentSizeRef.current.width;
    const finalHeight = currentSizeRef.current.height;
    const offsetX = currentOffsetRef.current.x;
    const offsetY = currentOffsetRef.current.y;

    // Snap to grid (nearest 20px)
    const snappedWidth = Math.round(finalWidth / 20) * 20;
    const snappedHeight = Math.round(finalHeight / 20) * 20;

    // Snap final position (not offset!)
    const finalX = (x || 0) + offsetX;
    const finalY = (y || 0) + offsetY;
    const snappedX = Math.round(finalX / 20) * 20;
    const snappedY = Math.round(finalY / 20) * 20;
    const snappedOffsetX = snappedX - (x || 0);
    const snappedOffsetY = snappedY - (y || 0);

    console.log(
      "✅ Resize end:",
      finalWidth,
      "x",
      finalHeight,
      "→",
      snappedWidth,
      "x",
      snappedHeight,
      "pos:",
      finalX,
      finalY,
      "→",
      snappedX,
      snappedY,
    );

    // DON'T update state here - let the props update from server trigger the snap
    setIsResizing(false);
    resizeHandleRef.current = null;

    document.removeEventListener("mousemove", handleResizeMove);
    document.removeEventListener("mouseup", handleResizeEnd);

    // Persist to API if nodeId and workflowId are provided
    const sizeChanged = snappedWidth !== width || snappedHeight !== height;
    const posChanged = snappedOffsetX !== 0 || snappedOffsetY !== 0;

    if (nodeId && workflowId && (sizeChanged || posChanged)) {
      try {
        const updates: any = {};
        if (sizeChanged) {
          updates.parameters = {
            width: snappedWidth,
            height: snappedHeight,
          };
        }
        if (posChanged) {
          updates.position = [snappedX, snappedY];
        }

        const response = await fetch(`http://localhost:7575/configs/${workflowId}/nodes/${nodeId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(updates),
        });

        if (!response.ok) {
          console.error("Failed to update sticky note");
          // Reset transform and size on error
          if (noteRef.current) {
            noteRef.current.style.transform = "";
            noteRef.current.style.width = `${width}px`;
            noteRef.current.style.height = `${height}px`;
          }
          currentOffsetRef.current = { x: 0, y: 0 };
        }
        // On success, WebSocket will update props and useEffect will apply snapped values
      } catch (error) {
        console.error("Error updating sticky note:", error);
        // Reset transform and size on error
        if (noteRef.current) {
          noteRef.current.style.transform = "";
          noteRef.current.style.width = `${width}px`;
          noteRef.current.style.height = `${height}px`;
        }
        currentOffsetRef.current = { x: 0, y: 0 };
      }
    } else if (snappedOffsetX === 0 && snappedOffsetY === 0) {
      // No position change, props won't update, so reset transform immediately
      if (noteRef.current) {
        noteRef.current.style.transform = "";
      }
    }

    onResize?.(snappedWidth, snappedHeight, snappedOffsetX, snappedOffsetY);
  };

  const colors = isDarkMode ? STICKY_COLORS_DARK : STICKY_COLORS_LIGHT;
  const bgColor = colors[color] || colors[0];

  const getCursorForHandle = (handle: ResizeHandle): string => {
    const cursors: Record<ResizeHandle, string> = {
      nw: "nw-resize",
      n: "n-resize",
      ne: "ne-resize",
      e: "e-resize",
      se: "se-resize",
      s: "s-resize",
      sw: "sw-resize",
      w: "w-resize",
    };
    return cursors[handle];
  };

  return (
    <div
      ref={noteRef}
      className="sticky-note"
      style={{
        backgroundColor: bgColor,
        width: `${currentWidth}px`,
        height: `${currentHeight}px`,
        cursor: readonly ? "default" : (isResizing && resizeHandleRef.current ? getCursorForHandle(resizeHandleRef.current) : "move"),
        pointerEvents: readonly ? "none" : "auto",
      }}
    >
      <div className="sticky-note-content">
        <Markdown>{content}</Markdown>
      </div>

      {/* Resize handles - edges first, then corners (for correct z-index layering) */}
      {!readonly && (["n", "e", "s", "w", "nw", "ne", "se", "sw"] as ResizeHandle[]).map((handle) => (
        <div
          key={handle}
          className={`resize-handle resize-handle-${handle}`}
          style={{ cursor: getCursorForHandle(handle) }}
          onMouseDown={(e) => handleResizeStart(e, handle)}
        />
      ))}
    </div>
  );
};
