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
  // Validate inputs
  const validX1 = Number.isFinite(x1) ? x1 : 0;
  const validY1 = Number.isFinite(y1) ? y1 : 0;
  const validX2 = Number.isFinite(x2) ? x2 : 0;
  const validY2 = Number.isFinite(y2) ? y2 : 0;

  const minSegmentLength = 40;

  // Create orthogonal path: exit right from source, enter left to target
  const exitX = validX1 + minSegmentLength; // Always exit right
  const entryX = validX2 - minSegmentLength; // Always enter from left

  let path: string;
  let allX: number[];
  let allY: number[];

  if (validX2 < validX1 || exitX >= entryX) {
    // Target is to the left or nodes are too close - go around
    const maxX = Math.max(exitX, validX1 + minSegmentLength);
    const midY = validY1 + (validY2 - validY1) / 2;
    path = `M${validX1} ${validY1}H${maxX}V${midY}H${entryX}V${validY2}H${validX2}`;
    allX = [validX1, maxX, entryX, validX2];
    allY = [validY1, midY, validY2];
  } else {
    // Standard case: exit right, turn, enter left
    path = `M${validX1} ${validY1}H${exitX}V${validY2}H${validX2}`;
    allX = [validX1, exitX, validX2];
    allY = [validY1, validY2];
  }

  // Calculate bounding box with padding
  const padding = 10;
  const left = Math.min(...allX) - padding;
  const right = Math.max(...allX) + padding;
  const top = Math.min(...allY) - padding;
  const bottom = Math.max(...allY) + padding;

  const width = right - left;
  const height = bottom - top;

  // Build path in local coordinates
  let localPath: string;
  if (validX2 < validX1 || exitX >= entryX) {
    const maxX = Math.max(exitX, validX1 + minSegmentLength);
    const midY = validY1 + (validY2 - validY1) / 2;
    localPath = `M${validX1 - left} ${validY1 - top}H${maxX - left}V${midY - top}H${entryX - left}V${validY2 - top}H${validX2 - left}`;
  } else {
    localPath = `M${validX1 - left} ${validY1 - top}H${exitX - left}V${validY2 - top}H${validX2 - left}`;
  }

  return (
    <div
      style={{
        position: "absolute",
        left: `${left}px`,
        top: `${top}px`,
        width: `${width}px`,
        height: `${height}px`,
        pointerEvents: "none",
      }}
    >
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path d={localPath} stroke={stroke} strokeWidth={strokeWidth} />
      </svg>
    </div>
  );
};
