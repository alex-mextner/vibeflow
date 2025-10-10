/**
 * ExpressionMonaco - Monaco editor with auto-height and {{ }} insertion
 */

import React, { useRef, useState, useEffect } from "react";
import Editor, { type OnMount, type BeforeMount, loader } from "@monaco-editor/react";
import { Code } from "lucide-react";
import { Button } from "../../ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "../../ui/tooltip";
import { registerExpressionTheme, getExpressionTheme } from "./ExpressionTheme";
import {
  registerCompletionProvider,
  setModelContext,
  clearModelContext,
  getSuggestionsForContext,
  getDocumentationForLabel,
} from "./ExpressionCompletionProvider";
import type * as Monaco from "monaco-editor";

interface Suggestion {
  label: string;
  detail?: string;
  documentation?: string;
  insertText: string;
}

// Disable workers - we only use custom completions without TypeScript IntelliSense
if (typeof window !== "undefined") {
  (window as any).MonacoEnvironment = {
    getWorker() {
      // Return a dummy worker to prevent errors
      return new Worker(
        URL.createObjectURL(new Blob(["self.onmessage = () => {}"], { type: "application/javascript" })),
      );
    },
  };
}

interface ExpressionMonacoProps {
  value: string;
  onChange: (value: string) => void;
  isDark?: boolean;
  onCompletionContext?: () => CompletionContext;
  previewElement?: React.ReactNode;
}

export interface CompletionContext {
  executedNodes: string[];
  prevNodeOutput?: Record<string, any>;
  workflow?: any;
}

const MIN_HEIGHT = 120; // ~6 lines
const MAX_HEIGHT = 300; // ~15 lines
const LINE_HEIGHT = 19;

