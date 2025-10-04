import React from "react";
import { cn } from "@/lib/utils";
import { FileIcon } from "./ui/icons/FileIcon";
import { PaintbrushIcon } from "./ui/icons/PaintbrushIcon";
import ToolbarButton from "./ToolbarButton";

interface BottomToolbarProps {
  sidebarCollapsed: boolean;
}

export const BottomToolbar: React.FC<BottomToolbarProps> = ({ sidebarCollapsed }) => {
  return (
    <div className={cn("bottom-toolbar-new", sidebarCollapsed && "sidebar-collapsed")}>
      <div className="toolbar-content">
        <div className="toolbar-buttons-grid">
          <ToolbarButton>
            <FileIcon className="w-4 h-4" />
          </ToolbarButton>
          <ToolbarButton>
            <span className="sf-symbol">􀉥</span>
          </ToolbarButton>
          <ToolbarButton>
            <span className="sf-symbol">􀵿</span>
          </ToolbarButton>
          <ToolbarButton>
            <span className="sf-symbol">􁚜</span>
          </ToolbarButton>
          <ToolbarButton>
            <PaintbrushIcon className="w-4 h-4" />
          </ToolbarButton>
        </div>
        <div className="hotkeys-grid">
          <span className="hotkey">S</span>
          <span className="hotkey">P</span>
          <span className="hotkey">T</span>
          <span className="hotkey">E</span>
          <span className="hotkey">F</span>
        </div>
      </div>
    </div>
  );
};

export default BottomToolbar;
