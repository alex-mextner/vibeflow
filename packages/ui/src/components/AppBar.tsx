import {
  HiOutlineBars3,
  HiOutlineClock,
  HiOutlineMagnifyingGlass,
  HiOutlineUser,
} from "react-icons/hi2";
import { cn } from "@/lib/utils";
import ToolbarButton from "./app/ToolbarButton";

interface AppBarProps {
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
  leftContent?: React.ReactNode;
  rightContent?: React.ReactNode;
}

export const AppBar: React.FC<AppBarProps> = ({
  sidebarCollapsed,
  onToggleSidebar,
  leftContent,
  rightContent,
}) => {
  return (
    <div className={cn("app-bar", sidebarCollapsed && "sidebar-collapsed")}>
      <div className="left-section">
        {sidebarCollapsed && (
          <>
            <div className="logo-text">VibeFlow</div>
            {/** biome-ignore lint/a11y/noStaticElementInteractions: doesn't matter here */}
            {/** biome-ignore lint/a11y/useKeyWithClickEvents: doesn't matter here */}
            <div
              className="logo-symbol"
              onClick={onToggleSidebar}
              style={{ cursor: "pointer" }}
            >
              <HiOutlineBars3 className="w-6 h-6" />
            </div>
          </>
        )}
        {leftContent}
      </div>
      <div className="right-section">
        {rightContent}
        <ToolbarButton>
          <HiOutlineClock className="w-5 h-5" />
        </ToolbarButton>
        <ToolbarButton>
          <HiOutlineMagnifyingGlass className="w-5 h-5" />
        </ToolbarButton>
        <div className="user-avatar">
          <HiOutlineUser className="w-6 h-6" />
        </div>
      </div>
    </div>
  );
};
