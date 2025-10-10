import React, { memo } from 'react';
import { cn } from '@/lib/utils';
import './SubNode.css';
import './NodeStatus.css';

export type NodeExecutionStatus =
  | "idle"
  | "executing"
  | "success"
  | "error"
  | "paused";

export type SubNodeType = 'tool' | 'model' | 'parser';
type PortType = 'input' | 'output' | 'top' | 'bottom';

interface SubNodeProps {
  label?: string;
  status?: NodeExecutionStatus;
  inverted?: boolean; // Перевернутый лэйаут (радиусы снизу)
  nodeId?: string;
  subNodeType?: SubNodeType; // Тип субноды для определения позиции порта
  onPortMouseDown?: (nodeId: string, portId: string, portType: PortType, event: React.MouseEvent) => void;
  onPortMouseEnter?: (nodeId: string, portId: string, portType: PortType) => void;
  onPortMouseLeave?: () => void;
  connectedPorts?: Set<string>;
  hoveredPortId?: string | null;
  approachingPortId?: string | null;
  isDragging?: boolean;
  dragSourcePortType?: PortType | null;
  dragSourceNodeId?: string | null;
  readonly?: boolean; // Readonly mode - disable port interactions
}

const SubNodeComponent: React.FC<SubNodeProps> = ({
  label = 'Sub Node',
  status = 'idle',
  inverted = false,
  nodeId = '',
  subNodeType = 'tool',
  onPortMouseDown,
  onPortMouseEnter,
  onPortMouseLeave,
  connectedPorts = new Set(),
  hoveredPortId = null,
  approachingPortId = null,
  isDragging = false,
  dragSourcePortType = null,
  dragSourceNodeId = null,
  readonly = false
}) => {
  const handlePortMouseDown = (portId: string, portType: PortType) => (e: React.MouseEvent) => {
    if (readonly) return;
    e.stopPropagation();
    onPortMouseDown?.(nodeId, portId, portType, e);
  };

  const handlePortMouseEnter = (portId: string, portType: PortType) => () => {
    if (readonly) return;
    if (isDragging) {
      onPortMouseEnter?.(nodeId, portId, portType);
    }
  };

  const handlePortMouseLeave = () => {
    if (readonly) return;
    if (isDragging) {
      onPortMouseLeave?.();
    }
  };

  const isPortConnected = (portId: string) => connectedPorts.has(portId);
  const isPortHovered = (portId: string) => hoveredPortId === portId;
  const isPortApproaching = (portId: string) => approachingPortId === portId;

  // Check if port is compatible with current drag (should be active)
  const isPortActive = (portType: PortType) => {
    if (!isDragging || !dragSourcePortType) return false;
    // Don't activate ports on the source node itself
    if (dragSourceNodeId === nodeId) return false;
    // Subnodes have top/bottom ports that connect to AI Agent bottom/top ports
    // bottom (subnode) -> top (AI Agent), top (subnode) -> bottom (AI Agent)
    return (dragSourcePortType === 'bottom' && portType === 'top') ||
           (dragSourcePortType === 'top' && portType === 'bottom');
  };

  // Parser subnode has port at bottom, others at top
  const portAtBottom = subNodeType === 'parser';

  return (
    <div className="sub-node">
      <div className={cn(
        "sub-node-container",
        `node-${status}`,
        inverted && "sub-node-inverted",
        readonly && "readonly"
      )}>
        {/* Port at top for tool/model (connects to AI Agent bottom), or at bottom for parser (connects to AI Agent top) */}
        {!portAtBottom && (
          <div
            className={cn(
              "connection-port connection-port-top",
              !isPortConnected('output') && 'transparent',
              isPortActive('top') && 'active',
              isPortApproaching('output') && 'approaching',
              isPortHovered('output') && 'hovered'
            )}
            data-port-id="output"
            data-port-type="top"
            onMouseDown={handlePortMouseDown('output', 'top')}
            onMouseEnter={handlePortMouseEnter('output', 'top')}
            onMouseLeave={handlePortMouseLeave}
          />
        )}
        {portAtBottom && (
          <div
            className={cn(
              "connection-port connection-port-bottom",
              !isPortConnected('output') && 'transparent',
              isPortActive('bottom') && 'active',
              isPortApproaching('output') && 'approaching',
              isPortHovered('output') && 'hovered'
            )}
            data-port-id="output"
            data-port-type="bottom"
            onMouseDown={handlePortMouseDown('output', 'bottom')}
            onMouseEnter={handlePortMouseEnter('output', 'bottom')}
            onMouseLeave={handlePortMouseLeave}
          />
        )}
        <div className="sub-node-label">{label}</div>
      </div>
    </div>
  );
};

// Memoize to prevent re-renders during pan/zoom
export const SubNode = memo(SubNodeComponent, (prevProps, nextProps) => {
  return (
    prevProps.label === nextProps.label &&
    prevProps.status === nextProps.status &&
    prevProps.inverted === nextProps.inverted &&
    prevProps.nodeId === nextProps.nodeId &&
    prevProps.subNodeType === nextProps.subNodeType &&
    prevProps.hoveredPortId === nextProps.hoveredPortId &&
    prevProps.approachingPortId === nextProps.approachingPortId &&
    prevProps.isDragging === nextProps.isDragging &&
    prevProps.dragSourcePortType === nextProps.dragSourcePortType &&
    prevProps.dragSourceNodeId === nextProps.dragSourceNodeId &&
    prevProps.connectedPorts === nextProps.connectedPorts
  );
});
