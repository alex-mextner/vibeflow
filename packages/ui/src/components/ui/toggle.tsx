import { cn } from "@/lib/utils";

interface ToggleProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  className?: string;
}

export function Toggle({ checked, onCheckedChange, className }: ToggleProps) {
  return (
    <div
      className={cn(
        "flex items-center cursor-pointer transition-all duration-200",
        checked ? "justify-end" : "justify-start",
        className
      )}
      onClick={() => onCheckedChange(!checked)}
      style={{
        width: "51.2px",
        height: "22.4px",
        padding: checked ? "1.4px 1.8px 1.8px 18.2px" : "1.6px 18.4px 1.6px 1.6px",
        borderRadius: "80px",
        background: checked ? "#34C759" : "rgba(120, 120, 120, 0.20)"
      }}
    >
      <div
        className="flex-shrink-0 bg-white transition-all duration-200"
        style={{
          width: "31px",
          height: "19px",
          borderRadius: "80px"
        }}
      />
    </div>
  );
}
