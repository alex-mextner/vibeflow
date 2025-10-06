import React from 'react';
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
}

export const SubNode: React.FC<SubNodeProps> = ({
  label = 'Sub Node',
  status = 'idle'
}) => {
  return (
    <div className="sub-node">
      <div className={cn(
        "sub-node-container",
        `node-${status}`
      )}>
        <div className="sub-node-label">{label}</div>
      </div>
    </div>
  );
};
