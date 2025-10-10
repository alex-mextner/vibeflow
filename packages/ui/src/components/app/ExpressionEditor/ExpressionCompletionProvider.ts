/**
 * Monaco Autocomplete Provider for expression templates
 */

import * as monaco from 'monaco-editor';

export interface CompletionContext {
  executedNodes: string[];
  prevNodeOutput?: Record<string, any>;
  workflow?: any;
}

let providerRegistered = false;

// Store context getters per model URI
const contextGetters = new Map<string, () => CompletionContext>();

/**
 * Register context getter for a specific model
 */
export function setModelContext(modelUri: string, getContext: () => CompletionContext) {
  contextGetters.set(modelUri, getContext);
}

/**
 * Clear context getter for a specific model
 */
export function clearModelContext(modelUri: string) {
  contextGetters.delete(modelUri);
}

/**
 * Add detail field to suggestions (short preview shown next to label)
 */
function addDetailToSuggestions(
  suggestions: monaco.languages.CompletionItem[]
): monaco.languages.CompletionItem[] {
  return suggestions.map(s => ({
    ...s,
    detail: s.documentation ? String(s.documentation).substring(0, 50) : undefined,
  }));
}

/**
 * Get methods for a specific object context (e.g., Math, JSON, etc.)
 */
function getMethodsForContext(
  context: string,
  monacoLib: typeof monaco,
  range: monaco.IRange
): monaco.languages.CompletionItem[] {
  // Math methods
  if (context === 'Math') {
    return [
      {
        label: 'round',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'round($' + '{1:number})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '🔢 Round to nearest integer - Math.round(4.7) = 5',
      },
      {
        label: 'floor',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'floor($' + '{1:number})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '🔢 Round down - Math.floor(4.7) = 4',
      },
      {
        label: 'ceil',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'ceil($' + '{1:number})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '🔢 Round up - Math.ceil(4.1) = 5',
      },
      {
        label: 'random',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'random()',
        range,
        documentation: '🎲 Random number 0-1',
      },
      {
        label: 'max',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'max($' + '{1:...numbers})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '🔢 Maximum value - Math.max(1, 2, 3) = 3',
      },
      {
        label: 'min',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'min($' + '{1:...numbers})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '🔢 Minimum value - Math.min(1, 2, 3) = 1',
      },
      {
        label: 'abs',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'abs($' + '{1:number})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '🔢 Absolute value - Math.abs(-5) = 5',
      },
      {
        label: 'pow',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'pow($' + '{1:base}, $' + '{2:exponent})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '🔢 Power - Math.pow(2, 3) = 8',
      },
      {
        label: 'sqrt',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'sqrt($' + '{1:number})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '🔢 Square root - Math.sqrt(16) = 4',
      },
    ];
  }

  // JSON methods
  if (context === 'JSON') {
    return [
      {
        label: 'stringify',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'stringify($' + '{1:value})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '📋 Convert object to JSON string',
      },
      {
        label: 'parse',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'parse($' + '{1:string})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '📋 Parse JSON string to object',
      },
    ];
  }

  // Object methods
  if (context === 'Object') {
    return [
      {
        label: 'keys',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'keys($' + '{1:object})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '🔑 Get array of keys',
      },
      {
        label: 'values',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'values($' + '{1:object})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '💎 Get array of values',
      },
      {
        label: 'entries',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'entries($' + '{1:object})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '📋 Get array of [key, value] pairs',
      },
      {
        label: 'assign',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'assign($' + '{1:target}, $' + '{2:source})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '🔗 Merge objects',
      },
    ];
  }

  // Array static methods
  if (context === 'Array') {
    return [
      {
        label: 'isArray',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'isArray($' + '{1:value})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '📚 Check if value is array',
      },
      {
        label: 'from',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'from($' + '{1:iterable})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '📚 Create array from iterable',
      },
    ];
  }

  // Number methods
  if (context === 'Number') {
    return [
      {
        label: 'parseInt',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'parseInt($' + '{1:string})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '🔢 Parse integer - Number.parseInt("42") = 42',
      },
      {
        label: 'parseFloat',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'parseFloat($' + '{1:string})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '🔢 Parse float - Number.parseFloat("3.14") = 3.14',
      },
      {
        label: 'isNaN',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'isNaN($' + '{1:value})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '🔢 Check if is NaN',
      },
      {
        label: 'isFinite',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'isFinite($' + '{1:value})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '🔢 Check if is finite number',
      },
    ];
  }

  // String methods
  if (context === 'String') {
    return [
      {
        label: 'fromCharCode',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'fromCharCode($' + '{1:code})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '🔤 Create string from char code',
      },
    ];
  }

  // Date static methods
  if (context === 'Date') {
    return [
      {
        label: 'now',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'now()',
        range,
        documentation: '⏰ Current timestamp in milliseconds',
      },
      {
        label: 'parse',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'parse($' + '{1:dateString})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '📅 Parse date string to timestamp',
      },
      {
        label: 'UTC',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'UTC($' + '{1:year}, $' + '{2:month})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '🌍 Create UTC timestamp',
      },
    ];
  }

  // Date methods (for $now, $today)
  if (context === '$now' || context === '$today') {
    return [
      {
        label: 'getTime',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'getTime()',
        range,
        documentation: '⏰ Get timestamp in milliseconds',
      },
      {
        label: 'toISOString',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'toISOString()',
        range,
        documentation: '📅 Convert to ISO string',
      },
      {
        label: 'getFullYear',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'getFullYear()',
        range,
        documentation: '📅 Get year (2025)',
      },
      {
        label: 'getMonth',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'getMonth()',
        range,
        documentation: '📅 Get month (0-11)',
      },
      {
        label: 'getDate',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'getDate()',
        range,
        documentation: '📅 Get day of month (1-31)',
      },
      {
        label: 'getDay',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'getDay()',
        range,
        documentation: '📅 Get day of week (0=Sunday, 6=Saturday)',
      },
      {
        label: 'getHours',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'getHours()',
        range,
        documentation: '🕐 Get hours (0-23)',
      },
      {
        label: 'getMinutes',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'getMinutes()',
        range,
        documentation: '🕐 Get minutes (0-59)',
      },
      {
        label: 'getSeconds',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'getSeconds()',
        range,
        documentation: '🕐 Get seconds (0-59)',
      },
      {
        label: 'toLocaleDateString',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'toLocaleDateString()',
        range,
        documentation: '📅 Format as locale date string',
      },
      {
        label: 'toLocaleTimeString',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'toLocaleTimeString()',
        range,
        documentation: '🕐 Format as locale time string',
      },
    ];
  }

  // $input methods
  if (context === '$input') {
    return [
      {
        label: 'all',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'all()',
        range,
        documentation: '📥 Get all input items as array',
      },
      {
        label: 'first',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'first()',
        range,
        documentation: '📥 Get first input item',
      },
      {
        label: 'last',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'last()',
        range,
        documentation: '📥 Get last input item',
      },
      {
        label: 'item',
        kind: monacoLib.languages.CompletionItemKind.Property,
        insertText: 'item',
        range,
        documentation: '📥 Current input item',
      },
    ];
  }

  // $workflow methods
  if (context === '$workflow') {
    return [
      {
        label: 'id',
        kind: monacoLib.languages.CompletionItemKind.Property,
        insertText: 'id',
        range,
        documentation: '⚙️ Workflow ID',
      },
      {
        label: 'name',
        kind: monacoLib.languages.CompletionItemKind.Property,
        insertText: 'name',
        range,
        documentation: '⚙️ Workflow name',
      },
      {
        label: 'active',
        kind: monacoLib.languages.CompletionItemKind.Property,
        insertText: 'active',
        range,
        documentation: '⚙️ Workflow active status',
      },
    ];
  }

  // Inferred string type (from literals or method returns)
  if (context === 'string') {
    return [
      {
        label: 'length',
        kind: monacoLib.languages.CompletionItemKind.Property,
        insertText: 'length',
        range,
        documentation: '📏 String length',
      },
      {
        label: 'toLowerCase',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'toLowerCase()',
        range,
        documentation: '🔤 Convert to lowercase',
      },
      {
        label: 'toUpperCase',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'toUpperCase()',
        range,
        documentation: '🔤 Convert to uppercase',
      },
      {
        label: 'trim',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'trim()',
        range,
        documentation: '✨ Remove whitespace from ends',
      },
      {
        label: 'slice',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'slice($' + '{1:start}, $' + '{2:end})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '✂️ Extract substring',
      },
      {
        label: 'split',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'split($' + '{1:separator})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '✂️ Split string into array',
      },
      {
        label: 'replace',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'replace($' + '{1:search}, $' + '{2:replacement})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '🔄 Replace first occurrence',
      },
      {
        label: 'replaceAll',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'replaceAll($' + '{1:search}, $' + '{2:replacement})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '🔄 Replace all occurrences',
      },
      {
        label: 'includes',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'includes($' + '{1:substring})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '🔍 Check if contains substring',
      },
      {
        label: 'startsWith',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'startsWith($' + '{1:prefix})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '🔍 Check if starts with prefix',
      },
      {
        label: 'endsWith',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'endsWith($' + '{1:suffix})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '🔍 Check if ends with suffix',
      },
      {
        label: 'indexOf',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'indexOf($' + '{1:substring})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '🔍 Find index of substring (-1 if not found)',
      },
      {
        label: 'substring',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'substring($' + '{1:start}, $' + '{2:end})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '✂️ Extract substring (alternative to slice)',
      },
      {
        label: 'charAt',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'charAt($' + '{1:index})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '🔤 Get character at index',
      },
      {
        label: 'repeat',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'repeat($' + '{1:count})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '🔁 Repeat string N times',
      },
      {
        label: 'padStart',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'padStart($' + '{1:length}, $' + '{2:padString})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '⬅️ Pad string at start',
      },
      {
        label: 'padEnd',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'padEnd($' + '{1:length}, $' + '{2:padString})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '➡️ Pad string at end',
      },
    ];
  }

  // Inferred array type
  if (context === 'array') {
    return [
      {
        label: 'length',
        kind: monacoLib.languages.CompletionItemKind.Property,
        insertText: 'length',
        range,
        documentation: '📏 Array length',
      },
      {
        label: 'map',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'map(item => $' + '{1:item})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '🔄 Transform array items',
      },
      {
        label: 'filter',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'filter(item => $' + '{1:condition})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '🔍 Filter array by condition',
      },
      {
        label: 'find',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'find(item => $' + '{1:condition})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '🔍 Find first matching item',
      },
      {
        label: 'findIndex',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'findIndex(item => $' + '{1:condition})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '🔍 Find index of first matching item',
      },
      {
        label: 'some',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'some(item => $' + '{1:condition})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '✅ Check if any item matches',
      },
      {
        label: 'every',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'every(item => $' + '{1:condition})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '✅ Check if all items match',
      },
      {
        label: 'reduce',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'reduce((acc, item) => $' + '{1:acc}, $' + '{2:initial})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '🔄 Reduce array to single value',
      },
      {
        label: 'join',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'join($' + '{1:separator})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '🔗 Join array into string',
      },
      {
        label: 'slice',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'slice($' + '{1:start}, $' + '{2:end})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '✂️ Extract portion of array',
      },
      {
        label: 'concat',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'concat($' + '{1:array})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '🔗 Concatenate arrays',
      },
      {
        label: 'includes',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'includes($' + '{1:item})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '🔍 Check if array contains item',
      },
      {
        label: 'indexOf',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'indexOf($' + '{1:item})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '🔍 Find index of item',
      },
      {
        label: 'reverse',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'reverse()',
        range,
        documentation: '🔄 Reverse array order',
      },
      {
        label: 'sort',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'sort()',
        range,
        documentation: '🔄 Sort array',
      },
      {
        label: 'flat',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'flat($' + '{1:depth})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '📦 Flatten nested arrays',
      },
      {
        label: 'flatMap',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'flatMap(item => $' + '{1:item})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '🔄 Map and flatten result',
      },
    ];
  }

  // Inferred number type
  if (context === 'number') {
    return [
      {
        label: 'toFixed',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'toFixed($' + '{1:decimals})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '🔢 Format with fixed decimals',
      },
      {
        label: 'toPrecision',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'toPrecision($' + '{1:precision})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '🔢 Format with precision',
      },
      {
        label: 'toExponential',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'toExponential($' + '{1:decimals})',
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation: '🔢 Format as exponential notation',
      },
      {
        label: 'toString',
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: 'toString()',
        range,
        documentation: '🔤 Convert to string',
      },
    ];
  }

  // Default: return empty array
  return [];
}

