/**
 * ExpressionInput - Input/Textarea with {{ fn() }} button for static strings
 */

import React, { useRef, useState, useEffect } from "react";
import { Code } from "lucide-react";
import { Button } from "../../ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "../../ui/tooltip";
import { insertAtCursor } from "./utils";
import { useHotkeys } from "react-hotkeys-hook";

interface ExpressionInputProps {
  value: string;
  onChange: (value: string) => void;
  onSwitchToExpression: (newValue: string) => void;
  isDark?: boolean;
  placeholder?: string;
}

export const ExpressionInput: React.FC<ExpressionInputProps> = ({
  value,
  onChange,
  onSwitchToExpression,
  isDark = false,
  placeholder,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [cursorPosition, setCursorPosition] = useState(0);

  // Determine if multiline
  const hasNewlines = value.includes("\n");
  const isMultiline = hasNewlines || value.length > 100;

  // Track cursor position
  const handleSelectionChange = () => {
    const ref = isMultiline ? textareaRef.current : inputRef.current;
    if (ref) {
      setCursorPosition(ref.selectionStart || 0);
    }
  };

  useEffect(() => {
    const ref = isMultiline ? textareaRef.current : inputRef.current;
    if (ref) {
      ref.addEventListener("select", handleSelectionChange);
      ref.addEventListener("click", handleSelectionChange);
      ref.addEventListener("keyup", handleSelectionChange);
      return () => {
        ref.removeEventListener("select", handleSelectionChange);
        ref.removeEventListener("click", handleSelectionChange);
        ref.removeEventListener("keyup", handleSelectionChange);
      };
    }
  }, [isMultiline]);

  const handleInsertExpression = () => {
    const ref = isMultiline ? textareaRef.current : inputRef.current;
    const position = ref?.selectionStart || cursorPosition;
    const newValue = insertAtCursor(value, "{{  }}", position);

    // Switch to expression mode with the new value (includes {{  }})
    // Parent will add = prefix
    onSwitchToExpression(newValue);
  };

  const baseInputClass = `w-full px-2 py-1 text-sm border rounded ${
    isDark
      ? "border-[#3e3e3e] bg-[#1E1E1E] text-white placeholder:text-gray-500"
      : "border-gray-300 bg-white text-gray-900 placeholder:text-gray-400"
  }`;

  if (isMultiline) {
    const newlineCount = (value.match(/\n/g) || []).length;
    const rows = Math.min(newlineCount + 2, 6);

    return (
      <TooltipProvider>
        <div className="relative">
          <textarea
            ref={textareaRef}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            rows={rows}
            placeholder={placeholder}
            className={`${baseInputClass} font-mono resize-y pr-10`}
          />
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleInsertExpression}
                className={`absolute bottom-2 right-2 h-6 w-6 p-0 ${isDark ? "hover:bg-[#3e3e3e]" : "hover:bg-gray-100"}`}
              >
                <Code className="h-3 w-3" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              <p>Insert expression {"{{  }}"}</p>
            </TooltipContent>
          </Tooltip>
        </div>
      </TooltipProvider>
    );
  }

  return (
    <TooltipProvider>
      <div className="relative flex items-center">
        <input
          ref={inputRef}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={`${baseInputClass} pr-10`}
        />
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleInsertExpression}
              className={`absolute right-1 h-6 w-6 p-0 ${isDark ? "hover:bg-[#3e3e3e]" : "hover:bg-gray-100"}`}
            >
              <Code className="h-3 w-3" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>
            <p>Insert expression {"{{  }}"}</p>
          </TooltipContent>
        </Tooltip>
      </div>
    </TooltipProvider>
  );
};
