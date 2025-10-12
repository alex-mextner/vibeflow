import { type ReactNode, useState } from "react";
import { Outlet, useOutletContext } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { AppBar } from "./AppBar";
import { MenuBar } from "./MenuBar";
import { AIChat } from "./app/AIChat";
import { useUIState } from "@/contexts/UIStateContext";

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
  const [isAIChatExpanded, setIsAIChatExpanded] = useState(false);

  const { state } = useUIState();
  const queryClient = useQueryClient();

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
      <AIChat
        workflowId={state.activeWorkflow.id}
        workflowName={state.activeWorkflow.name}
        selectedNodeId={null}
        selectedNodeName={null}
        selectedNodeType={null}
        onWorkflowChange={() => {
          // Refetch workflow when AI makes changes
          if (state.activeWorkflow.id) {
            queryClient.invalidateQueries({ queryKey: ['workflow', state.activeWorkflow.id] });
          }
        }}
        onOpenNodesPalette={() => {
          // Palette opening should be handled by the page
        }}
        onExpandedChange={setIsAIChatExpanded}
        className="ai-chat-container"
      />
    </div>
  );
};

export function useLayout() {
  return useOutletContext<LayoutContext>();
}
