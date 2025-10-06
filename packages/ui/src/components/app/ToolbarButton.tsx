import { cn } from "@/lib/utils";

interface ToolbarButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  children: React.ReactNode;
  className?: string;
  active?: boolean;
}

export const ToolbarButton: React.FC<ToolbarButtonProps> = ({
  children,
  className,
  active,
  ...props
}) => {
  return (
    <button className={cn("toolbar-button", active && "active", className)} {...props}>
      {children}
    </button>
  );
};

export default ToolbarButton;
