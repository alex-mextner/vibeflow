import React, { memo } from 'react';
import { cn } from '@/lib/utils';
import './AIAgentNode.css';
import './NodeStatus.css';

export type NodeExecutionStatus =
  | "idle"
  | "executing"
  | "success"
  | "error"
  | "paused";

type PortType = 'input' | 'output' | 'top' | 'bottom';

interface AIAgentNodeProps {
  label?: string;
  status?: NodeExecutionStatus;
  nodeId?: string;
  onPortMouseDown?: (nodeId: string, portId: string, portType: PortType, event: React.MouseEvent) => void;
  onPortMouseEnter?: (nodeId: string, portId: string, portType: PortType) => void;
  onPortMouseLeave?: () => void;
  connectedPorts?: Set<string>; // Set of connected port IDs
  hoveredPortId?: string | null; // ID of port being hovered during drag
  approachingPortId?: string | null; // ID of port being approached during drag
  isDragging?: boolean; // Whether a connection is being dragged
  dragSourcePortType?: PortType | null; // Type of port being dragged from
  dragSourceNodeId?: string | null; // ID of node being dragged from
  readonly?: boolean; // Readonly mode - disable port interactions
}

const AIAgentNodeComponent: React.FC<AIAgentNodeProps> = ({
  label = 'AI Agent',
  status = 'idle',
  nodeId = '',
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

  // Check if specific port type is hovered (to distinguish different port types with same portId)
  const isPortHoveredByType = (portId: string, portType: PortType) => {
    if (hoveredPortId !== portId) return false;
    // Only highlight the compatible port type during drag
    if (!isDragging || !dragSourcePortType) return true;
    // Don't highlight ports on source node
    if (dragSourceNodeId === nodeId) return false;
    // Only highlight compatible ports: output->input (main), bottom->top (AI)
    return (dragSourcePortType === 'output' && portType === 'input') ||
           (dragSourcePortType === 'input' && portType === 'output') ||
           (dragSourcePortType === 'bottom' && portType === 'top') ||
           (dragSourcePortType === 'top' && portType === 'bottom');
  };

  // Check if specific port type is approaching (to distinguish different port types with same portId)
  const isPortApproachingByType = (portId: string, portType: PortType) => {
    if (approachingPortId !== portId) return false;
    // Only highlight the compatible port type during drag
    if (!isDragging || !dragSourcePortType) return false;
    // Don't highlight ports on source node
    if (dragSourceNodeId === nodeId) return false;
    // Only highlight compatible ports: output->input (main), bottom->top (AI)
    return (dragSourcePortType === 'output' && portType === 'input') ||
           (dragSourcePortType === 'input' && portType === 'output') ||
           (dragSourcePortType === 'bottom' && portType === 'top') ||
           (dragSourcePortType === 'top' && portType === 'bottom');
  };

  // Check if port is compatible with current drag (should be active)
  const isPortActive = (portType: PortType) => {
    if (!isDragging || !dragSourcePortType) return false;
    // Don't activate ports on the source node itself
    if (dragSourceNodeId === nodeId) return false;
    // Compatible ports: output->input (main), bottom->top (AI)
    return (dragSourcePortType === 'output' && portType === 'input') ||
           (dragSourcePortType === 'input' && portType === 'output') ||
           (dragSourcePortType === 'bottom' && portType === 'top') ||
           (dragSourcePortType === 'top' && portType === 'bottom');
  };

  return (
    <div className="ai-agent-node">
      <div className={cn(
        "ai-node-container",
        `node-${status}`,
        readonly && "readonly"
      )}>
        <svg 
          className="ai-icon" 
          width="32" 
          height="32" 
          viewBox="0 0 32 32" 
          fill="none" 
          xmlns="http://www.w3.org/2000/svg"
        >
          <path 
            fillRule="evenodd" 
            clipRule="evenodd" 
            d="M12.0056 6C12.2229 6.00004 12.4343 6.07086 12.6077 6.20173C12.7812 6.3326 12.9073 6.51641 12.967 6.72533L14.051 10.52C14.2844 11.3372 14.7222 12.0815 15.3232 12.6824C15.9242 13.2834 16.6684 13.7213 17.4856 13.9547L21.2803 15.0387C21.4891 15.0985 21.6727 15.2246 21.8035 15.3981C21.9342 15.5715 22.0049 15.7828 22.0049 16C22.0049 16.2172 21.9342 16.4285 21.8035 16.6019C21.6727 16.7754 21.4891 16.9015 21.2803 16.9613L17.4856 18.0453C16.6684 18.2787 15.9242 18.7166 15.3232 19.3176C14.7222 19.9185 14.2844 20.6628 14.051 21.48L12.967 25.2747C12.9071 25.4835 12.781 25.6671 12.6075 25.7978C12.4341 25.9286 12.2228 25.9993 12.0056 25.9993C11.7884 25.9993 11.5771 25.9286 11.4037 25.7978C11.2303 25.6671 11.1041 25.4835 11.0443 25.2747L9.96029 21.48C9.72689 20.6628 9.28903 19.9185 8.68806 19.3176C8.08709 18.7166 7.34285 18.2787 6.52563 18.0453L2.73096 16.9613C2.52217 16.9015 2.33852 16.7754 2.20779 16.6019C2.07706 16.4285 2.00635 16.2172 2.00635 16C2.00635 15.7828 2.07706 15.5715 2.20779 15.3981C2.33852 15.2246 2.52217 15.0985 2.73096 15.0387L6.52563 13.9547C7.34285 13.7213 8.08709 13.2834 8.68806 12.6824C9.28903 12.0815 9.72689 11.3372 9.96029 10.52L11.0443 6.72533C11.104 6.51641 11.2301 6.3326 11.4035 6.20173C11.577 6.07086 11.7883 6.00004 12.0056 6ZM24.0056 2C24.2287 1.99988 24.4454 2.07435 24.6213 2.21158C24.7972 2.34881 24.9222 2.54091 24.9763 2.75733L25.3203 4.13867C25.635 5.392 26.6136 6.37067 27.867 6.68533L29.2483 7.02933C29.4651 7.08304 29.6577 7.20781 29.7954 7.38373C29.9331 7.55966 30.0079 7.77661 30.0079 8C30.0079 8.22339 29.9331 8.44034 29.7954 8.61627C29.6577 8.79219 29.4651 8.91696 29.2483 8.97067L27.867 9.31467C26.6136 9.62933 25.635 10.608 25.3203 11.8613L24.9763 13.2427C24.9226 13.4595 24.7978 13.6521 24.6219 13.7898C24.446 13.9274 24.229 14.0022 24.0056 14.0022C23.7822 14.0022 23.5653 13.9274 23.3894 13.7898C23.2134 13.6521 23.0887 13.4595 23.035 13.2427L22.691 11.8613C22.5371 11.2459 22.2189 10.6839 21.7703 10.2353C21.3218 9.78674 20.7597 9.46852 20.1443 9.31467L18.763 8.97067C18.5461 8.91696 18.3535 8.79219 18.2159 8.61627C18.0782 8.44034 18.0034 8.22339 18.0034 8C18.0034 7.77661 18.0782 7.55966 18.2159 7.38373C18.3535 7.20781 18.5461 7.08304 18.763 7.02933L20.1443 6.68533C20.7597 6.53148 21.3218 6.21326 21.7703 5.7647C22.2189 5.31614 22.5371 4.75409 22.691 4.13867L23.035 2.75733C23.0891 2.54091 23.214 2.34881 23.3899 2.21158C23.5658 2.07435 23.7825 1.99988 24.0056 2ZM22.0056 20C22.2156 19.9999 22.4204 20.0659 22.5908 20.1887C22.7612 20.3114 22.8886 20.4847 22.955 20.684L23.4803 22.2613C23.6803 22.8573 24.147 23.3267 24.7443 23.5253L26.3216 24.052C26.5202 24.1187 26.6929 24.2461 26.8152 24.4162C26.9375 24.5863 27.0034 24.7905 27.0034 25C27.0034 25.2095 26.9375 25.4137 26.8152 25.5838C26.6929 25.7539 26.5202 25.8813 26.3216 25.948L24.7443 26.4747C24.1483 26.6747 23.679 27.1413 23.4803 27.7387L22.9536 29.316C22.8869 29.5146 22.7596 29.6873 22.5895 29.8096C22.4194 29.9319 22.2151 29.9977 22.0056 29.9977C21.7961 29.9977 21.5919 29.9319 21.4218 29.8096C21.2517 29.6873 21.1243 29.5146 21.0576 29.316L20.531 27.7387C20.4327 27.4444 20.2674 27.177 20.048 26.9576C19.8287 26.7382 19.5612 26.5729 19.267 26.4747L17.6896 25.948C17.491 25.8813 17.3183 25.7539 17.196 25.5838C17.0737 25.4137 17.0079 25.2095 17.0079 25C17.0079 24.7905 17.0737 24.5863 17.196 24.4162C17.3183 24.2461 17.491 24.1187 17.6896 24.052L19.267 23.5253C19.863 23.3253 20.3323 22.8587 20.531 22.2613L21.0576 20.684C21.1239 20.485 21.2511 20.3118 21.4213 20.189C21.5914 20.0663 21.7958 20.0002 22.0056 20Z" 
            fill="#787878"
          />
        </svg>
        
        <div className="ai-agent-label">{label}</div>

        {/* Connection ports */}
        <div
          className={cn(
            "connection-port connection-port-left",
            !isPortConnected('main-input') && 'transparent',
            isPortActive('input') && 'active',
            isPortApproachingByType('main', 'input') && 'approaching',
            isPortHoveredByType('main', 'input') && 'hovered'
          )}
          data-port-id="main"
          data-port-type="input"
          onMouseDown={handlePortMouseDown('main', 'input')}
          onMouseEnter={handlePortMouseEnter('main', 'input')}
          onMouseLeave={handlePortMouseLeave}
        />
        <div
          className={cn(
            "connection-port connection-port-right",
            !isPortConnected('main-output') && 'transparent',
            isPortActive('output') && 'active',
            isPortApproachingByType('main', 'output') && 'approaching',
            isPortHoveredByType('main', 'output') && 'hovered'
          )}
          data-port-id="main"
          data-port-type="output"
          onMouseDown={handlePortMouseDown('main', 'output')}
          onMouseEnter={handlePortMouseEnter('main', 'output')}
          onMouseLeave={handlePortMouseLeave}
        />

        {/* Top ports (AI inputs from parser subnodes) */}
        <div
          className={cn(
            "connection-port connection-port-top-left",
            !isPortConnected('ai_prompt') && 'transparent',
            isPortActive('top') && 'active',
            isPortApproachingByType('ai_prompt', 'top') && 'approaching',
            isPortHoveredByType('ai_prompt', 'top') && 'hovered'
          )}
          data-port-id="ai_prompt"
          data-port-type="top"
          onMouseDown={handlePortMouseDown('ai_prompt', 'top')}
          onMouseEnter={handlePortMouseEnter('ai_prompt', 'top')}
          onMouseLeave={handlePortMouseLeave}
        />
        <div
          className={cn(
            "connection-port connection-port-top-right",
            !isPortConnected('ai_outputParser') && 'transparent',
            isPortActive('top') && 'active',
            isPortApproachingByType('ai_outputParser', 'top') && 'approaching',
            isPortHoveredByType('ai_outputParser', 'top') && 'hovered'
          )}
          data-port-id="ai_outputParser"
          data-port-type="top"
          onMouseDown={handlePortMouseDown('ai_outputParser', 'top')}
          onMouseEnter={handlePortMouseEnter('ai_outputParser', 'top')}
          onMouseLeave={handlePortMouseLeave}
        />

        {/* Bottom ports (AI inputs from model/tool subnodes) */}
        <div
          className={cn(
            "connection-port connection-port-bottom-left",
            !isPortConnected('ai_languageModel') && 'transparent',
            isPortActive('bottom') && 'active',
            isPortApproachingByType('ai_languageModel', 'bottom') && 'approaching',
            isPortHoveredByType('ai_languageModel', 'bottom') && 'hovered'
          )}
          data-port-id="ai_languageModel"
          data-port-type="bottom"
          onMouseDown={handlePortMouseDown('ai_languageModel', 'bottom')}
          onMouseEnter={handlePortMouseEnter('ai_languageModel', 'bottom')}
          onMouseLeave={handlePortMouseLeave}
        />
        <div
          className={cn(
            "connection-port connection-port-bottom-center",
            !isPortConnected('ai_memory') && 'transparent',
            isPortActive('bottom') && 'active',
            isPortApproachingByType('ai_memory', 'bottom') && 'approaching',
            isPortHoveredByType('ai_memory', 'bottom') && 'hovered'
          )}
          data-port-id="ai_memory"
          data-port-type="bottom"
          onMouseDown={handlePortMouseDown('ai_memory', 'bottom')}
          onMouseEnter={handlePortMouseEnter('ai_memory', 'bottom')}
          onMouseLeave={handlePortMouseLeave}
        />
        <div
          className={cn(
            "connection-port connection-port-bottom-right",
            !isPortConnected('ai_tool') && 'transparent',
            isPortActive('bottom') && 'active',
            isPortApproachingByType('ai_tool', 'bottom') && 'approaching',
            isPortHoveredByType('ai_tool', 'bottom') && 'hovered'
          )}
          data-port-id="ai_tool"
          data-port-type="bottom"
          onMouseDown={handlePortMouseDown('ai_tool', 'bottom')}
          onMouseEnter={handlePortMouseEnter('ai_tool', 'bottom')}
          onMouseLeave={handlePortMouseLeave}
        />

        {/* Top labels */}
        <div className="label-top-left">
          <span className="port-label">Prompt</span>
        </div>
        <div className="label-top-right">
          <span className="port-label">Format</span>
        </div>

        {/* Bottom labels */}
        <div className="label-bottom-left">
          <span className="port-label">LLMs</span>
        </div>
        <div className="label-bottom-center">
          <span className="port-label">Memo</span>
        </div>
        <div className="label-bottom-right">
          <span className="port-label">Tools</span>
        </div>
      </div>
    </div>
  );
};

// Memoize with custom comparison to prevent unnecessary re-renders during pan/zoom
export const AIAgentNode = memo(AIAgentNodeComponent, (prevProps, nextProps) => {
  return (
    prevProps.label === nextProps.label &&
    prevProps.status === nextProps.status &&
    prevProps.nodeId === nextProps.nodeId &&
    prevProps.hoveredPortId === nextProps.hoveredPortId &&
    prevProps.approachingPortId === nextProps.approachingPortId &&
    prevProps.isDragging === nextProps.isDragging &&
    prevProps.dragSourcePortType === nextProps.dragSourcePortType &&
    prevProps.dragSourceNodeId === nextProps.dragSourceNodeId &&
    prevProps.connectedPorts === nextProps.connectedPorts
  );
});
