import { type ReactNode, useState } from "react";
import { Outlet, useOutletContext } from "react-router-dom";
import { AppBar } from "./AppBar";
import { MenuBar } from "./MenuBar";

type LayoutContext = {
  sidebarCollapsed: boolean;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setAppBarLeftContent: (content: ReactNode) => void;
  setAppBarRightContent: (content: ReactNode) => void;
};

export const Layout: React.FC = () => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [appBarLeftContent, setAppBarLeftContent] = useState<ReactNode>(null);
  const [appBarRightContent, setAppBarRightContent] = useState<ReactNode>(null);

  const toggleSidebar = () => {
    setSidebarCollapsed(!sidebarCollapsed);
  };

  return (
    <div
      className="vibeflow-container"
      style={
        {
          "--sidebar-width": sidebarCollapsed ? "0px" : "194px",
          "--app-bar-height": "66px",
        } as React.CSSProperties
      }
    >
      {!sidebarCollapsed && <MenuBar collapsed={sidebarCollapsed} onToggle={toggleSidebar} />}
      <AppBar
        sidebarCollapsed={sidebarCollapsed}
        onToggleSidebar={toggleSidebar}
        leftContent={appBarLeftContent}
        rightContent={appBarRightContent}
      />
      <Outlet
        context={
          {
            sidebarCollapsed,
            setSidebarCollapsed,
            setAppBarLeftContent,
            setAppBarRightContent,
          } satisfies LayoutContext
        }
      />
    </div>
  );
};

export function useLayout() {
  return useOutletContext<LayoutContext>();
}