export const ExpressionMonaco: React.FC<ExpressionMonacoProps> = ({
  value,
  onChange,
  isDark = false,
  onCompletionContext,
  previewElement,
}) => {
  const editorRef = useRef<Monaco.editor.IStandaloneCodeEditor | null>(null);
  const monacoRef = useRef<typeof Monaco | null>(null);
  const [height, setHeight] = useState(MIN_HEIGHT);
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [selectedSuggestionLabel, setSelectedSuggestionLabel] = useState<string>("");
  const [keypressCount, setKeypressCount] = useState(0);
  const [currentTipIndex, setCurrentTipIndex] = useState(0);
  const [totalLeftHeight, setTotalLeftHeight] = useState(MIN_HEIGHT + 60); // editor + preview

  // Random tips to show when no suggestions available
  const tips = [
    "💡 Use $json to access data from the previous node",
    '🔗 Access other nodes with $node["Node Name"].json',
    "📅 Get current time with $now or $today",
    "🔢 Use Math.round() to round numbers",
    "📋 Convert objects to JSON with JSON.stringify()",
    "✂️ Split text with .split() method",
    "🔍 Find text with .includes() method",
    "📏 Get text length with .length property",
    "🔄 Loop through arrays with .map() or .filter()",
    "⚡ Chain methods together: $json.items.filter().map()",
  ];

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
      typeRoots: ["node_modules/@types"],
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

  const updateSuggestions = (editor: Monaco.editor.IStandaloneCodeEditor) => {
    const position = editor.getPosition();
    if (!position) return;

    const model = editor.getModel();
    if (!model) return;

    const lineContent = model.getLineContent(position.lineNumber);
    const textBeforeCursor = lineContent.substring(0, position.column - 1);

    // Проверяем, находимся ли мы внутри {{ }}
    const lastOpenBrace = textBeforeCursor.lastIndexOf("{{");
    const lastCloseBrace = textBeforeCursor.lastIndexOf("}}");
    const isInsideExpression = lastOpenBrace !== -1 && (lastCloseBrace === -1 || lastOpenBrace > lastCloseBrace);

    if (!isInsideExpression) {
      setSuggestions([]);
      return;
    }

    // Определяем контекст (что перед точкой)
    const dotMatch = textBeforeCursor.match(/([$\w]+)\.(\w*)$/);
    const context = dotMatch ? dotMatch[1] : "global";

    // Получаем подсказки для контекста
    const modelUri = model.uri.toString();
    const getContext = onCompletionContext;

    try {
      const contextSuggestions = getSuggestionsForContext(context, textBeforeCursor, getContext, monacoRef.current!);
      setSuggestions(contextSuggestions);
    } catch (error) {
      console.error("[ExpressionMonaco] Error getting suggestions:", error);
      setSuggestions([]);
    }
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

    // Update suggestions on cursor change
    editor.onDidChangeCursorPosition(() => {
      updateSuggestions(editor);
    });

    // Update suggestions on content change
    editor.onDidChangeModelContent(() => {
      updateSuggestions(editor);

      // Count keypresses and rotate tips every 50 keys
      setKeypressCount((prev) => {
        const newCount = prev + 1;
        if (newCount >= 50) {
          setCurrentTipIndex((prevIndex) => (prevIndex + 1) % tips.length);
          return 0;
        }
        return newCount;
      });
    });

    // Track selected suggestion in Monaco's suggest widget
    // Using private API - this is a hack but works reliably
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const suggestController = (editor as any).getContribution("editor.contrib.suggestController");
      if (suggestController) {
        // Watch for suggest widget state changes
        const checkSuggestWidget = () => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const widget = (suggestController as any)?.widget?.value;
          const focusedItem = widget?.getFocusedItem?.();
          const selectedLabel = focusedItem?.item?.completion?.label;

          if (selectedLabel) {
            console.log("[ExpressionMonaco] Selected suggestion:", selectedLabel);
            setSelectedSuggestionLabel(selectedLabel);
          } else {
            setSelectedSuggestionLabel("");
          }
        };

        // Poll for changes (Monaco doesn't expose events for this)
        const interval = setInterval(checkSuggestWidget, 100);

        // Cleanup interval on unmount
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (editor as any)._suggestWidgetInterval = interval;
      }
    } catch (error) {
      console.warn("[ExpressionMonaco] Could not access suggest widget:", error);
    }

    // Check model language
    const model = editor.getModel();
    if (model) {
      console.log("[ExpressionMonaco] Model language:", model.getLanguageId());
      console.log("[ExpressionMonaco] Model URI:", model.uri.toString());
    }

    // Register context for this specific model
    if (model && onCompletionContext) {
      setModelContext(model.uri.toString(), onCompletionContext);
    }

    // Initial suggestions update
    updateSuggestions(editor);

    // Set focus to editor after mount and position cursor inside {{ }}
    setTimeout(() => {
      editor.focus();

      // If value contains {{  }} (with spaces), position cursor between them
      const model = editor.getModel();
      if (model) {
        const text = model.getValue();
        const match = text.match(/\{\{\s\s\}\}/);
        if (match && match.index !== undefined) {
          // Position cursor between the two spaces
          const offset = match.index + 3; // After "{{ "
          const position = model.getPositionAt(offset);
          editor.setPosition(position);
          // Trigger autocomplete
          setTimeout(() => {
            editor.trigger("keyboard", "editor.action.triggerSuggest", {});
          }, 100);
        }
      }
    }, 100);

    // Keep suggest widget open by re-triggering when it closes
    try {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const suggestController = (editor as any).getContribution("editor.contrib.suggestController");
      if (suggestController) {
        // Watch for widget state changes and re-open if closed inside {{ }}
        const keepSuggestOpen = () => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const widget = (suggestController as any)?.widget?.value;
          const isVisible = widget?.state === 1; // 0 = hidden, 1 = visible

          if (!isVisible) {
            const position = editor.getPosition();
            if (!position) return;

            const model = editor.getModel();
            if (!model) return;

            const lineContent = model.getLineContent(position.lineNumber);
            const textBeforeCursor = lineContent.substring(0, position.column - 1);

            // Check if inside {{ }}
            const lastOpenBrace = textBeforeCursor.lastIndexOf("{{");
            const lastCloseBrace = textBeforeCursor.lastIndexOf("}}");
            const isInsideExpression =
              lastOpenBrace !== -1 && (lastCloseBrace === -1 || lastOpenBrace > lastCloseBrace);

            if (isInsideExpression) {
              // Re-trigger suggest
              setTimeout(() => {
                editor.trigger("auto-suggest", "editor.action.triggerSuggest", {});
              }, 50);
            }
          }
        };

        // Poll to check widget state
        const keepOpenInterval = setInterval(keepSuggestOpen, 200);
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (editor as any)._keepSuggestOpenInterval = keepOpenInterval;
      }
    } catch (error) {
      console.warn("[ExpressionMonaco] Could not set up keep-suggest-open:", error);
    }
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      const editor = editorRef.current;
      if (editor) {
        // Clear model context
        const model = editor.getModel();
        if (model) {
          clearModelContext(model.uri.toString());
        }

        // Clear suggest widget polling interval
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const interval = (editor as any)._suggestWidgetInterval as number | undefined;
        if (interval) {
          clearInterval(interval);
        }

        // Clear keep-suggest-open interval
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const keepOpenInterval = (editor as any)._keepSuggestOpenInterval as number | undefined;
        if (keepOpenInterval) {
          clearInterval(keepOpenInterval);
        }
      }
    };
  }, []);

  const updateHeight = (editor: Monaco.editor.IStandaloneCodeEditor) => {
    const contentHeight = editor.getContentHeight();
    const newHeight = Math.min(Math.max(contentHeight, MIN_HEIGHT), MAX_HEIGHT);
    setHeight(newHeight);
    // Update total height (editor + preview with minHeight 60px + gap)
    setTotalLeftHeight(newHeight + 60 + 4); // 4px for gap
  };

  const handleInsertExpression = () => {
    if (!editorRef.current) return;

    const position = editorRef.current.getPosition();
    if (!position) return;

    const model = editorRef.current.getModel();
    if (!model) return;

    // Get current line text
    const lineContent = model.getLineContent(position.lineNumber);

    // Check if cursor is inside {{ }}
    const textBeforeCursor = lineContent.substring(0, position.column - 1);

    const openBracesBeforeCursor = (textBeforeCursor.match(/\{\{/g) || []).length;
    const closeBracesBeforeCursor = (textBeforeCursor.match(/\}\}/g) || []).length;
    const isInsideBraces = openBracesBeforeCursor > closeBracesBeforeCursor;

    let insertColumn = position.column;

    // If inside {{ }}, insert at the end of line
    if (isInsideBraces) {
      insertColumn = lineContent.length + 1;
    }

    const range = {
      startLineNumber: position.lineNumber,
      startColumn: insertColumn,
      endLineNumber: position.lineNumber,
      endColumn: insertColumn,
    };

    editorRef.current.executeEdits("insert-expression", [
      {
        range,
        text: "{{  }}",
        forceMoveMarkers: true,
      },
    ]);

    // Move cursor inside {{ }} (between the two spaces)
    const newPosition = {
      lineNumber: position.lineNumber,
      column: insertColumn + 3, // Position after "{{ "
    };

    editorRef.current.setPosition(newPosition);
    editorRef.current.focus();

    // Trigger autocomplete automatically
    setTimeout(() => {
      editorRef.current?.trigger("keyboard", "editor.action.triggerSuggest", {});
    }, 100);
  };

  // Suggestions are now read-only text hints, no click handling needed

  return (
    <div className="flex gap-2">
      {/* Left column: Editor + Preview (2/3 width) */}
      <div className="flex-1 space-y-1" style={{ minWidth: 0 }}>
        {/* Editor */}
        <div className="relative">
          <div style={{ height: `${height}px` }}>
            <Editor
              height="100%"
              language="expression-template"
              value={value}
              onChange={(newValue) => onChange(newValue || "")}
              theme={getExpressionTheme(isDark)}
              beforeMount={handleBeforeMount}
              onMount={handleEditorDidMount}
              options={{
                minimap: { enabled: false },
                fontSize: 13,
                lineNumbers: "off",
                scrollBeyondLastLine: false,
                automaticLayout: true,
                tabSize: 2,
                wordWrap: "on",
                wrappingIndent: "same",
                lineDecorationsWidth: 0,
                lineNumbersMinChars: 0,
                glyphMargin: false,
                folding: false,
                scrollbar: {
                  vertical: height >= MAX_HEIGHT ? "auto" : "hidden",
                  horizontal: "hidden",
                  verticalScrollbarSize: 8,
                },
                overviewRulerLanes: 0,
                hideCursorInOverviewRuler: true,
                overviewRulerBorder: false,
                // Enable all suggestions
                wordBasedSuggestions: "currentDocument",
                quickSuggestions: true,
                suggestOnTriggerCharacters: true,
                acceptSuggestionOnEnter: "on",
                tabCompletion: "on",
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

          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleInsertExpression}
                className={`absolute bottom-2 right-2 h-6 w-6 p-0 z-10 ${
                  isDark ? "hover:bg-[#3e3e3e]" : "hover:bg-gray-100"
                }`}
              >
                <Code className="h-3 w-3" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              <p>Insert expression {"{{  }}"}</p>
            </TooltipContent>
          </Tooltip>
        </div>

        {/* Preview */}
        {previewElement}
      </div>

      {/* Right column: Suggestions panel (1/3 width) */}
      <div
        className={`w-1/3 border-l overflow-y-scroll ${
          isDark ? "border-[#3e3e3e] bg-[#1e1e1e] text-gray-300" : "border-gray-200 bg-white text-gray-700"
        }`}
        style={{ maxHeight: `${totalLeftHeight}px` }}
      >
        <div className="p-2 text-xs">
          {(() => {
            // If a suggestion is selected in Monaco widget, try to show its documentation
            if (selectedSuggestionLabel) {
              // First check if it's in our current suggestions
              const matchingSuggestion = suggestions.find((s) => s.label === selectedSuggestionLabel);
              if (matchingSuggestion?.documentation) {
                return (
                  <div className="p-3">
                    <div className={`text-sm leading-relaxed ${isDark ? "text-gray-200" : "text-gray-800"}`}>
                      {String(matchingSuggestion.documentation)
                        .split("\n")
                        .map((line, i) => (
                          <React.Fragment key={`${matchingSuggestion.label}-line-${i}`}>
                            {line}
                            {i < String(matchingSuggestion.documentation).split("\n").length - 1 && <br />}
                          </React.Fragment>
                        ))}
                    </div>
                  </div>
                );
              }

              // If not found, try to get documentation for global variables/objects
              const globalDoc = getDocumentationForLabel(selectedSuggestionLabel);
              if (globalDoc) {
                return (
                  <div className="p-3">
                    <div className={`text-sm leading-relaxed ${isDark ? "text-gray-200" : "text-gray-800"}`}>
                      {globalDoc.documentation.split("\n").map((line, i) => (
                        <React.Fragment key={`${globalDoc.label}-line-${i}`}>
                          {line}
                          {i < globalDoc.documentation.split("\n").length - 1 && <br />}
                        </React.Fragment>
                      ))}
                    </div>
                  </div>
                );
              }
            }

            // Otherwise show all suggestions for current context
            return suggestions.length > 0 ? (
              <div className="space-y-3">
                {suggestions.slice(0, 20).map((suggestion, index) => (
                  <div key={`${suggestion.label}-${index}`} className="p-2">
                    <div className="font-mono font-medium text-sm mb-1">{suggestion.label}</div>
                    {suggestion.documentation && (
                      <div className={`text-xs leading-relaxed ${isDark ? "text-gray-400" : "text-gray-500"}`}>
                        {String(suggestion.documentation)
                          .split("\n")
                          .map((line, i) => (
                            <React.Fragment key={`${suggestion.label}-line-${i}`}>
                              {line}
                              {i < String(suggestion.documentation).split("\n").length - 1 && <br />}
                            </React.Fragment>
                          ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-3">
                <div className={`text-sm leading-relaxed ${isDark ? "text-gray-400" : "text-gray-600"}`}>
                  {tips[currentTipIndex]}
                </div>
              </div>
            );
          })()}
        </div>
      </div>
    </div>
  );
};
