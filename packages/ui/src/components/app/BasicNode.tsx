import React, { memo } from "react";
import { cn } from "@/lib/utils";
import "./BasicNode.css";
import "./NodeStatus.css";

export type NodeExecutionStatus = "idle" | "executing" | "success" | "error" | "paused";
type PortType = "input" | "output" | "top" | "bottom";

interface BasicNodeProps {
  variant?: "Webhook" | "Code" | "HTTP" | "If" | "Switch" | "Wait" | "Telegram" | "Default";
  label?: string;
  status?: NodeExecutionStatus;
  showPlayButton?: boolean;
  onPlayClick?: (e: React.MouseEvent) => void;
  nodeId?: string;
  nodeType?: string; // Node type for special port handling (e.g., outputParserStructured)
  onPortMouseDown?: (nodeId: string, portId: string, portType: PortType, event: React.MouseEvent) => void;
  onPortMouseEnter?: (nodeId: string, portId: string, portType: PortType) => void;
  onPortMouseLeave?: () => void;
  connectedPorts?: Set<string>; // Set of connected port IDs
  hideInputPort?: boolean; // Hide left input port (for webhooks)
  hoveredPortId?: string | null; // ID of port being hovered during drag
  approachingPortId?: string | null; // ID of port being approached during drag
  isDragging?: boolean; // Whether a connection is being dragged
  dragSourcePortType?: PortType | null; // Type of port being dragged from
  dragSourceNodeId?: string | null; // ID of node being dragged from
  readonly?: boolean; // Readonly mode - disable port interactions
  outputCount?: number; // Number of output ports (default: 1)
  showGoToSubflow?: boolean; // Show "Go to subflow" button (for executeWorkflow nodes)
  onGoToSubflow?: (e: React.MouseEvent) => void; // Handler for "Go to subflow" button
}

