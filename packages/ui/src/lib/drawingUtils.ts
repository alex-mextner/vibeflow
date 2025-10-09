import { getStroke } from 'perfect-freehand';
import rough from 'roughjs';

/**
 * Options for perfect-freehand stroke generation
 */
export const strokeOptions = {
  size: 4,
  thinning: 0.5,
  smoothing: 0.5,
  streamline: 0.5,
  easing: (t: number) => t,
  start: {
    taper: 0,
    easing: (t: number) => t,
    cap: true,
  },
  end: {
    taper: 0,
    easing: (t: number) => t,
    cap: true,
  },
};

/**
 * Convert perfect-freehand points to SVG path
 */
export function getSvgPathFromStroke(stroke: number[][]): string {
  if (!stroke.length) return '';

  const d = stroke.reduce(
    (acc, [x0, y0], i, arr) => {
      const [x1, y1] = arr[(i + 1) % arr.length];
      acc.push(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
      return acc;
    },
    ['M', ...stroke[0], 'Q']
  );

  d.push('Z');
  return d.join(' ');
}

/**
 * Generate stroke from points using perfect-freehand
 */
export function generateStroke(points: [number, number][]): number[][] {
  return getStroke(points, strokeOptions);
}

/**
 * Get rough.js canvas for sketchy rendering
 */
export function getRoughCanvas(canvas: HTMLCanvasElement) {
  return rough.canvas(canvas);
}

/**
 * Get color based on theme preference
 */
export function getDrawingColor(prefersDark: boolean): string {
  return prefersDark ? '#ffffff' : '#000000';
}

/**
 * Check if a point is near a stroke (for eraser tool)
 */
export function isPointNearStroke(
  point: [number, number],
  stroke: [number, number][],
  threshold: number = 10
): boolean {
  return stroke.some(([x, y]) => {
    const distance = Math.sqrt(Math.pow(point[0] - x, 2) + Math.pow(point[1] - y, 2));
    return distance < threshold;
  });
}

/**
 * Check if a point is inside a text bounding box (for eraser tool)
 */
export function isPointInTextBounds(
  point: [number, number],
  textX: number,
  textY: number,
  text: string,
  fontSize: number
): boolean {
  // Rough approximation of text bounds
  const width = text.length * fontSize * 0.6;
  const height = fontSize * 1.2;

  const [px, py] = point;
  return px >= textX && px <= textX + width && py >= textY - height && py <= textY;
}
