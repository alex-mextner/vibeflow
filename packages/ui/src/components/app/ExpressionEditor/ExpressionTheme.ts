/**
 * Monaco theme for expression templates
 * Custom language with {{ }} in green and static text in gray
 */

import type * as Monaco from 'monaco-editor';

let languageRegistered = false;
let themesRegistered = false;

export function registerExpressionLanguage(monaco: typeof Monaco) {
  if (languageRegistered) {
    return;
  }

  monaco.languages.register({ id: 'expression-template' });

  // Set language configuration - CRITICAL for autocomplete to work
  monaco.languages.setLanguageConfiguration('expression-template', {
    brackets: [
      ['{{', '}}'],
      ['{', '}'],
      ['[', ']'],
      ['(', ')'],
    ],
    autoClosingPairs: [
      { open: '{{', close: '}}' },
      { open: '{', close: '}' },
      { open: '[', close: ']' },
      { open: '(', close: ')' },
      { open: '"', close: '"' },
      { open: "'", close: "'" },
    ],
    surroundingPairs: [
      { open: '{{', close: '}}' },
      { open: '{', close: '}' },
      { open: '[', close: ']' },
      { open: '(', close: ')' },
      { open: '"', close: '"' },
      { open: "'", close: "'" },
    ],
    wordPattern: /(-?\d*\.\d\w*)|([^\`\~\!\@\#\%\^\&\*\(\)\-\=\+\[\{\]\}\\\|\;\:\'\"\,\.\<\>\/\?\s]+)/g,
  });

  monaco.languages.setMonarchTokensProvider('expression-template', {
    defaultToken: 'static-text',
    tokenPostfix: '.expression',

    brackets: [
      { open: '{{', close: '}}', token: 'delimiter.curly' },
    ],

    // TypeScript keywords for embedded language
    keywords: [
      'break', 'case', 'catch', 'class', 'continue', 'const',
      'constructor', 'debugger', 'declare', 'default', 'delete', 'do',
      'else', 'enum', 'export', 'extends', 'false', 'finally', 'for',
      'from', 'function', 'get', 'if', 'implements', 'import', 'in',
      'instanceof', 'interface', 'let', 'module', 'new', 'null', 'package',
      'private', 'protected', 'public', 'return', 'set', 'static', 'super',
      'switch', 'this', 'throw', 'true', 'try', 'typeof', 'undefined', 'var',
      'void', 'while', 'with', 'yield', 'async', 'await', 'of'
    ],

    operators: [
      '<=', '>=', '==', '!=', '===', '!==',
      '=>', '+', '-', '**', '*', '/', '%', '++', '--',
      '<<', '>>', '>>>', '&', '|', '^', '!', '~',
      '&&', '||', '??', '?', ':', '=',
      '+=', '-=', '*=', '**=', '/=', '%=',
      '<<=', '>>=', '>>>=', '&=', '|=', '^=', '&&=', '||=', '??='
    ],

    tokenizer: {
      root: [
        // Opening {{ - switch to embedded TypeScript
        [/\{\{/, { token: 'expression.bracket', next: '@typescript' }],

        // Everything else is static text (match char by char to avoid greedy matching)
        [/./, 'static-text'],
      ],

      typescript: [
        // Closing }} - back to root
        [/\}\}/, { token: 'expression.bracket', next: '@pop' }],

        // Whitespace
        [/[ \t\r\n]+/, ''],

        // Special variables starting with $
        [/\$[a-zA-Z_][\w]*/, 'variable.special'],

        // Comments
        [/\/\/.*$/, 'comment'],
        [/\/\*/, 'comment', '@comment'],

        // Strings (must come before operators to avoid conflicts)
        [/"([^"\\]|\\.)*$/, 'string.invalid'],
        [/'([^'\\]|\\.)*$/, 'string.invalid'],
        [/`/, { token: 'string.quote', next: '@string_backtick' }],
        [/"/, { token: 'string.quote', next: '@string_double' }],
        [/'/, { token: 'string.quote', next: '@string_single' }],

        // Regular expressions
        [/\/(?=([^\/\\]|\\.)+\/([gimsuy]*)(\s*)(\.|;|,|\)|\]|\}|$))/, { token: 'regexp', next: '@regexp' }],

        // Numbers
        [/\d*\.\d+([eE][-+]?\d+)?/, 'number.float'],
        [/0[xX][0-9a-fA-F]+/, 'number.hex'],
        [/0[oO][0-7]+/, 'number.octal'],
        [/0[bB][01]+/, 'number.binary'],
        [/\d+n?/, 'number'],

        // Keywords and identifiers
        [/[a-zA-Z_$][\w$]*/, {
          cases: {
            '@keywords': 'keyword',
            '@default': 'identifier'
          }
        }],

        // Operators (order matters - longer operators first)
        [/===/, 'operator'],
        [/!==/, 'operator'],
        [/=>/, 'operator'],
        [/\*\*=/, 'operator'],
        [/\*\*/, 'operator'],
        [/>>=/, 'operator'],
        [/<<=/, 'operator'],
        [/>>>=/, 'operator'],
        [/>>>/, 'operator'],
        [/>>/, 'operator'],
        [/<</, 'operator'],
        [/\?\?=/, 'operator'],
        [/\?\?/, 'operator'],
        [/&&=/, 'operator'],
        [/\|\|=/, 'operator'],
        [/==/, 'operator'],
        [/!=/, 'operator'],
        [/<=/, 'operator'],
        [/>=/, 'operator'],
        [/&&/, 'operator'],
        [/\|\|/, 'operator'],
        [/\+\+/, 'operator'],
        [/--/, 'operator'],
        [/[+\-*/%&|^~!<>=]=?/, 'operator'],
        [/[?:]/, 'operator'],

        // Delimiters
        [/[{}()\[\]]/, 'delimiter.bracket'],
        [/[;,.]/, 'delimiter'],
      ],

      comment: [
        [/[^\/*]+/, 'comment'],
        [/\*\//, 'comment', '@pop'],
        [/[\/*]/, 'comment']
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

      string_backtick: [
        [/\$\{/, { token: 'delimiter.bracket', next: '@typescript_nested' }],
        [/[^\\`$]+/, 'string'],
        [/\\./, 'string.escape'],
        [/`/, { token: 'string.quote', next: '@pop' }],
      ],

      typescript_nested: [
        [/\}/, { token: 'delimiter.bracket', next: '@pop' }],
        { include: '@typescript' }
      ],

      regexp: [
        [/(\{)(\d+(?:,\d*)?)(\})/, ['regexp.escape.control', 'regexp.escape.control', 'regexp.escape.control']],
        [/(\[)(\^?)/, ['regexp.escape.control', { token: 'regexp.escape.control', next: '@regexrange' }]],
        [/(\()(\?:|\?=|\?!)/, ['regexp.escape.control', 'regexp.escape.control']],
        [/[()]/, 'regexp.escape.control'],
        [/@regexpctl/, 'regexp.escape.control'],
        [/[^\\\/]/, 'regexp'],
        [/@regexpesc/, 'regexp.escape'],
        [/\\\./, 'regexp.invalid'],
        [/\/([gimsuy]*)/, { token: 'regexp', next: '@pop' }],
      ],

      regexrange: [
        [/-/, 'regexp.escape.control'],
        [/\^/, 'regexp.invalid'],
        [/@regexpesc/, 'regexp.escape'],
        [/[^\]]/, 'regexp'],
        [/\]/, { token: 'regexp.escape.control', next: '@pop' }],
      ],
    },

    regexpctl: /[(){}\[\]\$\^|\-*+?\.]/,
    regexpesc: /\\(?:[bBdDfnrstvwWn0\\\/]|@regexpctl|c[A-Z]|x[0-9a-fA-F]{2}|u[0-9a-fA-F]{4})/,
  });

  languageRegistered = true;
}

export function registerExpressionTheme(monaco: typeof Monaco, isDark: boolean = false) {
  // Register language first if not done
  registerExpressionLanguage(monaco);
  // Define themes once
  if (themesRegistered) return;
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
