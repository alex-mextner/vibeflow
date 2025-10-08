import React, { useState, useEffect, useRef } from 'react';
import Markdown from 'react-markdown';
import './StickyNote.css';

interface StickyNoteProps {
  content?: string;
  color?: number;
  width?: number;
  height?: number;
  nodeId?: string;
  workflowId?: string;
  zoom?: number;
  onResize?: (width: number, height: number) => void;
}

const STICKY_COLORS_LIGHT = [
  '#FFD700', // 0: Yellow (default)
  '#FF6B6B', // 1: Red
  '#4ECDC4', // 2: Teal
  '#FF6B6B', // 3: Red
  '#F38181', // 4: Pink
  '#AA96DA', // 5: Purple
  '#FCBAD3', // 6: Light Pink
  '#E8E8E8', // 7: Light Grey
];

const STICKY_COLORS_DARK = [
  '#8B7500', // 0: Muted Yellow
  '#8B3A3A', // 1: Muted Red
  '#2E7D77', // 2: Muted Teal
  '#8B3A3A', // 3: Muted Red
  '#8B4A4A', // 4: Muted Pink
  '#6B5B8E', // 5: Muted Purple
  '#8B6B7A', // 6: Muted Light Pink
  '#5A5A5A', // 7: Muted Grey
];

const MIN_WIDTH = 150;
const MIN_HEIGHT = 100;

type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

export const StickyNote: React.FC<StickyNoteProps> = ({
  content = '',
  color = 0,
  width = 240,
  height = 160,
  nodeId,
  workflowId,
  zoom = 1,
  onResize
}) => {
  const [isDarkMode, setIsDarkMode] = useState(
    () => window.matchMedia('(prefers-color-scheme: dark)').matches
  );

  const [currentWidth, setCurrentWidth] = useState(width);
  const [currentHeight, setCurrentHeight] = useState(height);
  const [isResizing, setIsResizing] = useState(false);

  const resizeHandleRef = useRef<ResizeHandle | null>(null);
  const startPosRef = useRef({ x: 0, y: 0 });
  const startSizeRef = useRef({ width: 0, height: 0 });
  const currentSizeRef = useRef({ width: width, height: height });

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setIsDarkMode(e.matches);

    mediaQuery.addEventListener('change', handler);
    return () => mediaQuery.removeEventListener('change', handler);
  }, []);

  useEffect(() => {
    setCurrentWidth(width);
    setCurrentHeight(height);
  }, [width, height]);

  const handleResizeStart = (e: React.MouseEvent, handle: ResizeHandle) => {
    console.log('🎯 Resize start:', handle, 'current size:', currentWidth, 'x', currentHeight);
    e.preventDefault();
    e.stopPropagation();
    // Also stop propagation on the native event to prevent node drag
    e.nativeEvent.stopImmediatePropagation();

    setIsResizing(true);
    resizeHandleRef.current = handle;
    startPosRef.current = { x: e.clientX, y: e.clientY };
    startSizeRef.current = { width: currentWidth, height: currentHeight };

    document.addEventListener('mousemove', handleResizeMove);
    document.addEventListener('mouseup', handleResizeEnd);
  };

  const handleResizeMove = (e: MouseEvent) => {
    const handle = resizeHandleRef.current;
    if (!handle) {
      console.log('⚠️ No resize handle in move');
      return;
    }

    // Account for canvas zoom when calculating delta
    const dx = (e.clientX - startPosRef.current.x) / zoom;
    const dy = (e.clientY - startPosRef.current.y) / zoom;

    let newWidth = startSizeRef.current.width;
    let newHeight = startSizeRef.current.height;

    // Calculate new dimensions based on handle direction
    if (handle.includes('e')) {
      newWidth = Math.max(MIN_WIDTH, startSizeRef.current.width + dx);
    }
    if (handle.includes('w')) {
      newWidth = Math.max(MIN_WIDTH, startSizeRef.current.width - dx);
    }
    if (handle.includes('s')) {
      newHeight = Math.max(MIN_HEIGHT, startSizeRef.current.height + dy);
    }
    if (handle.includes('n')) {
      newHeight = Math.max(MIN_HEIGHT, startSizeRef.current.height - dy);
    }

    console.log('📏 Resizing:', { handle, dx, dy, newWidth, newHeight, zoom });

    // Store in ref for immediate access in handleResizeEnd
    currentSizeRef.current = { width: newWidth, height: newHeight };

    setCurrentWidth(newWidth);
    setCurrentHeight(newHeight);
  };

  const handleResizeEnd = async () => {
    // Use ref to get the actual final size (state might be stale)
    const finalWidth = currentSizeRef.current.width;
    const finalHeight = currentSizeRef.current.height;

    // Snap to grid (nearest 10px)
    const snappedWidth = Math.round(finalWidth / 10) * 10;
    const snappedHeight = Math.round(finalHeight / 10) * 10;

    console.log('✅ Resize end:', finalWidth, 'x', finalHeight, '→', snappedWidth, 'x', snappedHeight);

    setCurrentWidth(snappedWidth);
    setCurrentHeight(snappedHeight);
    setIsResizing(false);
    resizeHandleRef.current = null;

    document.removeEventListener('mousemove', handleResizeMove);
    document.removeEventListener('mouseup', handleResizeEnd);

    // Persist to API if nodeId and workflowId are provided
    if (nodeId && workflowId && (snappedWidth !== width || snappedHeight !== height)) {
      try {
        const response = await fetch(
          `http://localhost:7575/configs/${workflowId}/nodes/${nodeId}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              parameters: {
                width: snappedWidth,
                height: snappedHeight,
              },
            }),
          }
        );

        if (!response.ok) {
          console.error('Failed to update sticky note size');
        }
      } catch (error) {
        console.error('Error updating sticky note size:', error);
      }
    }

    onResize?.(snappedWidth, snappedHeight);
  };

  const colors = isDarkMode ? STICKY_COLORS_DARK : STICKY_COLORS_LIGHT;
  const bgColor = colors[color] || colors[0];

  const getCursorForHandle = (handle: ResizeHandle): string => {
    const cursors: Record<ResizeHandle, string> = {
      nw: 'nw-resize',
      n: 'n-resize',
      ne: 'ne-resize',
      e: 'e-resize',
      se: 'se-resize',
      s: 's-resize',
      sw: 'sw-resize',
      w: 'w-resize',
    };
    return cursors[handle];
  };

  return (
    <div
      className="sticky-note"
      style={{
        backgroundColor: bgColor,
        width: `${currentWidth}px`,
        height: `${currentHeight}px`,
        cursor: isResizing && resizeHandleRef.current ? getCursorForHandle(resizeHandleRef.current) : 'move',
      }}
    >
      <div className="sticky-note-content">
        <Markdown>{content}</Markdown>
      </div>

      {/* Resize handles */}
      {(['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as ResizeHandle[]).map((handle) => (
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
