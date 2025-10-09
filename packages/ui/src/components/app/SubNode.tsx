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

interface SubNodeProps {
  label?: string;
  status?: NodeExecutionStatus;
  inverted?: boolean; // Перевернутый лэйаут (радиусы снизу)
}

const SubNodeComponent: React.FC<SubNodeProps> = ({
  label = 'Sub Node',
  status = 'idle',
  inverted = false
}) => {
  return (
    <div className="sub-node">
      <div className={cn(
        "sub-node-container",
        `node-${status}`,
        inverted && "sub-node-inverted"
      )}>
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
    prevProps.inverted === nextProps.inverted
  );
});
