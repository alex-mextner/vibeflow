import { create } from 'zustand';
import type { DrawingTool } from '../types/drawings';

interface DrawingToolState {
  activeTool: DrawingTool;
  setActiveTool: (tool: DrawingTool) => void;
  drawingColor: string;
  setDrawingColor: (color: string) => void;
}

// Vibrant colors for drawing (brighter than sticky note colors)
// Ordered for 2x4 grid: Black (top-left), Grey (bottom-left), then colors left-to-right
export const DRAWING_COLORS = [
  '#000000', // Black (default, hidden for stickers) - [0,0]
  '#FFD700', // Yellow - [0,1]
  '#FF8C00', // Orange - [0,2]
  '#FF4444', // Red - [0,3]
  '#888888', // Grey - [1,0]
  '#00D084', // Green - [1,1]
  '#4DA6FF', // Blue - [1,2]
  '#B366FF', // Purple - [1,3]
];

// Map drawing colors to sticky note colors (n8n color indices)
// Black -> Yellow (0), Grey -> Grey (7), others map to similar colors
export const COLOR_TO_STICKY_INDEX: Record<string, number> = {
  '#000000': 0, // Black -> Yellow sticky
  '#888888': 7, // Grey -> Grey sticky
  '#FFD700': 0, // Yellow -> Yellow sticky
  '#FF8C00': 2, // Orange -> Orange sticky
  '#FF4444': 3, // Red -> Red sticky
  '#00D084': 4, // Green -> Green sticky
  '#4DA6FF': 5, // Blue -> Blue sticky
  '#B366FF': 6, // Purple -> Purple sticky
};

/**
 * Global state for drawing tool selection
 */
export const useDrawingTool = create<DrawingToolState>((set) => ({
  activeTool: null,
  setActiveTool: (tool) => set({ activeTool: tool }),
  drawingColor: DRAWING_COLORS[0], // Default to black
  setDrawingColor: (color) => set({ drawingColor: color }),
}));
