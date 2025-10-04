import React from "react";
import { cn } from "@/lib/utils";

interface ToolbarButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
  className?: string;
}

export const ToolbarButton: React.FC<ToolbarButtonProps> = ({
  children,
  className,
  ...props
}) => {
  return (
    <button className={cn("toolbar-button", className)} {...props}>
      {children}
    </button>
  );
};

export default ToolbarButton;
