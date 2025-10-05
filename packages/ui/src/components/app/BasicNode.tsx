import type React from "react";
import { cn } from "@/lib/utils";
import "./BasicNode.css";
import "./NodeStatus.css";

export type NodeExecutionStatus = "idle" | "executing" | "success" | "error" | "paused";

interface BasicNodeProps {
  variant?: "Webhook";
  label?: string;
  status?: NodeExecutionStatus;
  showPlayButton?: boolean;
  onPlayClick?: (e: React.MouseEvent) => void;
}

export const BasicNode: React.FC<BasicNodeProps> = ({
  variant = "Webhook",
  label = "Webhook 1",
  status = "idle",
  showPlayButton = false,
  onPlayClick,
}) => {
  return (
    <div className="basic-node">
      <div className={cn("node-square webhook-node", `node-${status}`)}>
        {showPlayButton ? (
          <button
            type="button"
            onClick={(e) => {
              console.log('Play button clicked!');
              onPlayClick?.(e);
            }}
            className="absolute inset-0 m-auto w-12 h-12 flex items-center justify-center bg-blue-500 hover:bg-blue-600 text-white transition-colors rounded-full pointer-events-auto cursor-pointer z-10"
            title="Trigger webhook"
          >
            <svg className="w-8 h-8 ml-0.5" fill="currentColor" viewBox="0 0 24 24">
              <title>Play</title>
              <path d="M8 5v14l11-7z" />
            </svg>
          </button>
        ) : (
          <svg
            className="webhook-icon"
            width="40"
            height="40"
            viewBox="0 0 40 40"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <title>Webhook</title>
            <path
              d="M29.9999 28.3H20.0166C18.1833 28.3 16.7666 29.8667 15.8833 31.4667C15.184 32.7787 14.0662 33.8194 12.7076 34.4233C11.349 35.0271 9.82752 35.1595 8.38504 34.7994C6.94255 34.4392 5.66184 33.6072 4.7465 32.4356C3.83116 31.264 3.33372 29.8201 3.33325 28.3333C3.34992 27.1667 3.66659 26 4.28325 25"
              stroke="#787878"
              strokeWidth="3.33333"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M10 28.3333L15.2167 18.7C16.1 17.0833 15.3833 15.0667 14.3833 13.5333C13.9114 12.7785 13.5953 11.9368 13.4539 11.0578C13.3125 10.1789 13.3486 9.28055 13.56 8.41577C13.7714 7.55099 14.1538 6.73732 14.6848 6.02274C15.2158 5.30817 15.8845 4.70718 16.6515 4.25523C17.4184 3.80327 18.2682 3.50951 19.1505 3.39127C20.0329 3.27304 20.93 3.33272 21.7889 3.5668C22.6478 3.80088 23.4511 4.20462 24.1515 4.7542C24.8519 5.30377 25.435 5.98805 25.8667 6.76666"
              stroke="#787878"
              strokeWidth="3.33333"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M20 10L25.2167 19.55C26.1 21.1667 28.1667 21.6667 30 21.6667C31.7681 21.6667 33.4638 22.369 34.714 23.6193C35.9643 24.8695 36.6667 26.5652 36.6667 28.3333C36.6667 30.1014 35.9643 31.7971 34.714 33.0474C33.4638 34.2976 31.7681 35 30 35"
              stroke="#787878"
              strokeWidth="3.33333"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
        <div className="connection-port-right"></div>
      </div>
      <div className="node-label">
        <span className="node-label-text">{label}</span>
      </div>
    </div>
  );
};
