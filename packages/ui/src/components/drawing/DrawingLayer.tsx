import { useCallback, useEffect, useRef, useState } from 'react';
import type { DrawingStroke, DrawingText, DrawingTool } from '../../types/drawings';
import { generateStroke, getSvgPathFromStroke, getDrawingColor, isPointNearStroke, isPointInTextBounds } from '../../lib/drawingUtils';
import { useDrawingTool } from '../../hooks/useDrawingTool';
import rough from 'roughjs';

interface DrawingLayerProps {
  /** Strokes to render */
  strokes: DrawingStroke[];
  /** Texts to render */
  texts: DrawingText[];
  /** Pan offset */
  pan: { x: number; y: number };
  /** Zoom level */
  zoom: number;
  /** On new stroke drawn */
  onStrokeAdd: (stroke: DrawingStroke) => void;
  /** On text added */
  onTextAdd: (text: DrawingText) => void;
  /** On item erased (single) */
  onItemErase: (itemId: string) => void;
  /** On multiple items erased */
  onItemsErase: (itemIds: string[]) => void;
  /** Canvas width */
  width: number;
  /** Canvas height */
  height: number;
  /** Main canvas ref (for forwarding wheel events) */
  mainCanvasRef?: React.RefObject<HTMLDivElement>;
  /** Wheel event handler from parent */
  onWheel?: (e: WheelEvent) => void;
}

