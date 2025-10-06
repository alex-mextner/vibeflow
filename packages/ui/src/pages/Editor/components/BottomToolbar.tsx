import ToolbarButton from "@/components/app/ToolbarButton";
import { FileIcon } from "@/components/ui/icons/FileIcon";
import { PaintbrushIcon } from "@/components/ui/icons/PaintbrushIcon";
import { HiOutlineHandRaised, HiOutlineCursorArrowRays } from "react-icons/hi2";
import { cn } from "@/lib/utils";

interface BottomToolbarProps {
  sidebarCollapsed: boolean;
  cursorMode: "pan" | "select";
  onCursorModeChange: (mode: "pan" | "select") => void;
}

export const BottomToolbar: React.FC<BottomToolbarProps> = ({
  sidebarCollapsed,
  cursorMode,
  onCursorModeChange,
}) => {
  return (
    <div
      className={cn(
        "bottom-toolbar-new",
        sidebarCollapsed && "sidebar-collapsed"
      )}
    >
      <div className="toolbar-content">
        <div className="toolbar-buttons-grid">
          <ToolbarButton
            onClick={() => onCursorModeChange("pan")}
            active={cursorMode === "pan"}
          >
            <HiOutlineHandRaised className="w-5 h-5" />
          </ToolbarButton>
          <ToolbarButton
            onClick={() => onCursorModeChange("select")}
            active={cursorMode === "select"}
          >
            <HiOutlineCursorArrowRays className="w-5 h-5" />
          </ToolbarButton>

          <div className="toolbar-separator" />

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
          <span className="hotkey">0</span>
          <span className="hotkey">1</span>
          <span className="hotkey empty" />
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
