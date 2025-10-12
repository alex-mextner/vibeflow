import { useState, useEffect, useRef } from "react";
import { useHotkeys } from "react-hotkeys-hook";
import ToolbarButton from "@/components/app/ToolbarButton";
import { FileIcon } from "@/components/ui/icons/FileIcon";
import { PaintbrushIcon } from "@/components/ui/icons/PaintbrushIcon";
import { HiOutlineHandRaised, HiOutlineCursorArrowRays } from "react-icons/hi2";
import { cn } from "@/lib/utils";
import { useDrawingTool, DRAWING_COLORS } from "@/hooks/useDrawingTool";
import type { DrawingTool } from "@/types/drawings";

interface BottomToolbarProps {
  sidebarCollapsed: boolean;
  cursorMode: "pan" | "select";
  onCursorModeChange: (mode: "pan" | "select") => void;
  onCreateSticky?: () => void;
}

export const BottomToolbar: React.FC<BottomToolbarProps> = ({
  sidebarCollapsed,
  cursorMode,
  onCursorModeChange,
  onCreateSticky,
}) => {
  const { activeTool, setActiveTool, drawingColor, setDrawingColor } = useDrawingTool();
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [selectedColorIndex, setSelectedColorIndex] = useState(0);
  const colorPickerRef = useRef<HTMLDivElement>(null);

  // All colors always available
  const availableColors = DRAWING_COLORS;

  const handleToolClick = (tool: DrawingTool) => {
    // Close color picker when switching tools
    setShowColorPicker(false);
    // Toggle tool: if already active, deactivate
    setActiveTool(activeTool === tool ? null : tool);
  };

  // Close color picker on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (colorPickerRef.current && !colorPickerRef.current.contains(event.target as Node)) {
        setShowColorPicker(false);
      }
    };

    if (showColorPicker) {
      document.addEventListener("mousedown", handleClickOutside);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [showColorPicker]);

  // Close color picker when tool changes
  useEffect(() => {
    setShowColorPicker(false);
  }, [activeTool]);

  // Hotkey to toggle color picker
  useHotkeys("c", () => {
    if (!showColorPicker) {
      // When opening, set selected index to current color
      const currentIndex = DRAWING_COLORS.indexOf(drawingColor);
      if (currentIndex >= 0) {
        setSelectedColorIndex(currentIndex);
      }
    }
    setShowColorPicker(!showColorPicker);
  }, { enableOnFormTags: false }, [showColorPicker, drawingColor]);

  // Arrow navigation in color picker
  useHotkeys("left", () => {
    if (!showColorPicker) return;
    setSelectedColorIndex((prev) => {
      const newIndex = prev > 0 ? prev - 1 : availableColors.length - 1;
      return newIndex;
    });
  }, { enableOnFormTags: false }, [showColorPicker, availableColors]);

  useHotkeys("right", () => {
    if (!showColorPicker) return;
    setSelectedColorIndex((prev) => {
      const newIndex = prev < availableColors.length - 1 ? prev + 1 : 0;
      return newIndex;
    });
  }, { enableOnFormTags: false }, [showColorPicker, availableColors]);

  useHotkeys("up", () => {
    if (!showColorPicker) return;
    setSelectedColorIndex((prev) => {
      const newIndex = prev >= 4 ? prev - 4 : prev;
      return newIndex;
    });
  }, { enableOnFormTags: false }, [showColorPicker]);

  useHotkeys("down", () => {
    if (!showColorPicker) return;
    setSelectedColorIndex((prev) => {
      const newIndex = prev < 4 ? prev + 4 : prev;
      return newIndex;
    });
  }, { enableOnFormTags: false }, [showColorPicker]);

  // Enter to confirm color selection
  useHotkeys("enter", () => {
    if (!showColorPicker) return;
    const selectedColor = availableColors[selectedColorIndex];
    if (selectedColor) {
      setDrawingColor(selectedColor);
      setShowColorPicker(false);
    }
  }, { enableOnFormTags: false }, [showColorPicker, availableColors, selectedColorIndex]);

  return (
    <div className={cn("bottom-toolbar-new", sidebarCollapsed && "sidebar-collapsed")}>
      <div className="toolbar-content">
        <div className="toolbar-buttons-grid">
          <ToolbarButton
            onClick={() => {
              setActiveTool(null); // Deactivate drawing tool
              onCursorModeChange("pan");
            }}
            active={cursorMode === "pan" && !activeTool}
          >
            <HiOutlineHandRaised className="w-5 h-5" />
          </ToolbarButton>
          <ToolbarButton
            onClick={() => {
              setActiveTool(null); // Deactivate drawing tool
              onCursorModeChange("select");
            }}
            active={cursorMode === "select" && !activeTool}
          >
            <HiOutlineCursorArrowRays className="w-5 h-5" />
          </ToolbarButton>

          <div className="toolbar-separator" />

          <ToolbarButton onClick={onCreateSticky}>
            <FileIcon className="w-4 h-4" />
          </ToolbarButton>
          <ToolbarButton onClick={() => handleToolClick("pen")} active={activeTool === "pen"}>
            <span className="sf-symbol">􀉥</span>
          </ToolbarButton>
          <ToolbarButton onClick={() => handleToolClick("eraser")} active={activeTool === "eraser"}>
            <span className="sf-symbol">􁚜</span>
          </ToolbarButton>
          <div style={{ position: "relative" }} ref={colorPickerRef}>
            <ToolbarButton onClick={() => {
              if (!showColorPicker) {
                // When opening, set selected index to current color
                const currentIndex = DRAWING_COLORS.indexOf(drawingColor);
                if (currentIndex >= 0) {
                  setSelectedColorIndex(currentIndex);
                }
              }
              setShowColorPicker(!showColorPicker);
            }}>
              <div
                style={{
                  width: "16px",
                  height: "16px",
                  borderRadius: "50%",
                  background: drawingColor,
                  border: "2px solid rgba(255,255,255,0.5)",
                }}
              />
            </ToolbarButton>
            {showColorPicker && (
              <div
                style={{
                  position: "absolute",
                  bottom: "100%",
                  left: "50%",
                  transform: "translateX(-50%)",
                  marginBottom: "8px",
                  background: "rgba(28, 28, 30, 0.95)",
                  backdropFilter: "blur(20px)",
                  borderRadius: "8px",
                  padding: "8px",
                  display: "grid",
                  gridTemplateColumns: "repeat(4, 1fr)",
                  gridTemplateRows: "repeat(2, 1fr)",
                  gap: "8px",
                  boxShadow: "0 4px 12px rgba(0,0,0,0.3)",
                  zIndex: 2000,
                }}
              >
                {availableColors.map((color, index) => {
                  const isSelected = index === selectedColorIndex;
                  const isCurrent = color === drawingColor;
                  return (
                    <button
                      key={color}
                      type="button"
                      onClick={() => {
                        setDrawingColor(color);
                        setShowColorPicker(false);
                      }}
                      style={{
                        width: "32px",
                        height: "32px",
                        borderRadius: "50%",
                        background: color,
                        border: isSelected
                          ? "3px solid yellow"
                          : isCurrent
                            ? "3px solid white"
                            : "2px solid rgba(255,255,255,0.3)",
                        cursor: "pointer",
                        transition: "transform 0.1s, border 0.1s",
                        outline: isSelected ? "2px solid yellow" : "none",
                        outlineOffset: "2px",
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.transform = "scale(1.1)";
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.transform = "scale(1)";
                      }}
                    />
                  );
                })}
              </div>
            )}
          </div>
          <ToolbarButton>
            <PaintbrushIcon className="w-4 h-4" />
          </ToolbarButton>
        </div>
        <div className="hotkeys-grid">
          <span className="hotkey">Esc</span>
          <span className="hotkey">1</span>

          <span className="hotkey ml-[30px]">S</span>
          <span className="hotkey">P</span>
          <span className="hotkey">E</span>
          <span className="hotkey">C</span>
          <span className="hotkey">F</span>
        </div>
      </div>
    </div>
  );
};

export default BottomToolbar;
