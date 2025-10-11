import React, { memo, useMemo, useCallback, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { INode } from "@repo/config";
import { BasicNode } from "@/components/app/BasicNode";
import { AIAgentNode } from "@/components/app/AIAgentNode";
import type { NodeExecutionStatus } from "@/components/app/BasicNode";

interface WorkflowNodeProps {
  node: INode;
  x: number;
  y: number;
  connections: Record<string, any>;
  status?: NodeExecutionStatus;
  nodeData?: any;
  isSelected: boolean;
  onMouseDown: (nodeId: string, e: React.MouseEvent) => void;
  onDoubleClick: (nodeId: string, nodeData: any) => void;
  onPortMouseDown?: (nodeId: string, portId: string, portType: 'input' | 'output', event: React.MouseEvent) => void;
  onPortMouseEnter?: (nodeId: string, portId: string, portType: 'input' | 'output') => void;
  onPortMouseLeave?: () => void;
  hoveredPortId?: string | null;
  approachingPortId?: string | null;
  isDragging?: boolean;
  dragSourcePortType?: 'input' | 'output' | null;
  dragSourceNodeId?: string | null;
  dragOffsetX?: number;
  dragOffsetY?: number;
  zoom: number;
}

// Pure function to determine node variant - no re-creation on every render
function getNodeVariant(nodeType: string): "Webhook" | "Code" | "HTTP" | "If" | "Switch" | "Wait" | "Telegram" | "Default" {
  if (nodeType === "n8n-nodes-base.code") return "Code";
  if (nodeType === "n8n-nodes-base.httpRequest") return "HTTP";
  if (nodeType === "n8n-nodes-base.if") return "If";
  if (nodeType === "n8n-nodes-base.switch") return "Switch";
  if (nodeType === "n8n-nodes-base.wait") return "Wait";
  if (nodeType === "n8n-nodes-base.telegram") return "Telegram";
  if (nodeType.includes("webhook")) return "Webhook";
  return "Default";
}

// Calculate connected ports for a node - pure function
function calculateConnectedPorts(nodeName: string, connections: Record<string, any>): Set<string> {
  const connectedPorts = new Set<string>();

  // Check outgoing connections (outputs)
  const nodeConnections = connections[nodeName];
  if (nodeConnections) {
    // Check main output connections
    if (nodeConnections.main && Array.isArray(nodeConnections.main)) {
      const hasMainOutput = nodeConnections.main.some(
        (outputGroup: any) => Array.isArray(outputGroup) && outputGroup.length > 0,
      );
      if (hasMainOutput) {
        connectedPorts.add("main-output");
      }
    }
    // Check AI connections
    Object.keys(nodeConnections).forEach((key) => {
      if (key.startsWith("ai_")) {
        const connGroup = nodeConnections[key];
        if (Array.isArray(connGroup)) {
          const hasConnection = connGroup.some(
            (outputGroup: any) => Array.isArray(outputGroup) && outputGroup.length > 0,
          );
          if (hasConnection) {
            connectedPorts.add(key);
          }
        }
      }
    });
  }

  // Check incoming connections (inputs)
  Object.entries(connections).forEach(([sourceName, conns]: [string, any]) => {
    // Check main connections
    conns.main?.forEach((outputGroup: any) => {
      outputGroup.forEach((conn: any) => {
        if (conn.node === nodeName) {
          connectedPorts.add("main-input");
        }
      });
    });
    // Check AI connections
    Object.entries(conns).forEach(([connType, connGroups]) => {
      if (!connType.startsWith("ai_")) return;
      if (!Array.isArray(connGroups)) return;
      connGroups.forEach((outputGroup: any) => {
        if (!Array.isArray(outputGroup)) return;
        outputGroup.forEach((conn: any) => {
          if (conn.node === nodeName) {
            connectedPorts.add(connType);
          }
        });
      });
    });
  });

  return connectedPorts;
}

const WorkflowNodeComponent: React.FC<WorkflowNodeProps> = ({
  node,
  x,
  y,
  connections,
  status = "idle",
  nodeData,
  isSelected,
  onMouseDown,
  onDoubleClick,
  onPortMouseDown,
  onPortMouseEnter,
  onPortMouseLeave,
  hoveredPortId,
  approachingPortId,
  isDragging,
  dragSourcePortType,
  dragSourceNodeId,
  dragOffsetX = 0,
  dragOffsetY = 0,
  zoom,
}) => {
  const nodeId = node.id || node.name;
  const isWebhook = node.type.includes("webhook");
  const isAI = node.type === "@n8n/n8n-nodes-langchain.agent";
  const isStickyNote = node.type === "n8n-nodes-base.stickyNote";
  const isExecuteWorkflow = node.type === "n8n-nodes-base.executeWorkflow";

  const [isHovered, setIsHovered] = useState(false);
  const navigate = useNavigate();

  // Get subflow ID from ExecuteWorkflow parameters
  const subflowId = isExecuteWorkflow ? node.parameters?.workflowId : null;

  // Memoize connected ports calculation - only recalculate if connections change
  const connectedPorts = useMemo(
    () => calculateConnectedPorts(node.name, connections),
    [node.name, connections]
  );

  // Memoize handlers to prevent re-renders
  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      onMouseDown(nodeId, e);
    },
    [nodeId, onMouseDown]
  );

  const lastClickTimeRef = useRef<number>(0);

  const handleClick = useCallback(
    (e: React.MouseEvent) => {
      const now = Date.now();
      const timeSinceLastClick = now - lastClickTimeRef.current;

      // Double-click detection (within 300ms)
      if (timeSinceLastClick < 300) {
        onDoubleClick(nodeId, {
          id: nodeId,
          name: node.name,
          type: node.type,
          parameters: node.parameters,
          input: nodeData?.input,
          output: nodeData?.output,
          error: nodeData?.error,
        });
        lastClickTimeRef.current = 0;
      } else {
        lastClickTimeRef.current = now;
      }
    },
    [nodeId, node, nodeData, onDoubleClick]
  );

  // Sticky notes are now rendered directly in FlowEditor, not here
  if (isStickyNote) {
    return null;
  }

  // AI Agent node
  if (isAI) {
    return (
      <div
        key={nodeId}
        className={isSelected ? "node-wrapper selected-node" : "node-wrapper"}
        style={{
          position: "absolute",
          left: `${x + dragOffsetX}px`,
          top: `${y + dragOffsetY}px`,
          transform: dragOffsetX || dragOffsetY ? `translate(${dragOffsetX}px, ${dragOffsetY}px)` : undefined,
          zIndex: 10,
        }}
        onMouseDown={handleMouseDown}
        onClick={handleClick}
      >
        <AIAgentNode
          label={node.name}
          status={status}
          nodeId={nodeId}
          onPortMouseDown={onPortMouseDown}
          onPortMouseEnter={onPortMouseEnter}
          onPortMouseLeave={onPortMouseLeave}
          connectedPorts={connectedPorts}
          hoveredPortId={hoveredPortId}
          approachingPortId={approachingPortId}
          isDragging={isDragging}
          dragSourcePortType={dragSourcePortType}
          dragSourceNodeId={dragSourceNodeId}
        />
      </div>
    );
  }

  // Basic node (webhook, code, etc.)
  const variant = getNodeVariant(node.type);
  const showPlayButton = isWebhook && status === "idle";

  const handleGoToSubflow = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (subflowId) {
      navigate(`/flows/${subflowId}`);
    }
  }, [subflowId, navigate]);

  return (
    <div
      key={nodeId}
      className={isSelected ? "node-wrapper selected-node" : "node-wrapper"}
      style={{
        position: "absolute",
        left: `${x + dragOffsetX}px`,
        top: `${y + dragOffsetY}px`,
        transform: dragOffsetX || dragOffsetY ? `translate(${dragOffsetX}px, ${dragOffsetY}px)` : undefined,
        zIndex: 10,
      }}
      onMouseDown={handleMouseDown}
      onClick={handleClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <BasicNode
        variant={variant}
        label={node.name}
        status={status}
        showPlayButton={showPlayButton}
        nodeId={nodeId}
        onPortMouseDown={onPortMouseDown}
        onPortMouseEnter={onPortMouseEnter}
        onPortMouseLeave={onPortMouseLeave}
        connectedPorts={connectedPorts}
        hideInputPort={isWebhook}
        hoveredPortId={hoveredPortId}
        approachingPortId={approachingPortId}
        isDragging={isDragging}
        dragSourcePortType={dragSourcePortType}
        dragSourceNodeId={dragSourceNodeId}
      />
      {/* Go to Subflow button for ExecuteWorkflow nodes */}
      {isExecuteWorkflow && subflowId && isHovered && (
        <button
          type="button"
          onClick={handleGoToSubflow}
          style={{
            position: "absolute",
            top: "-8px",
            right: "-8px",
            width: "24px",
            height: "24px",
            borderRadius: "50%",
            border: "1px solid rgba(0, 0, 0, 0.1)",
            background: "white",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
            fontSize: "14px",
            zIndex: 20,
            boxShadow: "0 2px 4px rgba(0, 0, 0, 0.1)",
          }}
          title="Go to subflow"
        >
          →
        </button>
      )}
    </div>
  );
};

// Memoize the component - only re-render if props actually change
export const WorkflowNode = memo(WorkflowNodeComponent, (prevProps, nextProps) => {
  return (
    prevProps.node === nextProps.node &&
    prevProps.x === nextProps.x &&
    prevProps.y === nextProps.y &&
    prevProps.connections === nextProps.connections &&
    prevProps.status === nextProps.status &&
    prevProps.isSelected === nextProps.isSelected &&
    prevProps.hoveredPortId === nextProps.hoveredPortId &&
    prevProps.approachingPortId === nextProps.approachingPortId &&
    prevProps.isDragging === nextProps.isDragging &&
    prevProps.dragSourcePortType === nextProps.dragSourcePortType &&
    prevProps.dragSourceNodeId === nextProps.dragSourceNodeId &&
    prevProps.dragOffsetX === nextProps.dragOffsetX &&
    prevProps.dragOffsetY === nextProps.dragOffsetY &&
    prevProps.zoom === nextProps.zoom
  );
});

WorkflowNode.displayName = "WorkflowNode";
