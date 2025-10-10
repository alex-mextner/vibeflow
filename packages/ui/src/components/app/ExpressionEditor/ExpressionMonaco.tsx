/**
 * ExpressionMonaco - Monaco editor with auto-height and {{ }} insertion
 */

import React, { useRef, useState, useEffect } from 'react';
import Editor, { type OnMount, type BeforeMount, loader } from '@monaco-editor/react';
import { Code } from 'lucide-react';
import { Button } from '../../ui/button';
import { registerExpressionTheme, getExpressionTheme } from './ExpressionTheme';
import { registerCompletionProvider, setModelContext, clearModelContext } from './ExpressionCompletionProvider';
import type * as Monaco from 'monaco-editor';

// Disable workers - we only use custom completions without TypeScript IntelliSense
if (typeof window !== 'undefined') {
  (window as any).MonacoEnvironment = {
    getWorker() {
      // Return a dummy worker to prevent errors
      return new Worker(
        URL.createObjectURL(new Blob(['self.onmessage = () => {}'], { type: 'application/javascript' }))
      );
    }
  };
}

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
    // Configure TypeScript/JavaScript compiler options for IntelliSense
    const compilerOptions = {
      target: monaco.languages.typescript.ScriptTarget.ES2020,
      allowNonTsExtensions: true,
      moduleResolution: monaco.languages.typescript.ModuleResolutionKind.NodeJs,
      module: monaco.languages.typescript.ModuleKind.CommonJS,
      noEmit: true,
      esModuleInterop: true,
      jsx: monaco.languages.typescript.JsxEmit.React,
      allowJs: true,
      typeRoots: ["node_modules/@types"]
    };

    const diagnosticsOptions = {
      noSemanticValidation: false,
      noSyntaxValidation: false,
    };

    // Configure both TypeScript and JavaScript defaults
    monaco.languages.typescript.typescriptDefaults.setCompilerOptions(compilerOptions);
    monaco.languages.typescript.typescriptDefaults.setDiagnosticsOptions(diagnosticsOptions);

    monaco.languages.typescript.javascriptDefaults.setCompilerOptions(compilerOptions);
    monaco.languages.typescript.javascriptDefaults.setDiagnosticsOptions(diagnosticsOptions);

    // IMPORTANT: Register language first, then completion provider
    registerExpressionTheme(monaco, isDark);

    // Register completion provider AFTER language is registered (pass same monaco instance)
    registerCompletionProvider(monaco);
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

    // Check model language
    const model = editor.getModel();
    if (model) {
      console.log('[ExpressionMonaco] Model language:', model.getLanguageId());
      console.log('[ExpressionMonaco] Model URI:', model.uri.toString());
    }

    // Register context for this specific model
    if (model && onCompletionContext) {
      setModelContext(model.uri.toString(), onCompletionContext);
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
        text: '{{  }}',
        forceMoveMarkers: true,
      },
    ]);

    // Move cursor inside {{ }} (between the two spaces)
    const newPosition = {
      lineNumber: position.lineNumber,
      column: position.column + 3, // Position after "{{ "
    };

    editorRef.current.setPosition(newPosition);
    editorRef.current.focus();

    // Trigger autocomplete automatically
    setTimeout(() => {
      editorRef.current?.trigger('keyboard', 'editor.action.triggerSuggest', {});
    }, 100);
  };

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
            // Enable all suggestions
            wordBasedSuggestions: 'currentDocument',
            quickSuggestions: true,
            suggestOnTriggerCharacters: true,
            acceptSuggestionOnEnter: 'on',
            tabCompletion: 'on',
            parameterHints: {
              enabled: true,
            },
            suggest: {
              showWords: true,
              showSnippets: true,
              snippetsPreventQuickSuggestions: false,
              showMethods: true,
              showFunctions: true,
              showVariables: true,
              showClasses: true,
              showConstants: true,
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
