import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useLayout } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getFlowById } from "@/store/flows";
import { AIAgentNode } from "../../components/app/AIAgentNode";
import { BasicNode } from "../../components/app/BasicNode";
import BottomToolbar from "./components/BottomToolbar";
import { FlowEditorToolbar } from "./FlowEditorToolbar";

type AIAssistantPanelProps = {};

const AIAssistantPanel: React.FC<AIAssistantPanelProps> = () => {
  const [searchTerm, setSearchTerm] = useState("");

  return (
    <div className="ai-chat-container">
      <div className="ai-chat-popup">
        <div className="ai-popup-window">
          <div className="resize-icon">
            <svg
              width="65"
              height="65"
              viewBox="0 0 65 65"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-label="Resize"
              role="img"
            >
              <path
                d="M5.82499 24.8511C7.11337 20.3579 9.51582 16.2631 12.8094 12.9464C16.103 9.62973 20.181 7.19875 24.665 5.87904"
                stroke="black"
                strokeWidth="3"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </div>
        <div className="ai-logo">
          <svg
            width="80"
            height="80"
            viewBox="0 0 80 80"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-label="AI Assistant"
            role="img"
          >
            <path
              fillRule="evenodd"
              clipRule="evenodd"
              d="M30 15C30.5432 15.0001 31.0716 15.1771 31.5053 15.5043C31.9389 15.8315 32.2542 16.291 32.4034 16.8133L35.1134 26.3C35.6969 28.3431 36.7915 30.2037 38.2939 31.7061C39.7964 33.2085 41.657 34.3032 43.7 34.8867L53.1867 37.5967C53.7087 37.7462 54.1678 38.0616 54.4946 38.4952C54.8214 38.9288 54.9982 39.457 54.9982 40C54.9982 40.543 54.8214 41.0712 54.4946 41.5048C54.1678 41.9384 53.7087 42.2538 53.1867 42.4033L43.7 45.1133C41.657 45.6968 39.7964 46.7915 38.2939 48.2939C36.7915 49.7963 35.6969 51.6569 35.1134 53.7L32.4034 63.1867C32.2538 63.7086 31.9384 64.1678 31.5048 64.4946C31.0712 64.8214 30.543 64.9982 30 64.9982C29.457 64.9982 28.9288 64.8214 28.4952 64.4946C28.0616 64.1678 27.7462 63.7086 27.5967 63.1867L24.8867 53.7C24.3032 51.6569 23.2085 49.7963 21.7061 48.2939C20.2037 46.7915 18.3431 45.6968 16.3 45.1133L6.81336 42.4033C6.29138 42.2538 5.83227 41.9384 5.50544 41.5048C5.17861 41.0712 5.00183 40.543 5.00183 40C5.00183 39.457 5.17861 38.9288 5.50544 38.4952C5.83227 38.0616 6.29138 37.7462 6.81336 37.5967L16.3 34.8867C18.3431 34.3032 20.2037 33.2085 21.7061 31.7061C23.2085 30.2037 24.3032 28.3431 24.8867 26.3L27.5967 16.8133C27.7459 16.291 28.0612 15.8315 28.4948 15.5043C28.9284 15.1771 29.4568 15.0001 30 15ZM60 5C60.5578 4.99969 61.0996 5.18588 61.5393 5.52895C61.979 5.87203 62.2914 6.35229 62.4267 6.89333L63.2867 10.3467C64.0734 13.48 66.52 15.9267 69.6534 16.7133L73.1067 17.5733C73.6488 17.7076 74.1303 18.0195 74.4745 18.4593C74.8186 18.8991 75.0056 19.4415 75.0056 20C75.0056 20.5585 74.8186 21.1009 74.4745 21.5407C74.1303 21.9805 73.6488 22.2924 73.1067 22.4267L69.6534 23.2867C66.52 24.0733 64.0734 26.52 63.2867 29.6533L62.4267 33.1067C62.2924 33.6488 61.9805 34.1303 61.5407 34.4744C61.1009 34.8186 60.5585 35.0056 60 35.0056C59.4416 35.0056 58.8992 34.8186 58.4594 34.4744C58.0196 34.1303 57.7076 33.6488 57.5734 33.1067L56.7134 29.6533C56.3287 28.1148 55.5332 26.7097 54.4118 25.5882C53.2904 24.4668 51.8853 23.6713 50.3467 23.2867L46.8934 22.4267C46.3513 22.2924 45.8698 21.9805 45.5256 21.5407C45.1814 21.1009 44.9944 20.5585 44.9944 20C44.9944 19.4415 45.1814 18.8991 45.5256 18.4593C45.8698 18.0195 46.3513 17.7076 46.8934 17.5733L50.3467 16.7133C51.8853 16.3287 53.2904 15.5332 54.4118 14.4117C55.5332 13.2903 56.3287 11.8852 56.7134 10.3467L57.5734 6.89333C57.7087 6.35229 58.0211 5.87203 58.4608 5.52895C58.9005 5.18588 59.4423 4.99969 60 5ZM55 50C55.5251 49.9997 56.0369 50.1647 56.4629 50.4716C56.8889 50.7786 57.2074 51.2118 57.3734 51.71L58.6867 55.6533C59.1867 57.1433 60.3534 58.3167 61.8467 58.8133L65.79 60.13C66.2866 60.2967 66.7182 60.6152 67.024 61.0404C67.3298 61.4656 67.4944 61.9762 67.4944 62.5C67.4944 63.0238 67.3298 63.5343 67.024 63.9596C66.7182 64.3848 66.2866 64.7033 65.79 64.87L61.8467 66.1867C60.3567 66.6867 59.1834 67.8533 58.6867 69.3467L57.37 73.29C57.2033 73.7865 56.8849 74.2182 56.4596 74.524C56.0344 74.8298 55.5238 74.9943 55 74.9943C54.4762 74.9943 53.9657 74.8298 53.5404 74.524C53.1152 74.2182 52.7967 73.7865 52.63 73.29L51.3134 69.3467C51.0678 68.6109 50.6545 67.9424 50.106 67.394C49.5576 66.8455 48.8891 66.4322 48.1534 66.1867L44.21 64.87C43.7135 64.7033 43.2818 64.3848 42.976 63.9596C42.6702 63.5343 42.5057 63.0238 42.5057 62.5C42.5057 61.9762 42.6702 61.4656 42.976 61.0404C43.2818 60.6152 43.7135 60.2967 44.21 60.13L48.1534 58.8133C49.6434 58.3133 50.8167 57.1467 51.3134 55.6533L52.63 51.71C52.7958 51.2124 53.1138 50.7795 53.5391 50.4726C53.9645 50.1657 54.4755 50.0004 55 50Z"
              fill="#969696"
            />
          </svg>
        </div>
        <div className="ai-features-text">
          <div>Add / Remove Nodes...</div>
          <div>Edit Node Params...</div>
          <div>Ask about Flow...</div>
          <div>Find anything across any Flows...</div>
          <div>Tidy up keeping your style...</div>
          <div>Scaffold entire flow!..</div>
          <div>Browse data, templates and more...</div>
          <div>And just talk =)</div>
        </div>
      </div>
      <div className="ai-chat-toolbar">
        <div className="search-field-container">
          <div className="search-field-input">
            <div className="sf-symbol search-icon">􀆿</div>
            <div className="search-input-wrapper">
              <input
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="search-input-field"
                placeholder=""
              />
            </div>
            <div className="sf-symbol mic-icon">􀊱</div>
          </div>
        </div>
        <Button className="h-10 w-10 rounded-full">
          <div className="sf-symbol">􀅼</div>
        </Button>
      </div>
    </div>
  );
};