/**
 * Register Monaco completion provider once (global)
 */
export function registerCompletionProvider(monacoInstance?: typeof monaco) {
  if (providerRegistered) {
    console.log('[CompletionProvider] Already registered, skipping');
    return;
  }

  // Use provided instance or global
  const monacoLib = monacoInstance || monaco;

  console.log('[CompletionProvider] Registering completion provider for expression-template');

  // Check if language exists
  const langs = monacoLib.languages.getLanguages();
  const hasLang = langs.some(l => l.id === 'expression-template');
  console.log('[CompletionProvider] Language exists:', hasLang);
  console.log('[CompletionProvider] All languages:', langs.map(l => l.id).join(', '));

  monacoLib.languages.registerCompletionItemProvider('expression-template', {
    triggerCharacters: ['$', '.', '[', ' ', '{'],

    provideCompletionItems: (model, position, triggerContext) => {
      console.log('[CompletionProvider] ============ CALLED ============');
      console.log('[CompletionProvider] Trigger kind:', triggerContext.triggerKind); // 0=Invoke, 1=TriggerCharacter, 2=TriggerForIncompleteCompletions
      console.log('[CompletionProvider] Trigger char:', triggerContext.triggerCharacter);

      const offset = model.getOffsetAt(position);
      const fullText = model.getValue();

      console.log('[CompletionProvider] fullText:', JSON.stringify(fullText));
      console.log('[CompletionProvider] offset:', offset);

      // Check if cursor is inside {{ }}
      const beforeCursor = fullText.substring(0, offset);
      const afterCursor = fullText.substring(offset);

      const lastOpenBrace = beforeCursor.lastIndexOf('{{');
      const lastCloseBrace = beforeCursor.lastIndexOf('}}');
      const nextCloseBrace = afterCursor.indexOf('}}');

      const isInsideExpression =
        lastOpenBrace !== -1 &&
        (lastCloseBrace === -1 || lastOpenBrace > lastCloseBrace) &&
        nextCloseBrace !== -1;

      console.log('[CompletionProvider] isInsideExpression:', isInsideExpression);

      // If not inside {{ }}, return empty suggestions
      if (!isInsideExpression) {
        console.log('[CompletionProvider] Not inside expression, returning empty');
        return { suggestions: [] };
      }

      // Calculate ranges for different types of suggestions
      const word = model.getWordUntilPosition(position);
      const range = {
        startLineNumber: position.lineNumber,
        startColumn: word.startColumn,
        endLineNumber: position.lineNumber,
        endColumn: word.endColumn,
      };

      // Get line content and text before cursor
      const lineContent = model.getLineContent(position.lineNumber);
      const textBeforeCursor = lineContent.substring(0, position.column - 1);

      // Calculate fullRange that captures everything from $ or start of identifier
      // Match sequences like: $json, $json.field, $node["Name"].json, array[0], etc.
      const tokenMatch = textBeforeCursor.match(/([$\w]+(?:[.[\]"'\w]+)*)$/);

      const fullRange: monaco.IRange = tokenMatch ? {
        startLineNumber: position.lineNumber,
        startColumn: position.column - tokenMatch[0].length,
        endLineNumber: position.lineNumber,
        endColumn: position.column,
      } : range;

      console.log('[CompletionProvider] word:', word);
      console.log('[CompletionProvider] range:', range);
      console.log('[CompletionProvider] fullRange:', fullRange);

      // Extract expression content
      const expressionStart = lastOpenBrace + 2;
      const expressionEnd = expressionStart + afterCursor.indexOf('}}');
      const expressionContent = fullText.substring(expressionStart, expressionEnd);
      const cursorInExpression = offset - expressionStart;

      console.log('[CompletionProvider] expressionContent:', JSON.stringify(expressionContent));
      console.log('[CompletionProvider] cursorInExpression:', cursorInExpression);

      // Special case: inside $node["..."] or $node['...'] - suggest executed node names
      const nodeContextMatch = textBeforeCursor.match(/\$node\[(["'])([^"']*)$/);
      if (nodeContextMatch) {
        const quoteChar = nodeContextMatch[1]; // " or '
        console.log(`[CompletionProvider] Inside $node[${quoteChar}...${quoteChar} context`);

        // Get executed nodes from context (if available)
        const getContext = contextGetters.get(model.uri.toString());
        const context = getContext ? getContext() : { executedNodes: [], prevNodeOutput: undefined, workflow: undefined };

        // Check what's after cursor to avoid duplicating closing symbols
        const lineContent = model.getLineContent(position.lineNumber);
        const afterCursorText = lineContent.substring(position.column - 1);
        const alreadyClosed = afterCursorText.match(new RegExp(`^${quoteChar}\\]`));
        const closingSuffix = alreadyClosed ? '' : `${quoteChar}]`;

        const nodeSuggestions: monaco.languages.CompletionItem[] = context.executedNodes.map(nodeName => ({
          label: nodeName,
          kind: monacoLib.languages.CompletionItemKind.Value,
          insertText: `${nodeName}${closingSuffix}`,
          range,
          documentation: `🔗 Node: ${nodeName}`,
          sortText: `0_${nodeName}`,
        }));

        console.log('[CompletionProvider] Returning', nodeSuggestions.length, 'node name suggestions');
        return {
          suggestions: addDetailToSuggestions(nodeSuggestions),
        };
      }

      // Special case: inside string literal - don't show suggestions
      const insideStringMatch = textBeforeCursor.match(/["']([^"']*)$/);
      if (insideStringMatch) {
        console.log('[CompletionProvider] Inside string literal - no suggestions');
        return { suggestions: [] };
      }

      // Detect context - what's before the dot
      // Match patterns like: Math., $json., "string"., [array]., etc.
      const dotMatch = textBeforeCursor.match(/([$\w]+|"[^"]*"|'[^']*'|\[[^\]]*\]|\([^)]*\))\.(\w*)$/);
      let objectContext = dotMatch ? dotMatch[1] : null;

      console.log('[CompletionProvider] Text before cursor:', JSON.stringify(textBeforeCursor));
      console.log('[CompletionProvider] Object context:', objectContext);

      // Infer type from literals and known patterns
      if (objectContext) {
        // String literals
        if (objectContext.startsWith('"') || objectContext.startsWith("'")) {
          objectContext = 'string';
        }
        // Array literals
        else if (objectContext.startsWith('[')) {
          objectContext = 'array';
        }
        // Number literals
        else if (/^\d+$/.test(objectContext)) {
          objectContext = 'number';
        }
        // Known method return types
        else if (textBeforeCursor.endsWith('.split()') || textBeforeCursor.endsWith('.all()')) {
          objectContext = 'array';
        }
        else if (textBeforeCursor.endsWith('.getTime()') || textBeforeCursor.endsWith('.now()')) {
          objectContext = 'number';
        }
        else if (textBeforeCursor.endsWith('.toISOString()') || textBeforeCursor.endsWith('.name')) {
          objectContext = 'string';
        }

        const contextSuggestions = getMethodsForContext(objectContext, monacoLib, range);
        console.log('[CompletionProvider] Returning', contextSuggestions.length, 'context methods for', objectContext);
        return {
          suggestions: addDetailToSuggestions(contextSuggestions),
        };
      }

      // Build global suggestions (shown when no dot context)
      const customSuggestions: monaco.languages.CompletionItem[] = [
        {
          label: '$json',
          kind: monacoLib.languages.CompletionItemKind.Variable,
          insertText: '$json',
          range,
          documentation: '📦 Current item data',
          sortText: '0_json',
        },
        {
          label: '$node',
          kind: monacoLib.languages.CompletionItemKind.Variable,
          insertText: '$node',
          range,
          documentation: '🔗 Access other node outputs',
          sortText: '0_node',
        },
        {
          label: '$input',
          kind: monacoLib.languages.CompletionItemKind.Variable,
          insertText: '$input',
          range,
          documentation: '📥 Input data from previous node',
          sortText: '0_input',
        },
        {
          label: '$workflow',
          kind: monacoLib.languages.CompletionItemKind.Variable,
          insertText: '$workflow',
          range,
          documentation: '⚙️ Workflow metadata',
          sortText: '0_workflow',
        },
        {
          label: '$now',
          kind: monacoLib.languages.CompletionItemKind.Variable,
          insertText: '$now',
          range,
          documentation: '🕐 Current date/time',
          sortText: '0_now',
        },
        {
          label: '$today',
          kind: monacoLib.languages.CompletionItemKind.Variable,
          insertText: '$today',
          range,
          documentation: '📅 Today at midnight',
          sortText: '0_today',
        },
        // Global objects
        {
          label: 'Math',
          kind: monacoLib.languages.CompletionItemKind.Class,
          insertText: 'Math',
          range,
          documentation: '🔢 Math functions - use Math.round(), Math.floor(), etc.',
          sortText: '1_Math',
        },
        {
          label: 'JSON',
          kind: monacoLib.languages.CompletionItemKind.Class,
          insertText: 'JSON',
          range,
          documentation: '📋 JSON utils - JSON.stringify(), JSON.parse()',
          sortText: '1_JSON',
        },
        {
          label: 'Object',
          kind: monacoLib.languages.CompletionItemKind.Class,
          insertText: 'Object',
          range,
          documentation: '🎯 Object utils - Object.keys(), Object.values(), Object.entries()',
          sortText: '1_Object',
        },
        {
          label: 'Array',
          kind: monacoLib.languages.CompletionItemKind.Class,
          insertText: 'Array',
          range,
          documentation: '📚 Array utils - Array.isArray(), Array.from()',
          sortText: '1_Array',
        },
        {
          label: 'Number',
          kind: monacoLib.languages.CompletionItemKind.Class,
          insertText: 'Number',
          range,
          documentation: '🔢 Number utils - Number.parseInt(), Number.parseFloat()',
          sortText: '1_Number',
        },
        {
          label: 'String',
          kind: monacoLib.languages.CompletionItemKind.Class,
          insertText: 'String',
          range,
          documentation: '🔤 String utils - String.fromCharCode()',
          sortText: '1_String',
        },
        {
          label: 'Date',
          kind: monacoLib.languages.CompletionItemKind.Class,
          insertText: 'Date',
          range,
          documentation: '📅 Date constructor - new Date(), Date.now()',
          sortText: '1_Date',
        },
        // Expression snippets
        {
          label: '$json.field',
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: '\\$json.${1:fieldName}',
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: '📦 Access field from current item',
          sortText: '2_json_field',
        },
        {
          label: '$node["NodeName"].json',
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: '\\$node["${1:NodeName}"].json',
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: '🔗 Get output from specific node',
          sortText: '2_node_output',
        },
        {
          label: 'condition ? true : false',
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: '${1:condition} ? ${2:trueValue} : ${3:falseValue}',
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: '❓ Ternary operator - conditional expression',
          sortText: '3_ternary',
        },
        {
          label: 'string.slice',
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: '${1:string}.slice(${2:start}, ${3:end})',
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: '✂️ Extract substring - "hello".slice(0, 2) = "he"',
          sortText: '3_slice',
        },
        {
          label: 'string.toLowerCase()',
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: '${1:string}.toLowerCase()',
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: '🔤 Convert to lowercase',
          sortText: '3_toLowerCase',
        },
        {
          label: 'string.toUpperCase()',
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: '${1:string}.toUpperCase()',
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: '🔤 Convert to uppercase',
          sortText: '3_toUpperCase',
        },
        {
          label: 'string.split',
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: '${1:string}.split("${2:,}")',
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: '✂️ Split string - "a,b,c".split(",") = ["a","b","c"]',
          sortText: '3_split',
        },
        {
          label: 'string.trim()',
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: '${1:string}.trim()',
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: '✨ Remove whitespace from ends',
          sortText: '3_trim',
        },
        {
          label: 'string.replace',
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: '${1:string}.replace("${2:search}", "${3:replacement}")',
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: '🔄 Replace first occurrence',
          sortText: '3_replace',
        },
        {
          label: 'string.includes',
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: '${1:string}.includes("${2:substring}")',
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: '🔍 Check if string contains substring',
          sortText: '3_includes',
        },
        {
          label: 'array.length',
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: '${1:array}.length',
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: '📏 Get array length',
          sortText: '3_length',
        },
        {
          label: 'array.map',
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: '${1:array}.map(item => ${2:item})',
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: '🔄 Transform array items',
          sortText: '3_map',
        },
        {
          label: 'array.filter',
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: '${1:array}.filter(item => ${2:condition})',
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: '🔍 Filter array by condition',
          sortText: '3_filter',
        },
        {
          label: 'array.find',
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: '${1:array}.find(item => ${2:condition})',
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: '🔍 Find first matching item',
          sortText: '3_find',
        },
        {
          label: 'array.join',
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: '${1:array}.join("${2:,}")',
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: '🔗 Join array to string - ["a","b"].join(",") = "a,b"',
          sortText: '3_join',
        },
        {
          label: 'array[index]',
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: '${1:array}[${2:0}]',
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: '📌 Access array item by index',
          sortText: '3_index',
        },
        {
          label: 'Date.now()',
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: 'Date.now()',
          range,
          documentation: '⏰ Current timestamp in milliseconds',
          sortText: '3_date_now',
        },
        {
          label: 'new Date().toISOString()',
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: 'new Date().toISOString()',
          range,
          documentation: '📅 Current date as ISO string',
          sortText: '3_date_iso',
        },
        {
          label: 'new Date().getTime()',
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: 'new Date(${1:dateString}).getTime()',
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: '⏰ Convert date to timestamp',
          sortText: '3_date_time',
        },
        {
          label: 'typeof value',
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: 'typeof ${1:value}',
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: '🔍 Check value type',
          sortText: '3_typeof',
        },
        {
          label: 'value || default',
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: '${1:value} || ${2:default}',
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: '⚡ Fallback - use default if falsy',
          sortText: '3_or',
        },
        {
          label: 'value ?? default',
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: '${1:value} ?? ${2:default}',
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: '⚡ Nullish coalescing - default only if null/undefined',
          sortText: '3_nullish',
        },
        {
          label: 'condition && value',
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: '${1:condition} && ${2:value}',
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: '⚡ Logical AND - return value if condition truthy',
          sortText: '3_and',
        },
      ];

      // Return global suggestions
      console.log('[CompletionProvider] Returning', customSuggestions.length, 'global suggestions');
      return {
        suggestions: addDetailToSuggestions(customSuggestions)
      };
    },
  });

  providerRegistered = true;
  console.log('[CompletionProvider] Registration complete');
}
