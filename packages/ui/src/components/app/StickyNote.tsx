import React from 'react';
import './StickyNote.css';

interface StickyNoteProps {
  content?: string;
  color?: number;
}

const STICKY_COLORS = [
  '#FFD700', // Yellow (default)
  '#FF6B6B', // Red
  '#4ECDC4', // Teal
  '#95E1D3', // Mint
  '#F38181', // Pink
  '#AA96DA', // Purple
  '#FCBAD3', // Light Pink
  '#FFA500', // Orange
];

export const StickyNote: React.FC<StickyNoteProps> = ({
  content = '',
  color = 0
}) => {
  const bgColor = STICKY_COLORS[color] || STICKY_COLORS[0];

  return (
    <div
      className="sticky-note"
      style={{ backgroundColor: bgColor }}
    >
      <div className="sticky-note-content">
        {content.split('\n').map((line, i) => {
          if (line.startsWith('##')) {
            return <h2 key={i}>{line.replace('##', '').trim()}</h2>;
          } else if (line.startsWith('###')) {
            return <h3 key={i}>{line.replace('###', '').trim()}</h3>;
          } else if (line.trim()) {
            return <p key={i}>{line}</p>;
          }
          return null;
        })}
      </div>
    </div>
  );
};