export const FlowEditor: React.FC = () => {
  const { flowId } = useParams<{ flowId: string }>();
  const { sidebarCollapsed, setAppBarLeftContent, setAppBarRightContent } =
    useLayout();

  const flow = flowId ? getFlowById(flowId) : null;

  useEffect(() => {
    setAppBarLeftContent(
      <FlowEditorToolbar position="left" flowName={flow?.name} />
    );
    setAppBarRightContent(<FlowEditorToolbar position="right" />);
    return () => {
      setAppBarLeftContent(null);
      setAppBarRightContent(null);
    };
  }, [setAppBarLeftContent, setAppBarRightContent, flow?.name]);

  return (
    <>
      <div
        className={cn("main-canvas", sidebarCollapsed && "sidebar-collapsed")}
      >
        <div className="dots-background"></div>

        {/* Demo Nodes */}
        <div
          className="flow-container"
          style={{ position: "absolute", top: "100px", left: "100px" }}
        >
          {/* BasicNode (Webhook) */}
          <div className="node-wrapper webhook-wrapper">
            <BasicNode variant="Webhook" label="Webhook 1" />
          </div>

          {/* Connection line */}
          <div className="connection-line">
            <svg
              width="77"
              height="3"
              viewBox="0 0 77 3"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M0.00561523 1.05249L77.0056 0.999987"
                stroke="#828282"
                strokeWidth="2"
              />
            </svg>
          </div>

          {/* AIAgentNode */}
          <div className="node-wrapper ai-agent-wrapper">
            <AIAgentNode label="AI Agent" />
          </div>
        </div>
      </div>

      <AIAssistantPanel />
      <BottomToolbar sidebarCollapsed={sidebarCollapsed} />
    </>
  );
};
