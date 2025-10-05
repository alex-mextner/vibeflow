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
  const minSegmentLength = 40;

  // Create orthogonal path: exit right from source, enter left to target
  const exitX = x1 + minSegmentLength; // Always exit right
  const entryX = x2 - minSegmentLength; // Always enter from left

  let path: string;
  let allX: number[];
  let allY: number[];

  if (x2 < x1 || exitX >= entryX) {
    // Target is to the left or nodes are too close - go around
    const maxX = Math.max(exitX, x1 + minSegmentLength);
    const midY = y1 + (y2 - y1) / 2;
    path = `M${x1} ${y1}H${maxX}V${midY}H${entryX}V${y2}H${x2}`;
    allX = [x1, maxX, entryX, x2];
    allY = [y1, midY, y2];
  } else {
    // Standard case: exit right, turn, enter left
    path = `M${x1} ${y1}H${exitX}V${y2}H${x2}`;
    allX = [x1, exitX, x2];
    allY = [y1, y2];
  }

  // Calculate bounding box with padding
  const padding = 10;
  const left = Math.min(...allX) - padding;
  const right = Math.max(...allX) + padding;
  const top = Math.min(...allY) - padding;
  const bottom = Math.max(...allY) + padding;

  const width = right - left;
  const height = bottom - top;

  // Translate path to local coordinates
  const translatePath = (svgPath: string) => {
    const commands = svgPath.match(/[MLHV][\d.\s]+/g) || [];
    return commands
      .map((cmd) => {
        const type = cmd[0];
        const coords = cmd.slice(1).trim().split(/\s+/).map(parseFloat);

        if (type === "M" || type === "L") {
          const x = coords[0] - left;
          const y = coords[1] - top;
          return `${type}${x} ${y}`;
        } else if (type === "H") {
          const x = coords[0] - left;
          return `${type}${x}`;
        } else if (type === "V") {
          const y = coords[0] - top;
          return `${type}${y}`;
        }
        return cmd;
      })
      .join("");
  };

  const translatedPath = translatePath(path);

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
        <path d={translatedPath} stroke={stroke} strokeWidth={strokeWidth} />
      </svg>
    </div>
  );
};
