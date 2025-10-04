import { useState } from "react";
import { Outlet, useOutletContext } from "react-router-dom";
import { AppBar } from "./AppBar";
import { MenuBar } from "./MenuBar";

type LayoutContext = {
  sidebarCollapsed: boolean;
};

export const Layout: React.FC = () => {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const toggleSidebar = () => {
    setSidebarCollapsed(!sidebarCollapsed);
  };

  return (
    <div className="vibeflow-container">
      {!sidebarCollapsed && (
        <MenuBar collapsed={sidebarCollapsed} onToggle={toggleSidebar} />
      )}
      <AppBar
        sidebarCollapsed={sidebarCollapsed}
        onToggleSidebar={toggleSidebar}
      />
      <Outlet context={{ sidebarCollapsed } satisfies LayoutContext} />
    </div>
  );
};

export function useLayout() {
  return useOutletContext<LayoutContext>();
}
