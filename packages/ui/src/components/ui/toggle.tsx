import { cn } from "@/lib/utils";

interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  className?: string;
}

export function Toggle({ checked, onChange, className }: ToggleProps) {
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: doesn't matter here
    // biome-ignore lint/a11y/useKeyWithClickEvents: doesn't matter here
    <div
      className={cn(
        "flex items-center cursor-pointer transition-all duration-200",
        checked ? "justify-end" : "justify-start",
        className
      )}
      onClick={() => onChange(!checked)}
      style={{
        width: "56px",
        height: "22px",
        padding: checked ? "2px 2px 2px 18px" : "2px 18px 2px 2px",
        borderRadius: "80px",
        background: checked ? "#34C759" : "rgba(120, 120, 120, 0.20)",
      }}
    >
      <div
        className="flex-shrink-0 bg-white transition-all duration-200"
        style={{
          width: "32px",
          height: "18px",
          borderRadius: "80px",
        }}
      />
    </div>
  );
}
