import { useEffect, useState } from "react";
import { useLayout } from "@/components/Layout";
import { Toggle } from "@/components/ui/toggle";

interface FlowItem {
  id: string;
  name: string;
  active: boolean;
}

export function FlowsPage() {
  const { setAppBarLeftContent, setAppBarRightContent } = useLayout();

  const [activeFlows, setActiveFlows] = useState<FlowItem[]>([
    { id: "1", name: "My flow 1", active: true },
    { id: "2", name: "Flow 2", active: true },
    { id: "3", name: "Some shit Flow", active: true },
  ]);

  const [inactiveFlows, setInactiveFlows] = useState<FlowItem[]>([
    { id: "4", name: "My flow 32", active: false },
    { id: "5", name: "Flow 22", active: false },
    { id: "6", name: "Other shit Flow", active: false },
  ]);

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
            letterSpacing: "-0.26px"
          }}
        >
          All Flows
        </h1>
      </div>
    );

    setAppBarRightContent(
      <div className="flex items-center gap-4">
        <button
          className="flex justify-center items-center border-none cursor-pointer transition-all duration-200 hover:-translate-y-[1px] active:translate-y-0"
          style={{
            width: "50px",
            height: "50px",
            borderRadius: "500px",
            background: "rgba(118, 118, 128, 0.12)"
          }}
        >
          <span
            className="text-black"
            style={{
              fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
              fontSize: "17px",
              fontWeight: 400
            }}
          >
            􀊫
          </span>
        </button>
        <div
          className="flex items-center justify-center"
          style={{
            width: "48px",
            height: "48px",
            borderRadius: "1000px",
            background: "url(<path-to-image>) lightgray 50% / cover no-repeat"
          }}
        >
        </div>
      </div>
    );

    // Cleanup function
    return () => {
      setAppBarLeftContent(null);
      setAppBarRightContent(null);
    };
  }, [setAppBarLeftContent, setAppBarRightContent]);

  const handleToggleActive = (id: string, checked: boolean) => {
    if (checked) {
      // Move from inactive to active
      const flow = inactiveFlows.find(f => f.id === id);
      if (flow) {
        setInactiveFlows(prev => prev.filter(f => f.id !== id));
        setActiveFlows(prev => [...prev, { ...flow, active: true }]);
      }
    } else {
      // Move from active to inactive
      const flow = activeFlows.find(f => f.id === id);
      if (flow) {
        setActiveFlows(prev => prev.filter(f => f.id !== id));
        setInactiveFlows(prev => [...prev, { ...flow, active: false }]);
      }
    }
  };

  const renderFlowItem = (flow: FlowItem, isActive: boolean) => {
    const displayName = flow.name.includes("shit")
      ? flow.name.split(" shit ")
      : [flow.name];

    return (
      <div key={flow.id} className="flex items-end gap-2 w-full">
        <Toggle
          checked={isActive}
          onCheckedChange={(checked) => handleToggleActive(flow.id, checked)}
        />
        <div
          className="w-[200px]"
          style={{
            fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
            fontSize: "17px",
            fontWeight: 400,
            lineHeight: "22px",
            letterSpacing: "-0.43px"
          }}
        >
          {displayName.length > 1 ? (
            <>
              <span className="text-black">{displayName[0]} shit </span>
              <span className="text-[#8C8C8C]">{displayName[1]}</span>
            </>
          ) : (
            <span className="text-black">{displayName[0]}</span>
          )}
        </div>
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
          height: "418px"
        }}
      >
        {/* Active Flows Section */}
        <div className="w-full">
          <h2
            className="text-black mb-6"
            style={{
              fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
              fontSize: "20px",
              fontWeight: 400,
              lineHeight: "25px",
              letterSpacing: "-0.45px"
            }}
          >
            Active 􀆊
          </h2>
          <div className="flex flex-col items-start gap-4 w-full">
            {activeFlows.map(flow => renderFlowItem(flow, true))}
          </div>
        </div>

        {/* Inactive Flows Section */}
        <div className="w-full">
          <h2
            className="text-black mb-6"
            style={{
              fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
              fontSize: "20px",
              fontWeight: 400,
              lineHeight: "25px",
              letterSpacing: "-0.45px"
            }}
          >
            Inactive 􀆊
          </h2>
          <div className="flex flex-col items-start gap-4 w-full">
            {inactiveFlows.map(flow => renderFlowItem(flow, false))}
          </div>
        </div>

        {/* Archived Section */}
        <div className="w-full">
          <h2
            className="text-black"
            style={{
              fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
              fontSize: "20px",
              fontWeight: 400,
              lineHeight: "25px",
              letterSpacing: "-0.45px"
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
              fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
              fontSize: "20px",
              fontWeight: 400,
              lineHeight: "25px",
              letterSpacing: "-0.45px"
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
          background: "rgba(255, 255, 255, 0.50)"
        }}
      >
        <div
          className="flex items-center"
          style={{
            width: "315px",
            borderRadius: "100px"
          }}
        >
          <div
            className="flex items-center flex-1"
            style={{
              padding: "11px",
              borderRadius: "100px",
              background: "rgba(120, 120, 128, 0.16)",
              mixBlendMode: "plus-darker"
            }}
          >
            <div className="flex items-center gap-2 flex-1">
              <span
                className="text-[#999]"
                style={{
                  fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
                  fontSize: "17px",
                  fontWeight: 400,
                  lineHeight: "22px",
                  letterSpacing: "-0.08px"
                }}
              >
                􀆿
              </span>
              <span
                className="text-[#999]"
                style={{
                  fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
                  fontSize: "17px",
                  fontWeight: 400,
                  lineHeight: "22px",
                  letterSpacing: "-0.08px"
                }}
              >
                Create flow
              </span>
            </div>
            <span
              className="text-[#999]"
              style={{
                fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
                fontSize: "17px",
                fontWeight: 400,
                lineHeight: "22px",
                letterSpacing: "-0.08px"
              }}
            >
              􀊱
            </span>
          </div>
        </div>
        <button
          className="flex justify-center items-center border-none cursor-pointer"
          style={{
            width: "50px",
            height: "50px",
            borderRadius: "500px",
            background: "#08F"
          }}
        >
          <span
            className="text-white"
            style={{
              fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
              fontSize: "17px",
              fontWeight: 400,
              lineHeight: "22px",
              letterSpacing: "-0.43px"
            }}
          >
            􀅼
          </span>
        </button>
      </div>
    </>
  );
}
