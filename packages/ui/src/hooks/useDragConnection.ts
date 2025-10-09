import { useState, useCallback, useRef } from 'react';

export type PortType = 'input' | 'output' | 'top' | 'bottom';

export interface DragConnectionState {
  isDragging: boolean;
  sourceNodeId: string | null;
  sourcePortId: string | null;
  sourcePortType: PortType | null;
  currentPosition: { x: number; y: number } | null;
  startPosition: { x: number; y: number } | null;
  hoveredNodeId: string | null;
  hoveredPortId: string | null;
  approachingNodeId: string | null;
  approachingPortId: string | null;
}

export interface Port {
  id: string;
  type: PortType;
  position: { x: number; y: number };
  nodeId: string;
}

export function useDragConnection() {
  const [dragState, setDragState] = useState<DragConnectionState>({
    isDragging: false,
    sourceNodeId: null,
    sourcePortId: null,
    sourcePortType: null,
    currentPosition: null,
    startPosition: null,
    hoveredNodeId: null,
    hoveredPortId: null,
    approachingNodeId: null,
    approachingPortId: null,
  });

  const dragStartRef = useRef<{ x: number; y: number } | null>(null);

  const startDrag = useCallback((
    nodeId: string,
    portId: string,
    portType: PortType,
    position: { x: number; y: number }
  ) => {
    dragStartRef.current = position;
    setDragState({
      isDragging: true,
      sourceNodeId: nodeId,
      sourcePortId: portId,
      sourcePortType: portType,
      currentPosition: position,
      startPosition: position,
      hoveredNodeId: null,
      hoveredPortId: null,
      approachingNodeId: null,
      approachingPortId: null,
    });
  }, []);

  const updateDragPosition = useCallback((position: { x: number; y: number }) => {
    setDragState(prev => ({
      ...prev,
      currentPosition: position,
    }));
  }, []);

  const setHoveredPort = useCallback((nodeId: string | null, portId: string | null) => {
    setDragState(prev => ({
      ...prev,
      hoveredNodeId: nodeId,
      hoveredPortId: portId,
    }));
  }, []);

  const setApproachingPort = useCallback((nodeId: string | null, portId: string | null) => {
    setDragState(prev => ({
      ...prev,
      approachingNodeId: nodeId,
      approachingPortId: portId,
    }));
  }, []);

  const endDrag = useCallback(() => {
    dragStartRef.current = null;
    setDragState({
      isDragging: false,
      sourceNodeId: null,
      sourcePortId: null,
      sourcePortType: null,
      currentPosition: null,
      startPosition: null,
      hoveredNodeId: null,
      hoveredPortId: null,
      approachingNodeId: null,
      approachingPortId: null,
    });
  }, []);

  const cancelDrag = useCallback(() => {
    endDrag();
  }, [endDrag]);

  return {
    dragState,
    startDrag,
    updateDragPosition,
    setHoveredPort,
    setApproachingPort,
    endDrag,
    cancelDrag,
  };
}

// Utility function to find the nearest input port to a given position
export function findNearestInputPort(
  position: { x: number; y: number },
  ports: Port[],
  maxDistance = 50
): Port | null {
  let nearestPort: Port | null = null;
  let minDistance = maxDistance;

  for (const port of ports) {
    if (port.type !== 'input') continue;

    const distance = Math.sqrt(
      Math.pow(position.x - port.position.x, 2) +
      Math.pow(position.y - port.position.y, 2)
    );

    if (distance < minDistance) {
      minDistance = distance;
      nearestPort = port;
    }
  }

  return nearestPort;
}

// Check if a position is near the left edge of a node
export function isNearLeftEdge(
  position: { x: number; y: number },
  nodePosition: { x: number; y: number },
  maxDistance = 50
): boolean {
  return Math.abs(position.x - nodePosition.x) < maxDistance;
}
