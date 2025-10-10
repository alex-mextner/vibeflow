/**
 * Monaco Autocomplete Provider for expression templates
 */

import * as monaco from "monaco-editor";

export interface CompletionContext {
  executedNodes: string[];
  prevNodeOutput?: Record<string, unknown>;
  workflow?: Record<string, unknown>;
  allNodeOutputs?: Record<string, Record<string, unknown>>; // All outputs from executed nodes
}

let providerRegistered = false;

// Store context getters per model URI
const contextGetters = new Map<string, () => CompletionContext>();

/**
 * Register context getter for a specific model
 */
export function setModelContext(modelUri: string, getContext: () => CompletionContext) {
  console.log("[setModelContext] Registering context for URI:", modelUri);
  contextGetters.set(modelUri, getContext);
  console.log("[setModelContext] Total registered contexts:", contextGetters.size);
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
function addDetailToSuggestions(suggestions: monaco.languages.CompletionItem[]): monaco.languages.CompletionItem[] {
  return suggestions.map((s) => ({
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
  range: monaco.IRange,
): monaco.languages.CompletionItem[] {
  // Math methods
  if (context === "Math") {
    return [
      {
        label: "round",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "round($" + "{1:number})",
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation:
          "🔢 Round to nearest integer\n\nRounds a number to the nearest integer. If the fractional part is less than 0.5, it rounds down; if greater than or equal to 0.5, it rounds up.\n\nExamples:\nMath.round(4.7) = 5\nMath.round(4.4) = 4\nMath.round(4.5) = 5\nMath.round(-4.5) = -4",
      },
      {
        label: "floor",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "floor($" + "{1:number})",
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation:
          "🔢 Round down\n\nRounds a number down to the nearest smaller integer. Always rounds toward negative infinity, regardless of the fractional part.\n\nExamples:\nMath.floor(4.7) = 4\nMath.floor(4.1) = 4\nMath.floor(-4.7) = -5",
      },
      {
        label: "ceil",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "ceil($" + "{1:number})",
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation:
          "🔢 Round up\n\nRounds a number up to the nearest larger integer. Always rounds toward positive infinity, regardless of the fractional part.\n\nExamples:\nMath.ceil(4.1) = 5\nMath.ceil(4.9) = 5\nMath.ceil(-4.7) = -4",
      },
      {
        label: "random",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "random()",
        range,
        documentation:
          "🎲 Random number\n\nReturns a pseudo-random floating-point number in the range from 0 (inclusive) to 1 (exclusive).\n\nExamples:\nMath.random() = 0.847592...\nMath.floor(Math.random() * 10) // number 0-9\nMath.floor(Math.random() * 100) + 1 // number 1-100",
      },
      {
        label: "max",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "max($" + "{1:...numbers})",
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation:
          "🔢 Maximum value\n\nReturns the largest of the given numbers. You can pass any number of arguments.\n\nExamples:\nMath.max(1, 2, 3) = 3\nMath.max(-1, -5, -3) = -1\nMath.max(...[1, 5, 3]) = 5",
      },
      {
        label: "min",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "min($" + "{1:...numbers})",
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation:
          "🔢 Minimum value\n\nReturns the smallest of the given numbers. You can pass any number of arguments.\n\nExamples:\nMath.min(1, 2, 3) = 1\nMath.min(-1, -5, -3) = -5\nMath.min(...[1, 5, 3]) = 1",
      },
      {
        label: "abs",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "abs($" + "{1:number})",
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation:
          "🔢 Absolute value\n\nReturns the absolute value of a number — the distance from zero. Negative numbers become positive, positive numbers remain unchanged.\n\nExamples:\nMath.abs(-5) = 5\nMath.abs(5) = 5\nMath.abs(0) = 0",
      },
      {
        label: "pow",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "pow($" + "{1:base}, $" + "{2:exponent})",
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation:
          "🔢 Power (exponentiation)\n\nRaises the first number (base) to the power of the second number (exponent).\n\nExamples:\nMath.pow(2, 3) = 8 // 2³\nMath.pow(5, 2) = 25 // 5²\nMath.pow(2, -1) = 0.5 // 2⁻¹",
      },
      {
        label: "sqrt",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "sqrt($" + "{1:number})",
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation:
          "🔢 Square root\n\nReturns the square root of a number. That is, a number which when multiplied by itself gives the original number.\n\nExamples:\nMath.sqrt(16) = 4\nMath.sqrt(9) = 3\nMath.sqrt(2) = 1.414...",
      },
    ];
  }

  // JSON methods
  if (context === "JSON") {
    return [
      {
        label: "stringify",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "stringify($" + "{1:value})",
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation:
          "📋 Convert to JSON string\n\nConverts a JavaScript value (object, array, etc.) to a JSON string representation.\n\nExamples:\nJSON.stringify({a: 1}) = '{\"a\":1}'\nJSON.stringify([1,2,3]) = '[1,2,3]'\nJSON.stringify(\"hello\") = '\"hello\"'",
      },
      {
        label: "parse",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "parse($" + "{1:string})",
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation:
          "📋 Parse JSON string\n\nParses a JSON string and returns the corresponding JavaScript value or object.\n\nExamples:\nJSON.parse('{\"a\":1}') = {a: 1}\nJSON.parse('[1,2,3]') = [1, 2, 3]\nJSON.parse('\"hello\"') = \"hello\"",
      },
    ];
  }

  // Object methods
  if (context === "Object") {
    return [
      {
        label: "keys",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "keys($" + "{1:object})",
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation:
          '🔑 Get array of property names\n\nReturns an array of an object\'s own property names (keys).\n\nExamples:\nObject.keys({a: 1, b: 2}) = ["a", "b"]\nObject.keys({name: "Alice", age: 25}) = ["name", "age"]\nObject.keys({}) = []',
      },
      {
        label: "values",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "values($" + "{1:object})",
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation:
          '💎 Get array of values\n\nReturns an array of an object\'s own property values.\n\nExamples:\nObject.values({a: 1, b: 2}) = [1, 2]\nObject.values({name: "Alice", age: 25}) = ["Alice", 25]\nObject.values({}) = []',
      },
      {
        label: "entries",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "entries($" + "{1:object})",
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation:
          '📋 Get array of [key, value] pairs\n\nReturns an array of [key, value] pairs for each property in the object.\n\nExamples:\nObject.entries({a: 1, b: 2}) = [["a", 1], ["b", 2]]\nObject.entries({name: "Bob"}) = [["name", "Bob"]]\nObject.entries({}) = []',
      },
      {
        label: "assign",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "assign($" + "{1:target}, $" + "{2:source})",
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation:
          '🔗 Merge objects\n\nCopies properties from source objects to target object. Later sources override earlier ones.\n\nExamples:\nObject.assign({a: 1}, {b: 2}) = {a: 1, b: 2}\nObject.assign({a: 1}, {a: 2, b: 3}) = {a: 2, b: 3}\nObject.assign({}, $json, {status: "new"}) // add field',
      },
    ];
  }

  // Array static methods
  if (context === "Array") {
    return [
      {
        label: "isArray",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "isArray($" + "{1:value})",
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation:
          '📚 Check if value is array\n\nReturns true if the value is an array, false otherwise.\n\nExamples:\nArray.isArray([1, 2, 3]) = true\nArray.isArray("hello") = false\nArray.isArray({}) = false\nArray.isArray($json.items) // check field type',
      },
      {
        label: "from",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "from($" + "{1:iterable})",
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation:
          '📚 Create array from iterable\n\nCreates a new array from an array-like or iterable object (like a string).\n\nExamples:\nArray.from("hello") = ["h", "e", "l", "l", "o"]\nArray.from([1, 2, 3]) = [1, 2, 3]\nArray.from({length: 3}, (v, i) => i) = [0, 1, 2]',
      },
    ];
  }

  // Number methods
  if (context === "Number") {
    return [
      {
        label: "parseInt",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "parseInt($" + "{1:string})",
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation:
          '🔢 Convert text to whole number\n\nConverts a text string to an integer (whole number). Useful when you have numbers stored as text.\n\nExamples:\nNumber.parseInt("42") = 42\nNumber.parseInt("3.99") = 3 (drops decimal)\nNumber.parseInt("100px") = 100 (ignores text after number)',
      },
      {
        label: "parseFloat",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "parseFloat($" + "{1:string})",
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation:
          '🔢 Convert text to decimal number\n\nConverts a text string to a decimal number. Use when you need to preserve decimal places.\n\nExamples:\nNumber.parseFloat("3.14") = 3.14\nNumber.parseFloat("42") = 42\nNumber.parseFloat("1.5kg") = 1.5 (ignores text after number)',
      },
      {
        label: "isNaN",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "isNaN($" + "{1:value})",
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation:
          '🔢 Check if value is invalid number\n\nReturns true if the value is "Not a Number" (NaN), which happens when math operations fail.\n\nExamples:\nNumber.isNaN(NaN) = true\nNumber.isNaN(42) = false\nNumber.isNaN("hello") = false (not a number, but not NaN either)',
      },
      {
        label: "isFinite",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "isFinite($" + "{1:value})",
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation:
          "🔢 Check if value is valid number\n\nReturns true if the value is a normal, usable number (not infinity or NaN).\n\nExamples:\nNumber.isFinite(42) = true\nNumber.isFinite(3.14) = true\nNumber.isFinite(Infinity) = false\nNumber.isFinite(NaN) = false",
      },
    ];
  }

  // String methods
  if (context === "String") {
    return [
      {
        label: "fromCharCode",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "fromCharCode($" + "{1:code})",
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation:
          '🔤 Create string from character code\n\nConverts Unicode character codes to a string.\n\nExamples:\nString.fromCharCode(65) = "A"\nString.fromCharCode(72, 105) = "Hi"\nString.fromCharCode(0x1F600) = "😀"',
      },
    ];
  }

  // Date static methods
  if (context === "Date") {
    return [
      {
        label: "now",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "now()",
        range,
        documentation:
          "⏰ Current timestamp\n\nReturns the current time as number of milliseconds since January 1, 1970 (Unix epoch).\n\nExamples:\nDate.now() = 1704672000000\n$json.createdAt > Date.now() - 86400000 // check if less than 24h old",
      },
      {
        label: "parse",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "parse($" + "{1:dateString})",
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation:
          '📅 Parse date string to timestamp\n\nParses a date string and returns the number of milliseconds since January 1, 1970.\n\nExamples:\nDate.parse("2024-01-01") = 1704067200000\nDate.parse("Jan 1, 2024") = 1704067200000\nDate.parse($json.dateString)',
      },
      {
        label: "UTC",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "UTC($" + "{1:year}, $" + "{2:month})",
        insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
        range,
        documentation:
          "🌍 Create UTC timestamp\n\nReturns timestamp from date components in UTC timezone. Month is 0-indexed (0=January).\n\nExamples:\nDate.UTC(2024, 0, 1) = 1704067200000 // Jan 1, 2024\nDate.UTC(2024, 11, 31, 23, 59, 59) = 1735689599000 // Dec 31, 2024",
      },
    ];
  }

  // Date methods (for $now, $today)
  if (context === "$now" || context === "$today") {
    return [
      {
        label: "getTime",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "getTime()",
        range,
        documentation:
          "⏰ Get timestamp\n\nReturns the number of milliseconds since January 1, 1970.\n\nExamples:\n$now.getTime() = 1704672000000\n$today.getTime() = 1704585600000 (midnight)",
      },
      {
        label: "toISOString",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "toISOString()",
        range,
        documentation:
          '📅 ISO 8601 format\n\nConverts date to ISO 8601 string format (YYYY-MM-DDTHH:mm:ss.sssZ).\n\nExamples:\n$now.toISOString() = "2024-01-08T12:34:56.789Z"\n$today.toISOString() = "2024-01-08T00:00:00.000Z"',
      },
      {
        label: "getFullYear",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "getFullYear()",
        range,
        documentation:
          "📅 Get year\n\nReturns the 4-digit year.\n\nExamples:\n$now.getFullYear() = 2025\n$today.getFullYear() = 2025",
      },
      {
        label: "getMonth",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "getMonth()",
        range,
        documentation:
          "📅 Get month (0-11)\n\nReturns the month as a number from 0 (January) to 11 (December).\n\nExamples:\n$now.getMonth() = 0 (January)\n$now.getMonth() = 11 (December)\n$now.getMonth() + 1 = 1 (for display)",
      },
      {
        label: "getDate",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "getDate()",
        range,
        documentation:
          "📅 Get day of month\n\nReturns the day of the month (1-31).\n\nExamples:\n$now.getDate() = 15\n$today.getDate() = 8",
      },
      {
        label: "getDay",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "getDay()",
        range,
        documentation:
          "📅 Get day of week\n\nReturns the day of week as a number: 0 (Sunday) through 6 (Saturday).\n\nExamples:\n$now.getDay() = 1 (Monday)\n$now.getDay() = 0 (Sunday)\n$now.getDay() === 0 || $now.getDay() === 6 // weekend",
      },
      {
        label: "getHours",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "getHours()",
        range,
        documentation:
          "🕐 Get hours\n\nReturns the hour (0-23) in 24-hour format.\n\nExamples:\n$now.getHours() = 14 (2 PM)\n$now.getHours() = 0 (midnight)\n$now.getHours() >= 9 && $now.getHours() < 17 // business hours",
      },
      {
        label: "getMinutes",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "getMinutes()",
        range,
        documentation:
          "🕐 Get minutes\n\nReturns the minutes (0-59).\n\nExamples:\n$now.getMinutes() = 34\n$now.getMinutes() = 0",
      },
      {
        label: "getSeconds",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "getSeconds()",
        range,
        documentation:
          "🕐 Get seconds\n\nReturns the seconds (0-59).\n\nExamples:\n$now.getSeconds() = 45\n$now.getSeconds() = 0",
      },
      {
        label: "toLocaleDateString",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "toLocaleDateString()",
        range,
        documentation:
          '📅 Locale date format\n\nReturns date formatted according to system locale.\n\nExamples:\n$now.toLocaleDateString() = "1/8/2025" (US)\n$now.toLocaleDateString() = "08.01.2025" (DE)\n$today.toLocaleDateString()',
      },
      {
        label: "toLocaleTimeString",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "toLocaleTimeString()",
        range,
        documentation:
          '🕐 Locale time format\n\nReturns time formatted according to system locale.\n\nExamples:\n$now.toLocaleTimeString() = "2:34:56 PM" (US)\n$now.toLocaleTimeString() = "14:34:56" (DE)\n$now.toLocaleTimeString()',
      },
    ];
  }

  // $input methods
  if (context === "$input") {
    return [
      {
        label: "all",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "all()",
        range,
        documentation:
          "📥 Get all input items\n\nReturns array of all input items from previous node.\n\nExamples:\n$input.all() = [{json: {...}}, {json: {...}}]\n$input.all().length = 5\n$input.all().map(item => item.json.name)",
      },
      {
        label: "first",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "first()",
        range,
        documentation:
          '📥 Get first input item\n\nReturns the first item from the input array.\n\nExamples:\n$input.first() = {json: {id: 1, name: "Alice"}}\n$input.first().json.name = "Alice"',
      },
      {
        label: "last",
        kind: monacoLib.languages.CompletionItemKind.Method,
        insertText: "last()",
        range,
        documentation:
          '📥 Get last input item\n\nReturns the last item from the input array.\n\nExamples:\n$input.last() = {json: {id: 5, name: "Eve"}}\n$input.last().json.name = "Eve"',
      },
      {
        label: "item",
        kind: monacoLib.languages.CompletionItemKind.Property,
        insertText: "item",
        range,
        documentation:
          "📥 Current input item\n\nThe current item being processed (in item-based execution mode).\n\nExamples:\n$input.item = {json: {id: 3}}\n$input.item.json.id = 3",
      },
    ];
  }

  // $execution properties
  if (context === "$execution") {
    return [
      {
        label: "id",
        kind: monacoLib.languages.CompletionItemKind.Property,
        insertText: "id",
        range,
        documentation:
          "⚡ Execution ID\n\nUnique identifier of the current workflow execution.\n\nExamples:\n$execution.id = \"exec_abc123\"\n$execution.id // use for tracking",
      },
      {
        label: "resumeUrl",
        kind: monacoLib.languages.CompletionItemKind.Property,
        insertText: "resumeUrl",
        range,
        documentation:
          "🔗 Resume URL\n\nURL to resume a paused workflow execution (used with Wait nodes).\n\nExamples:\n$execution.resumeUrl = \"https://...\"\n$execution.resumeUrl // send to external service",
      },
      {
        label: "mode",
        kind: monacoLib.languages.CompletionItemKind.Property,
        insertText: "mode",
        range,
        documentation:
          "⚙️ Execution mode\n\nMode of execution: manual, webhook, trigger, etc.\n\nExamples:\n$execution.mode = \"webhook\"\n$execution.mode === \"manual\"",
      },
    ];
  }

  // Default: return empty array
  return [];
}

/**
 * Get object properties from runtime data (for $json, $input.item, etc.)
 */
function getObjectProperties(
  obj: any,
  monacoLib: typeof monaco,
  range: monaco.IRange,
): monaco.languages.CompletionItem[] {
  console.log("[getObjectProperties] Called with obj:", obj, "type:", typeof obj);

  if (!obj || typeof obj !== "object") {
    console.log("[getObjectProperties] Not an object, returning empty");
    return [];
  }

  const properties: monaco.languages.CompletionItem[] = [];
  const keys = Object.keys(obj);
  console.log("[getObjectProperties] Found", keys.length, "keys:", keys);

  for (const key of keys) {
    const value = obj[key];
    const valueType = Array.isArray(value) ? "array" : typeof value;

    let icon = "📦";
    if (valueType === "string") icon = "🔤";
    else if (valueType === "number") icon = "🔢";
    else if (valueType === "boolean") icon = "✅";
    else if (valueType === "array") icon = "📚";
    else if (valueType === "object") icon = "🎯";

    properties.push({
      label: key,
      kind: monacoLib.languages.CompletionItemKind.Property,
      insertText: key,
      range,
      documentation: `${icon} ${key}: ${valueType}`,
      sortText: `0_${key}`,
    });
  }

  console.log("[getObjectProperties] Returning", properties.length, "properties");
  return properties;
}

/**
 * Recursively navigate object path and get properties
 */
function getNestedProperties(
  obj: any,
  path: string[],
  monacoLib: typeof monaco,
  range: monaco.IRange,
): monaco.languages.CompletionItem[] {
  console.log("[getNestedProperties] Called with path:", path);
  let current = obj;

  for (const key of path) {
    console.log("[getNestedProperties] Navigating to key:", key, "current:", current);
    if (!current || typeof current !== "object") {
      console.log("[getNestedProperties] Cannot navigate further, returning empty");
      return [];
    }
    current = current[key];
  }

  console.log("[getNestedProperties] Final object:", current);
  return getObjectProperties(current, monacoLib, range);
}

/**
 * Get methods for a specific object context (e.g., Math, JSON, etc.)
 * Now also handles dynamic object properties from runtime data
 */
function getMethodsForContextWithData(
  context: string,
  textBeforeCursor: string,
  getContext: (() => CompletionContext) | undefined,
  monacoLib: typeof monaco,
  range: monaco.IRange,
): monaco.languages.CompletionItem[] {
  // First try static methods
  const staticMethods = getMethodsForContext(context, monacoLib, range);
  if (staticMethods.length > 0) {
    return staticMethods;
  }

  // Try to get dynamic properties from runtime data
  if (!getContext) {
    return [];
  }

  const ctx = getContext();

  // Parse the expression path to get nested properties
  // e.g., "$json.address.city" -> ["$json", "address", "city"]
  const pathMatch = textBeforeCursor.match(/([$\w]+(?:\.\w+)*)\.(\w*)$/);
  if (!pathMatch) {
    console.log("[getMethodsForContextWithData] No path match for:", textBeforeCursor);
    return [];
  }

  const fullPath = pathMatch[1];
  const pathParts = fullPath.split(".");
  const rootVar = pathParts[0];
  console.log("[getMethodsForContextWithData] Path analysis:", { fullPath, pathParts, rootVar });

  // Get the data source
  let sourceData: any = null;
  let nestedPath: string[] = [];

  if (rootVar === "$json") {
    sourceData = ctx.prevNodeOutput;
    nestedPath = pathParts.slice(1);
  } else if (rootVar === "$input") {
    sourceData = ctx.prevNodeOutput; // Same as $json for now
    nestedPath = pathParts.slice(1);
  } else if (rootVar === "$node" && pathParts.length >= 2) {
    // Handle $node['NodeName'].json.field or $node["NodeName"].json.field
    // pathParts would be like: ["$node['NodeName']", "json", "field"]
    // We need to extract the node name and get its output
    const nodeAccessMatch = rootVar.match(/\$node\[["']([^"']+)["']\]/);
    if (nodeAccessMatch) {
      const nodeName = nodeAccessMatch[1];
      console.log("[getMethodsForContextWithData] Looking for node output:", nodeName);

      const nodeOutput = ctx.allNodeOutputs?.[nodeName];
      if (nodeOutput) {
        console.log("[getMethodsForContextWithData] Found node output:", nodeOutput);

        // Extract json from the output structure: [{ json: {...} }]
        if (Array.isArray(nodeOutput) && nodeOutput.length > 0 && nodeOutput[0]?.json) {
          sourceData = nodeOutput[0].json;
          console.log("[getMethodsForContextWithData] Extracted json:", sourceData);
        } else {
          sourceData = nodeOutput;
        }

        // If next part is 'json', skip it and use what's after
        if (pathParts[1] === "json") {
          nestedPath = pathParts.slice(2);
        } else {
          nestedPath = pathParts.slice(1);
        }
      }
    }
  }

  if (!sourceData) {
    console.log("[getMethodsForContextWithData] No source data for root var:", rootVar);
    return [];
  }

  console.log("[getMethodsForContextWithData] Source data:", sourceData);

  // Navigate to nested property
  const properties = getNestedProperties(sourceData, nestedPath, monacoLib, range);
  console.log("[getMethodsForContextWithData] Returning", properties.length, "dynamic properties");
  return properties;
}

/**
 * Get documentation for a specific label (variable or object)
 */
export function getDocumentationForLabel(label: string): { label: string; documentation: string } | null {
  // Global variables documentation
  const globalDocs: Record<string, string> = {
    $json:
      "📦 Current item data\n\nAccess data from the current workflow item. Contains the output from the previous node.\n\nExamples:\n$json.name\n$json.email\n$json.items[0]",
    $node:
      '🔗 Access other node outputs\n\nAccess output data from any previously executed node in the workflow.\n\nExamples:\n$node["HTTP Request"].json\n$node["Get User"].json.name',
    $input:
      "📥 Input data from previous node\n\nAccess input data passed from the previous node. Similar to $json but represents the raw input.\n\nExamples:\n$input.all()\n$input.first()\n$input.item",
    $workflow:
      "⚙️ Workflow metadata\n\nAccess workflow metadata and settings.\n\nExamples:\n$workflow.id\n$workflow.name\n$workflow.active",
    $now: "🕐 Current date/time\n\nGet current date and time as a Date object. Can be used with date methods.\n\nExamples:\n$now.getTime()\n$now.toISOString()\n$now.getFullYear()",
    $today:
      "📅 Today's date\n\nGet today's date at midnight (00:00:00) as a Date object.\n\nExamples:\n$today.getTime()\n$today.toDateString()",
    $max: "🔢 Maximum value\n\nReturns the largest of the given numbers. You can pass any number of arguments.\n\nExamples:\n$max(1, 2, 3) = 3\n$max($json.score1, $json.score2) = higher score\n$max(...$json.numbers)",
    $min: "🔢 Minimum value\n\nReturns the smallest of the given numbers. You can pass any number of arguments.\n\nExamples:\n$min(1, 2, 3) = 1\n$min($json.price1, $json.price2) = lower price\n$min(...$json.numbers)",
    $if: '❓ Conditional function\n\nReturns one value if condition is true, another if false. Similar to ternary operator but as a function.\n\nExamples:\n$if($json.age >= 18, "Adult", "Minor")\n$if($json.count > 0, $json.items, [])\n$if($json.premium, "Pro", "Free")',
    $ifEmpty:
      '⚡ Default value for empty\n\nReturns the default value if the first value is empty (null, undefined, or empty string). Otherwise returns the original value.\n\nExamples:\n$ifEmpty($json.name, "Unknown")\n$ifEmpty($json.description, "No description")\n$ifEmpty($json.email, "no-email@example.com")',
    $item:
      "📌 Current item index\n\nReturns the zero-based index of the current item being processed in batch execution mode.\n\nExamples:\n$item = 0 (first item)\n$item = 1 (second item)\n$item + 1 // for 1-based counting",
    $runIndex:
      "🔄 Current run index\n\nReturns the zero-based index of the current workflow execution run. Useful for tracking how many times a workflow has run.\n\nExamples:\n$runIndex = 0 (first run)\n$runIndex = 5 (sixth run)\n$runIndex + 1 // for display",
    $execution:
      "⚡ Execution metadata\n\nInformation about the current workflow execution.\n\nAvailable properties:\n• id - unique execution identifier\n• resumeUrl - URL to resume paused execution\n• mode - execution mode (manual, webhook, trigger)\n\nExamples:\n$execution.id\n$execution.resumeUrl\n$execution.mode",
    Math: "🔢 Math object\n\nProvides mathematical constants and functions. Contains methods for numerical operations like rounding, trigonometry, logarithms, etc.\n\nExamples:\nMath.round(4.7)\nMath.max(1, 2, 3)\nMath.random()",
    JSON: "📋 JSON object\n\nProvides methods for parsing and stringifying JSON data.\n\nExamples:\nJSON.stringify({a: 1})\nJSON.parse('{\"a\":1}')",
    Object:
      '🔑 Object utilities\n\nProvides utility methods for working with objects.\n\nExamples:\nObject.keys({a: 1, b: 2}) = ["a", "b"]\nObject.values({a: 1, b: 2}) = [1, 2]\nObject.entries({a: 1}) = [["a", 1]]',
    Array:
      '📚 Array utilities\n\nProvides methods for creating and checking arrays.\n\nExamples:\nArray.isArray([1,2,3]) = true\nArray.from("abc") = ["a", "b", "c"]',
    String:
      '📝 String utilities\n\nProvides methods for working with strings.\n\nExamples:\nString.fromCharCode(65) = "A"\nString.fromCharCode(72, 105) = "Hi"',
    Number:
      '🔢 Number tools\n\nCollection of utilities for converting and validating numbers. Type "Number." to see available methods.\n\nCommon uses:\nNumber.parseInt("42") - convert text to whole number\nNumber.parseFloat("3.14") - convert text to decimal\nNumber.isNaN(value) - check if value is invalid number',
    Date: '📅 Date utilities\n\nCreates and manipulates date/time values.\n\nExamples:\nnew Date() = Date object\nDate.now() = 1704672000000\nDate.parse("2024-01-01") = 1704067200000',
    // Operators
    "+": '➕ Addition or concatenation\n\nFor numbers: adds values together\nFor strings: joins them together\n\nExamples:\n5 + 3 = 8\n"Hello" + " World" = "Hello World"\n$json.count + 1',
    "-": "➖ Subtraction\n\nSubtracts one number from another.\n\nExamples:\n10 - 3 = 7\n$json.total - $json.discount\n$json.count - 1",
    "*": "✖️ Multiplication\n\nMultiplies two numbers together.\n\nExamples:\n5 * 3 = 15\n$json.price * $json.quantity\n$json.hours * 60",
    "/": "➗ Division\n\nDivides one number by another.\n\nExamples:\n10 / 2 = 5\n$json.total / $json.count\n$json.percentage / 100",
    "&&": '🔗 Logical AND\n\nReturns true only if BOTH conditions are true.\n\nExamples:\n$json.age > 18 && $json.verified\n$json.status === "active" && $json.count > 0\n$json.premium && $json.expires > Date.now()',
    "||": '🔗 Logical OR\n\nReturns true if AT LEAST ONE condition is true.\n\nExamples:\n$json.role === "admin" || $json.role === "moderator"\n$json.count > 100 || $json.premium\n!$json.email || $json.email.length > 0',
    "===":
      '✅ Strict equality\n\nChecks if two values are exactly equal (same type and value).\n\nExamples:\n$json.status === "active"\n$json.count === 0\n$json.role === "admin"',
    "!==":
      '❌ Strict inequality\n\nChecks if two values are NOT equal (different type or value).\n\nExamples:\n$json.status !== "deleted"\n$json.count !== 0\n$json.error !== undefined',
    ">": "▶️ Greater than\n\nChecks if left value is greater than right value.\n\nExamples:\n$json.age > 18\n$json.count > 100\n$json.score > $json.threshold",
    "<": "◀️ Less than\n\nChecks if left value is less than right value.\n\nExamples:\n$json.age < 65\n$json.price < 100\n$json.remaining < 10",
    ">=": "▶️ Greater than or equal\n\nChecks if left value is greater than or equal to right value.\n\nExamples:\n$json.age >= 18\n$json.count >= 1\n$json.score >= 80",
    "<=": "◀️ Less than or equal\n\nChecks if left value is less than or equal to right value.\n\nExamples:\n$json.age <= 65\n$json.count <= 10\n$json.temperature <= 100",
    "?": '❓ Ternary conditional operator\n\nShorthand for if-else statement. Returns one value if condition is true, another if false.\n\nSyntax: condition ? valueIfTrue : valueIfFalse\n\nExamples:\n$json.age >= 18 ? "Adult" : "Minor"\n$json.count > 0 ? $json.items : []\n$json.premium ? "Pro" : "Free"',
    // Snippets
    "$json.field":
      "📦 Access field from current item\n\nQuickly access any field from the current workflow item's data.\n\nExamples:\n$json.name - get name field\n$json.email - get email field\n$json.items[0] - get first item from array",
    '$node["NodeName"].json':
      '🔗 Get output from specific node\n\nAccess the JSON output data from any previously executed node in your workflow.\n\nExamples:\n$node["HTTP Request"].json - get entire output\n$node["Get User"].json.name - get specific field\n$node["API Call"].json.items[0] - access array element',
    "condition ? true : false":
      '❓ Ternary operator - conditional expression\n\nCompact if-else syntax that returns different values based on a condition.\n\nSyntax: condition ? valueIfTrue : valueIfFalse\n\nExamples:\n$json.age >= 18 ? "Adult" : "Minor"\n$json.status === "active" ? 1 : 0\n$json.count > 0 ? $json.items : []\n$json.premium ? "Pro Plan" : "Free Plan"',
    "string.slice":
      '✂️ Extract substring\n\nExtracts a section of a string and returns it as a new string.\n\nSyntax: string.slice(startIndex, endIndex)\n\nExamples:\n"hello".slice(0, 2) = "he"\n"JavaScript".slice(0, 4) = "Java"\n$json.text.slice(0, 100) - first 100 chars\n"remove-prefix".slice(7) = "prefix"',
    "string.toLowerCase()":
      '🔤 Convert to lowercase\n\nConverts all characters in a string to lowercase letters.\n\nExamples:\n"HELLO".toLowerCase() = "hello"\n$json.name.toLowerCase()\n"MiXeD CaSe".toLowerCase() = "mixed case"',
    "string.toUpperCase()":
      '🔤 Convert to uppercase\n\nConverts all characters in a string to uppercase letters.\n\nExamples:\n"hello".toUpperCase() = "HELLO"\n$json.code.toUpperCase()\n"mixed case".toUpperCase() = "MIXED CASE"',
    "string.split":
      '✂️ Split string into array\n\nDivides a string into an array of substrings based on a separator.\n\nSyntax: string.split(separator)\n\nExamples:\n"a,b,c".split(",") = ["a", "b", "c"]\n"hello world".split(" ") = ["hello", "world"]\n$json.tags.split(";") - split by semicolon\n"one|two|three".split("|") = ["one", "two", "three"]',
    "string.trim()":
      '✨ Remove whitespace from ends\n\nRemoves whitespace (spaces, tabs, newlines) from both ends of a string.\n\nExamples:\n"  hello  ".trim() = "hello"\n$json.input.trim() - clean user input\n"\\n  text  \\n".trim() = "text"',
    "string.replace":
      '🔄 Replace text in string\n\nReplaces the first occurrence of a search value with a replacement value.\n\nSyntax: string.replace(searchValue, replaceValue)\n\nExamples:\n"hello world".replace("world", "there") = "hello there"\n$json.text.replace("old", "new")\n"test@test.com".replace("@", " at ") = "test at test.com"\n\nNote: Only replaces FIRST occurrence. Use replaceAll() for all occurrences.',
    "string.includes":
      '🔍 Check if string contains substring\n\nReturns true if the string contains the specified substring, false otherwise.\n\nSyntax: string.includes(substring)\n\nExamples:\n"hello world".includes("world") = true\n"hello world".includes("xyz") = false\n$json.email.includes("@") - validate email\n$json.status.includes("error") - check for errors',
    "array.length":
      '📏 Get array length\n\nReturns the number of elements in an array.\n\nExamples:\n[1, 2, 3].length = 3\n$json.items.length - count items\n$json.users.length > 0 - check if not empty\n["a", "b"].length = 2',
    "array.map":
      '🔄 Transform array items\n\nCreates a new array by applying a function to each element of the original array.\n\nSyntax: array.map(item => transformation)\n\nExamples:\n[1, 2, 3].map(x => x * 2) = [2, 4, 6]\n$json.users.map(u => u.name) - extract names\n$json.items.map(item => ({...item, new: true})) - add field to each',
    "array.filter":
      '🔍 Filter array by condition\n\nCreates a new array with only elements that pass the test (condition returns true).\n\nSyntax: array.filter(item => condition)\n\nExamples:\n[1, 2, 3, 4].filter(x => x > 2) = [3, 4]\n$json.users.filter(u => u.active) - only active users\n$json.items.filter(item => item.price < 100) - items under $100',
    "array.find":
      '🔍 Find first matching item\n\nReturns the first element in an array that satisfies the condition, or undefined if none found.\n\nSyntax: array.find(item => condition)\n\nExamples:\n[1, 2, 3].find(x => x > 1) = 2 (first match)\n$json.users.find(u => u.id === 5) - find user by ID\n$json.items.find(item => item.name === "Widget") - find by name',
    "array.join":
      '🔗 Join array to string\n\nCombines all array elements into a single string, separated by a specified separator.\n\nSyntax: array.join(separator)\n\nExamples:\n["a", "b", "c"].join(",") = "a,b,c"\n["hello", "world"].join(" ") = "hello world"\n$json.tags.join(", ") - comma-separated list\n[1, 2, 3].join("-") = "1-2-3"',
    "array[index]":
      '📌 Access array item by index\n\nRetrieves an element from an array using its zero-based index position.\n\nSyntax: array[index]\n\nExamples:\n["a", "b", "c"][0] = "a" (first item)\n["a", "b", "c"][2] = "c" (third item)\n$json.items[0] - first item\n$json.users[$item] - item at current index',
    "Date.now()":
      '⏰ Current timestamp in milliseconds\n\nReturns the number of milliseconds elapsed since January 1, 1970 00:00:00 UTC (Unix epoch).\n\nExamples:\nDate.now() = 1704672000000\nDate.now() - $json.createdAt - time difference\nDate.now() < $json.expires - check if not expired',
    "new Date().toISOString()":
      '📅 Current date as ISO string\n\nReturns the current date and time in ISO 8601 format (YYYY-MM-DDTHH:mm:ss.sssZ).\n\nExamples:\nnew Date().toISOString() = "2025-01-08T12:34:56.789Z"\nUse for: API timestamps, database dates, consistent date format',
    "new Date().getTime()":
      '⏰ Convert date to timestamp\n\nConverts a date string or Date object to a Unix timestamp (milliseconds since 1970).\n\nSyntax: new Date(dateString).getTime()\n\nExamples:\nnew Date("2024-01-01").getTime() = 1704067200000\nnew Date($json.dateString).getTime()\nUse for: date comparisons, calculating time differences',
    "typeof value":
      '🔍 Check value type\n\nReturns a string indicating the type of a value.\n\nPossible returns: "string", "number", "boolean", "object", "undefined", "function"\n\nExamples:\ntypeof "hello" = "string"\ntypeof 123 = "number"\ntypeof $json.field - check field type\ntypeof $json.data === "object" - verify object',
    "value || default":
      '⚡ Fallback - use default if falsy\n\nReturns the first value if truthy, otherwise returns the default. Falsy values: false, 0, "", null, undefined, NaN\n\nSyntax: value || defaultValue\n\nExamples:\n$json.name || "Unknown"\n$json.count || 0\n$json.description || "No description available"\n"" || "default" = "default"',
    "value ?? default":
      '⚡ Nullish coalescing - default only if null/undefined\n\nReturns the first value unless it\'s null or undefined. Unlike ||, treats 0 and "" as valid values.\n\nSyntax: value ?? defaultValue\n\nExamples:\n$json.count ?? 10 - use 10 only if null/undefined\n0 ?? 10 = 0 (keeps zero!)\n"" ?? "default" = "" (keeps empty string!)\nnull ?? "fallback" = "fallback"',
    "condition && value":
      '⚡ Logical AND - return value if condition truthy\n\nReturns the value only if the condition is truthy, otherwise returns the condition (usually false).\n\nSyntax: condition && value\n\nExamples:\n$json.premium && "Premium User" - show text only if premium\n$json.count > 0 && $json.items - return items only if count > 0\ntrue && "yes" = "yes"\nfalse && "yes" = false',
  };

  if (globalDocs[label]) {
    return { label, documentation: globalDocs[label] };
  }

  return null;
}

/**
 * Get suggestions for a specific context (exported for use in UI components)
 */
export function getSuggestionsForContext(
  context: string,
  textBeforeCursor: string,
  getContext: (() => CompletionContext) | undefined,
  monacoLib: typeof monaco,
): Array<{ label: string; detail?: string; documentation?: string; insertText: string }> {
  // Create a dummy range for the suggestions
  const range: monaco.IRange = {
    startLineNumber: 1,
    startColumn: 1,
    endLineNumber: 1,
    endColumn: 1,
  };

  try {
    console.log("[getSuggestionsForContext] context:", context, "textBeforeCursor:", JSON.stringify(textBeforeCursor));
    const suggestions = getMethodsForContextWithData(context, textBeforeCursor, getContext, monacoLib, range);
    console.log("[getSuggestionsForContext] suggestions from getMethodsForContextWithData:", suggestions.length);

    // If no suggestions for "global" context, return basic global variables
    if (suggestions.length === 0 && context === "global") {
      console.log("[getSuggestionsForContext] Returning basic globals for empty global context");
      return [
        { label: "$json", detail: "Current item data", documentation: "📦 Current item data", insertText: "$json" },
        { label: "$input", detail: "Input from previous node", documentation: "📥 Input data", insertText: "$input" },
        { label: "$node", detail: "Access other nodes", documentation: "🔗 Other node outputs", insertText: "$node" },
        { label: "$now", detail: "Current date/time", documentation: "🕐 Current date/time", insertText: "$now" },
        { label: "$today", detail: "Today at midnight", documentation: "📅 Today at midnight", insertText: "$today" },
        { label: "$workflow", detail: "Workflow metadata", documentation: "⚙️ Workflow info", insertText: "$workflow" },
        { label: "$item", detail: "Current item index", documentation: "📌 Item index", insertText: "$item" },
        { label: "$runIndex", detail: "Current run index", documentation: "🔄 Run number", insertText: "$runIndex" },
      ];
    }

    console.log("[getSuggestionsForContext] Returning", suggestions.length, "suggestions");
    return suggestions.map((s) => ({
      label: s.label as string,
      detail: s.detail as string | undefined,
      documentation: typeof s.documentation === "string" ? s.documentation : undefined,
      insertText: (s.insertText as string) || (s.label as string),
    }));
  } catch (error) {
    console.error("[getSuggestionsForContext] Error:", error);
    return [];
  }
}

/**
 * Register Monaco completion provider once (global)
 */
export function registerCompletionProvider(monacoInstance?: typeof monaco) {
  if (providerRegistered) {
    return;
  }

  // Use provided instance or global
  const monacoLib = monacoInstance || monaco;

  monacoLib.languages.registerCompletionItemProvider("expression-template", {
    triggerCharacters: ["$", ".", "[", " ", "{"],

    provideCompletionItems: (model, position, triggerContext) => {
      const offset = model.getOffsetAt(position);
      const fullText = model.getValue();

      // Check if cursor is inside {{ }}
      const beforeCursor = fullText.substring(0, offset);
      const afterCursor = fullText.substring(offset);

      const lastOpenBrace = beforeCursor.lastIndexOf("{{");
      const lastCloseBrace = beforeCursor.lastIndexOf("}}");
      const nextCloseBrace = afterCursor.indexOf("}}");

      const isInsideExpression =
        lastOpenBrace !== -1 && (lastCloseBrace === -1 || lastOpenBrace > lastCloseBrace) && nextCloseBrace !== -1;

      // If not inside {{ }}, return empty suggestions
      if (!isInsideExpression) {
        console.log("[CompletionProvider] Not inside expression, returning empty");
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

      // Special case: inside $node["..."] or $node['...'] - suggest executed node names
      const nodeContextMatch = textBeforeCursor.match(/\$node\[(["'])([^"']*)$/);
      if (nodeContextMatch) {
        const quoteChar = nodeContextMatch[1]; // " or '

        // Get executed nodes from context (if available)
        const getContext = contextGetters.get(model.uri.toString());
        const context = getContext
          ? getContext()
          : { executedNodes: [], prevNodeOutput: undefined, workflow: undefined };

        // Check what's after cursor to avoid duplicating closing symbols
        const lineContent = model.getLineContent(position.lineNumber);
        const afterCursorText = lineContent.substring(position.column - 1);
        const alreadyClosed = afterCursorText.match(new RegExp(`^${quoteChar}\\]`));
        const closingSuffix = alreadyClosed ? "" : `${quoteChar}]`;

        const nodeSuggestions: monaco.languages.CompletionItem[] = context.executedNodes.map((nodeName) => ({
          label: nodeName,
          kind: monacoLib.languages.CompletionItemKind.Value,
          insertText: `${nodeName}${closingSuffix}`,
          range,
          documentation: `🔗 Node: ${nodeName}`,
          sortText: `0_${nodeName}`,
        }));

        return {
          suggestions: addDetailToSuggestions(nodeSuggestions),
        };
      }

      // Special case: inside string literal - don't show suggestions
      const insideStringMatch = textBeforeCursor.match(/["']([^"']*)$/);
      if (insideStringMatch) {
        return { suggestions: [] };
      }

      // Detect context - what's before the dot
      // Match patterns like: Math., $json., "string"., [array]., etc.
      const dotMatch = textBeforeCursor.match(/([$\w]+|"[^"]*"|'[^']*'|\[[^\]]*\]|\([^)]*\))\.(\w*)$/);
      let objectContext = dotMatch ? dotMatch[1] : null;

      // Infer type from literals and known patterns
      if (objectContext) {
        // String literals
        if (objectContext.startsWith('"') || objectContext.startsWith("'")) {
          objectContext = "string";
        }
        // Array literals
        else if (objectContext.startsWith("[")) {
          objectContext = "array";
        }
        // Number literals
        else if (/^\d+$/.test(objectContext)) {
          objectContext = "number";
        }
        // Known method return types
        else if (textBeforeCursor.endsWith(".split()") || textBeforeCursor.endsWith(".all()")) {
          objectContext = "array";
        } else if (textBeforeCursor.endsWith(".getTime()") || textBeforeCursor.endsWith(".now()")) {
          objectContext = "number";
        } else if (textBeforeCursor.endsWith(".toISOString()") || textBeforeCursor.endsWith(".name")) {
          objectContext = "string";
        }

        // Try to get context-aware suggestions (with runtime data)
        const modelUri = model.uri.toString();
        const getContext = contextGetters.get(modelUri);
        let contextSuggestions: monaco.languages.CompletionItem[] = [];
        try {
          contextSuggestions = getMethodsForContextWithData(
            objectContext,
            textBeforeCursor,
            getContext,
            monacoLib,
            range,
          );
        } catch (error) {
          console.error("[CompletionProvider] ERROR in getMethodsForContextWithData:", error);
        }
        return {
          suggestions: addDetailToSuggestions(contextSuggestions),
        };
      }

      // Check if we're after a complete expression (suggest operators)
      // Match patterns like: $json.count, "hello", 123, variable, func()
      // But NOT single words without dot like "Math" or "$json" alone (those need global/method suggestions)
      const afterExpressionMatch = textBeforeCursor.match(
        /([$\w]+\.\w+(?:\.[.\w[\]"']+)*|\d+|"[^"]*"|'[^']*'|\w+\([^)]*\))\s*$/,
      );
      const isSingleIdentifier = textBeforeCursor.trim().match(/^[$\w]+$/);
      if (afterExpressionMatch && !textBeforeCursor.endsWith(".") && !isSingleIdentifier) {
        const operatorSuggestions: monaco.languages.CompletionItem[] = [
          {
            label: "+",
            kind: monacoLib.languages.CompletionItemKind.Operator,
            insertText: " + ",
            range,
            documentation:
              '➕ Addition (numbers) or concatenation (strings)\n\nExamples:\n5 + 3 = 8\n"Hello" + " World" = "Hello World"',
            sortText: "0_plus",
          },
          {
            label: "-",
            kind: monacoLib.languages.CompletionItemKind.Operator,
            insertText: " - ",
            range,
            documentation: "➖ Subtraction (numbers only)\n\nExamples:\n10 - 3 = 7\n$json.count - 1",
            sortText: "0_minus",
          },
          {
            label: "*",
            kind: monacoLib.languages.CompletionItemKind.Operator,
            insertText: " * ",
            range,
            documentation: "✖️ Multiplication (numbers only)\n\nExamples:\n5 * 3 = 15\n$json.price * $json.quantity",
            sortText: "0_multiply",
          },
          {
            label: "/",
            kind: monacoLib.languages.CompletionItemKind.Operator,
            insertText: " / ",
            range,
            documentation: "➗ Division (numbers only)\n\nExamples:\n10 / 2 = 5\n$json.total / $json.count",
            sortText: "0_divide",
          },
          {
            label: "&&",
            kind: monacoLib.languages.CompletionItemKind.Operator,
            insertText: " && ",
            range,
            documentation:
              '🔗 Logical AND\n\nReturns true if both conditions are true.\n\nExamples:\n$json.age > 18 && $json.verified\n$json.status === "active" && $json.count > 0',
            sortText: "0_and",
          },
          {
            label: "||",
            kind: monacoLib.languages.CompletionItemKind.Operator,
            insertText: " || ",
            range,
            documentation:
              '🔗 Logical OR\n\nReturns true if at least one condition is true.\n\nExamples:\n$json.role === "admin" || $json.role === "moderator"\n$json.count > 100 || $json.premium',
            sortText: "0_or",
          },
          {
            label: "===",
            kind: monacoLib.languages.CompletionItemKind.Operator,
            insertText: " === ",
            range,
            documentation:
              '✅ Strict equality\n\nChecks if values are exactly equal (type and value).\n\nExamples:\n$json.status === "active"\n$json.count === 0',
            sortText: "0_equals",
          },
          {
            label: "!==",
            kind: monacoLib.languages.CompletionItemKind.Operator,
            insertText: " !== ",
            range,
            documentation:
              '❌ Strict inequality\n\nChecks if values are not equal (type or value).\n\nExamples:\n$json.status !== "deleted"\n$json.count !== 0',
            sortText: "0_notequals",
          },
          {
            label: ">",
            kind: monacoLib.languages.CompletionItemKind.Operator,
            insertText: " > ",
            range,
            documentation: "▶️ Greater than\n\nExamples:\n$json.age > 18\n$json.count > 100",
            sortText: "0_greater",
          },
          {
            label: "<",
            kind: monacoLib.languages.CompletionItemKind.Operator,
            insertText: " < ",
            range,
            documentation: "◀️ Less than\n\nExamples:\n$json.age < 65\n$json.price < 100",
            sortText: "0_less",
          },
          {
            label: ">=",
            kind: monacoLib.languages.CompletionItemKind.Operator,
            insertText: " >= ",
            range,
            documentation: "▶️ Greater than or equal\n\nExamples:\n$json.age >= 18\n$json.count >= 1",
            sortText: "0_greaterequal",
          },
          {
            label: "<=",
            kind: monacoLib.languages.CompletionItemKind.Operator,
            insertText: " <= ",
            range,
            documentation: "◀️ Less than or equal\n\nExamples:\n$json.age <= 65\n$json.count <= 10",
            sortText: "0_lessequal",
          },
          {
            label: "?",
            kind: monacoLib.languages.CompletionItemKind.Operator,
            insertText: " ? $" + "{1:true} : $" + "{2:false}",
            insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            range,
            documentation:
              '❓ Ternary operator (conditional)\n\nShorthand for if-else. Returns one value if condition is true, another if false.\n\nExample:\n$json.age >= 18 ? "Adult" : "Minor"\n$json.count > 0 ? $json.items : []',
            sortText: "0_ternary",
          },
        ];
        return {
          suggestions: addDetailToSuggestions(operatorSuggestions),
        };
      }

      // Build global suggestions (shown when no dot context)
      const customSuggestions: monaco.languages.CompletionItem[] = [
        {
          label: "$json",
          kind: monacoLib.languages.CompletionItemKind.Variable,
          insertText: "$json",
          range,
          documentation: "📦 Current item data",
          sortText: "0_json",
        },
        {
          label: "$node",
          kind: monacoLib.languages.CompletionItemKind.Variable,
          insertText: "$node",
          range,
          documentation: "🔗 Access other node outputs",
          sortText: "0_node",
        },
        {
          label: "$input",
          kind: monacoLib.languages.CompletionItemKind.Variable,
          insertText: "$input",
          range,
          documentation: "📥 Input data from previous node",
          sortText: "0_input",
        },
        {
          label: "$workflow",
          kind: monacoLib.languages.CompletionItemKind.Variable,
          insertText: "$workflow",
          range,
          documentation: "⚙️ Workflow metadata",
          sortText: "0_workflow",
        },
        {
          label: "$now",
          kind: monacoLib.languages.CompletionItemKind.Variable,
          insertText: "$now",
          range,
          documentation: "🕐 Current date/time",
          sortText: "0_now",
        },
        {
          label: "$today",
          kind: monacoLib.languages.CompletionItemKind.Variable,
          insertText: "$today",
          range,
          documentation: "📅 Today at midnight",
          sortText: "0_today",
        },
        // Custom utility functions
        {
          label: "$max",
          kind: monacoLib.languages.CompletionItemKind.Function,
          insertText: "\\$max($" + "{1:number1}, $" + "{2:number2})",
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation:
            "🔢 Maximum value\n\nReturns the largest of the given numbers. You can pass any number of arguments.\n\nExamples:\n$max(1, 2, 3) = 3\n$max($json.score1, $json.score2) = higher score\n$max(...$json.numbers)",
          sortText: "0_max",
        },
        {
          label: "$min",
          kind: monacoLib.languages.CompletionItemKind.Function,
          insertText: "\\$min($" + "{1:number1}, $" + "{2:number2})",
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation:
            "🔢 Minimum value\n\nReturns the smallest of the given numbers. You can pass any number of arguments.\n\nExamples:\n$min(1, 2, 3) = 1\n$min($json.price1, $json.price2) = lower price\n$min(...$json.numbers)",
          sortText: "0_min",
        },
        {
          label: "$if",
          kind: monacoLib.languages.CompletionItemKind.Function,
          insertText: "\\$if($" + "{1:condition}, $" + "{2:trueValue}, $" + "{3:falseValue})",
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation:
            '❓ Conditional function\n\nReturns one value if condition is true, another if false. Similar to ternary operator but as a function.\n\nExamples:\n$if($json.age >= 18, "Adult", "Minor")\n$if($json.count > 0, $json.items, [])\n$if($json.premium, "Pro", "Free")',
          sortText: "0_if",
        },
        {
          label: "$ifEmpty",
          kind: monacoLib.languages.CompletionItemKind.Function,
          insertText: "\\$ifEmpty($" + "{1:value}, $" + "{2:default})",
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation:
            '⚡ Default value for empty\n\nReturns the default value if the first value is empty (null, undefined, or empty string). Otherwise returns the original value.\n\nExamples:\n$ifEmpty($json.name, "Unknown")\n$ifEmpty($json.description, "No description")\n$ifEmpty($json.email, "no-email@example.com")',
          sortText: "0_ifEmpty",
        },
        {
          label: "$item",
          kind: monacoLib.languages.CompletionItemKind.Variable,
          insertText: "$item",
          range,
          documentation: "📌 Current item index\n\nReturns the index of current item in batch processing.\n\nExample:\n$item // 0, 1, 2...",
          sortText: "0_item",
        },
        {
          label: "$runIndex",
          kind: monacoLib.languages.CompletionItemKind.Variable,
          insertText: "$runIndex",
          range,
          documentation: "🔄 Current run index\n\nReturns the current execution run number.\n\nExample:\n$runIndex // 0, 1, 2...",
          sortText: "0_runIndex",
        },
        {
          label: "$execution",
          kind: monacoLib.languages.CompletionItemKind.Variable,
          insertText: "$execution",
          range,
          documentation: "⚡ Execution info\n\nInformation about current execution.\n\nExample:\n$execution.id\n$execution.resumeUrl",
          sortText: "0_execution",
        },
        // Global objects
        {
          label: "Math",
          kind: monacoLib.languages.CompletionItemKind.Class,
          insertText: "Math",
          range,
          documentation: "🔢 Math functions\n\nMathematical operations and constants.\n\nCommon methods:\n• round() - round to integer\n• floor() - round down\n• ceil() - round up  \n• max() - largest value\n• min() - smallest value\n• random() - random 0-1\n• abs() - absolute value\n\nUse: Math.round($json.price)",
          sortText: "1_Math",
        },
        {
          label: "JSON",
          kind: monacoLib.languages.CompletionItemKind.Class,
          insertText: "JSON",
          range,
          documentation: "📋 JSON utilities\n\nParse and stringify JSON.\n\nMethods:\n• stringify() - object to JSON string\n• parse() - JSON string to object\n\nExamples:\nJSON.stringify($json)\nJSON.parse($json.text)\nJSON.stringify($json, null, 2)",
          sortText: "1_JSON",
        },
        {
          label: "Object",
          kind: monacoLib.languages.CompletionItemKind.Class,
          insertText: "Object",
          range,
          documentation: "🎯 Object utilities\n\nWork with objects.\n\nMethods:\n• keys() - get property names\n• values() - get property values\n• entries() - get [key, value] pairs\n• assign() - merge objects\n\nUse: Object.keys($json)",
          sortText: "1_Object",
        },
        {
          label: "Array",
          kind: monacoLib.languages.CompletionItemKind.Class,
          insertText: "Array",
          range,
          documentation: "📚 Array utilities\n\nArray helpers.\n\nMethods:\n• isArray() - check if array\n• from() - create array from iterable\n\nExamples:\nArray.isArray($json.items)\nArray.from($json.values)",
          sortText: "1_Array",
        },
        {
          label: "Number",
          kind: monacoLib.languages.CompletionItemKind.Class,
          insertText: "Number",
          range,
          documentation: "🔢 Number utilities\n\nNumber parsing.\n\nMethods:\n• parseInt() - parse integer\n• parseFloat() - parse decimal\n• isNaN() - check if NaN\n\nUse: Number.parseInt($json.value)",
          sortText: "1_Number",
        },
        {
          label: "String",
          kind: monacoLib.languages.CompletionItemKind.Class,
          insertText: "String",
          range,
          documentation: "🔤 String utilities\n\nString helpers.\n\nMethods:\n• fromCharCode() - char from code\n\nExample:\nString.fromCharCode(65) = 'A'",
          sortText: "1_String",
        },
        {
          label: "Date",
          kind: monacoLib.languages.CompletionItemKind.Class,
          insertText: "Date",
          range,
          documentation: "📅 Date constructor - new Date(), Date.now()",
          sortText: "1_Date",
        },
        // Expression snippets
        {
          label: "$json.field",
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: "\\$json.$" + "{1:fieldName}",
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: "📦 Access field from current item",
          sortText: "2_json_field",
        },
        {
          label: '$node["NodeName"].json',
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: '\\$node["$" + "{1:NodeName}"].json',
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: "🔗 Get output from specific node",
          sortText: "2_node_output",
        },
        {
          label: "condition ? true : false",
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: "$" + "{1:condition} ? $" + "{2:trueValue} : $" + "{3:falseValue}",
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: "❓ Ternary operator - conditional expression",
          sortText: "3_ternary",
        },
        {
          label: "string.slice",
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: "$" + "{1:string}.slice($" + "{2:start}, $" + "{3:end})",
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: '✂️ Extract substring - "hello".slice(0, 2) = "he"',
          sortText: "3_slice",
        },
        {
          label: "string.toLowerCase()",
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: "$" + "{1:string}.toLowerCase()",
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: "🔤 Convert to lowercase",
          sortText: "3_toLowerCase",
        },
        {
          label: "string.toUpperCase()",
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: "$" + "{1:string}.toUpperCase()",
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: "🔤 Convert to uppercase",
          sortText: "3_toUpperCase",
        },
        {
          label: "string.split",
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: "$" + '{1:string}.split("$" + "{2:,}")',
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: '✂️ Split string - "a,b,c".split(",") = ["a","b","c"]',
          sortText: "3_split",
        },
        {
          label: "string.trim()",
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: "$" + "{1:string}.trim()",
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: "✨ Remove whitespace from ends",
          sortText: "3_trim",
        },
        {
          label: "string.replace",
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: "$" + '{1:string}.replace("$" + "{2:search}", "$" + "{3:replacement}")',
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: "🔄 Replace first occurrence",
          sortText: "3_replace",
        },
        {
          label: "string.includes",
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: "$" + '{1:string}.includes("$" + "{2:substring}")',
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: "🔍 Check if string contains substring",
          sortText: "3_includes",
        },
        {
          label: "array.length",
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: "$" + "{1:array}.length",
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: "📏 Get array length",
          sortText: "3_length",
        },
        {
          label: "array.map",
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: "$" + "{1:array}.map(item => $" + "{2:item})",
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: "🔄 Transform array items",
          sortText: "3_map",
        },
        {
          label: "array.filter",
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: "$" + "{1:array}.filter(item => $" + "{2:condition})",
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: "🔍 Filter array by condition",
          sortText: "3_filter",
        },
        {
          label: "array.find",
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: "$" + "{1:array}.find(item => $" + "{2:condition})",
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: "🔍 Find first matching item",
          sortText: "3_find",
        },
        {
          label: "array.join",
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: "$" + '{1:array}.join("$" + "{2:,}")',
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: '🔗 Join array to string - ["a","b"].join(",") = "a,b"',
          sortText: "3_join",
        },
        {
          label: "array[index]",
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: "$" + "{1:array}[$" + "{2:0}]",
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: "📌 Access array item by index",
          sortText: "3_index",
        },
        {
          label: "Date.now()",
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: "Date.now()",
          range,
          documentation: "⏰ Current timestamp in milliseconds",
          sortText: "3_date_now",
        },
        {
          label: "new Date().toISOString()",
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: "new Date().toISOString()",
          range,
          documentation: "📅 Current date as ISO string",
          sortText: "3_date_iso",
        },
        {
          label: "new Date().getTime()",
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: "new Date($" + "{1:dateString}).getTime()",
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: "⏰ Convert date to timestamp",
          sortText: "3_date_time",
        },
        {
          label: "typeof value",
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: "typeof $" + "{1:value}",
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: "🔍 Check value type",
          sortText: "3_typeof",
        },
        {
          label: "value || default",
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: "$" + "{1:value} || $" + "{2:default}",
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: "⚡ Fallback - use default if falsy",
          sortText: "3_or",
        },
        {
          label: "value ?? default",
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: "$" + "{1:value} ?? $" + "{2:default}",
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: "⚡ Nullish coalescing - default only if null/undefined",
          sortText: "3_nullish",
        },
        {
          label: "condition && value",
          kind: monacoLib.languages.CompletionItemKind.Snippet,
          insertText: "$" + "{1:condition} && $" + "{2:value}",
          insertTextRules: monacoLib.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
          documentation: "⚡ Logical AND - return value if condition truthy",
          sortText: "3_and",
        },
      ];

      // Return global suggestions
      return {
        suggestions: addDetailToSuggestions(customSuggestions),
      };
    },
  });

  providerRegistered = true;
}
