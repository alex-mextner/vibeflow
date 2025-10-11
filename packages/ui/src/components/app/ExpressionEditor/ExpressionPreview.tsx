/**
 * ExpressionPreview - Shows evaluated result with colored parts
 */

import React, { useState } from 'react';
import { parseTemplate, type TemplatePart } from './utils';
import { ArrowUpRight } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Toggle } from '@/components/ui/toggle';
import ReactMarkdown from 'react-markdown';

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
 * Check if text looks like markdown
 */
function looksLikeMarkdown(text: string): boolean {
  if (!text) return false;

  // Heuristics for markdown detection
  const markdownPatterns = [
    /^#{1,6}\s+/m,           // Headers
    /\*\*.*\*\*/,            // Bold
    /\*.*\*/,                // Italic
    /\[.*\]\(.*\)/,          // Links
    /^[-*+]\s+/m,            // Unordered lists
    /^\d+\.\s+/m,            // Ordered lists
    /^>\s+/m,                // Blockquotes
    /```[\s\S]*?```/,        // Code blocks
    /`[^`]+`/,               // Inline code
  ];

  return markdownPatterns.some(pattern => pattern.test(text));
}

/**
 * Render template with colored parts
 */
export const ExpressionPreview: React.FC<ExpressionPreviewProps> = ({
  value,
  context,
  isDark = false,
}) => {
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [renderMarkdown, setRenderMarkdown] = useState(true);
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

  // Evaluate all parts and get full text
  let fullText = '';
  const renderedParts = parts.map((part, index) => {
    if (part.isExpression) {
      const result = evaluateExpression(part.content, context);
      const displayValue = result === undefined ? 'undefined' : String(result);
      fullText += displayValue;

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
      fullText += part.content;
      return (
        <span key={index} style={{ color: '#555555' }}>
          {part.content}
        </span>
      );
    }
  });

  // Check if preview is long enough to show expand button (>500 chars)
  const isLong = fullText.length > 500;
  const isMarkdown = looksLikeMarkdown(fullText);

  return (
    <>
      <div
        className={`text-xs mt-1 px-3 py-2 rounded font-mono ${
          isDark ? 'bg-[#1E1E1E]' : 'bg-gray-50'
        }`}
      >
        <div className="flex items-center justify-between mb-1">
          <div className="text-gray-400">Preview:</div>
          {isLong && (
            <button
              type="button"
              onClick={() => setIsDialogOpen(true)}
              className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors"
              title="Expand preview"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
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

      {/* Full preview dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="!w-[90vw] !max-w-none max-h-[80vh] overflow-hidden flex flex-col z-[100]">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <DialogTitle>Preview</DialogTitle>
              {isMarkdown && (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-gray-500">Format markdown</span>
                  <Toggle checked={renderMarkdown} onChange={setRenderMarkdown} />
                </div>
              )}
            </div>
          </DialogHeader>
          <div className="flex-1 overflow-auto">
            {isMarkdown && renderMarkdown ? (
              <div className="prose prose-sm dark:prose-invert max-w-none">
                <ReactMarkdown>{fullText}</ReactMarkdown>
              </div>
            ) : (
              <pre className="text-xs font-mono whitespace-pre-wrap break-words">
                {fullText}
              </pre>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
};
