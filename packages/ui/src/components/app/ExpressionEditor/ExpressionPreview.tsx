/**
 * ExpressionPreview - Shows evaluated result with colored parts
 */

import React from 'react';
import { parseTemplate, type TemplatePart } from './utils';

export interface ExpressionContext {
  $json: Record<string, any>;
  $node: Record<string, any>;
  $input?: any;
  $workflow?: any;
  $now?: Date;
  $nowTs?: number;
  $nowIso?: string;
  $nowIsoDate?: string;
  [key: string]: any;
}

interface ExpressionPreviewProps {
  value: string;
  context: ExpressionContext;
  isDark?: boolean;
}

/**
 * Evaluate JavaScript expression safely
 */
function evaluateExpression(expression: string, context: ExpressionContext): any {
  try {
    const contextKeys = Object.keys(context);
    const contextValues = Object.values(context);

    // Wrap in try-catch for safety
    const code = `
      try {
        return (${expression});
      } catch (error) {
        return '[Error: ' + error.message + ']';
      }
    `;

    const fn = new Function(...contextKeys, code);
    const result = fn(...contextValues);
    return result;
  } catch (error) {
    return `[Error: ${error instanceof Error ? error.message : String(error)}]`;
  }
}

/**
 * Render template with colored parts
 */
export const ExpressionPreview: React.FC<ExpressionPreviewProps> = ({
  value,
  context,
  isDark = false,
}) => {
  // If not an expression, don't show preview
  if (!value.startsWith('=')) {
    return null;
  }

  const template = value.slice(1); // Remove leading =
  const parts = parseTemplate(template);

  // Check if we have any valid context
  const hasContext = Object.keys(context.$json || {}).length > 0;

  if (!hasContext && parts.every(p => !p.isExpression)) {
    // No context and no expressions - just show static text
    return (
      <div
        className={`text-xs mt-1 px-2 py-1 rounded ${
          isDark ? 'bg-[#1E1E1E] text-gray-400' : 'bg-gray-50 text-gray-500'
        }`}
      >
        Preview: {template}
      </div>
    );
  }

  if (!hasContext) {
    // No execution data available
    return (
      <div
        className={`text-xs mt-1 px-2 py-1 rounded ${
          isDark ? 'bg-[#1E1E1E] text-gray-400' : 'bg-gray-50 text-gray-500'
        }`}
      >
        Preview not available (no execution data)
      </div>
    );
  }

  // Debug logging
  console.log('[ExpressionPreview] Evaluating expression, context.$json:', context.$json);
  console.log('[ExpressionPreview] context.$node:', context.$node);
  console.log('[ExpressionPreview] Template parts:', parts);

  // Evaluate all parts
  const renderedParts = parts.map((part, index) => {
    if (part.isExpression) {
      const result = evaluateExpression(part.content, context);
      const displayValue = result === undefined ? 'undefined' : String(result);
      console.log(`[ExpressionPreview] Expression "${part.content}" evaluated to:`, result);

      return (
        <span
          key={index}
          style={{ color: isDark ? '#ffffff' : '#000000' }}
          title={`Expression: ${part.content}`}
        >
          {displayValue}
        </span>
      );
    } else {
      return (
        <span key={index} style={{ color: '#555555' }}>
          {part.content}
        </span>
      );
    }
  });

  return (
    <div
      className={`text-xs mt-1 px-3 py-2 rounded font-mono ${
        isDark ? 'bg-[#1E1E1E]' : 'bg-gray-50'
      }`}
    >
      <div className="text-gray-400 mb-1">Preview:</div>
      <div
        style={{
          display: '-webkit-box',
          WebkitLineClamp: 3,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {renderedParts}
      </div>
    </div>
  );
};
