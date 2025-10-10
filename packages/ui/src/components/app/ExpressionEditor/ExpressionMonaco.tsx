/**
 * ExpressionMonaco - Monaco editor with auto-height and {{ }} insertion
 */

import React, { useRef, useState, useEffect } from 'react';
import Editor, { type OnMount, type BeforeMount } from '@monaco-editor/react';
import { Code } from 'lucide-react';
import { Button } from '../../ui/button';
import { registerExpressionTheme, getExpressionTheme } from './ExpressionTheme';
import { registerCompletionProvider, setModelContext, clearModelContext } from './ExpressionCompletionProvider';
import type * as Monaco from 'monaco-editor';

interface ExpressionMonacoProps {
  value: string;
  onChange: (value: string) => void;
  isDark?: boolean;
  onCompletionContext?: () => CompletionContext;
}

export interface CompletionContext {
  executedNodes: string[];
  prevNodeOutput?: Record<string, any>;
  workflow?: any;
}

const MIN_HEIGHT = 80; // ~4 lines
const MAX_HEIGHT = 300; // ~15 lines
const LINE_HEIGHT = 19;

export const ExpressionMonaco: React.FC<ExpressionMonacoProps> = ({
  value,
  onChange,
  isDark = false,
  onCompletionContext,
}) => {
  const editorRef = useRef<Monaco.editor.IStandaloneCodeEditor | null>(null);
  const monacoRef = useRef<typeof Monaco | null>(null);
  const [height, setHeight] = useState(MIN_HEIGHT);

  // Register language and theme BEFORE editor is created
  const handleBeforeMount: BeforeMount = (monaco) => {
    console.log('[ExpressionMonaco] beforeMount called');
    registerExpressionTheme(monaco, isDark);
  };

  const handleEditorDidMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;

    // Set initial height
    updateHeight(editor);

    // Update height on content change
    editor.onDidContentSizeChange(() => {
      updateHeight(editor);
    });

    // Register completion provider once (globally)
    registerCompletionProvider();

    // Register context for this specific model
    const model = editor.getModel();
    if (model && onCompletionContext) {
      setModelContext(model.uri.toString(), onCompletionContext);
    }

    // DEBUG: Log tokens to console
    if (model) {
      console.log('[ExpressionMonaco] Model language:', model.getLanguageId());
      const tokens = monaco.editor.tokenize(model.getValue(), model.getLanguageId());
      console.log('[ExpressionMonaco] Tokens:', tokens);
    }
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      const editor = editorRef.current;
      if (editor) {
        const model = editor.getModel();
        if (model) {
          clearModelContext(model.uri.toString());
        }
      }
    };
  }, []);

  const updateHeight = (editor: Monaco.editor.IStandaloneCodeEditor) => {
    const contentHeight = editor.getContentHeight();
    const newHeight = Math.min(Math.max(contentHeight, MIN_HEIGHT), MAX_HEIGHT);
    setHeight(newHeight);
  };

  const handleInsertExpression = () => {
    if (!editorRef.current) return;

    const position = editorRef.current.getPosition();
    if (!position) return;

    const range = {
      startLineNumber: position.lineNumber,
      startColumn: position.column,
      endLineNumber: position.lineNumber,
      endColumn: position.column,
    };

    editorRef.current.executeEdits('insert-expression', [
      {
        range,
        text: '{{ }}',
        forceMoveMarkers: true,
      },
    ]);

    // Move cursor inside {{ }}
    editorRef.current.setPosition({
      lineNumber: position.lineNumber,
      column: position.column + 3, // Position after "{{ "
    });

    editorRef.current.focus();
  };

  // DEBUG: Log tokens when value changes
  useEffect(() => {
    if (monacoRef.current && value) {
      const tokens = monacoRef.current.editor.tokenize(value, 'expression-template');
      console.log('[ExpressionMonaco] Value changed, tokens:', tokens);
      console.log('[ExpressionMonaco] Value:', value);
    }
  }, [value]);

  return (
    <div className="relative">
      <div style={{ height: `${height}px` }}>
        <Editor
          height="100%"
          language="expression-template"
          value={value}
          onChange={(newValue) => onChange(newValue || '')}
          theme={getExpressionTheme(isDark)}
          beforeMount={handleBeforeMount}
          onMount={handleEditorDidMount}
          options={{
            minimap: { enabled: false },
            fontSize: 13,
            lineNumbers: 'off',
            scrollBeyondLastLine: false,
            automaticLayout: true,
            tabSize: 2,
            wordWrap: 'on',
            wrappingIndent: 'same',
            lineDecorationsWidth: 0,
            lineNumbersMinChars: 0,
            glyphMargin: false,
            folding: false,
            scrollbar: {
              vertical: height >= MAX_HEIGHT ? 'auto' : 'hidden',
              horizontal: 'hidden',
              verticalScrollbarSize: 8,
            },
            overviewRulerLanes: 0,
            hideCursorInOverviewRuler: true,
            overviewRulerBorder: false,
            quickSuggestions: true,
            suggestOnTriggerCharacters: true,
            acceptSuggestionOnEnter: 'on',
            tabCompletion: 'on',
            suggest: {
              showWords: false,
              showSnippets: false,
            },
          }}
        />
      </div>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        onClick={handleInsertExpression}
        className={`absolute bottom-2 right-2 h-6 w-6 p-0 z-10 ${
          isDark ? 'hover:bg-[#3e3e3e]' : 'hover:bg-gray-100'
        }`}
        title="Insert expression {{ }}"
      >
        <Code className="h-3 w-3" />
      </Button>
    </div>
  );
};
