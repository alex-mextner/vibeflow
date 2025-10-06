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
  inverted?: boolean; // Перевернутый лэйаут (радиусы снизу)
}

export const SubNode: React.FC<SubNodeProps> = ({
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