const NodeIcon: React.FC<{ variant: string }> = ({ variant }) => {
  switch (variant) {
    case "Code":
      return (
        <svg className="webhook-icon" width="40" height="40" viewBox="0 0 24 24" fill="none">
          <title>Code</title>
          <path
            d="M16 18L22 12L16 6M8 6L2 12L8 18"
            stroke="#787878"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "HTTP":
      return (
        <svg className="webhook-icon" width="40" height="40" viewBox="0 0 24 24" fill="none">
          <title>HTTP Request</title>
          <path
            d="M10 13C10.4295 13.5741 10.9774 14.0491 11.6066 14.3929C12.2357 14.7367 12.9315 14.9411 13.6467 14.9923C14.3618 15.0435 15.0796 14.9403 15.7513 14.6897C16.4231 14.4392 17.0331 14.047 17.54 13.54L20.54 10.54C21.4508 9.59695 21.9548 8.33394 21.9434 7.02296C21.932 5.71198 21.4061 4.45791 20.4791 3.53087C19.5521 2.60383 18.298 2.07799 16.987 2.0666C15.676 2.0552 14.413 2.55918 13.47 3.46997L11.75 5.17997"
            stroke="#787878"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M14 11C13.5705 10.4259 13.0226 9.95083 12.3934 9.60707C11.7642 9.26331 11.0684 9.05889 10.3533 9.00768C9.63816 8.95646 8.92037 9.05965 8.24861 9.31023C7.57685 9.5608 6.96684 9.95303 6.45996 10.46L3.45996 13.46C2.54917 14.403 2.04519 15.666 2.05659 16.977C2.06798 18.288 2.59382 19.5421 3.52086 20.4691C4.4479 21.3961 5.70197 21.922 7.01295 21.9334C8.32393 21.9448 9.58694 21.4408 10.53 20.53L12.24 18.82"
            stroke="#787878"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "If":
      return (
        <svg
          className="webhook-icon"
          width="40"
          height="40"
          viewBox="0 0 24 24"
          fill="none"
          style={{ transform: "rotate(-90deg)", left: "25%", top: "25%" }}
        >
          <title>If</title>
          {/* Git branch / fork icon - rotated -90deg to show left-to-right flow */}
          <circle cx="6" cy="6" r="3" stroke="#787878" strokeWidth="2" />
          <circle cx="6" cy="18" r="3" stroke="#787878" strokeWidth="2" />
          <circle cx="18" cy="18" r="3" stroke="#787878" strokeWidth="2" />
          <path
            d="M6 9V15M6 9C6 9 8 9 10 11C12 13 15 15 18 15"
            stroke="#787878"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );
    case "Switch":
      return (
        <svg className="webhook-icon" width="40" height="40" viewBox="0 0 24 24" fill="none">
          <title>Switch</title>
          <path
            d="M16 3L21 8L16 13M8 11L3 16L8 21M21 8H9M3 16H15"
            stroke="#787878"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "Wait":
      return (
        <svg className="webhook-icon" width="40" height="40" viewBox="0 0 24 24" fill="none">
          <title>Wait</title>
          <circle cx="12" cy="12" r="9" stroke="#787878" strokeWidth="2" />
          <path d="M12 7V12L15 15" stroke="#787878" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case "Telegram":
      return (
        <svg className="webhook-icon" width="40" height="40" viewBox="0 0 24 24" fill="none">
          <title>Telegram</title>
          <path
            d="M22 2L11 13M22 2L15 22L11 13M22 2L2 9L11 13"
            stroke="#787878"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case "Webhook":
      return (
        <svg className="webhook-icon" width="40" height="40" viewBox="0 0 40 40" fill="none">
          <title>Webhook</title>
          <path
            d="M29.9999 28.3H20.0166C18.1833 28.3 16.7666 29.8667 15.8833 31.4667C15.184 32.7787 14.0662 33.8194 12.7076 34.4233C11.349 35.0271 9.82752 35.1595 8.38504 34.7994C6.94255 34.4392 5.66184 33.6072 4.7465 32.4356C3.83116 31.264 3.33372 29.8201 3.33325 28.3333C3.34992 27.1667 3.66659 26 4.28325 25"
            stroke="#787878"
            strokeWidth="3.33333"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M10 28.3333L15.2167 18.7C16.1 17.0833 15.3833 15.0667 14.3833 13.5333C13.9114 12.7785 13.5953 11.9368 13.4539 11.0578C13.3125 10.1789 13.3486 9.28055 13.56 8.41577C13.7714 7.55099 14.1538 6.73732 14.6848 6.02274C15.2158 5.30817 15.8845 4.70718 16.6515 4.25523C17.4184 3.80327 18.2682 3.50951 19.1505 3.39127C20.0329 3.27304 20.93 3.33272 21.7889 3.5668C22.6478 3.80088 23.4511 4.20462 24.1515 4.7542C24.8519 5.30377 25.435 5.98805 25.8667 6.76666"
            stroke="#787878"
            strokeWidth="3.33333"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M20 10L25.2167 19.55C26.1 21.1667 28.1667 21.6667 30 21.6667C31.7681 21.6667 33.4638 22.369 34.714 23.6193C35.9643 24.8695 36.6667 26.5652 36.6667 28.3333C36.6667 30.1014 35.9643 31.7971 34.714 33.0474C33.4638 34.2976 31.7681 35 30 35"
            stroke="#787878"
            strokeWidth="3.33333"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    default:
      return (
        <svg className="webhook-icon" width="40" height="40" viewBox="0 0 24 24" fill="none">
          <title>Node</title>
          <circle cx="12" cy="12" r="9" stroke="#787878" strokeWidth="2" />
          <circle cx="12" cy="12" r="3" fill="#787878" />
        </svg>
      );
  }
};

const BasicNodeComponent: React.FC<BasicNodeProps> = ({
  variant = "Webhook",
  label = "Webhook 1",
  status = "idle",
  showPlayButton = false,
  onPlayClick,
  nodeId = "",
  nodeType,
  onPortMouseDown,
  onPortMouseEnter,
  onPortMouseLeave,
  connectedPorts = new Set(),
  hideInputPort = false,
  hoveredPortId = null,
  approachingPortId = null,
  isDragging = false,
  dragSourcePortType = null,
  dragSourceNodeId = null,
  readonly = false,
  outputCount = 1,
  showGoToSubflow = false,
  onGoToSubflow,
}) => {
  // Check if this node needs bottom port (tools) instead of left input port
  const hasBottomPort = nodeType === "@n8n/n8n-nodes-langchain.outputParserStructured";

  const handlePortMouseDown = (portId: string, portType: PortType) => (e: React.MouseEvent) => {
    e.stopPropagation();
    onPortMouseDown?.(nodeId, portId, portType, e);
  };

  const handlePortMouseEnter = (portId: string, portType: PortType) => () => {
    // Only trigger hover for compatible ports during dragging
    if (isDragging) {
      onPortMouseEnter?.(nodeId, portId, portType);
    }
  };

  const handlePortMouseLeave = () => {
    if (isDragging) {
      onPortMouseLeave?.();
    }
  };

  const isPortConnected = (portId: string) => connectedPorts.has(portId);

  // Check if specific port type is hovered (to distinguish input from output with same portId)
  const isPortHoveredByType = (portId: string, portType: PortType) => {
    if (hoveredPortId !== portId) return false;
    // Only highlight the compatible port type during drag
    if (!isDragging || !dragSourcePortType) return true;
    // Don't highlight ports on source node
    if (dragSourceNodeId === nodeId) return false;
    // Only highlight compatible ports
    // Regular ports: input <-> output
    // AI ports: bottom <-> top
    return (
      (dragSourcePortType === "output" && portType === "input") ||
      (dragSourcePortType === "input" && portType === "output") ||
      (dragSourcePortType === "bottom" && portType === "top") ||
      (dragSourcePortType === "top" && portType === "bottom")
    );
  };

  // Check if specific port type is approaching (to distinguish input from output with same portId)
  const isPortApproachingByType = (portId: string, portType: PortType) => {
    if (approachingPortId !== portId) return false;
    // Only highlight the compatible port type during drag
    if (!isDragging || !dragSourcePortType) return false;
    // Don't highlight ports on source node
    if (dragSourceNodeId === nodeId) return false;
    // Only highlight compatible ports
    return (
      (dragSourcePortType === "output" && portType === "input") ||
      (dragSourcePortType === "input" && portType === "output") ||
      (dragSourcePortType === "bottom" && portType === "top") ||
      (dragSourcePortType === "top" && portType === "bottom")
    );
  };

  // Check if port is compatible with current drag (should be active)
  const isPortActive = (portType: PortType) => {
    if (!isDragging || !dragSourcePortType) return false;
    // Don't activate ports on the source node itself
    if (dragSourceNodeId === nodeId) return false;
    // Compatible port combinations
    return (
      (dragSourcePortType === "output" && portType === "input") ||
      (dragSourcePortType === "input" && portType === "output") ||
      (dragSourcePortType === "bottom" && portType === "top") ||
      (dragSourcePortType === "top" && portType === "bottom")
    );
  };

  return (
    <div className="basic-node">
      <div
        className={cn(
          "node-square",
          variant === "Webhook" ? "webhook-node" : "default-node",
          `node-${status}`,
          readonly && "readonly",
        )}
      >
        {showPlayButton ? (
          <button
            type="button"
            onClick={(e) => {
              console.log("Play button clicked!");
              onPlayClick?.(e);
            }}
            className="absolute inset-0 m-auto w-12 h-12 flex items-center justify-center bg-blue-500 hover:bg-blue-600 text-white transition-colors rounded-full pointer-events-auto cursor-pointer z-10"
            title="Trigger webhook"
          >
            <svg className="w-8 h-8 ml-0.5" fill="currentColor" viewBox="0 0 24 24">
              <title>Play</title>
              <path d="M8 5v14l11-7z" />
            </svg>
          </button>
        ) : showGoToSubflow ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onGoToSubflow?.(e);
            }}
            className="absolute inset-0 m-auto w-12 h-12 flex items-center justify-center bg-blue-500 hover:bg-blue-600 text-white transition-colors rounded-full pointer-events-auto cursor-pointer z-10"
            title="Go to subflow"
          >
            <span className="text-2xl font-bold">→</span>
          </button>
        ) : (
          <NodeIcon variant={variant} />
        )}
        {/* Input port (left) or bottom port for special nodes */}
        {!hideInputPort && !hasBottomPort && (
          <div
            className={cn(
              "connection-port connection-port-left",
              !isPortConnected("main-input") && "transparent",
              isPortActive("input") && "active",
              isPortApproachingByType("main", "input") && "approaching",
              isPortHoveredByType("main", "input") && "hovered",
            )}
            data-port-id="main"
            data-port-type="input"
            data-node-id={nodeId}
            data-is-active={isPortActive("input")}
            onMouseDown={readonly ? undefined : handlePortMouseDown("main", "input")}
            onMouseEnter={readonly ? undefined : handlePortMouseEnter("main", "input")}
            onMouseLeave={readonly ? undefined : handlePortMouseLeave}
            style={{ pointerEvents: readonly ? "none" : "auto" }}
          />
        )}
        {/* Bottom port for tools (outputParserStructured) */}
        {hasBottomPort && (
          <div
            className={cn(
              "connection-port connection-port-bottom",
              !isPortConnected("tools") && "transparent",
              isPortActive("bottom") && "active",
              isPortApproachingByType("tools", "bottom") && "approaching",
              isPortHoveredByType("tools", "bottom") && "hovered",
            )}
            data-port-id="tools"
            data-port-type="bottom"
            data-node-id={nodeId}
            data-is-active={isPortActive("bottom")}
            onMouseDown={readonly ? undefined : handlePortMouseDown("tools", "bottom")}
            onMouseEnter={readonly ? undefined : handlePortMouseEnter("tools", "bottom")}
            onMouseLeave={readonly ? undefined : handlePortMouseLeave}
            style={{ pointerEvents: readonly ? "none" : "auto" }}
          />
        )}
        {/* Render output ports */}
        {Array.from({ length: outputCount }, (_, index) => {
          const portId = outputCount > 1 ? `main-${index}` : "main";
          const portKey = outputCount > 1 ? `main-output-${index}` : "main-output";

          // For multiple outputs, distribute ports vertically
          const style: React.CSSProperties = readonly ? { pointerEvents: "none" } : { pointerEvents: "auto" };

          if (outputCount > 1) {
            // Calculate vertical position for multiple ports
            // For 2 outputs: 25% and 75% for better spacing
            // For 3+ outputs: distribute evenly with padding
            let topPercent: number;
            if (outputCount === 2) {
              topPercent = index === 0 ? 25 : 75;
            } else {
              // For 3+ outputs, distribute evenly with 15% padding on each side
              const usableHeight = 70; // 100% - 15% top - 15% bottom
              const step = usableHeight / (outputCount - 1);
              topPercent = 15 + step * index;
            }
            style.top = `${topPercent}%`;
            style.transform = "translateY(-50%)";
          }

          return (
            <div
              key={portKey}
              className={cn(
                "connection-port connection-port-right",
                !isPortConnected(portKey) && "transparent",
                isPortActive("output") && "active",
                isPortApproachingByType(portId, "output") && "approaching",
                isPortHoveredByType(portId, "output") && "hovered",
              )}
              data-port-id={portId}
              data-port-type="output"
              data-node-id={nodeId}
              data-is-active={isPortActive("output")}
              data-output-index={index}
              onMouseDown={readonly ? undefined : handlePortMouseDown(portId, "output")}
              onMouseEnter={readonly ? undefined : handlePortMouseEnter(portId, "output")}
              onMouseLeave={readonly ? undefined : handlePortMouseLeave}
              style={style}
            />
          );
        })}
      </div>
      <div className="node-label">
        <span className="node-label-text">{label}</span>
      </div>
    </div>
  );
};

// Memoize with custom comparison to prevent unnecessary re-renders during pan/zoom
export const BasicNode = memo(BasicNodeComponent, (prevProps, nextProps) => {
  // Only re-render if these props actually change
  return (
    prevProps.variant === nextProps.variant &&
    prevProps.label === nextProps.label &&
    prevProps.status === nextProps.status &&
    prevProps.showPlayButton === nextProps.showPlayButton &&
    prevProps.nodeId === nextProps.nodeId &&
    prevProps.nodeType === nextProps.nodeType &&
    prevProps.hideInputPort === nextProps.hideInputPort &&
    prevProps.hoveredPortId === nextProps.hoveredPortId &&
    prevProps.approachingPortId === nextProps.approachingPortId &&
    prevProps.isDragging === nextProps.isDragging &&
    prevProps.dragSourcePortType === nextProps.dragSourcePortType &&
    prevProps.dragSourceNodeId === nextProps.dragSourceNodeId &&
    prevProps.readonly === nextProps.readonly &&
    prevProps.outputCount === nextProps.outputCount &&
    prevProps.showGoToSubflow === nextProps.showGoToSubflow &&
    prevProps.connectedPorts === nextProps.connectedPorts // Set reference comparison is fine
  );
});
