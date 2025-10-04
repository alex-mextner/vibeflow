import React from 'react';
import Markdown from 'react-markdown';
import './StickyNote.css';

interface StickyNoteProps {
  content?: string;
  color?: number;
  width?: number;
  height?: number;
}

const STICKY_COLORS = [
  '#FFD700', // 0: Yellow (default)
  '#FF6B6B', // 1: Red
  '#4ECDC4', // 2: Teal
  '#FF6B6B', // 3: Red
  '#F38181', // 4: Pink
  '#AA96DA', // 5: Purple
  '#FCBAD3', // 6: Light Pink
  '#E8E8E8', // 7: Light Grey
];

export const StickyNote: React.FC<StickyNoteProps> = ({
  content = '',
  color = 0,
  width = 240,
  height = 160
}) => {
  const bgColor = STICKY_COLORS[color] || STICKY_COLORS[0];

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
