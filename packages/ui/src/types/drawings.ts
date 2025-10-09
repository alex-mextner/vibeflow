/**
 * Drawing types for canvas annotations
 * These are stored separately from workflow nodes and rendered on a layer below them
 */

export interface DrawingStroke {
  id: string;
  points: [number, number][]; // coordinates in canvas space
  color: string;
  width: number;
  timestamp: number;
}

export interface DrawingText {
  id: string;
  x: number; // canvas space coordinates
  y: number;
  text: string;
  color: string;
  fontSize: number;
  timestamp: number;
}

export interface DrawingsData {
  strokes: DrawingStroke[];
  texts: DrawingText[];
}

export type DrawingTool = 'pen' | 'eraser' | null;
