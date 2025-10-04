import React from "react";

interface ConnectionLineProps {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  stroke?: string;
  strokeWidth?: number;
}

export const ConnectionLine: React.FC<ConnectionLineProps> = ({
  x1,
  y1,
  x2,
  y2,
  stroke = "#828282",
  strokeWidth = 2,
}) => {
  const width = Math.abs(x2 - x1);
  const height = Math.abs(y2 - y1);
  const left = Math.min(x1, x2);
  const top = Math.min(y1, y2);

  // Add padding for stroke width
  const svgHeight = Math.max(height, strokeWidth);
  const topOffset = top - strokeWidth / 2;

  // Calculate path coordinates relative to the SVG viewBox
  const pathX1 = x1 - left;
  const pathY1 = y1 - top + strokeWidth / 2;
  const pathX2 = x2 - left;
  const pathY2 = y2 - top + strokeWidth / 2;

  return (
    <div
      style={{
        position: "absolute",
        left: `${left}px`,
        top: `${topOffset}px`,
        width: `${width}px`,
        height: `${svgHeight}px`,
        pointerEvents: "none",
      }}
    >
      <svg
        width={width}
        height={svgHeight}
        viewBox={`0 0 ${width} ${svgHeight}`}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path
          d={`M${pathX1} ${pathY1}L${pathX2} ${pathY2}`}
          stroke={stroke}
          strokeWidth={strokeWidth}
        />
      </svg>
    </div>
  );
};
