import React, { useState, useEffect } from 'react';
import Markdown from 'react-markdown';
import './StickyNote.css';

interface StickyNoteProps {
  content?: string;
  color?: number;
  width?: number;
  height?: number;
}

const STICKY_COLORS_LIGHT = [
  '#FFD700', // 0: Yellow (default)
  '#FF6B6B', // 1: Red
  '#4ECDC4', // 2: Teal
  '#FF6B6B', // 3: Red
  '#F38181', // 4: Pink
  '#AA96DA', // 5: Purple
  '#FCBAD3', // 6: Light Pink
  '#E8E8E8', // 7: Light Grey
];

const STICKY_COLORS_DARK = [
  '#8B7500', // 0: Muted Yellow
  '#8B3A3A', // 1: Muted Red
  '#2E7D77', // 2: Muted Teal
  '#8B3A3A', // 3: Muted Red
  '#8B4A4A', // 4: Muted Pink
  '#6B5B8E', // 5: Muted Purple
  '#8B6B7A', // 6: Muted Light Pink
  '#5A5A5A', // 7: Muted Grey
];

export const StickyNote: React.FC<StickyNoteProps> = ({
  content = '',
  color = 0,
  width = 240,
  height = 160
}) => {
  const [isDarkMode, setIsDarkMode] = useState(
    () => window.matchMedia('(prefers-color-scheme: dark)').matches
  );

  useEffect(() => {
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setIsDarkMode(e.matches);

    mediaQuery.addEventListener('change', handler);
    return () => mediaQuery.removeEventListener('change', handler);
  }, []);

  const colors = isDarkMode ? STICKY_COLORS_DARK : STICKY_COLORS_LIGHT;
  const bgColor = colors[color] || colors[0];

  return (
    <div
      className="sticky-note"
      style={{
        backgroundColor: bgColor,
        width: `${width}px`,
        height: `${height}px`
      }}
    >
      <div className="sticky-note-content">
        <Markdown>{content}</Markdown>
      </div>
    </div>
  );
};
