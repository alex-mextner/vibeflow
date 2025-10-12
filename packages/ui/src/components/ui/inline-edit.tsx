import { useEffect, useRef, useState, type KeyboardEvent } from "react";

import { cn } from "@/lib/utils";

interface InlineEditProps {
  value: string;
  onChange: (value: string) => void;
  className?: string;
  placeholder?: string;
  minWidth?: number;
  maxWidth?: number;
}

export function InlineEdit({
  value,
  onChange,
  className,
  placeholder = "Untitled",
  minWidth = 16,
  maxWidth = 600,
}: InlineEditProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [editValue, setEditValue] = useState(value);
  const [width, setWidth] = useState(minWidth);
  const inputRef = useRef<HTMLInputElement>(null);
  const spanRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  useEffect(() => {
    setEditValue(value);
  }, [value]);

  // Recalculate width when content changes
  useEffect(() => {
    if (spanRef.current) {
      const measured = spanRef.current.offsetWidth + 16; // Add some padding
      const newWidth = Math.min(Math.max(measured, minWidth), maxWidth);
      setWidth(newWidth);
    }
  }, [editValue, minWidth, maxWidth]);

  const handleClick = () => {
    setIsEditing(true);
  };

  const handleBlur = () => {
    setIsEditing(false);
    if (editValue.trim() !== value) {
      onChange(editValue.trim() || value);
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      inputRef.current?.blur();
    } else if (e.key === "Escape") {
      setEditValue(value);
      setIsEditing(false);
    }
  };

  return (
    <div className="relative inline-block">
      {/* Hidden span for width measurement */}
      <span
        ref={spanRef}
        className={cn("invisible absolute whitespace-pre", className)}
        aria-hidden="true"
      >
        {editValue || placeholder}
      </span>

      {isEditing ? (
        <input
          ref={inputRef}
          type="text"
          value={editValue}
          onChange={(e) => setEditValue(e.target.value)}
          onBlur={handleBlur}
          onKeyDown={handleKeyDown}
          style={{ width: `${width}px` }}
          className={cn(
            "bg-transparent border-none outline-none rounded transition-colors",
            "ring-2 ring-blue-500 dark:ring-blue-400",
            className
          )}
          placeholder={placeholder}
        />
      ) : (
        <button
          type="button"
          onClick={handleClick}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              handleClick();
            }
          }}
          tabIndex={0}
          style={{ width: `${width}px` }}
          className={cn(
            "cursor-text rounded transition-all text-left",
            "hover:bg-accent/50 hover:shadow-[0_0_0_1px_rgba(0,0,0,0.1)] dark:hover:shadow-[0_0_0_1px_rgba(255,255,255,0.1)]",
            "focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
            className
          )}
          title="Click to edit"
        >
          {value || placeholder}
        </button>
      )}
    </div>
  );
}
