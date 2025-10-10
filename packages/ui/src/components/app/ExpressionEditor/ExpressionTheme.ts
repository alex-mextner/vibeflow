/**
 * Monaco theme for expression templates
 * Custom language with {{ }} in green and static text in gray
 */

import type * as Monaco from 'monaco-editor';

let languageRegistered = false;
let themesRegistered = false;

export function registerExpressionLanguage(monaco: typeof Monaco) {
  if (languageRegistered) {
    console.log('[ExpressionTheme] Language already registered');
    return;
  }

  console.log('[ExpressionTheme] Registering expression-template language');
  monaco.languages.register({ id: 'expression-template' });

  console.log('[ExpressionTheme] Setting up tokenizer');
  monaco.languages.setMonarchTokensProvider('expression-template', {
    defaultToken: 'static-text',
    tokenPostfix: '.expression',

    brackets: [
      { open: '{{', close: '}}', token: 'delimiter.curly' },
    ],

    keywords: [
      'true', 'false', 'null', 'undefined',
    ],

    operators: [
      '<=', '>=', '==', '!=', '===', '!==',
      '+', '-', '*', '/', '%',
      '&&', '||', '!',
      '?', ':',
    ],

    tokenizer: {
      root: [
        // Opening {{ - switch to expression mode
        [/\{\{/, { token: 'expression.bracket', next: '@expression' }],

        // Everything else is static text (match char by char to avoid greedy matching)
        [/./, 'static-text'],
      ],

      expression: [
        // Closing }} - back to root
        [/\}\}/, { token: 'expression.bracket', next: '@pop' }],

        // Whitespace
        [/[ \t\r\n]+/, ''],

        // Special variables starting with $
        [/\$[a-zA-Z_][\w]*/, 'variable.special'],

        // Strings (must come before operators to avoid conflicts)
        [/"([^"\\]|\\.)*$/, 'string.invalid'],  // unclosed string
        [/'([^'\\]|\\.)*$/, 'string.invalid'],  // unclosed string
        [/"/, { token: 'string.quote', next: '@string_double' }],
        [/'/, { token: 'string.quote', next: '@string_single' }],

        // Numbers (must come before operators)
        [/\d*\.\d+([eE][-+]?\d+)?/, 'number.float'],
        [/0[xX][0-9a-fA-F]+/, 'number.hex'],
        [/\d+/, 'number'],

        // Keywords and identifiers
        [/[a-zA-Z_]\w*/, {
          cases: {
            '@keywords': 'keyword',
            '@default': 'identifier'
          }
        }],

        // Operators (order matters - longer operators first)
        [/===/, 'operator'],
        [/!==/, 'operator'],
        [/==/, 'operator'],
        [/!=/, 'operator'],
        [/<=/, 'operator'],
        [/>=/, 'operator'],
        [/&&/, 'operator'],
        [/\|\|/, 'operator'],
        [/[+\-*/%&|^~!<>=]=?/, 'operator'],
        [/[?:]/, 'operator'],

        // Delimiters
        [/[{}()\[\]]/, 'delimiter.bracket'],
        [/[;,.]/, 'delimiter'],
      ],

      string_double: [
        [/[^\\"]+/, 'string'],
        [/\\./, 'string.escape'],
        [/"/, { token: 'string.quote', next: '@pop' }],
      ],

      string_single: [
        [/[^\\']+/, 'string'],
        [/\\./, 'string.escape'],
        [/'/, { token: 'string.quote', next: '@pop' }],
      ],
    },
  });

  console.log('[ExpressionTheme] Language and tokenizer registered');
  languageRegistered = true;
}

export function registerExpressionTheme(monaco: typeof Monaco, isDark: boolean = false) {
  // Register language first if not done
  registerExpressionLanguage(monaco);
  // Define themes once
  if (themesRegistered) return;

  console.log('[ExpressionTheme] Defining themes');
  monaco.editor.defineTheme('expression-dark', {
    base: 'vs-dark',
    inherit: true,
    rules: [
      // {{ }} brackets - темно-зеленый
      { token: 'expression.bracket', foreground: '13B12C', fontStyle: 'bold' },
      // Статичный текст вне {{ }} - серый
      { token: 'static-text', foreground: '555555' },
      // $json, $node, $input - purple
      { token: 'variable.special', foreground: 'C586C0' },
    ],
    colors: {
      'editor.background': '#1E1E1E',
      'editor.foreground': '#D4D4D4',
    },
  });

  monaco.editor.defineTheme('expression-light', {
    base: 'vs',
    inherit: true,
    rules: [
      // {{ }} brackets - темно-зеленый
      { token: 'expression.bracket', foreground: '13B12C', fontStyle: 'bold' },
      // Статичный текст вне {{ }} - серый
      { token: 'static-text', foreground: '555555' },
      // $json, $node, $input - purple
      { token: 'variable.special', foreground: '800080' },
    ],
    colors: {
      'editor.background': '#FFFFFF',
      'editor.foreground': '#000000',
    },
  });

  themesRegistered = true;
}

export function getExpressionTheme(isDark: boolean): string {
  return isDark ? 'expression-dark' : 'expression-light';
}