export function DrawingLayer({
  strokes,
  texts,
  pan,
  zoom,
  onStrokeAdd,
  onTextAdd,
  onItemErase,
  onItemsErase,
  width,
  height,
  mainCanvasRef,
  onWheel,
}: DrawingLayerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const roughCanvasRef = useRef<any>(null);
  const { activeTool, drawingColor } = useDrawingTool();

  // Current drawing state
  const [currentPoints, setCurrentPoints] = useState<[number, number][]>([]);
  const [isDrawing, setIsDrawing] = useState(false);

  // Eraser state - track items to be erased (shown with preview)
  const [itemsToErase, setItemsToErase] = useState<Set<string>>(new Set());
  const [isErasing, setIsErasing] = useState(false);

  // Initialize rough canvas
  useEffect(() => {
    if (canvasRef.current && !roughCanvasRef.current) {
      roughCanvasRef.current = rough.canvas(canvasRef.current);
    }
  }, []);

  // Render canvas with pan/zoom transform in context
  const renderStatic = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Clear canvas
    ctx.clearRect(0, 0, width, height);

    // Apply pan/zoom transform in context
    ctx.save();
    ctx.translate(pan.x, pan.y);
    ctx.scale(zoom, zoom);

    // Render strokes using perfect-freehand
    strokes.forEach((stroke) => {
      const generatedStroke = generateStroke(stroke.points);
      const pathData = getSvgPathFromStroke(generatedStroke);

      const path = new Path2D(pathData);
      ctx.fillStyle = stroke.color;

      // If marked for erasure, render with transparency
      if (itemsToErase.has(stroke.id)) {
        ctx.globalAlpha = 0.3;
      }

      ctx.fill(path);
      ctx.globalAlpha = 1.0;
    });

    // Render texts
    texts.forEach((text) => {
      ctx.save();
      ctx.font = `${text.fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
      ctx.fillStyle = text.color;

      // If marked for erasure, render with transparency
      if (itemsToErase.has(text.id)) {
        ctx.globalAlpha = 0.3;
      }

      ctx.fillText(text.text, text.x, text.y);
      ctx.restore();
    });

    // Render current drawing stroke
    if (isDrawing && currentPoints.length > 0) {
      const generatedStroke = generateStroke(currentPoints);
      const pathData = getSvgPathFromStroke(generatedStroke);

      const path = new Path2D(pathData);
      ctx.fillStyle = drawingColor;
      ctx.globalAlpha = 0.7;
      ctx.fill(path);
      ctx.globalAlpha = 1.0;
    }

    ctx.restore();
  }, [strokes, texts, currentPoints, isDrawing, width, height, drawingColor, itemsToErase, pan, zoom]);

  // Throttle rendering during pan/zoom using RAF
  useEffect(() => {
    let rafId: number | null = null;
    let scheduled = false;

    const scheduleRender = () => {
      if (scheduled) return;
      scheduled = true;
      rafId = requestAnimationFrame(() => {
        renderStatic();
        scheduled = false;
      });
    };

    scheduleRender();

    return () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
    };
  }, [renderStatic]);

  // Convert screen coordinates to world coordinates (accounting for pan/zoom)
  const screenToCanvas = useCallback((screenX: number, screenY: number): [number, number] => {
    // Screen coords -> world coords (inverse of pan/zoom transform)
    return [
      (screenX - pan.x) / zoom,
      (screenY - pan.y) / zoom,
    ];
  }, [pan, zoom]);

  // Handle mouse down
  const handleMouseDown = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!activeTool) return;

    // Use absolute coordinates relative to canvas element position
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    const screenX = e.clientX - rect.left;
    const screenY = e.clientY - rect.top;
    const [canvasX, canvasY] = screenToCanvas(screenX, screenY);

    if (activeTool === 'pen') {
      setIsDrawing(true);
      setCurrentPoints([[canvasX, canvasY]]);
    } else if (activeTool === 'eraser') {
      // Start continuous erasing mode
      setIsErasing(true);

      // Check what's under cursor and add to erase list
      const clickedStroke = strokes.find((stroke) =>
        isPointNearStroke([canvasX, canvasY], stroke.points, 15 / zoom)
      );

      if (clickedStroke) {
        setItemsToErase(new Set([clickedStroke.id]));
        return;
      }

      const clickedText = texts.find((text) =>
        isPointInTextBounds([canvasX, canvasY], text.x, text.y, text.text, text.fontSize)
      );

      if (clickedText) {
        setItemsToErase(new Set([clickedText.id]));
      }
    }
  }, [activeTool, screenToCanvas, strokes, texts, zoom]);

  // Handle mouse move
  const handleMouseMove = useCallback((e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;

    const screenX = e.clientX - rect.left;
    const screenY = e.clientY - rect.top;
    const [canvasX, canvasY] = screenToCanvas(screenX, screenY);

    if (isDrawing && activeTool === 'pen') {
      setCurrentPoints((prev) => [...prev, [canvasX, canvasY]]);
    } else if (isErasing && activeTool === 'eraser') {
      // Continue erasing - check what's under cursor
      const hoveredStroke = strokes.find((stroke) =>
        isPointNearStroke([canvasX, canvasY], stroke.points, 15 / zoom)
      );

      const hoveredText = texts.find((text) =>
        isPointInTextBounds([canvasX, canvasY], text.x, text.y, text.text, text.fontSize)
      );

      setItemsToErase((prev) => {
        const next = new Set(prev);
        if (hoveredStroke) next.add(hoveredStroke.id);
        if (hoveredText) next.add(hoveredText.id);
        return next;
      });
    }
  }, [isDrawing, isErasing, activeTool, screenToCanvas, strokes, texts, zoom]);

  // Handle mouse up
  const handleMouseUp = useCallback(() => {
    if (isDrawing && activeTool === 'pen') {
      if (currentPoints.length > 1) {
        // Save stroke
        const newStroke: DrawingStroke = {
          id: `stroke_${Date.now()}_${Math.random()}`,
          points: currentPoints,
          color: drawingColor,
          width: 4,
          timestamp: Date.now(),
        };

        onStrokeAdd(newStroke);
      }

      setIsDrawing(false);
      setCurrentPoints([]);
    } else if (isErasing && activeTool === 'eraser') {
      // Commit erasure - delete all marked items at once
      if (itemsToErase.size > 0) {
        onItemsErase(Array.from(itemsToErase));
      }

      setIsErasing(false);
      setItemsToErase(new Set());
    }
  }, [isDrawing, isErasing, activeTool, currentPoints, drawingColor, itemsToErase, onStrokeAdd, onItemsErase]);

  // Touch event passthrough - forward touch events to canvas below
  const handleTouchStart = useCallback((e: React.TouchEvent) => {
    // Don't intercept multi-touch gestures (pinch/pan)
    if (e.touches.length > 1) {
      // Let it bubble to canvasRef below
      return;
    }
    // Single touch - handle as drawing (if needed in future)
  }, []);

  const handleTouchMove = useCallback((e: React.TouchEvent) => {
    if (e.touches.length > 1) {
      // Multi-touch - let it bubble for pan/zoom
      return;
    }
  }, []);

  const handleTouchEnd = useCallback((e: React.TouchEvent) => {
    // Let it bubble
  }, []);

  const overlayRef = useRef<HTMLDivElement>(null);

  // Use native DOM to forward wheel events to parent handler
  useEffect(() => {
    // Only add listener when activeTool is active
    if (!activeTool || !onWheel) return;

    const overlay = overlayRef.current;
    if (!overlay) return;

    const handleNativeWheel = (e: WheelEvent) => {
      onWheel(e);
    };

    overlay.addEventListener('wheel', handleNativeWheel, { passive: false });

    return () => {
      overlay.removeEventListener('wheel', handleNativeWheel);
    };
  }, [onWheel, activeTool]);



  return (
    <>
      {/* Canvas for rendering drawings (visual only, events pass through) */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'none', // Always pass events through
          zIndex: 10, // Above nodes visually
        }}
      >
        <canvas
          ref={canvasRef}
          width={width}
          height={height}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: `${width}px`,
            height: `${height}px`,
            pointerEvents: 'none',
          }}
        />
      </div>

      {/* Invisible interactive overlay (only active when tool selected) */}
      {activeTool && (
        <div
          ref={overlayRef}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            pointerEvents: 'auto',
            zIndex: 50, // Above nodes and drawings, but below toolbars
            cursor: activeTool === 'pen' ? 'crosshair' : activeTool === 'eraser' ? 'pointer' : 'default',
            background: 'transparent',
            touchAction: 'pan-x pan-y pinch-zoom', // Allow trackpad gestures to pass through
          }}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
        />
      )}
    </>
  );
}
