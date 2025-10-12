import Editor, { type OnMount } from "@monaco-editor/react";
import { ChevronDown, ChevronRight, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useHotkeys } from "react-hotkeys-hook";
import { HiOutlineMapPin } from "react-icons/hi2";
import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { configApi, type N8nWorkflow } from "@/api/config";
import { CONFIG_API_URL, CORE_API_URL } from "@/config/api";
import type { useLocalHistory } from "@/hooks/useLocalHistory";
import { getAllNodeOutputs, getExecutedNodes } from "@/utils/executionContext";
import { createNodePatch } from "@/utils/patchWorkflow";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../ui/alert-dialog";
import { Button } from "../ui/button";
import { InlineEdit } from "../ui/inline-edit";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../ui/select";
import { type ExecutionContextData, ExpressionEditor } from "./ExpressionEditor";
import { FilterParameter } from "./FilterParameter";
import "./NodeEditor.css";

// Workflow selector component for ExecuteWorkflow node
interface WorkflowSelectorProps {
  value: string;
  onChange: (value: string) => void;
  isDark?: boolean;
  onNavigate?: () => void; // Called before navigating to close the NodeEditor
  currentWorkflowId?: string; // For passing parent workflow info
  currentWorkflowName?: string;
}

const WorkflowSelector: React.FC<WorkflowSelectorProps> = ({
  value,
  onChange,
  isDark,
  onNavigate,
  currentWorkflowId,
  currentWorkflowName,
}) => {
  const [workflows, setWorkflows] = useState<N8nWorkflow[]>([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    const loadWorkflows = async () => {
      try {
        // Load all workflows (for now, later we can filter by belongsTo)
        const allWorkflows = await configApi.getWorkflows();
        setWorkflows(allWorkflows);
      } catch (error) {
        console.error("Failed to load workflows:", error);
      } finally {
        setLoading(false);
      }
    };
    loadWorkflows();
  }, []);

  const handleGoToSubflow = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (value && currentWorkflowId) {
        onNavigate?.(); // Close NodeEditor before navigating
        navigate(`/flows/${value}`, {
          state: {
            parentWorkflowId: currentWorkflowId,
            parentWorkflowName: currentWorkflowName,
          },
        });
      }
    },
    [value, navigate, onNavigate, currentWorkflowId, currentWorkflowName],
  );

  if (loading) {
    return (
      <div className={`text-xs px-2 py-1 ${isDark ? "text-gray-400" : "text-gray-500"}`}>Loading workflows...</div>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger className="w-full">
          <SelectValue placeholder="Select workflow..." />
        </SelectTrigger>
        <SelectContent className="z-[200]">
          {workflows.map((workflow) => (
            <SelectItem key={workflow.id} value={workflow.id}>
              {workflow.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {value && (
        <button
          type="button"
          onClick={handleGoToSubflow}
          className="flex-shrink-0 w-8 h-8 rounded bg-blue-500 hover:bg-blue-600 text-white flex items-center justify-center transition-colors font-bold text-lg"
          title="Go to subflow"
        >
          →
        </button>
      )}
    </div>
  );
};

// Recursive parameter form component
interface ParameterFormProps {
  parameters: Record<string, any>;
  defaults?: Record<string, any>;
  properties?: Array<{
    name: string;
    type: string;
    displayName?: string;
    options?: Array<{ name: string; value: any; description?: string }>;
    [key: string]: any;
  }>;
  onChange: (path: string, value: any) => void;
  prefix?: string;
  isDark?: boolean;
  executionContext?: ExecutionContextData;
  onNavigateToSubflow?: () => void; // For WorkflowSelector to close NodeEditor before navigating
  workflowId?: string; // Current workflow ID for navigation state
  workflowName?: string; // Current workflow name for navigation state
}

const ParameterForm: React.FC<ParameterFormProps> = ({
  parameters,
  defaults = {},
  properties = [],
  onChange,
  prefix = "",
  isDark = false,
  executionContext,
  onNavigateToSubflow,
  workflowId,
  workflowName,
}) => {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const toggleCollapse = (key: string) => {
    setCollapsed((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Memoize propertyDefaults to avoid recalculating on every render
  const propertyDefaults = useMemo(() => {
    return properties.reduce(
      (acc, prop) => {
        if (prop.default !== undefined && prop.name !== "name") {
          acc[prop.name] = prop.default;
        }
        return acc;
      },
      {} as Record<string, any>,
    );
  }, [properties]);

  const renderField = (key: string, value: any, path: string) => {
    // Skip 'name' field - it's edited in the header
    if (key === "name" && !prefix) {
      return null;
    }

    // Get default value for this field from properties (not description.defaults)
    const defaultValue = propertyDefaults[key];
    const isModified = defaultValue !== undefined && JSON.stringify(value) !== JSON.stringify(defaultValue);

    // Find property definition to check for options
    const property = properties.find((p) => p.name === key);
    const hasOptions = property?.type === "options" && property?.options && property.options.length > 0;

    // Use displayName if available, otherwise use key
    const displayLabel = property?.displayName || key;

    // Notice type - informational text with HTML support
    if (property?.type === "notice") {
      return (
        <div key={path} className="space-y-1">
          {/* eslint-disable-next-line react/no-danger */}
          <div
            className={`text-xs p-3 rounded ${isDark ? "bg-blue-900/20 text-blue-300 border border-blue-800" : "bg-blue-50 text-blue-700 border border-blue-200"} [&_a]:underline [&_a]:font-medium ${isDark ? "[&_a]:text-blue-400 [&_a]:hover:text-blue-300" : "[&_a]:text-blue-600 [&_a]:hover:text-blue-800"}`}
            // biome-ignore lint/security/noDangerouslySetInnerHtml: no user content
            dangerouslySetInnerHTML={{ __html: property.displayName || "" }}
          />
        </div>
      );
    }

    // Filter type - use FilterParameter component
    if (property?.type === "filter") {
      // Получаем схему операторов из typeOptions.filter.operatorsSchema
      const operatorsSchema = property?.typeOptions?.filter?.operatorsSchema;

      return (
        <div key={path} className="space-y-1">
          <label className={`text-xs font-medium ${isDark ? "text-gray-200" : "text-gray-700"}`}>{displayLabel}</label>
          <FilterParameter
            value={value || { conditions: [], combinator: "and", options: { caseSensitive: true } }}
            onChange={(newValue) => onChange(path, newValue)}
            operatorsSchema={operatorsSchema}
            isDark={isDark}
            executionContext={executionContext}
          />
        </div>
      );
    }

    // fixedCollection - show as JSON for now
    if (property?.type === "fixedCollection") {
      return (
        <div key={path} className="space-y-1">
          <label className={`text-xs font-medium ${isDark ? "text-gray-200" : "text-gray-700"}`}>
            {displayLabel}
            <span className={`ml-2 text-xs ${isDark ? "text-yellow-400" : "text-yellow-600"}`}>
              (type: fixedCollection - not yet supported)
            </span>
          </label>
          <div
            className={`text-xs ${isDark ? "text-gray-300 bg-[#1E1E1E]" : "text-gray-500 bg-gray-100"} font-mono p-2 rounded`}
          >
            {JSON.stringify(value, null, 2)}
          </div>
        </div>
      );
    }

    // Object or Array - render as collapsible section
    if (value && typeof value === "object" && !Array.isArray(value)) {
      const isCollapsed = collapsed[path];

      // For collection type, extract nested properties from options
      const nestedProperties =
        property?.type === "collection" && property?.options
          ? property.options.map((opt: any) => ({
              name: opt.value || opt.name,
              displayName: opt.name,
              type: opt.type,
              default: opt.default,
              options: opt.options,
              description: opt.description,
            }))
          : [];

      // Build defaults object from nested properties
      const nestedDefaults =
        nestedProperties.length > 0
          ? Object.fromEntries(nestedProperties.map((p: any) => [p.name, p.default]))
          : typeof defaultValue === "object" && !Array.isArray(defaultValue)
            ? defaultValue
            : {};

      return (
        <div key={path} className="space-y-2">
          <button
            type="button"
            onClick={() => toggleCollapse(path)}
            className={`flex items-center gap-1 text-xs font-medium ${isDark ? "text-gray-200 hover:text-white" : "text-gray-700 hover:text-blue-600"}`}
          >
            {isCollapsed ? <ChevronRight className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            {displayLabel}
          </button>
          {!isCollapsed && (
            <div className={`ml-4 pl-3 border-l-2 ${isDark ? "border-[#3e3e3e]" : "border-gray-300"} space-y-3`}>
              <ParameterForm
                parameters={value}
                defaults={nestedDefaults}
                properties={nestedProperties.length > 0 ? nestedProperties : properties}
                onChange={onChange}
                prefix={path}
                isDark={isDark}
                executionContext={executionContext}
                onNavigateToSubflow={onNavigateToSubflow}
                workflowId={workflowId}
                workflowName={workflowName}
              />
            </div>
          )}
        </div>
      );
    }

    // Array - render as JSON for now (could be enhanced with array editor)
    if (Array.isArray(value)) {
      return (
        <div key={path} className="space-y-1">
          <label className={`text-xs font-medium ${isDark ? "text-gray-200" : "text-gray-700"}`}>{displayLabel}</label>
          <div
            className={`text-xs ${isDark ? "text-gray-300 bg-[#1E1E1E]" : "text-gray-500 bg-gray-100"} font-mono p-2 rounded`}
          >
            {JSON.stringify(value, null, 2)}
          </div>
        </div>
      );
    }

    // Primitive values
    return (
      <div key={path} className="space-y-1">
        {typeof value === "boolean" ? (
          <label
            className={`flex items-center gap-2 cursor-pointer text-xs font-medium ${isDark ? "text-gray-200" : "text-gray-700"}`}
          >
            <input
              type="checkbox"
              checked={value}
              onChange={(e) => onChange(path, e.target.checked)}
              className="rounded cursor-pointer"
            />
            {displayLabel}
            {isModified && (
              <span
                className={`text-xs ${isDark ? "text-blue-400" : "text-blue-600"}`}
                title={`Default: ${JSON.stringify(defaultValue)}`}
              >
                (modified)
              </span>
            )}
            {defaultValue !== undefined && !isModified && (
              <span className={`text-xs ${isDark ? "text-gray-500" : "text-gray-400"}`}>(default)</span>
            )}
          </label>
        ) : (
          <>
            <label
              className={`text-xs font-medium ${isDark ? "text-gray-200" : "text-gray-700"} flex items-center gap-2`}
            >
              {displayLabel}
              {isModified && (
                <span
                  className={`text-xs ${isDark ? "text-blue-400" : "text-blue-600"}`}
                  title={`Default: ${JSON.stringify(defaultValue)}`}
                >
                  (modified)
                </span>
              )}
              {defaultValue !== undefined && !isModified && (
                <span className={`text-xs ${isDark ? "text-gray-500" : "text-gray-400"}`}>(default)</span>
              )}
            </label>
            {typeof value === "number" ? (
              <input
                type="number"
                value={value}
                onChange={(e) => onChange(path, Number(e.target.value))}
                placeholder={defaultValue !== undefined ? `Default: ${defaultValue}` : undefined}
                className={`w-full px-2 py-1 text-sm border rounded ${isDark ? "border-[#3e3e3e] bg-[#1E1E1E] text-white" : "border-gray-300 bg-white text-gray-900"}`}
              />
            ) : typeof value === "string" ? (
              (() => {
                // Check if this is an options field (select)
                if (hasOptions && property?.options) {
                  // Radix Select doesn't support empty string values
                  // Map empty strings to a special placeholder value
                  const EMPTY_PLACEHOLDER = "__n8n_empty__";

                  // Convert current value: "" -> placeholder
                  const selectValue = value === "" ? EMPTY_PLACEHOLDER : value;

                  return (
                    <Select
                      value={selectValue}
                      onValueChange={(newValue) => {
                        // Convert back: placeholder -> ""
                        const actualValue = newValue === EMPTY_PLACEHOLDER ? "" : newValue;
                        onChange(path, actualValue);
                      }}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue
                          placeholder={defaultValue !== undefined ? `Default: ${defaultValue}` : "Select..."}
                        />
                      </SelectTrigger>
                      <SelectContent className="z-[200]">
                        {property.options.map((option) => {
                          // Convert empty value to placeholder
                          const optionValue = option.value === "" ? EMPTY_PLACEHOLDER : option.value;
                          return (
                            <SelectItem key={optionValue} value={optionValue}>
                              {option.name}
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>
                  );
                }

                // Special handling for workflowId parameter in ExecuteWorkflow node
                // Load workflows dynamically from config server
                if (key === "workflowId" && property?.typeOptions?.loadWorkflowOptions) {
                  return (
                    <WorkflowSelector
                      value={value}
                      onChange={(newValue) => onChange(path, newValue)}
                      isDark={isDark}
                      onNavigate={onNavigateToSubflow}
                      currentWorkflowId={workflowId}
                      currentWorkflowName={workflowName}
                    />
                  );
                }

                // Use ExpressionEditor for string parameters (except jsCode which is handled separately)
                // jsCode is already handled in the main editor, so it won't appear here in ParameterForm
                return (
                  <ExpressionEditor
                    value={value}
                    onChange={(newValue) => onChange(path, newValue)}
                    executionContext={executionContext}
                    isDark={isDark}
                    placeholder={defaultValue !== undefined ? `Default: ${defaultValue}` : undefined}
                  />
                );
              })()
            ) : (
              <div
                className={`text-xs ${isDark ? "text-gray-300 bg-[#1E1E1E]" : "text-gray-500 bg-gray-100"} font-mono p-2 rounded`}
              >
                {JSON.stringify(value)}
              </div>
            )}
          </>
        )}
      </div>
    );
  };

  // Merge parameters with defaults from properties to show all available fields
  const shouldMerge = !prefix || Object.keys(propertyDefaults).length > 0;
  const allFields = shouldMerge
    ? { ...propertyDefaults, ...parameters } // Merge property defaults with parameters
    : parameters; // For nested objects without property defaults, use only actual parameters

  return (
    <>
      {Object.entries(allFields).map(([key, value]) => {
        const path = prefix ? `${prefix}.${key}` : key;
        return renderField(key, value, path);
      })}
    </>
  );
};

interface NodeEditorProps {
  node: {
    id: string;
    name: string;
    type: string;
    parameters?: Record<string, any>;
    input?: any;
    output?: Array<
      Array<{
        json?: {
          metadata?: {
            parserError?: {
              message: string;
              rawOutput?: string;
            };
            [key: string]: any;
          };
          [key: string]: any;
        };
        [key: string]: any;
      }>
    >;
    error?: { message: string; stack?: string };
  } | null;
  workflowId: string;
  onClose: () => void;
  localHistory?: ReturnType<typeof useLocalHistory>;
  executionMode?: {
    executionId: string;
    workflowId: string;
  };
  executionData?: {
    nodeStates: Array<{
      node_id: string;
      node_name: string;
      status: string;
      input_data?: string;
      output_data?: string;
      error_message?: string;
    }>;
  };
  readonly?: boolean;
  workflowData?: any; // Pass workflow directly (for readonly mode)
}

export const NodeEditor: React.FC<NodeEditorProps> = ({
  node,
  workflowId,
  onClose,
  localHistory,
  executionMode,
  executionData,
  readonly = false,
  workflowData = null,
}) => {
  const [parameters, setParameters] = useState<Record<string, any>>({});
  const [originalParameters, setOriginalParameters] = useState<Record<string, any>>({});
  const [defaults, setDefaults] = useState<Record<string, any>>({});
  const [properties, setProperties] = useState<Array<any>>([]);
  const [loading, setLoading] = useState(true);
  const editorRef = useRef<any>(null);
  const monacoRef = useRef<any>(null);
  const [errorDialogOpen, setErrorDialogOpen] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [discardDialogOpen, setDiscardDialogOpen] = useState(false);
  const [saveDialogOpen, setSaveDialogOpen] = useState(false); // For "Save or Discard" on backdrop click
  const [jsonCollapsed, setJsonCollapsed] = useState(true); // Collapse JSON panel by default for non-code nodes
  const [nodeName, setNodeName] = useState(node?.name || "");
  const [workflow, setWorkflow] = useState<any>(null); // Store workflow to access pinData

  // Detect system theme
  const isDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;

  // Check if there are unsaved changes
  const isDirty = JSON.stringify(parameters) !== JSON.stringify(originalParameters);

  useEffect(() => {
    if (!node) return;
    setNodeName(node.name);

    // Load node data and defaults from config API
    const loadNode = async () => {
      try {
        // Load workflow to access pinData
        if (workflowData) {
          // Use provided workflow data (for readonly mode)
          setWorkflow(workflowData);
        } else {
          // Load from API
          const workflowRes = await fetch(`${CONFIG_API_URL}/configs/${workflowId}`);
          if (workflowRes.ok) {
            const workflowDataFromAPI = await workflowRes.json();
            setWorkflow(workflowDataFromAPI);
          }
        }

        // Load node parameters
        const nodeRes = await fetch(`${CONFIG_API_URL}/configs/${workflowId}/nodes/${node.id}`);
        if (nodeRes.ok) {
          const nodeData = await nodeRes.json();
          const initialParams = nodeData.parameters || {};
          setParameters(initialParams);
          setOriginalParameters(initialParams);
        }

        // Load node defaults and properties from Core API
        const defaultsRes = await fetch(`${CORE_API_URL}/nodes/${encodeURIComponent(node.type)}/defaults`);
        if (defaultsRes.ok) {
          const defaultsData = await defaultsRes.json();
          const nodeDefaults = defaultsData.defaults || {};
          const nodeProperties = defaultsData.properties || [];

          setDefaults(nodeDefaults);
          setProperties(nodeProperties);
        }
      } catch (err) {
        console.error("Failed to load node:", err);
      } finally {
        setLoading(false);
      }
    };

    loadNode();
  }, [node, workflowId, workflowData]);

  // Rename handler
  const handleRename = useCallback(
    async (newName: string) => {
      if (!node || newName === node.name || !newName.trim()) return;

      const trimmedName = newName.trim();
      const url = `${CONFIG_API_URL}/configs/${workflowId}/nodes/${node.id}`;
      const payload = { name: trimmedName };

      console.log("Renaming node:", { url, payload });

      try {
        const response = await fetch(url, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        if (!response.ok) {
          const errorText = await response.text();
          throw new Error(`HTTP ${response.status}: ${errorText}`);
        }

        // Update local state
        setNodeName(trimmedName);

        // Record patch to history
        if (localHistory) {
          const patch = createNodePatch(node.id, "name", node.name, trimmedName);
          console.log("[NodeEditor] Creating name patch:", patch);
          localHistory.addPatch(patch);
        }
      } catch (err) {
        console.error("Failed to rename node:", err);
        setErrorMessage(`Ошибка переименования: ${err instanceof Error ? err.message : String(err)}`);
        setErrorDialogOpen(true);
        // Revert to original name on error
        setNodeName(node.name);
      }
    },
    [node, workflowId, localHistory],
  );

  // Save handler
  const handleSave = useCallback(async () => {
    if (!node || !isDirty) return;

    const url = `${CONFIG_API_URL}/configs/${workflowId}/nodes/${node.id}`;
    const payload = {
      parameters,
    };

    console.log("Saving node:", { url, payload });

    try {
      const response = await fetch(url, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`HTTP ${response.status}: ${errorText}`);
      }

      setOriginalParameters(parameters); // Mark as saved
      // Don't close modal after save
    } catch (err) {
      console.error("Failed to save node:", err);
      setErrorMessage(`Ошибка сохранения: ${err instanceof Error ? err.message : String(err)}`);
      setErrorDialogOpen(true);
    }
  }, [node, workflowId, parameters, isDirty]);

  // CMD+S / CTRL+S - Save (don't close modal)
  useHotkeys(
    "mod+s",
    (e) => {
      e.preventDefault();
      if (isDirty) {
        handleSave();
      }
    },
    { enableOnFormTags: true },
    [isDirty, handleSave],
  );

  // CMD+ESC / CTRL+ESC - Close with confirmation if dirty
  useHotkeys(
    "mod+escape",
    (e) => {
      e.preventDefault();

      if (isDirty) {
        setDiscardDialogOpen(true);
      } else {
        onClose();
      }
    },
    { enableOnFormTags: true },
    [onClose, isDirty],
  );

  const handleDiscardChanges = () => {
    setDiscardDialogOpen(false);
    onClose();
  };

  // Confirm discard in dialog: Cmd+Backspace
  useHotkeys(
    "mod+backspace",
    (e) => {
      e.preventDefault();
      if (discardDialogOpen) {
        handleDiscardChanges();
      }
    },
    { enableOnFormTags: true },
    [discardDialogOpen],
  );

  const handleBackdropClick = (e: React.MouseEvent) => {
    // Only close if clicking the backdrop itself
    if (e.target === e.currentTarget) {
      if (isDirty) {
        // Show "Save or Discard" dialog for backdrop click
        setSaveDialogOpen(true);
      } else {
        onClose();
      }
    }
  };

  const handleSaveAndClose = async () => {
    setSaveDialogOpen(false);
    await handleSave();
    onClose();
  };

  const handleDiscardAndClose = () => {
    setSaveDialogOpen(false);
    onClose();
  };

  const handleEditorDidMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;

    // Prevent Enter from bubbling up to parent handlers
    const editorDomNode = editor.getDomNode();
    if (editorDomNode) {
      editorDomNode.addEventListener(
        "keydown",
        (e: KeyboardEvent) => {
          if (e.key === "Enter") {
            e.stopPropagation();
          }
        },
        { capture: true },
      );
    }

    // Add markdown formatting commands for StickyNote
    if (isStickyNote) {
      // Cmd+B - Bold
      editor.addAction({
        id: "markdown-bold",
        label: "Toggle Bold",
        keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyB],
        run: (ed) => {
          const selection = ed.getSelection();
          if (!selection) return;

          const text = ed.getModel()?.getValueInRange(selection);
          if (text) {
            const isBold = text.startsWith("**") && text.endsWith("**");
            const newText = isBold ? text.slice(2, -2) : `**${text}**`;
            ed.executeEdits("", [
              {
                range: selection,
                text: newText,
              },
            ]);
          }
        },
      });

      // Cmd+I - Italic
      editor.addAction({
        id: "markdown-italic",
        label: "Toggle Italic",
        keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyI],
        run: (ed) => {
          const selection = ed.getSelection();
          if (!selection) return;

          const text = ed.getModel()?.getValueInRange(selection);
          if (text) {
            const isItalic = text.startsWith("*") && text.endsWith("*") && !text.startsWith("**");
            const newText = isItalic ? text.slice(1, -1) : `*${text}*`;
            ed.executeEdits("", [
              {
                range: selection,
                text: newText,
              },
            ]);
          }
        },
      });

      // Auto-continue lists on Enter - use onDidChangeModelContent to detect newlines
      let lastLineCount = editor.getModel()?.getLineCount() || 0;

      editor.onDidChangeModelContent(() => {
        const model = editor.getModel();
        if (!model) return;

        const currentLineCount = model.getLineCount();

        // Detect if a new line was added
        if (currentLineCount > lastLineCount) {
          const position = editor.getPosition();
          if (!position) return;

          // Check previous line for list pattern
          const prevLineNumber = position.lineNumber - 1;
          if (prevLineNumber >= 1) {
            const prevLineContent = model.getLineContent(prevLineNumber);
            const currentLineContent = model.getLineContent(position.lineNumber);

            // Only auto-continue if current line is empty
            if (currentLineContent.trim() === "") {
              // Check for unordered list (-, *, +)
              const unorderedMatch = prevLineContent.match(/^(\s*)([-*+])\s+(.*)$/);
              if (unorderedMatch) {
                const [, indent, bullet, content] = unorderedMatch;

                // If previous line is empty (just bullet), remove bullet from prev line
                if (!content.trim()) {
                  editor.executeEdits("", [
                    {
                      range: {
                        startLineNumber: prevLineNumber,
                        startColumn: 1,
                        endLineNumber: prevLineNumber,
                        endColumn: prevLineContent.length + 1,
                      },
                      text: indent,
                    },
                  ]);
                } else {
                  // Continue list
                  const newText = `${indent}${bullet} `;
                  editor.executeEdits("", [
                    {
                      range: {
                        startLineNumber: position.lineNumber,
                        startColumn: 1,
                        endLineNumber: position.lineNumber,
                        endColumn: 1,
                      },
                      text: newText,
                    },
                  ]);
                  editor.setPosition({
                    lineNumber: position.lineNumber,
                    column: newText.length + 1,
                  });
                }
                lastLineCount = currentLineCount;
                return;
              }

              // Check for ordered list (1., 2., etc.)
              const orderedMatch = prevLineContent.match(/^(\s*)(\d+)\.\s+(.*)$/);
              if (orderedMatch) {
                const [, indent, num, content] = orderedMatch;

                // If previous line is empty (just number), remove number from prev line
                if (!content.trim()) {
                  editor.executeEdits("", [
                    {
                      range: {
                        startLineNumber: prevLineNumber,
                        startColumn: 1,
                        endLineNumber: prevLineNumber,
                        endColumn: prevLineContent.length + 1,
                      },
                      text: indent,
                    },
                  ]);
                } else {
                  // Continue list with incremented number
                  const nextNum = parseInt(num) + 1;
                  const newText = `${indent}${nextNum}. `;
                  editor.executeEdits("", [
                    {
                      range: {
                        startLineNumber: position.lineNumber,
                        startColumn: 1,
                        endLineNumber: position.lineNumber,
                        endColumn: 1,
                      },
                      text: newText,
                    },
                  ]);
                  editor.setPosition({
                    lineNumber: position.lineNumber,
                    column: newText.length + 1,
                  });
                }
                lastLineCount = currentLineCount;
                return;
              }
            }
          }
        }

        lastLineCount = currentLineCount;
      });
    }
  };

  // Update parameters from Monaco editor
  const handleMonacoChange = (value: string | undefined) => {
    if (!value) return;
    try {
      const parsed = JSON.parse(value);
      setParameters(parsed);
    } catch (err) {
      // Invalid JSON, don't update
    }
  };

  // Update nested parameter from form using path (e.g. "options.timeout" or "config.api.key")
  const handleFormChange = (path: string, value: any) => {
    setParameters((prev) => {
      const keys = path.split(".");
      const newParams = JSON.parse(JSON.stringify(prev)); // Deep clone
      let current = newParams;

      // Navigate to the parent of the target key and get old value
      let oldCurrent = prev;
      for (let i = 0; i < keys.length - 1; i++) {
        if (!current[keys[i]]) current[keys[i]] = {};
        current = current[keys[i]];
        if (oldCurrent && typeof oldCurrent === "object") {
          oldCurrent = oldCurrent[keys[i]];
        }
      }

      // Get old value for patch
      const oldValue = oldCurrent && typeof oldCurrent === "object" ? oldCurrent[keys[keys.length - 1]] : undefined;

      // Set the new value
      current[keys[keys.length - 1]] = value;

      // Record patch to history
      if (localHistory && node) {
        const patch = createNodePatch(node.id, `parameters.${path}`, oldValue, value);
        localHistory.addPatch(patch);
      }

      return newParams;
    });
  };

  // Build execution context for ExpressionEditor
  const expressionExecutionContext: ExecutionContextData | undefined = useMemo(() => {
    if (!node || !workflow) return undefined;

    // Use node.input directly - it contains INPUT of current node = OUTPUT of previous node
    let prevNodeOutput: Record<string, any> | undefined;

    // Extract prevNodeOutput from node.input
    if (node.input && Array.isArray(node.input)) {
      // node.input can be in two formats:
      // 1. [{json: {...}, pairedItem: {...}}] (from WebSocket)
      // 2. [[{json: {...}, pairedItem: {...}}]] (from execution data)

      let firstItem;
      if (Array.isArray(node.input[0])) {
        // Format 2: nested array
        firstItem = node.input[0][0];
      } else {
        // Format 1: flat array
        firstItem = node.input[0];
      }

      if (firstItem?.json) {
        prevNodeOutput = firstItem.json;
      }
    }

    // Get all node outputs for $node['Name'] access
    const allNodeOutputs = getAllNodeOutputs(workflow, executionData);

    return {
      workflow,
      currentNode: node,
      prevNodeOutput,
      executedNodes: getExecutedNodes(node, workflow),
      pinData: workflow.pinData,
      allNodeOutputs,
    };
  }, [node, workflow, executionData, executionMode]);

  // Get display output for UI (outside useMemo for rendering)
  // Priority: node.output (real-time) > executionData (viewing execution) > pinData (pinned)
  let displayOutput = node?.output;

  // If in execution mode and no real-time output, load from executionData
  if (!displayOutput && executionMode && executionData && node) {
    const nodeState = executionData.nodeStates.find((state) => state.node_name === node.name);
    if (nodeState?.output_data) {
      try {
        displayOutput = JSON.parse(nodeState.output_data);
      } catch (err) {
        console.error("Failed to parse execution output:", err);
      }
    }
  }

  // Fallback to pinData
  if (!displayOutput) {
    displayOutput = workflow?.pinData?.[node?.name || ""];
  }

  // Pin data handler
  const handlePinData = useCallback(async () => {
    if (!node || !displayOutput) return;

    const url = `${CONFIG_API_URL}/configs/${workflowId}?partial=true`;

    try {
      // Update pinData (use node.output if available, otherwise keep existing pinData)
      const updatedPinData = {
        ...workflow?.pinData,
        [node.name]: node.output || displayOutput,
      };

      // Save to server with partial=true
      const response = await fetch(url, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pinData: updatedPinData }),
      });

      if (!response.ok) throw new Error(`HTTP ${response.status}`);

      // Update local workflow state
      setWorkflow((prev: any) => ({
        ...prev,
        pinData: updatedPinData,
      }));

      toast.success(`Pinned output data for "${node.name}"`);
    } catch (err) {
      console.error("Failed to pin data:", err);
      toast.error(`Failed to pin data: ${err instanceof Error ? err.message : String(err)}`);
    }
  }, [node, workflow, displayOutput, workflowId]);

  // Pin to workflow from execution mode
  const handlePinToWorkflow = useCallback(async () => {
    if (!node || !executionMode || !displayOutput) return;

    const url = `${CORE_API_URL}/api/executions/${executionMode.executionId}/pin-node`;

    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nodeName: node.name,
          workflowId: executionMode.workflowId,
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || `HTTP ${response.status}`);
      }

      const result = await response.json();
      toast.success(result.message || `Pinned output to workflow for "${node.name}"`);

      // Reload workflow to get updated pinData
      const workflowRes = await fetch(`${CONFIG_API_URL}/configs/${workflowId}`);
      if (workflowRes.ok) {
        const workflowData = await workflowRes.json();
        setWorkflow(workflowData);
      }
    } catch (err) {
      console.error("Failed to pin to workflow:", err);
      toast.error(`Failed to pin: ${err instanceof Error ? err.message : String(err)}`);
    }
  }, [node, executionMode, displayOutput, workflowId]);

  // Unpin from workflow
  const handleUnpinFromWorkflow = useCallback(async () => {
    if (!node || !workflow) return;

    const url = `${CONFIG_API_URL}/configs/${workflowId}?partial=true`;

    try {
      // Remove pinData for this node
      const updatedPinData = { ...(workflow.pinData || {}) };
      delete updatedPinData[node.name];

      const response = await fetch(url, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pinData: updatedPinData,
        }),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      toast.success(`Unpinned data from "${node.name}"`);

      // Update local workflow state
      setWorkflow({
        ...workflow,
        pinData: updatedPinData,
      });
    } catch (err) {
      console.error("Failed to unpin from workflow:", err);
      toast.error(`Failed to unpin: ${err instanceof Error ? err.message : String(err)}`);
    }
  }, [node, workflow, workflowId]);

  if (!node) return null;

  // Check if this is a code node (has jsCode parameter)
  const isCodeNode = parameters.jsCode !== undefined || node.type === "n8n-nodes-base.code";
  const isStickyNote = node.type === "n8n-nodes-base.stickyNote";

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm flex items-center justify-center"
      onClick={handleBackdropClick}
    >
      <div className={`${isDark ? "bg-[#252525]" : "bg-white"} rounded-lg shadow-xl w-[95vw] h-[90vh] flex flex-col`}>
        {/* Header */}
        <div
          className={`flex items-center justify-between px-6 py-4 border-b ${isDark ? "border-[#3e3e3e]" : "border-gray-200"}`}
        >
          <div>
            {readonly ? (
              <h1 className={`text-xl font-semibold ${isDark ? "text-white" : "text-gray-900"}`}>{nodeName}</h1>
            ) : (
              <InlineEdit
                value={nodeName}
                onChange={handleRename}
                className={`text-xl font-semibold ${isDark ? "text-white" : "text-gray-900"}`}
                minWidth={100}
                maxWidth={600}
              />
            )}
            <p className={`text-sm ${isDark ? "text-gray-400" : "text-gray-500"}`}>{node.type}</p>
          </div>
          <div className="flex gap-2">
            <Button onClick={handleSave} variant="default" disabled={loading || !isDirty}>
              Save {isDirty && "*"}
            </Button>
            <Button onClick={onClose} variant="ghost" size="icon">
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Monaco Editor with settings panel */}
        <div className="flex-1 overflow-hidden">
          {loading ? (
            <div className="flex items-center justify-center h-full text-gray-500">Loading...</div>
          ) : isStickyNote ? (
            /* Sticky Note - Special Layout: Content Editor + Floating Color Palette */
            <div className="h-full flex flex-col relative">
              {/* Content Editor (Full height) */}
              <div className="flex-1 flex flex-col">
                <div
                  className={`px-4 py-2 border-b ${isDark ? "border-[#3e3e3e] bg-[#252525]" : "border-gray-200 bg-gray-100"}`}
                >
                  <h3 className={`text-xs font-semibold ${isDark ? "text-gray-400" : "text-gray-600"}`}>CONTENT</h3>
                </div>
                <div className="flex-1">
                  <Editor
                    height="100%"
                    defaultLanguage="markdown"
                    value={parameters.content || ""}
                    onChange={(value) => handleFormChange("content", value || "")}
                    theme={isDark ? "vs-dark" : "vs"}
                    onMount={handleEditorDidMount}
                    options={{
                      minimap: { enabled: false },
                      fontSize: 14,
                      lineNumbers: "on",
                      roundedSelection: true,
                      scrollBeyondLastLine: false,
                      automaticLayout: true,
                      tabSize: 2,
                      wordWrap: "on",
                      // Allow Enter key to work normally
                      acceptSuggestionOnEnter: "on",
                      // Ensure editor can handle keyboard input
                      readOnly: false,
                      domReadOnly: false,
                    }}
                  />
                </div>
              </div>

              {/* Color Palette - Floating bottom-right */}
              <div className="sticky-color-palette">
                {/* Random color button - first position (top-left) */}
                <button
                  type="button"
                  onClick={() => {
                    const randomIndex = [0, 2, 3, 4, 5, 6, 7][Math.floor(Math.random() * 7)];
                    handleFormChange("color", randomIndex);
                  }}
                  className="sticky-color-button random"
                  title="Random color"
                >
                  🎲
                </button>
                {/* Row 1: Yellow, Orange, Red | Row 2: Grey, Green, Blue, Purple */}
                {[
                  { stickyIndex: 0, drawingColor: "#FFD700" }, // Yellow
                  { stickyIndex: 2, drawingColor: "#FF8C00" }, // Orange
                  { stickyIndex: 3, drawingColor: "#FF4444" }, // Red
                  { stickyIndex: 7, drawingColor: "#888888" }, // Grey
                  { stickyIndex: 4, drawingColor: "#00D084" }, // Green
                  { stickyIndex: 5, drawingColor: "#4DA6FF" }, // Blue
                  { stickyIndex: 6, drawingColor: "#B366FF" }, // Purple
                ].map(({ stickyIndex, drawingColor }) => {
                  const isSelected = (parameters.color ?? 0) === stickyIndex;
                  return (
                    <button
                      key={`color-${stickyIndex}-${drawingColor}`}
                      type="button"
                      onClick={() => handleFormChange("color", stickyIndex)}
                      className={`sticky-color-button ${isSelected ? "selected" : ""}`}
                      style={{ background: drawingColor }}
                    />
                  );
                })}
              </div>
            </div>
          ) : (
            <PanelGroup direction="horizontal">
              {/* Left Sidebar - Input */}
              <Panel defaultSize={20} minSize={15} maxSize={40}>
                <div className={`h-full flex flex-col ${isDark ? "bg-[#1E1E1E]" : "bg-gray-50"}`}>
                  <div
                    className={`px-4 py-2 border-b ${isDark ? "border-[#3e3e3e] bg-[#252525]" : "border-gray-200 bg-gray-100"}`}
                  >
                    <h3 className={`text-xs font-semibold ${isDark ? "text-gray-400" : "text-gray-600"}`}>INPUT</h3>
                  </div>
                  <div className="flex-1 overflow-auto">
                    <Editor
                      height="100%"
                      defaultLanguage="json"
                      value={node.input ? JSON.stringify(node.input, null, 2) : "// No input data"}
                      theme={isDark ? "vs-dark" : "vs"}
                      options={{
                        readOnly: true,
                        minimap: { enabled: false },
                        fontSize: 12,
                        lineNumbers: "off",
                        scrollBeyondLastLine: false,
                        automaticLayout: true,
                        folding: true,
                        foldingStrategy: "indentation",
                      }}
                    />
                  </div>
                </div>
              </Panel>

              <PanelResizeHandle
                className={`w-1 ${isDark ? "bg-[#3e3e3e] hover:bg-[#505050]" : "bg-gray-300 hover:bg-blue-500"} transition-colors`}
              />

              {/* Center - Code Editor or Parameters Editor & Settings */}
              <Panel defaultSize={60} minSize={30}>
                {isCodeNode ? (
                  /* Code Node - Code Editor + Settings */
                  <PanelGroup direction="vertical">
                    {/* Top - JavaScript Code Editor */}
                    <Panel defaultSize={70} minSize={40}>
                      <div className="h-full flex flex-col">
                        <div
                          className={`px-4 py-2 border-b ${isDark ? "border-[#3e3e3e] bg-[#252525]" : "border-gray-200 bg-gray-100"}`}
                        >
                          <h3 className={`text-xs font-semibold ${isDark ? "text-gray-400" : "text-gray-600"}`}>
                            CODE
                          </h3>
                        </div>
                        <div className="flex-1">
                          <Editor
                            height="100%"
                            defaultLanguage="javascript"
                            value={parameters.jsCode || ""}
                            onChange={(value) => handleFormChange("jsCode", value || "")}
                            theme={isDark ? "vs-dark" : "vs"}
                            onMount={handleEditorDidMount}
                            options={{
                              minimap: { enabled: true },
                              fontSize: 14,
                              lineNumbers: "on",
                              roundedSelection: true,
                              scrollBeyondLastLine: false,
                              automaticLayout: true,
                              tabSize: 2,
                              quickSuggestions: true,
                              suggestOnTriggerCharacters: true,
                            }}
                          />
                        </div>
                      </div>
                    </Panel>

                    <PanelResizeHandle
                      className={`h-1 ${isDark ? "bg-[#3e3e3e] hover:bg-[#505050]" : "bg-gray-300 hover:bg-blue-500"} transition-colors`}
                    />

                    {/* Bottom - Settings Form */}
                    <Panel defaultSize={30} minSize={15}>
                      <div className={`h-full flex flex-col ${isDark ? "bg-[#2a2a2a]" : "bg-gray-50"}`}>
                        <div
                          className={`px-4 py-2 border-b ${isDark ? "border-[#3e3e3e] bg-[#252525]" : "border-gray-200 bg-gray-100"}`}
                        >
                          <h3 className={`text-xs font-semibold ${isDark ? "text-gray-400" : "text-gray-600"}`}>
                            SETTINGS
                          </h3>
                        </div>
                        <div className="flex-1 overflow-auto p-4 space-y-3">
                          {/* Filter out jsCode from both parameters and defaults for code nodes */}
                          <ParameterForm
                            parameters={Object.fromEntries(
                              Object.entries(parameters).filter(([key]) => key !== "jsCode"),
                            )}
                            defaults={Object.fromEntries(Object.entries(defaults).filter(([key]) => key !== "jsCode"))}
                            properties={properties.filter((p) => p.name !== "jsCode")}
                            onChange={handleFormChange}
                            isDark={isDark}
                            executionContext={expressionExecutionContext}
                            onNavigateToSubflow={onClose}
                            workflowId={workflowId}
                            workflowName={workflow?.name}
                          />
                        </div>
                      </div>
                    </Panel>
                  </PanelGroup>
                ) : (
                  /* Other Nodes - Parameters JSON + Settings Form */
                  <div className="h-full flex flex-col">
                    {/* JSON Panel - Collapsible Header */}
                    <div
                      className={`border-b ${isDark ? "border-[#3e3e3e] bg-[#252525]" : "border-gray-200 bg-gray-100"}`}
                    >
                      <button
                        type="button"
                        onClick={() => setJsonCollapsed(!jsonCollapsed)}
                        className={`w-full px-4 py-2 flex items-center gap-2 hover:${isDark ? "bg-[#2a2a2a]" : "bg-gray-200"} transition-colors`}
                      >
                        {jsonCollapsed ? <ChevronRight className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                        <h3 className={`text-xs font-semibold ${isDark ? "text-gray-400" : "text-gray-600"}`}>
                          SETTINGS (JSON)
                        </h3>
                      </button>
                    </div>

                    {/* JSON Editor - Shown when expanded */}
                    {!jsonCollapsed && (
                      <div className="flex-shrink-0" style={{ height: "40%" }}>
                        <Editor
                          height="100%"
                          defaultLanguage="json"
                          value={JSON.stringify(parameters, null, 2)}
                          onChange={handleMonacoChange}
                          theme={isDark ? "vs-dark" : "vs"}
                          onMount={handleEditorDidMount}
                          options={{
                            minimap: { enabled: false },
                            fontSize: 13,
                            lineNumbers: "on",
                            roundedSelection: true,
                            scrollBeyondLastLine: false,
                            automaticLayout: true,
                            tabSize: 2,
                            quickSuggestions: true,
                            suggestOnTriggerCharacters: true,
                          }}
                        />
                      </div>
                    )}

                    {/* Settings Form - Always visible */}
                    <div
                      className={`flex-1 flex flex-col ${isDark ? "bg-[#2a2a2a]" : "bg-gray-50"} ${!jsonCollapsed ? `border-t ${isDark ? "border-[#3e3e3e]" : "border-gray-200"}` : ""}`}
                    >
                      <div
                        className={`px-4 py-2 border-b ${isDark ? "border-[#3e3e3e] bg-[#252525]" : "border-gray-200 bg-gray-100"}`}
                      >
                        <h3 className={`text-xs font-semibold ${isDark ? "text-gray-400" : "text-gray-600"}`}>
                          SETTINGS
                        </h3>
                      </div>
                      <div className="flex-1 overflow-auto p-4 space-y-3">
                        <ParameterForm
                          parameters={parameters}
                          defaults={defaults}
                          properties={properties}
                          onChange={handleFormChange}
                          isDark={isDark}
                          executionContext={expressionExecutionContext}
                          onNavigateToSubflow={onClose}
                          workflowId={workflowId}
                          workflowName={workflow?.name}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </Panel>

              <PanelResizeHandle
                className={`w-1 ${isDark ? "bg-[#3e3e3e] hover:bg-[#505050]" : "bg-gray-300 hover:bg-blue-500"} transition-colors`}
              />

              {/* Right Sidebar - Output & Errors */}
              <Panel defaultSize={20} minSize={15} maxSize={40}>
                <PanelGroup direction="vertical">
                  {/* Output Panel */}
                  <Panel
                    defaultSize={node.error || displayOutput?.[0]?.[0]?.json?.metadata?.parserError ? 50 : 100}
                    minSize={30}
                  >
                    <div className={`h-full flex flex-col ${isDark ? "bg-[#1E1E1E]" : "bg-gray-50"}`}>
                      <div
                        className={`px-4 py-2 border-b flex items-center justify-between ${isDark ? "border-[#3e3e3e] bg-[#252525]" : "border-gray-200 bg-gray-100"}`}
                      >
                        <h3 className={`text-xs font-semibold ${isDark ? "text-gray-400" : "text-gray-600"}`}>
                          OUTPUT
                          {!node.output && displayOutput && (
                            <span
                              className={`ml-2 text-xs font-normal ${isDark ? "text-purple-400" : "text-purple-600"}`}
                            >
                              (pinned)
                            </span>
                          )}
                        </h3>
                        {/* Pin/Unpin Workflow button */}
                        {displayOutput &&
                          (workflow?.pinData?.[node.name] ? (
                            <button
                              type="button"
                              onClick={handleUnpinFromWorkflow}
                              className={`flex items-center gap-1 px-2 py-1 rounded text-xs transition-colors ${isDark ? "hover:bg-[#3e3e3e] text-purple-400 hover:text-purple-300" : "hover:bg-gray-200 text-purple-600 hover:text-purple-700"}`}
                              title="Remove pinned data from workflow"
                            >
                              <HiOutlineMapPin size={14} />
                              <span>Unpin from Workflow</span>
                            </button>
                          ) : !readonly && executionMode ? (
                            <button
                              type="button"
                              onClick={handlePinToWorkflow}
                              className={`flex items-center gap-1 px-2 py-1 rounded text-xs transition-colors ${isDark ? "hover:bg-[#3e3e3e] text-gray-400 hover:text-green-400" : "hover:bg-gray-200 text-gray-600 hover:text-green-600"}`}
                              title="Pin this output data to workflow"
                            >
                              <HiOutlineMapPin size={14} />
                              <span>Pin to Workflow</span>
                            </button>
                          ) : null)}
                      </div>
                      <div className="flex-1 overflow-auto">
                        <Editor
                          height="100%"
                          defaultLanguage="json"
                          value={displayOutput ? JSON.stringify(displayOutput, null, 2) : "// No output data"}
                          theme={isDark ? "vs-dark" : "vs"}
                          options={{
                            readOnly: true,
                            minimap: { enabled: false },
                            fontSize: 12,
                            lineNumbers: "off",
                            scrollBeyondLastLine: false,
                            automaticLayout: true,
                            folding: true,
                            foldingStrategy: "indentation",
                          }}
                        />
                      </div>
                    </div>
                  </Panel>

                  {/* Errors Panel - show if there's a node error OR parser error */}
                  {(node.error || displayOutput?.[0]?.[0]?.json?.metadata?.parserError) && (
                    <>
                      <PanelResizeHandle
                        className={`h-1 ${isDark ? "bg-[#3e3e3e] hover:bg-[#505050]" : "bg-gray-300 hover:bg-blue-500"} transition-colors`}
                      />
                      <Panel defaultSize={50} minSize={20}>
                        <div className={`h-full flex flex-col ${isDark ? "bg-[#2a1010]" : "bg-red-50"}`}>
                          <div
                            className={`px-4 py-2 border-b ${isDark ? "border-red-900/50 bg-red-900/20" : "border-red-200 bg-red-100"}`}
                          >
                            <h3 className={`text-xs font-semibold ${isDark ? "text-red-400" : "text-red-700"}`}>
                              ERRORS
                            </h3>
                          </div>
                          <div className="flex-1 overflow-auto p-4">
                            <div className={`${isDark ? "text-red-300" : "text-red-900"}`}>
                              {/* Show node execution error */}
                              {node.error && (
                                <>
                                  <div className="font-semibold mb-2">{node.error.message}</div>
                                  {node.error.stack && (
                                    <details className="mt-2">
                                      <summary className="text-xs cursor-pointer hover:underline">Stack trace</summary>
                                      <pre
                                        className={`mt-2 text-xs overflow-x-auto ${isDark ? "text-red-400" : "text-red-800"}`}
                                      >
                                        {node.error.stack}
                                      </pre>
                                    </details>
                                  )}
                                </>
                              )}

                              {/* Show parser error */}
                              {displayOutput?.[0]?.[0]?.json?.metadata?.parserError && (
                                <>
                                  {node.error && (
                                    <hr className={`my-4 ${isDark ? "border-red-900/50" : "border-red-200"}`} />
                                  )}
                                  <div className="font-semibold mb-2">
                                    {displayOutput[0][0].json.metadata.parserError.message}
                                  </div>
                                  {displayOutput[0][0].json.metadata.parserError.rawOutput && (
                                    <details className="mt-2" open>
                                      <summary className="text-xs cursor-pointer hover:underline">
                                        Raw output from agent
                                      </summary>
                                      <pre
                                        className={`mt-2 text-xs overflow-x-auto ${isDark ? "text-red-400 bg-[#1a0000] p-2 rounded" : "text-red-800 bg-red-100 p-2 rounded"}`}
                                      >
                                        {displayOutput[0][0].json.metadata.parserError.rawOutput}
                                      </pre>
                                    </details>
                                  )}
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      </Panel>
                    </>
                  )}
                </PanelGroup>
              </Panel>
            </PanelGroup>
          )}
        </div>
      </div>

      {/* Error Dialog */}
      <AlertDialog open={errorDialogOpen} onOpenChange={setErrorDialogOpen}>
        <AlertDialogContent className="z-[150]">
          <AlertDialogHeader>
            <AlertDialogTitle>Error</AlertDialogTitle>
            <AlertDialogDescription>{errorMessage}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction>OK</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Discard Changes Dialog */}
      {/* Dialog for ESC key - Discard or Cancel */}
      <AlertDialog open={discardDialogOpen} onOpenChange={setDiscardDialogOpen}>
        <AlertDialogContent className="z-[150]">
          <AlertDialogHeader>
            <AlertDialogTitle>Unsaved Changes</AlertDialogTitle>
            <AlertDialogDescription>You have unsaved changes. Discard changes and close?</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDiscardChanges}>Discard Changes</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Dialog for backdrop click - Save or Discard */}
      <AlertDialog open={saveDialogOpen} onOpenChange={setSaveDialogOpen}>
        <AlertDialogContent className="z-[150]">
          <AlertDialogHeader>
            <AlertDialogTitle>Save Changes?</AlertDialogTitle>
            <AlertDialogDescription>You have unsaved changes. Save before closing?</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={handleDiscardAndClose}>Don't Save</AlertDialogCancel>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleSaveAndClose}>Save</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
