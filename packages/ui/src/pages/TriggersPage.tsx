import { useEffect } from "react";
import { Link } from "react-router-dom";
import { useLayout } from "@/components/Layout";
import { Toggle } from "@/components/ui/toggle";
import { BottomToolbar } from "./Editor/components/BottomToolbar";
import {
  webhooks,
  triggerSections,
  triggersEnabled,
  toggleWebhook,
  toggleSection,
  toggleTriggersEnabled,
} from "@/store/triggers";

export function TriggersPage() {
  const { sidebarCollapsed, setAppBarLeftContent, setAppBarRightContent } = useLayout();

  useEffect(() => {
    setAppBarLeftContent(
      <div className="flex items-center gap-4">
        <Toggle
          checked={triggersEnabled.value}
          onChange={toggleTriggersEnabled}
        />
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
          Triggers
        </h1>
      </div>
    );

    return () => {
      setAppBarLeftContent(null);
      setAppBarRightContent(null);
    };
  }, [setAppBarLeftContent, setAppBarRightContent]);

  const renderWebhookItem = (webhook: typeof webhooks.value[0]) => {
    const nameParts = webhook.name.split(" ");
    const lastName = nameParts[nameParts.length - 1];
    const firstName = nameParts.slice(0, -1).join(" ");
    
    const flowParts = webhook.flowName.split(" ");
    const lastFlowWord = flowParts[flowParts.length - 1];
    const firstFlowPart = flowParts.slice(0, -1).join(" ");
    
    const isWebhookGrayed = lastName.toLowerCase() === "webhook";
    const isFlowGrayed = lastFlowWord.toLowerCase() === "flow";

    return (
      <div key={webhook.id} className="flex items-end gap-2 w-full">
        <Toggle
          checked={webhook.enabled}
          onChange={(enabled) => toggleWebhook(webhook.id, enabled)}
        />
        <div
          className="w-[200px]"
          style={{
            fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
            fontSize: "17px",
            fontWeight: 400,
            lineHeight: "22px",
            letterSpacing: "-0.43px",
          }}
        >
          {isWebhookGrayed && firstName ? (
            <>
              <span className="text-black">{firstName}</span>
              <span className="text-[#8C8C8C]"> {lastName}</span>
            </>
          ) : (
            <span className="text-black">{webhook.name}</span>
          )}
        </div>
        <div
          className="w-[300px] text-[#08F]"
          style={{
            fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
            fontSize: "17px",
            fontWeight: 400,
            lineHeight: "22px",
            letterSpacing: "-0.43px",
          }}
        >
          {webhook.url}
        </div>
        <div
          className="text-[#08F]"
          style={{
            fontFamily: "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
            fontSize: "17px",
            fontWeight: 400,
            lineHeight: "22px",
            letterSpacing: "-0.43px",
          }}
        >
          {isFlowGrayed && firstFlowPart ? (
            <>
              <span className="text-[#08F]">{firstFlowPart}</span>
              <span className="text-[#8C8C8C]"> {lastFlowWord}</span>
            </>
          ) : (
            <span>{webhook.flowName}</span>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <BottomToolbar sidebarCollapsed={sidebarCollapsed} />

      <div
        className="flex flex-col items-start gap-6"
        style={{
          position: "absolute",
          left: "226px",
          top: "90px",
          width: "766px",
        }}
      >
        {triggerSections.value.map((section) => (
          <div key={section.id} className="w-full">
            <button
              onClick={() => toggleSection(section.id)}
              className="text-black mb-6 bg-transparent border-none cursor-pointer p-0"
              style={{
                fontFamily:
                  "SF Pro, -apple-system, Roboto, Helvetica, sans-serif",
                fontSize: "20px",
                fontWeight: 400,
                lineHeight: "25px",
                letterSpacing: "-0.45px",
              }}
              type="button"
            >
              {section.title} 􀆊
            </button>
            {section.expanded && section.id === "webhooks" && (
              <div className="flex flex-col items-start gap-4 w-full">
                {webhooks.value.map((webhook) => renderWebhookItem(webhook))}
              </div>
            )}
          </div>
        ))}
      </div>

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
                Create trigger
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
          to="/triggers/new"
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
