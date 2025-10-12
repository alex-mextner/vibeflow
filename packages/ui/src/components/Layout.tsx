import { type ReactNode, useState } from "react";
import { Outlet, useOutletContext } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { useSignals } from "@preact/signals-react/runtime";
import { AppBar } from "./AppBar";
import { MenuBar } from "./MenuBar";
import { AIChat } from "./app/AIChat";
import { activeWorkflowId, activeWorkflowName } from "@/store/selection";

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
  const [, setIsAIChatExpanded] = useState(false);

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
        workflowId={activeWorkflowId.value}
        workflowName={activeWorkflowName.value}
        selectedNodeId={null}
        selectedNodeName={null}
        selectedNodeType={null}
        onWorkflowChange={() => {
          // Refetch workflow when AI makes changes
          if (activeWorkflowId.value) {
            queryClient.invalidateQueries({ queryKey: ["workflow", activeWorkflowId.value] });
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
