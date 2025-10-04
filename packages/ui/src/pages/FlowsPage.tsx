import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useLayout } from "@/components/Layout";
import { Toggle } from "@/components/ui/toggle";
import {
  useFlows,
  useUpdateFlow,
  type Flow,
  getActiveFlows,
  getInactiveFlows,
} from "@/store/flows";

export function FlowsPage() {
  const { setAppBarLeftContent, setAppBarRightContent } = useLayout();
  const { data: flows = [], isLoading, error } = useFlows();
  const updateFlow = useUpdateFlow();

  useEffect(() => {
    // Set app bar content
    setAppBarLeftContent(
      <div className="flex items-center gap-4">
        <h1
          className="text-black"
          style={{
            fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
            fontSize: "22px",
            fontWeight: 400,
            lineHeight: "28px",
            letterSpacing: "-0.26px",
          }}
        >
          All Flows
        </h1>
      </div>
    );

    // Cleanup function
    return () => {
      setAppBarLeftContent(null);
      setAppBarRightContent(null);
    };
  }, [setAppBarLeftContent, setAppBarRightContent]);

  const handleToggleActive = async (id: string, checked: boolean) => {
    const flow = flows.find(f => f.id === id);
    if (!flow) return;

    // TODO: need to update with full workflow data from server
    // For now this won't work because we need the full N8nWorkflow object
    // updateFlow.mutate({ id, workflow: { ...flow, active: checked } });
  };

  if (isLoading) {
    return <div className="p-4">Loading flows...</div>;
  }

  if (error) {
    return <div className="p-4 text-red-500">Error loading flows: {error.message}</div>;
  }

  const activeFlowsList = getActiveFlows(flows);
  const inactiveFlowsList = getInactiveFlows(flows);

  const renderFlowItem = (flow: Flow, isActive: boolean) => {
    const displayName = [
      flow.name,
      !flow.name.toLocaleLowerCase().includes("flow") ? "Flow" : "",
    ].filter(Boolean);

    return (
      <div key={flow.id} className="flex items-end gap-2 w-full">
        <Toggle
          checked={isActive}
          onChange={(checked) => handleToggleActive(flow.id, checked)}
        />
        <Link
          to={`/flows/${flow.id}`}
          className="w-[200px] no-underline"
          style={{
            fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
            fontSize: "17px",
            fontWeight: 400,
            lineHeight: "22px",
            letterSpacing: "-0.43px",
          }}
        >
          {displayName.length > 1 ? (
            <>
              <span className="text-black">{displayName[0]}</span>
              {displayName[1] && (
                <span className="text-[#8C8C8C]"> {displayName[1]}</span>
              )}
            </>
          ) : (
            <span className="text-black">{displayName[0]}</span>
          )}
        </Link>
      </div>
    );
  };

  return (
    <>
      <div
        className="flex flex-col items-start gap-6"
        style={{
          position: "absolute",
          left: "226px",
          top: "90px",
          width: "766px",
          height: "418px",
        }}
      >
        {/* Active Flows Section */}
        <div className="w-full">
          <h2
            className="text-black mb-6"
            style={{
              fontFamily:
                "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
              fontSize: "20px",
              fontWeight: 400,
              lineHeight: "25px",
              letterSpacing: "-0.45px",
            }}
          >
            Active 􀆊
          </h2>
          <div className="flex flex-col items-start gap-4 w-full">
            {activeFlowsList.map((flow) => renderFlowItem(flow, true))}
          </div>
        </div>

        {/* Inactive Flows Section */}
        <div className="w-full">
          <h2
            className="text-black mb-6"
            style={{
              fontFamily:
                "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
              fontSize: "20px",
              fontWeight: 400,
              lineHeight: "25px",
              letterSpacing: "-0.45px",
            }}
          >
            Inactive 􀆊
          </h2>
          <div className="flex flex-col items-start gap-4 w-full">
            {inactiveFlowsList.map((flow) => renderFlowItem(flow, false))}
          </div>
        </div>

        {/* Archived Section */}
        <div className="w-full">
          <h2
            className="text-black"
            style={{
              fontFamily:
                "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
              fontSize: "20px",
              fontWeight: 400,
              lineHeight: "25px",
              letterSpacing: "-0.45px",
            }}
          >
            Archived 􀆊
          </h2>
        </div>

        {/* Deleted Section */}
        <div className="w-full">
          <h2
            className="text-black"
            style={{
              fontFamily:
                "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
              fontSize: "20px",
              fontWeight: 400,
              lineHeight: "25px",
              letterSpacing: "-0.45px",
            }}
          >
            Deleted 􀆊
          </h2>
        </div>
      </div>

      {/* Bottom Toolbar */}
      <div
        className="inline-flex justify-end items-center gap-8"
        style={{
          position: "fixed",
          right: "0px",
          bottom: "0px",
          width: "429px",
          height: "90px",
          padding: "4px 16px 36px 16px",
          background: "rgba(255, 255, 255, 0.50)",
        }}
      >
        <div
          className="flex items-center"
          style={{
            width: "315px",
            borderRadius: "100px",
          }}
        >
          <div
            className="flex items-center flex-1"
            style={{
              padding: "11px",
              borderRadius: "100px",
              background: "rgba(120, 120, 128, 0.16)",
            }}
          >
            <div className="flex items-center gap-2 flex-1">
              <span
                className="text-[#999]"
                style={{
                  fontFamily:
                    "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
                  fontSize: "17px",
                  fontWeight: 400,
                  lineHeight: "22px",
                  letterSpacing: "-0.08px",
                }}
              >
                􀆿
              </span>
              <span
                className="text-[#999]"
                style={{
                  fontFamily:
                    "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
                  fontSize: "17px",
                  fontWeight: 400,
                  lineHeight: "22px",
                  letterSpacing: "-0.08px",
                }}
              >
                Create flow
              </span>
            </div>
            <span
              className="text-[#999]"
              style={{
                fontFamily:
                  "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
                fontSize: "17px",
                fontWeight: 400,
                lineHeight: "22px",
                letterSpacing: "-0.08px",
              }}
            >
              􀊱
            </span>
          </div>
        </div>
        <Link
          to="/flows/new"
          className="flex justify-center items-center border-none cursor-pointer no-underline"
          style={{
            width: "50px",
            height: "50px",
            borderRadius: "500px",
            background: "#08F",
          }}
        >
          <span
            className="text-white"
            style={{
              fontFamily:
                "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
              fontSize: "17px",
              fontWeight: 400,
              lineHeight: "22px",
              letterSpacing: "-0.43px",
            }}
          >
            􀅼
          </span>
        </Link>
      </div>
    </>
  );
}
