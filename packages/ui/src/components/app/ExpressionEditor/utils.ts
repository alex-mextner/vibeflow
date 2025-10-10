/**
 * Expression Editor utilities
 */

/**
 * Check if value is an expression (starts with = but not \=)
 */
export function isExpression(value: string): boolean {
  if (typeof value !== 'string') return false;
  return value.startsWith('=') && !value.startsWith('\\=');
}

/**
 * Remove leading = from expression
 */
export function stripExpressionPrefix(value: string): string {
  if (isExpression(value)) {
    return value.slice(1);
  }
  return value;
}

/**
 * Add leading = to make it an expression
 */
export function addExpressionPrefix(value: string): string {
  if (isExpression(value)) {
    return value;
  }
  return `=${value}`;
}

/**
 * Unescape \= at the beginning of static strings
 */
export function unescapeStaticString(value: string): string {
  if (typeof value === 'string' && value.startsWith('\\=')) {
    return value.slice(1);
  }
  return value;
}

/**
 * Parse template into parts (static text vs expressions)
 * Used for preview rendering
 */
export interface TemplatePart {
  isExpression: boolean;
  content: string;
  start: number;
  end: number;
}

export function parseTemplate(template: string): TemplatePart[] {
  const parts: TemplatePart[] = [];
  let pos = 0;

  while (pos < template.length) {
    const startIdx = template.indexOf('{{', pos);

    if (startIdx === -1) {
      // No more expressions, rest is static text
      if (pos < template.length) {
        parts.push({
          isExpression: false,
          content: template.slice(pos),
          start: pos,
          end: template.length,
        });
      }
      break;
    }

    // Add static text before expression
    if (startIdx > pos) {
      parts.push({
        isExpression: false,
        content: template.slice(pos, startIdx),
        start: pos,
        end: startIdx,
      });
    }

    // Find matching closing }}
    let endIdx = startIdx + 2;
    let braceDepth = 0;
    let inString = false;
    let stringChar = '';

    while (endIdx < template.length - 1) {
      const char = template[endIdx];
      const nextChar = template[endIdx + 1];

      // Handle strings
      if ((char === '"' || char === "'" || char === '`') && template[endIdx - 1] !== '\\') {
        if (!inString) {
          inString = true;
          stringChar = char;
        } else if (char === stringChar) {
          inString = false;
        }
      }

      if (!inString) {
        if (char === '{') {
          braceDepth++;
          endIdx++;
        } else if (char === '}') {
          if (nextChar === '}') {
            if (braceDepth === 0) {
              // Found closing }}
              const expr = template.slice(startIdx + 2, endIdx);
              parts.push({
                isExpression: true,
                content: expr.trim(),
                start: startIdx,
                end: endIdx + 2,
              });
              pos = endIdx + 2;
              break;
            } else {
              braceDepth--;
              endIdx += 2;
            }
          } else {
            if (braceDepth > 0) {
              braceDepth--;
            }
            endIdx++;
          }
        } else {
          endIdx++;
        }
      } else {
        endIdx++;
      }
    }

    // If we didn't find a match, treat the rest as static
    if (endIdx >= template.length - 1) {
      parts.push({
        isExpression: false,
        content: template.slice(startIdx),
        start: startIdx,
        end: template.length,
      });
      break;
    }
  }

  return parts;
}

/**
 * Check if cursor position is inside {{ }}
 */
export function isCursorInsideExpression(text: string, cursorPosition: number): boolean {
  const parts = parseTemplate(text);
  return parts.some(
    part => part.isExpression && cursorPosition > part.start + 1 && cursorPosition < part.end - 1
  );
}

/**
 * Insert text at cursor position
 */
export function insertAtCursor(text: string, insertion: string, cursorPosition: number): string {
  return text.slice(0, cursorPosition) + insertion + text.slice(cursorPosition);
}
