/** biome-ignore-all lint/a11y/noStaticElementInteractions: does not matter here */
import { type JSX, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useHotkeys } from "react-hotkeys-hook";
import { useParams, useNavigate } from "react-router-dom";
import { useLocalStorage } from "react-use";
import { toast } from "sonner";
import { useLayout } from "@/components/Layout";
import { useLocalHistory } from "@/hooks/useLocalHistory";
import { useOperationHistory } from "@/hooks/useOperationHistory";
import * as selection from "@/store/selection";
import { revertPatch, applyPatch, createNodePatch, createRootPatch } from "@/utils/patchWorkflow";
import { generateUniqueNodeName, generateUniqueNodeNameFromExisting } from "@/utils/nodeNames";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useExecutionWebSocket } from "@/hooks/useExecutionWebSocket";
import { useConfigWebSocket } from "@/hooks/useConfigWebSocket";
import { useDragConnection, type PortType } from "@/hooks/useDragConnection";
import { cn } from "@/lib/utils";
import { useFlow, useGitStatus, useAddNode } from "@/store/flows";
import { useQueryClient } from "@tanstack/react-query";
import { configApi } from "@/api/config";
import { CONFIG_API_URL, CORE_API_URL } from "@/config/api";
import { AIAgentNode } from "../../components/app/AIAgentNode";
import { BasicNode } from "../../components/app/BasicNode";
import { ConnectionLine } from "../../components/app/ConnectionLine";
import { NodeEditor } from "../../components/app/NodeEditor";
import { StickyNote } from "../../components/app/StickyNote";
import { SubConnectionLine } from "../../components/app/SubConnectionLine";
import { SubNode } from "../../components/app/SubNode";
import { AgentIterationPanel } from "../../components/AgentIterationPanel";
import { NodesPalette } from "../../components/app/NodesPalette";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import BottomToolbar from "./components/BottomToolbar";
import { FlowEditorToolbar } from "./FlowEditorToolbar";
import { DrawingLayer } from "../../components/drawing/DrawingLayer";
import type { DrawingStroke, DrawingText } from "../../types/drawings";
import { useDrawingTool, COLOR_TO_STICKY_INDEX } from "../../hooks/useDrawingTool";
import { SimpleContextMenu } from "./components/SimpleContextMenu";
import { HotkeysDialog } from "./components/HotkeysDialog";
import { ExtractToSubflowDialog } from "./components/ExtractToSubflowDialog";
import { extractToSubflow, validateSubflowExtraction } from "@/utils/extractToSubflow";

import "./FlowEditor.css";

const SUBNODE_HEIGHT = 40;

// Pure function outside component - no re-creation on every render
function getNodeVariant(
  nodeType: string,
): "Webhook" | "Code" | "HTTP" | "If" | "Switch" | "Wait" | "Telegram" | "Default" {
  switch (nodeType) {
    case "n8n-nodes-base.code":
      return "Code";
    case "n8n-nodes-base.httpRequest":
      return "HTTP";
    case "n8n-nodes-base.if":
      return "If";
    case "n8n-nodes-base.switch":
      return "Switch";
    case "n8n-nodes-base.wait":
      return "Wait";
    case "n8n-nodes-base.telegram":
      return "Telegram";
    default:
      return nodeType.includes("webhook") ? "Webhook" : "Default";
  }
}

// Pure function to determine subnode type from node type
// Tool nodes: contain "Tool" (e.g., .braveSearchTool, .toolCode)
// Model nodes: contain "Chat" or "Model" (e.g., .lmChatOpenRouter)
// Parser nodes: contain "Parser" (EXCEPT outputParserStructured which renders as BasicNode)
function getSubNodeType(nodeType: string, parameters?: any): "tool" | "model" | "parser" | undefined {
  // outputParserStructured renders as BasicNode with special ports, not SubNode
  if (nodeType === "@n8n/n8n-nodes-langchain.outputParserStructured") {
    return undefined;
  }

  // Check if node is langchain node (but not agent)
  if (nodeType.startsWith("@n8n/n8n-nodes-langchain.") && nodeType !== "@n8n/n8n-nodes-langchain.agent") {
    // Determine subnode type based on type string
    if (nodeType.includes("Parser")) {
      return "parser";
    } else if (nodeType.includes("Chat") || nodeType.includes("Model")) {
      return "model";
    } else {
      return "tool";
    }
  }

  // Check if node has toolName parameter (additional subnode indicator)
  if (parameters?.toolName) {
    // Determine subnode type based on type string
    if (nodeType.includes("Parser")) {
      return "parser";
    } else if (nodeType.includes("Chat") || nodeType.includes("Model")) {
      return "model";
    } else {
      return "tool";
    }
  }

  // Fallback to type-based detection
  if (nodeType.includes("Tool")) {
    return "tool";
  } else if (nodeType.includes("Chat") || nodeType.includes("Model")) {
    return "model";
  } else if (nodeType.includes("Parser")) {
    return "parser";
  }
  return undefined;
}

interface FlowEditorProps {
  readonly?: boolean;
  workflowData?: any; // Override workflow data (for execution viewer)
  executionData?: {
    nodeStates: Array<{
      id?: number;
      node_id: string;
      node_name: string;
      status: string;
      input_data?: string;
      output_data?: string;
      error_message?: string;
      error_stack?: string;
    }>;
  };
  executionMode?: {
    executionId: string;
    workflowId: string;
  };
}

export const FlowEditor: React.FC<FlowEditorProps> = ({
  readonly = false,
  workflowData,
  executionData,
  executionMode,
}) => {
  const { flowId } = useParams<{ flowId: string }>();
  const navigate = useNavigate();
  const { sidebarCollapsed, setSidebarCollapsed, setAppBarLeftContent, setAppBarRightContent } = useLayout();

  const { data: loadedWorkflow } = useFlow(flowId || "");
  const { data: gitStatus } = useGitStatus(flowId);
  const queryClient = useQueryClient();

  // Use provided workflowData or loaded workflow
  const workflow = workflowData || loadedWorkflow;

  // WebSocket for config updates (auto-reload workflow when changed)
  useConfigWebSocket({ workflowId: flowId });

  // WebSocket for execution status updates (only for live executions)
  const { getNodeStatus: getNodeStatusWS, getNodeData: getNodeDataWS, lastMessage } = useExecutionWebSocket();

  // Create functions that use executionData if in readonly mode, otherwise use WebSocket
  const getNodeStatus = (nodeId: string): string => {
    if (executionData?.nodeStates) {
      // Get the last state for this node (most recent by created_at or id)
      const nodeStates = executionData.nodeStates.filter((state) => state.node_id === nodeId);
      if (nodeStates.length > 0) {
        // Sort by id (descending) to get the most recent state
        const latestState = nodeStates.sort((a, b) => (b.id || 0) - (a.id || 0))[0];
        return latestState.status;
      }
      return "idle";
    }
    return getNodeStatusWS(nodeId);
  };

  const getNodeData = (nodeId: string): any => {
    if (executionData?.nodeStates) {
      // Get the last state for this node with output data
      const nodeStates = executionData.nodeStates.filter((state) => state.node_id === nodeId);
      if (nodeStates.length > 0) {
        const latestState = nodeStates.sort((a, b) => (b.id || 0) - (a.id || 0))[0];

        let input = null;
        let output = null;
        let error = null;

        if (latestState.input_data) {
          try {
            input = JSON.parse(latestState.input_data);
          } catch (e) {
            console.warn("Failed to parse input_data:", e);
          }
        }

        if (latestState.output_data) {
          try {
            output = JSON.parse(latestState.output_data);
          } catch (e) {
            console.warn("Failed to parse output_data:", e);
          }
        }

        if (latestState.error_message) {
          error = {
            message: latestState.error_message,
            stack: latestState.error_stack,
          };
        }

        return { input, output, error };
      }
      return null;
    }
    return getNodeDataWS(nodeId);
  };

  // Track current execution ID for agent iterations
  const [currentExecutionId, setCurrentExecutionId] = useState<string | null>(null);
  const [showAgentPanel, setShowAgentPanel] = useState(false);

  // Auto-open AgentIterationPanel when workflow execution starts or on snapshot
  useEffect(() => {
    if (lastMessage?.type === "workflow.execution.started") {
      const execId = lastMessage.executionId;
      console.log("[AgentPanel] Workflow execution started:", execId);

      // Check if workflow has AI Agent nodes
      const hasAgentNodes = workflow?.nodes?.some((node: any) => node.type === "@n8n/n8n-nodes-langchain.agent");

      if (hasAgentNodes && execId) {
        // Always update to the latest executionId (for re-runs)
        console.log("[AgentPanel] Opening panel for execution:", execId);
        setCurrentExecutionId(execId);
        setShowAgentPanel(true);
      }
    } else if (lastMessage?.type === "execution.state.snapshot" && lastMessage.executionId) {
      // On page reload, we get snapshot with existing execution
      // Only set executionId if we don't have one yet
      if (!currentExecutionId) {
        console.log("[AgentPanel] Restoring execution from snapshot:", lastMessage.executionId);
        setCurrentExecutionId(lastMessage.executionId);
      }
    }
  }, [lastMessage, workflow]);

  // Update workflow nodes with outputs from WebSocket execution data
  useEffect(() => {
    if (!lastMessage || !workflow || !flowId) return;

    // Only process node execution finished messages
    if (lastMessage.type === "node.execution.finished" || lastMessage.type === "node.execution.pinned") {
      const nodeId = lastMessage.nodeId;
      const output = lastMessage.output;

      // Find the node in workflow
      const nodeIndex = workflow.nodes.findIndex((n: any) => n.id === nodeId);
      if (nodeIndex === -1) {
        return;
      }

      // Update the node's output field
      const updatedNodes = [...workflow.nodes];
      updatedNodes[nodeIndex] = {
        ...updatedNodes[nodeIndex],
        output,
      };

      const updatedWorkflow = {
        ...workflow,
        nodes: updatedNodes,
      };

      // Update React Query cache directly (don't trigger API call)
      queryClient.setQueryData(["workflow", flowId], updatedWorkflow);
    }
  }, [lastMessage, workflow, flowId, queryClient]);

  // Canvas ref for native event listeners
  const canvasRef = useRef<HTMLDivElement>(null);
  const mainCanvasRef = useRef<HTMLDivElement>(null);

  // Local history for undo/redo
  const localHistory = useLocalHistory();

  // Track AI operations and convert to LocalPatch
  useOperationHistory({
    workflow,
    localHistory,
  });

  // Clear history and reset pan when switching workflows
  useEffect(() => {
    if (flowId) {
      console.log("[FlowEditor] Clearing history for flowId:", flowId);
      localHistory.clear();
      setHasInitializedPan(false); // Reset pan initialization to trigger re-centering
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flowId]); // Only depend on flowId, not localHistory

  // Track canvas dimensions for DrawingLayer
  const [canvasDimensions, setCanvasDimensions] = useState({ width: window.innerWidth, height: window.innerHeight });

  useEffect(() => {
    const updateDimensions = () => {
      if (mainCanvasRef.current) {
        setCanvasDimensions({
          width: mainCanvasRef.current.clientWidth,
          height: mainCanvasRef.current.clientHeight,
        });
      }
    };

    updateDimensions();
    window.addEventListener("resize", updateDimensions);
    return () => window.removeEventListener("resize", updateDimensions);
  }, []);

  // Use signals directly for selection (no local state)
  // Ensure we always have a Set (defensive programming)
  const selectedNodes: Set<string> = selection.selectedNodeIds.value instanceof Set
    ? selection.selectedNodeIds.value
    : new Set<string>();
  const selectedConnections: Set<string> = selection.selectedConnectionIds.value instanceof Set
    ? selection.selectedConnectionIds.value
    : new Set<string>();
  const setSelectedNodes = (nodes: Set<string> | ((prev: Set<string>) => Set<string>)) => {
    if (typeof nodes === 'function') {
      selection.selectedNodeIds.value = nodes(selection.selectedNodeIds.value);
    } else {
      selection.selectedNodeIds.value = nodes;
    }
  };
  const setSelectedConnections = (connections: Set<string> | ((prev: Set<string>) => Set<string>)) => {
    if (typeof connections === 'function') {
      selection.selectedConnectionIds.value = connections(selection.selectedConnectionIds.value);
    } else {
      selection.selectedConnectionIds.value = connections;
    }
  };

  // Sync workflow to selection store
  useEffect(() => {
    if (workflow) {
      console.log('[FlowEditor] Syncing workflow to selection store:', workflow.id, workflow.name);
      const nodeIds = workflow.nodes.map(n => n.id);
      selection.setActiveWorkflow(workflow.id || null, workflow.name || null, nodeIds);
    }

    // Clear workflow info when component unmounts
    return () => {
      console.log('[FlowEditor] Clearing workflow from selection store');
      selection.setActiveWorkflow(null, null, []);
    };
  }, [workflow?.id, workflow?.name]);

  // Last mouse position in canvas coordinates (for paste)
  const [lastMouseCanvasPos, setLastMouseCanvasPos] = useState<{ x: number; y: number } | null>(null);

  // Hovered connection for hover effect
  const [hoveredConnection, setHoveredConnection] = useState<string | null>(null);

  // Connection under context menu cursor
  const [contextMenuConnection, setContextMenuConnection] = useState<string | null>(null);

  // Node editor (opened on double-click)
  const [selectedNode, setSelectedNode] = useState<{
    id: string;
    name: string;
    type: string;
    parameters?: Record<string, any>;
    input?: any;
    output?: any;
    error?: { message: string; stack?: string };
  } | null>(null);

  // Delete confirmation dialog
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);

  // Error dialog
  const [deleteErrorDialogOpen, setDeleteErrorDialogOpen] = useState(false);
  const [deleteErrorMessage, setDeleteErrorMessage] = useState("");

  // Commit state (shared with toolbar)
  const [commitState, setCommitState] = useState<"idle" | "loading" | "editing">("idle");
  const [commitMessage, setCommitMessage] = useState("");

  // Nodes palette state
  const [nodesPaletteOpen, setNodesPaletteOpen] = useState(false);
  const addNodeMutation = useAddNode();

  // Flow history state
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);

  // Use ref to track current state for hotkey checks (to avoid race conditions)
  const isHistoryOpenRef = useRef(false);

  const handleHistoryOpenChange = useCallback((open: boolean) => {
    if (open) {
      // When opening, update immediately
      isHistoryOpenRef.current = true;
    } else {
      // When closing, delay slightly to let Esc event propagate first
      setTimeout(() => {
        isHistoryOpenRef.current = false;
      }, 10);
    }
    setIsHistoryOpen(open);
  }, []);

  // Saved selection for context menu (to preserve multi-selection)
  const [savedSelection, setSavedSelection] = useState<Set<string> | null>(null);

  // Hotkeys dialog state
  const [hotkeysDialogOpen, setHotkeysDialogOpen] = useState(false);

  // Extract to Subflow dialog state
  const [extractToSubflowDialogOpen, setExtractToSubflowDialogOpen] = useState(false);
  const [extractToSubflowError, setExtractToSubflowError] = useState<string | null>(null);
  const [extractToSubflowNodeIds, setExtractToSubflowNodeIds] = useState<string[]>([]);

  // Node metadata cache (outputs, inputs, etc.)
  const [nodeMetadata, setNodeMetadata] = useState<Record<string, { outputs?: string[]; inputs?: string[] }>>({});

  // Load node metadata when workflow changes
  useEffect(() => {
    if (!workflow?.nodes) return;

    const nodeTypes = new Set(workflow.nodes.map((node: any) => node.type));

    // Load metadata for all unique node types
    Promise.all(
      Array.from(nodeTypes).map(async (nodeType) => {
        if (nodeMetadata[nodeType]) return null; // Already loaded

        try {
          const res = await fetch(`${CORE_API_URL}/nodes/${encodeURIComponent(nodeType)}/defaults`);
          if (!res.ok) return null;

          const data = await res.json();
          return { nodeType, outputs: data.outputs || [], inputs: data.inputs || [] };
        } catch (err) {
          console.warn(`Failed to load metadata for ${nodeType}:`, err);
          return null;
        }
      }),
    ).then((results) => {
      const newMetadata: Record<string, { outputs?: string[]; inputs?: string[] }> = {};
      for (const result of results) {
        if (result) {
          newMetadata[result.nodeType] = { outputs: result.outputs, inputs: result.inputs };
        }
      }

      if (Object.keys(newMetadata).length > 0) {
        setNodeMetadata((prev) => ({ ...prev, ...newMetadata }));
      }
    });
  }, [workflow?.nodes, nodeMetadata]);

  // Save handler (shared with toolbar and hotkey)
  const handleSave = useCallback(async () => {
    const hasChanges = gitStatus?.hasChanges ?? false;
    if (!hasChanges && commitState === "idle") {
      return; // Nothing to save
    }

    if (commitState === "editing") {
      // Approve commit
      try {
        await configApi.approveCommit(commitMessage);
        toast.success("Changes committed successfully");
        setCommitState("idle");
        setCommitMessage("");
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Failed to commit");
      }
    } else {
      // Prepare commit
      setCommitState("loading");
      try {
        const result = await configApi.prepareCommit();
        setCommitMessage(result.message);
        setCommitState("editing");
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Failed to prepare commit");
        setCommitState("idle");
      }
    }
  }, [commitState, commitMessage, gitStatus]);

  // Cancel commit handler
  const handleCancelCommit = useCallback(async () => {
    await configApi.cancelCommit();
    setCommitState("idle");
    setCommitMessage("");
  }, []);

  // Track last click time for double-click detection
  const lastClickTimeRef = useRef<{ [nodeId: string]: number }>({});

  // Previous sidebar state for restoration
  const [prevSidebarState, setPrevSidebarState] = useState(false);

  // Collapse sidebar when editor opens, restore when closed
  useEffect(() => {
    if (selectedNode) {
      setPrevSidebarState(sidebarCollapsed);
      setSidebarCollapsed(true);
    } else {
      setSidebarCollapsed(prevSidebarState);
    }
  }, [selectedNode]);

  // Hovered webhook node for play button
  const [hoveredWebhook, setHoveredWebhook] = useState<string | null>(null);

  // Hovered executeWorkflow node for "go to subflow" button
  const [hoveredExecuteWorkflow, setHoveredExecuteWorkflow] = useState<string | null>(null);

  // Pan/zoom state
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);

  // Track if currently transforming (pan/zoom) for CSS optimization
  const [isTransforming, setIsTransforming] = useState(false);
  const transformTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Cleanup transform timeout on unmount
  useEffect(() => {
    return () => {
      if (transformTimeoutRef.current) {
        clearTimeout(transformTimeoutRef.current);
      }
    };
  }, []);

  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [hasInitializedPan, setHasInitializedPan] = useState(false);

  // Cursor mode: "pan" (default) or "select"
  const [cursorMode, setCursorMode] = useState<"pan" | "select">("pan");

  // Drawing tool state
  const { activeTool, setActiveTool } = useDrawingTool();

  // When drawing tool is activated, deselect cursor mode
  useEffect(() => {
    if (activeTool) {
      // Don't change cursorMode state, just visually it shouldn't be selected
      // This is handled in BottomToolbar by checking activeTool
    }
  }, [activeTool]);

  // Drawings state (loaded from workflow, synced on changes)
  const [drawings, setDrawings] = useState<{ strokes: DrawingStroke[]; texts: DrawingText[] }>({
    strokes: [],
    texts: [],
  });

  // Load drawings from workflow when it changes
  useEffect(() => {
    if (workflow?.drawings) {
      setDrawings({
        strokes: workflow.drawings.strokes || [],
        texts: workflow.drawings.texts || [],
      });
    }
  }, [workflow?.drawings]);

  // Debounced save drawings to server (wait 500ms after last change)
  const saveDrawingsTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const saveDrawings = useCallback(
    async (newDrawings: { strokes: DrawingStroke[]; texts: DrawingText[] }) => {
      if (!flowId || !workflow) return;

      console.log("[FlowEditor] saveDrawings scheduled (debounced 500ms)");

      // Clear previous timeout
      if (saveDrawingsTimeoutRef.current) {
        clearTimeout(saveDrawingsTimeoutRef.current);
      }

      // Set new timeout - save 500ms after last change
      saveDrawingsTimeoutRef.current = setTimeout(async () => {
        console.log("[FlowEditor] saveDrawings executing HTTP PATCH");
        try {
          await configApi.updateWorkflow(flowId, {
            ...workflow,
            drawings: newDrawings,
          });
          console.log("[FlowEditor] saveDrawings completed");
        } catch (error) {
          console.error("Failed to save drawings:", error);
          toast.error("Failed to save drawings");
        }
      }, 500);
    },
    [flowId, workflow],
  );

  // Drawing handlers
  const handleStrokeAdd = useCallback(
    (stroke: DrawingStroke) => {
      const newDrawings = {
        ...drawings,
        strokes: [...drawings.strokes, stroke],
      };
      setDrawings(newDrawings);
      saveDrawings(newDrawings);
    },
    [drawings, saveDrawings],
  );

  const handleTextAdd = useCallback(
    (text: DrawingText) => {
      const newDrawings = {
        ...drawings,
        texts: [...drawings.texts, text],
      };
      setDrawings(newDrawings);
      saveDrawings(newDrawings);
    },
    [drawings, saveDrawings],
  );

  const handleItemErase = useCallback(
    (itemId: string) => {
      const newDrawings = {
        strokes: drawings.strokes.filter((s) => s.id !== itemId),
        texts: drawings.texts.filter((t) => t.id !== itemId),
      };
      setDrawings(newDrawings);
      saveDrawings(newDrawings);
    },
    [drawings, saveDrawings],
  );

  const handleItemsErase = useCallback(
    (itemIds: string[]) => {
      console.log("[FlowEditor] handleItemsErase called with", itemIds.length, "items");
      const idsSet = new Set(itemIds);
      const newDrawings = {
        strokes: drawings.strokes.filter((s) => !idsSet.has(s.id)),
        texts: drawings.texts.filter((t) => !idsSet.has(t.id)),
      };
      setDrawings(newDrawings);
      saveDrawings(newDrawings);
    },
    [drawings, saveDrawings],
  );

  // Create sticky note at viewport center
  const handleCreateSticky = useCallback(async () => {
    if (!flowId || !workflow) return;

    const canvasRect = canvasRef.current?.getBoundingClientRect();
    if (!canvasRect) return;

    // Calculate center of viewport in canvas coordinates
    const centerX = (canvasRect.width / 2 - pan.x) / zoom;
    const centerY = (canvasRect.height / 2 - pan.y) / zoom;

    // Generate unique name
    const name = generateUniqueNodeName("n8n-nodes-base.stickyNote", workflow.nodes);

    // Get color from drawing tool state
    const { drawingColor } = useDrawingTool.getState();
    const stickyColor = COLOR_TO_STICKY_INDEX[drawingColor] ?? 0;

    try {
      await addNodeMutation.mutateAsync({
        workflowId: flowId,
        nodeData: {
          name,
          type: "n8n-nodes-base.stickyNote",
          position: [Math.round(centerX), Math.round(centerY)],
          parameters: {
            content: "# Sticker\nDouble click",
            color: stickyColor,
            width: 240,
            height: 160,
          },
          typeVersion: 1,
        },
      });

      toast.success(`Sticky note "${name}" created`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to create sticky note");
    }
  }, [flowId, workflow, pan, zoom, canvasRef, generateUniqueNodeName, addNodeMutation]);

  // Add node at specific position
  const addNodeAtPosition = useCallback(
    async (nodeType: string, x: number, y: number) => {
      if (!flowId || !workflow) return;

      // Generate unique name
      const name = generateUniqueNodeName(nodeType, workflow.nodes);

      // Load default parameters from config API
      let defaultParameters: Record<string, unknown> = {};

      try {
        const defaultsRes = await fetch(`${CONFIG_API_URL}/nodes/${encodeURIComponent(nodeType)}/defaults`);
        if (defaultsRes.ok) {
          const defaultsData = await defaultsRes.json();
          defaultParameters = defaultsData.defaults || {};
        }
      } catch (error) {
        console.warn("Failed to load node defaults:", error);
        // Continue with empty defaults if fetch fails
      }

      try {
        await addNodeMutation.mutateAsync({
          workflowId: flowId,
          nodeData: {
            name,
            type: nodeType,
            position: [Math.round(x), Math.round(y)],
            parameters: defaultParameters,
            typeVersion: 1,
          },
        });

        toast.success(`Node "${name}" added`);
        setNodesPaletteOpen(false);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Failed to add node");
      }
    },
    [flowId, workflow, generateUniqueNodeName, addNodeMutation],
  );

  // Handle node selection from palette (click)
  const handleSelectNode = useCallback(
    async (nodeType: string) => {
      if (!flowId || !workflow) return;

      // Calculate center of viewport
      const canvasRect = canvasRef.current?.getBoundingClientRect();
      if (!canvasRect) return;

      const centerX = (canvasRect.width / 2 - pan.x) / zoom;
      const centerY = (canvasRect.height / 2 - pan.y) / zoom;

      await addNodeAtPosition(nodeType, centerX, centerY);
    },
    [flowId, workflow, pan, zoom, canvasRef, addNodeAtPosition],
  );

  // Handle drag & drop from palette
  const handleCanvasDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();

      const nodeType = e.dataTransfer.getData("application/vibeflow-node");
      if (!nodeType) return;

      const canvasRect = canvasRef.current?.getBoundingClientRect();
      if (!canvasRect) return;

      // Convert mouse position to canvas coordinates
      const x = (e.clientX - canvasRect.left - pan.x) / zoom;
      const y = (e.clientY - canvasRect.top - pan.y) / zoom;

      addNodeAtPosition(nodeType, x, y);
    },
    [pan, zoom, canvasRef, addNodeAtPosition],
  );

  const handleCanvasDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  }, []);

  // Connection dragging state
  const { dragState, startDrag, updateDragPosition, setHoveredPort, setApproachingPort, endDrag, cancelDrag } =
    useDragConnection();

  // Node dragging state
  const [nodeDragState, setNodeDragState] = useState<{
    isDragging: boolean;
    nodeIds: string[]; // Multiple nodes can be dragged
    startPositions: Map<string, { x: number; y: number }>; // Original positions
    dragStart: { x: number; y: number }; // Mouse start position
    currentOffset?: { x: number; y: number }; // Current drag offset (snapped to grid)
    isPersisting?: boolean; // True while waiting for API response
  } | null>(null);

  // Optimistic position overrides (applied immediately, cleared when WebSocket confirms)
  const [optimisticPositions, setOptimisticPositions] = useState<Map<string, [number, number]>>(new Map());

  // Clear optimistic positions when workflow positions update (WebSocket update arrived)
  useEffect(() => {
    if (optimisticPositions.size === 0 || !workflow) return;

    // Check if all optimistic positions now match workflow positions
    let allUpdated = true;

    for (const [nodeId, expectedPos] of Array.from(optimisticPositions.entries())) {
      const [expectedX, expectedY] = expectedPos;
      const currentNode = workflow.nodes.find((n) => (n.id || n.name) === nodeId);
      if (!currentNode) continue;

      const currentX = currentNode.position?.[0] ?? 0;
      const currentY = currentNode.position?.[1] ?? 0;

      // If position doesn't match expected, not all updated yet
      if (Math.abs(currentX - expectedX) > 1 || Math.abs(currentY - expectedY) > 1) {
        allUpdated = false;
        break;
      }
    }

    // If all nodes updated to expected positions, clear optimistic positions
    if (allUpdated) {
      console.log("✅ All node positions confirmed via WebSocket, clearing optimistic cache");
      setOptimisticPositions(new Map());
    }
  }, [workflow?.nodes, optimisticPositions]);

  // Refs to hold current values for wheel handler
  const panRef = useRef(pan);
  const zoomRef = useRef(zoom);

  useEffect(() => {
    panRef.current = pan;
    zoomRef.current = zoom;
  }, [pan, zoom]);

  // Touch state
  const [touchStart, setTouchStart] = useState<{ x: number; y: number } | null>(null);
  const [initialPinchDistance, setInitialPinchDistance] = useState<number | null>(null);
  const [initialZoom, setInitialZoom] = useState<number>(1);

  // Center canvas on trigger node when workflow loads (only once on initial load)
  useEffect(() => {
    if (workflow?.nodes && workflow.nodes.length > 0 && !hasInitializedPan) {
      // Build connection map to find nodes without inputs
      const hasIncomingConnection = new Set<string>();
      if (workflow.connections) {
        Object.values(workflow.connections).forEach((conns) => {
          // Check main connections
          conns.main?.forEach((outputGroup) => {
            outputGroup.forEach((conn) => {
              hasIncomingConnection.add(conn.node);
            });
          });
          // Check AI connections
          Object.entries(conns).forEach(([connType, connGroups]) => {
            if (!connType.startsWith("ai_")) return;
            if (!Array.isArray(connGroups)) return;
            connGroups.forEach((outputGroup: any) => {
              if (!Array.isArray(outputGroup)) return;
              outputGroup.forEach((conn: any) => {
                hasIncomingConnection.add(conn.node);
              });
            });
          });
        });
      }

      // Find trigger node (webhook or node without incoming connections)
      const triggerNodes = workflow.nodes.filter((node) => {
        const isWebhook = node.type.includes("webhook");
        const noInputs = !hasIncomingConnection.has(node.name);
        return isWebhook || noInputs;
      });

      let targetNode = null;
      if (triggerNodes.length === 1) {
        // Only one trigger node - use it
        targetNode = triggerNodes[0];
      } else if (triggerNodes.length > 1) {
        // Multiple trigger nodes - prefer webhook
        targetNode = triggerNodes.find((node) => node.type.includes("webhook")) || triggerNodes[0];
      } else {
        // No trigger nodes found - fallback to first node
        targetNode = workflow.nodes[0];
      }

      if (targetNode) {
        const nodeX = targetNode.position?.[0] ?? 0;
        const nodeY = targetNode.position?.[1] ?? 0;

        // Position trigger node at top-left with padding
        const paddingX = 120;
        const paddingY = 120;

        setPan({
          x: paddingX - nodeX,
          y: paddingY - nodeY,
        });
      }

      setHasInitializedPan(true);
    }
  }, [workflow?.nodes, workflow?.connections, hasInitializedPan]);

  useEffect(() => {
    // Don't manage AppBar in readonly mode (ExecutionViewer manages it)
    if (readonly) return;

    setAppBarLeftContent(<FlowEditorToolbar position="left" flowName={workflow?.name} />);
    setAppBarRightContent(
      <FlowEditorToolbar
        position="right"
        commitState={commitState}
        commitMessage={commitMessage}
        onCommitMessageChange={setCommitMessage}
        onSave={handleSave}
        onCancelCommit={handleCancelCommit}
        onHistoryOpenChange={handleHistoryOpenChange}
      />,
    );

    return () => {
      setAppBarLeftContent(null);
      setAppBarRightContent(null);
    };
  }, [
    readonly,
    setAppBarLeftContent,
    setAppBarRightContent,
    workflow?.name,
    commitState,
    commitMessage,
    handleSave,
    handleCancelCommit,
    handleHistoryOpenChange,
  ]);

  // Selection box state
  const [selectionBox, setSelectionBox] = useState<{
    startX: number;
    startY: number;
    currentX: number;
    currentY: number;
  } | null>(null);

  // User select disabled during selection (with delay for cleanup)
  const [userSelectDisabled, setUserSelectDisabled] = useState(false);

  // Track if user has actually used Alt for partial selection (persisted in localStorage)
  const [hasUsedAltSelection, setHasUsedAltSelection] = useLocalStorage("vibeflow-alt-selection-used", false);

  // Mouse handlers for panning/selection
  const handleMouseDown = (e: React.MouseEvent) => {
    // Don't interfere if drawing tool is active
    if (activeTool) {
      return;
    }

    // Don't start dragging if we're already dragging nodes
    if (nodeDragState?.isDragging) {
      return;
    }

    // Don't start dragging if clicked on a connection or node
    const target = e.target as HTMLElement;

    // Check if clicked on a node
    const isNode = target.closest(".basic-node, .ai-agent-node, .sub-node");
    if (isNode) {
      return; // Let the node handle the click
    }

    // Check if clicked on context menu
    const isContextMenu = target.closest('[role="menu"]');
    if (isContextMenu) {
      return; // Don't clear selection when clicking on context menu
    }

    // Check if clicked on actual connection line (SVG path with hit area)
    // Connection containers have pointer-events:none, so we only care about the actual line
    const isConnectionLine = target.closest('[data-hit-area="true"]');
    if (isConnectionLine) {
      return; // Let the connection handle the click
    }

    const isLeftClick = e.button === 0;
    const isMiddleButton = e.button === 1;

    if (cursorMode === "pan" && (isLeftClick || isMiddleButton)) {
      // Pan mode - drag canvas
      e.preventDefault();
      setIsDragging(true);
      setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });

      // Clear selection on canvas click (unless Cmd/Ctrl is pressed)
      if (isLeftClick && !e.metaKey && !e.ctrlKey) {
        setSelectedNodes(new Set());
        setSelectedConnections(new Set());
      }
    } else if (cursorMode === "select" && isLeftClick) {
      // Select mode - start selection box
      e.preventDefault();

      // Disable user select during selection
      setUserSelectDisabled(true);

      // Get canvas offset to calculate relative coordinates
      const canvas = canvasRef.current;
      const rect = canvas?.getBoundingClientRect();
      const offsetX = rect?.left || 0;
      const offsetY = rect?.top || 0;

      setSelectionBox({
        startX: e.clientX - offsetX,
        startY: e.clientY - offsetY,
        currentX: e.clientX - offsetX,
        currentY: e.clientY - offsetY,
      });

      // Clear selection unless Cmd/Ctrl is pressed
      if (!e.metaKey && !e.ctrlKey) {
        setSelectedNodes(new Set());
        setSelectedConnections(new Set());
      }
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    // Always track last mouse position in canvas coordinates
    const canvasRect = canvasRef.current?.getBoundingClientRect();
    if (canvasRect) {
      const canvasX = (e.clientX - canvasRect.left - pan.x) / zoom;
      const canvasY = (e.clientY - canvasRect.top - pan.y) / zoom;
      setLastMouseCanvasPos({ x: canvasX, y: canvasY });
    }

    if (nodeDragState?.isDragging) {
      // Node dragging - update all selected nodes' positions
      const dx = (e.clientX - nodeDragState.dragStart.x) / zoom;
      const dy = (e.clientY - nodeDragState.dragStart.y) / zoom;

      // Don't snap during drag - smooth movement
      // Snap will happen on server when mouseup

      // Update node positions in workflow state (temporary, will be persisted on mouseup)
      if (!workflow) return;

      // Update positions locally for visual feedback
      // We'll use transform instead of updating actual positions until mouseup
      setNodeDragState({
        ...nodeDragState,
        isDragging: true,
        currentOffset: { x: dx, y: dy },
      });
    } else if (dragState.isDragging) {
      // Update dragging connection position
      if (!canvasRect || !workflow) return;

      const canvasX = (e.clientX - canvasRect.left - pan.x) / zoom;
      const canvasY = (e.clientY - canvasRect.top - pan.y) / zoom;

      updateDragPosition({ x: canvasX, y: canvasY });

      // Find nearest compatible port for "approaching" visualization
      let nearestNode: { id: string; portId: string; distance: number } | null = null;
      let minDistance = 80; // Maximum snap distance

      workflow.nodes.forEach((node) => {
        const nodeX = node.position?.[0] ?? 0;
        const nodeY = node.position?.[1] ?? 0;
        const isAIAgent = node.type === "@n8n/n8n-nodes-langchain.agent";
        const targetSubNodeType = getSubNodeType(node.type, node.parameters);

        // Determine node dimensions based on type
        const nodeHeight = targetSubNodeType ? SUBNODE_HEIGHT : 100; // Subnodes are 40px tall
        const nodeWidth = isAIAgent ? 200 : targetSubNodeType ? 64 : 100; // Subnodes are 64px wide

        // Skip self-connection
        if (node.id === dragState.sourceNodeId) return;

        // Check compatible port based on drag source type
        if (dragState.sourcePortType === "output") {
          // Dragging from output - check input port (left edge)
          const distance = Math.sqrt((canvasX - nodeX) ** 2 + (canvasY - (nodeY + nodeHeight / 2)) ** 2);

          if (distance < minDistance) {
            minDistance = distance;
            nearestNode = { id: node.id, portId: "main", distance };
          }
        } else if (dragState.sourcePortType === "input") {
          // Dragging from input - check output port (right edge)
          const distance = Math.sqrt((canvasX - (nodeX + nodeWidth)) ** 2 + (canvasY - (nodeY + nodeHeight / 2)) ** 2);

          if (distance < minDistance) {
            minDistance = distance;
            nearestNode = { id: node.id, portId: "main", distance };
          }
        } else if (dragState.sourcePortType === "top") {
          // Dragging from subnode top port OR AI Agent top port
          if (isAIAgent) {
            // Target is AI Agent - check bottom ports (left to right)
            const bottomPortIds = ["ai_languageModel", "ai_memory", "ai_tool"];
            bottomPortIds.forEach((portId, idx) => {
              const portX = nodeX + (nodeWidth * (idx + 1)) / (bottomPortIds.length + 1);
              const portY = nodeY + nodeHeight;
              const distance = Math.sqrt((canvasX - portX) ** 2 + (canvasY - portY) ** 2);

              if (distance < minDistance) {
                minDistance = distance;
                nearestNode = { id: node.id, portId, distance };
              }
            });
          } else if (targetSubNodeType) {
            // Target is subnode - check if it has bottom port (parser type)
            if (targetSubNodeType === "parser") {
              const portX = nodeX + nodeWidth / 2;
              const portY = nodeY + nodeHeight;
              const distance = Math.sqrt((canvasX - portX) ** 2 + (canvasY - portY) ** 2);

              if (distance < minDistance) {
                minDistance = distance;
                nearestNode = { id: node.id, portId: "output", distance };
              }
            }
          }
        } else if (dragState.sourcePortType === "bottom") {
          // Dragging from subnode bottom port OR AI Agent bottom port
          if (isAIAgent) {
            // Target is AI Agent - check top ports (left to right)
            const topPortIds = ["ai_prompt", "ai_outputParser"];
            topPortIds.forEach((portId, idx) => {
              const portX = nodeX + (nodeWidth * (idx + 1)) / (topPortIds.length + 1);
              const portY = nodeY;
              const distance = Math.sqrt((canvasX - portX) ** 2 + (canvasY - portY) ** 2);

              if (distance < minDistance) {
                minDistance = distance;
                nearestNode = { id: node.id, portId, distance };
              }
            });
          } else if (targetSubNodeType) {
            // Target is subnode - check if it has top port (tool/model type)
            if (targetSubNodeType === "tool" || targetSubNodeType === "model") {
              const portX = nodeX + nodeWidth / 2;
              const portY = nodeY;
              const distance = Math.sqrt((canvasX - portX) ** 2 + (canvasY - portY) ** 2);

              if (distance < minDistance) {
                minDistance = distance;
                nearestNode = { id: node.id, portId: "output", distance };
              }
            }
          }
        }
      });

      if (nearestNode) {
        setApproachingPort(nearestNode.id, nearestNode.portId);
      } else {
        setApproachingPort(null, null);
      }
    } else if (isDragging) {
      setPan({
        x: e.clientX - dragStart.x,
        y: e.clientY - dragStart.y,
      });
    } else if (selectionBox && workflow) {
      // Update selection box
      const canvas = canvasRef.current;
      const rect = canvas?.getBoundingClientRect();
      const offsetX = rect?.left || 0;
      const offsetY = rect?.top || 0;

      const newSelectionBox = {
        ...selectionBox,
        currentX: e.clientX - offsetX,
        currentY: e.clientY - offsetY,
      };

      setSelectionBox(newSelectionBox);

      // Update selection dynamically during drag
      const boxCanvas = {
        left: Math.min(newSelectionBox.startX, newSelectionBox.currentX),
        right: Math.max(newSelectionBox.startX, newSelectionBox.currentX),
        top: Math.min(newSelectionBox.startY, newSelectionBox.currentY),
        bottom: Math.max(newSelectionBox.startY, newSelectionBox.currentY),
      };

      const isPartialSelect = e.altKey;
      const selectConnections = e.shiftKey;
      const newSelectedNodes = new Set(e.metaKey || e.ctrlKey ? selectedNodes : []);
      const newSelectedConnections = new Set(e.metaKey || e.ctrlKey ? selectedConnections : []);

      // Select nodes
      workflow.nodes.forEach((node) => {
        const [x, y] = node.position;
        const nodeWidth = node.type === "@n8n/n8n-nodes-langchain.agent" ? 200 : 100;
        const nodeHeight = 100;

        const nodeBoxCanvas = {
          left: x * zoom + pan.x,
          right: (x + nodeWidth) * zoom + pan.x,
          top: y * zoom + pan.y,
          bottom: (y + nodeHeight) * zoom + pan.y,
        };

        const overlapsPartially = !(
          nodeBoxCanvas.right < boxCanvas.left ||
          nodeBoxCanvas.left > boxCanvas.right ||
          nodeBoxCanvas.bottom < boxCanvas.top ||
          nodeBoxCanvas.top > boxCanvas.bottom
        );
        const overlapsCompletely =
          nodeBoxCanvas.left >= boxCanvas.left &&
          nodeBoxCanvas.right <= boxCanvas.right &&
          nodeBoxCanvas.top >= boxCanvas.top &&
          nodeBoxCanvas.bottom <= boxCanvas.bottom;

        if (isPartialSelect ? overlapsPartially : overlapsCompletely) {
          newSelectedNodes.add(node.id || node.name);
        }
      });

      // Select connections if Shift is pressed
      if (selectConnections && workflow.connections) {
        const nodePositions = new Map(
          workflow.nodes.map((node) => {
            const baseX = node.position?.[0] ?? 0;
            const baseY = node.position?.[1] ?? 0;
            const { x, y } = getNodePosition(node.id, node.name, baseX, baseY);

            return [
              node.name,
              {
                id: node.id,
                x,
                y,
                isAI: node.type === "@n8n/n8n-nodes-langchain.agent",
                isIf: node.type === "n8n-nodes-base.if",
              },
            ];
          }),
        );

        // Helper: sample cubic Bezier curve and check if any point intersects box
        const bezierIntersectsBox = (
          x1: number,
          y1: number,
          x2: number,
          y2: number,
          cx1: number,
          cy1: number,
          cx2: number,
          cy2: number,
        ) => {
          const lineThickness = 15; // Hit area thickness (same as SVG stroke-width)
          const samples = 50; // More samples for better accuracy

          for (let i = 0; i <= samples; i++) {
            const t = i / samples;
            const t2 = t * t;
            const t3 = t2 * t;
            const mt = 1 - t;
            const mt2 = mt * mt;
            const mt3 = mt2 * mt;

            // Cubic Bezier formula: B(t) = (1-t)³P0 + 3(1-t)²tP1 + 3(1-t)t²P2 + t³P3
            const x = mt3 * x1 + 3 * mt2 * t * cx1 + 3 * mt * t2 * cx2 + t3 * x2;
            const y = mt3 * y1 + 3 * mt2 * t * cy1 + 3 * mt * t2 * cy2 + t3 * y2;

            // Check if point + thickness overlaps with selection box
            if (
              x + lineThickness >= boxCanvas.left &&
              x - lineThickness <= boxCanvas.right &&
              y + lineThickness >= boxCanvas.top &&
              y - lineThickness <= boxCanvas.bottom
            ) {
              return true;
            }
          }
          return false;
        };

        Object.entries(workflow.connections).forEach(([fromNodeName, conns]) => {
          const fromNode = nodePositions.get(fromNodeName);
          if (!fromNode) return;

          // Check main connections
          conns.main?.forEach((outputGroup, outputIndex) => {
            outputGroup.forEach((conn) => {
              const toNode = nodePositions.get(conn.node);
              if (!toNode) return;

              const fromWidth = fromNode.isAI ? 200 : 100;
              const nodeHeight = 100;

              let fromY = fromNode.y + nodeHeight / 2;
              if (fromNode.isIf) {
                fromY = fromNode.y + (outputIndex === 0 ? nodeHeight * 0.3 : nodeHeight * 0.7);
              }

              // Transform to screen coordinates
              const x1 = (fromNode.x + fromWidth) * zoom + pan.x;
              const y1 = fromY * zoom + pan.y;
              const x2 = toNode.x * zoom + pan.x;
              const y2 = (toNode.y + nodeHeight / 2) * zoom + pan.y;

              // Control points for cubic Bezier (horizontal handles)
              const distance = Math.abs(x2 - x1);
              const handleOffset = Math.min(distance * 0.5, 100 * zoom);
              const cx1 = x1 + handleOffset;
              const cy1 = y1;
              const cx2 = x2 - handleOffset;
              const cy2 = y2;

              // Check if Bezier curve intersects selection box
              if (bezierIntersectsBox(x1, y1, x2, y2, cx1, cy1, cx2, cy2)) {
                const connectionId = `${fromNode.id}|${fromNodeName}->${toNode.id}|${conn.node}:${outputIndex}`;
                newSelectedConnections.add(connectionId);
              }
            });
          });
        });
      }

      setSelectedNodes(newSelectedNodes);
      setSelectedConnections(newSelectedConnections);
    }
  };

  const handleMouseUp = async (e: React.MouseEvent) => {
    if (nodeDragState?.isDragging) {
      // Finalize node drag - persist positions via API
      const offset = nodeDragState.currentOffset || { x: 0, y: 0 };

      // If no actual movement, just clear drag state
      if (offset.x === 0 && offset.y === 0) {
        setNodeDragState(null);
        return;
      }

      // Set optimistic positions with SNAPPED values
      // This prevents jump back to original position while waiting for WebSocket
      const newOptimistic = new Map<string, [number, number]>();
      nodeDragState.startPositions.forEach((startPos, nodeId) => {
        const rawX = startPos.x + offset.x;
        const rawY = startPos.y + offset.y;
        const snappedX = Math.round(rawX / 20) * 20;
        const snappedY = Math.round(rawY / 20) * 20;
        newOptimistic.set(nodeId, [snappedX, snappedY]);
      });
      setOptimisticPositions(newOptimistic);

      // Clear drag state immediately
      setNodeDragState(null);

      try {
        // Update all dragged nodes' positions via API (only if position changed)
        const updatePromises = Array.from(nodeDragState.startPositions.entries())
          .filter(([_nodeId, startPos]) => {
            // Skip PATCH if position hasn't changed
            const rawX = startPos.x + offset.x;
            const rawY = startPos.y + offset.y;
            const snappedX = Math.round(rawX / 20) * 20;
            const snappedY = Math.round(rawY / 20) * 20;
            return snappedX !== startPos.x || snappedY !== startPos.y;
          })
          .map(async ([nodeId, startPos]) => {
            const rawX = startPos.x + offset.x;
            const rawY = startPos.y + offset.y;
            const snappedX = Math.round(rawX / 20) * 20;
            const snappedY = Math.round(rawY / 20) * 20;

            // Record patch to history
            const patch = createNodePatch(nodeId, "position", [startPos.x, startPos.y], [snappedX, snappedY]);
            localHistory.addPatch(patch);

            const response = await fetch(`${CONFIG_API_URL}/configs/${flowId}/nodes/${nodeId}`, {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                position: [snappedX, snappedY],
              }),
            });

            if (!response.ok) {
              const errorText = await response.text();
              console.error("Position update failed:", errorText);
              throw new Error(`Failed to update node position: ${errorText}`);
            }

            return response.json();
          });

        await Promise.all(updatePromises);
        // useEffect will clear optimisticPositions when WebSocket update arrives
      } catch (error) {
        console.error("Failed to update node positions:", error);
        toast.error("Failed to update node positions");
        // Clear optimistic positions on error
        setOptimisticPositions(new Map());
      }

      return;
    }

    if (dragState.isDragging) {
      // Check if dropped near a node's left edge
      const canvasRect = canvasRef.current?.getBoundingClientRect();
      if (!canvasRect || !workflow) {
        endDrag();
        return;
      }

      const dropX = (e.clientX - canvasRect.left - pan.x) / zoom;
      const dropY = (e.clientY - canvasRect.top - pan.y) / zoom;

      // Find nearest compatible port
      let nearestNode: { id: string; name: string; distance: number } | null = null;
      let minDistance = 50; // Maximum snap distance

      workflow.nodes.forEach((node) => {
        const nodeX = node.position?.[0] ?? 0;
        const nodeY = node.position?.[1] ?? 0;
        const nodeHeight = 100;
        const nodeWidth = node.type === "@n8n/n8n-nodes-langchain.agent" ? 200 : 100;

        // Skip self-connection
        if (node.id === dragState.sourceNodeId) return;

        // Check compatible port based on drag source type
        if (dragState.sourcePortType === "output") {
          // Dragging from output - check input port (left edge)
          const distance = Math.sqrt((dropX - nodeX) ** 2 + (dropY - (nodeY + nodeHeight / 2)) ** 2);

          if (distance < minDistance) {
            minDistance = distance;
            nearestNode = { id: node.id, name: node.name, distance };
          }
        } else if (dragState.sourcePortType === "input") {
          // Dragging from input - check output port (right edge)
          const distance = Math.sqrt((dropX - (nodeX + nodeWidth)) ** 2 + (dropY - (nodeY + nodeHeight / 2)) ** 2);

          if (distance < minDistance) {
            minDistance = distance;
            nearestNode = { id: node.id, name: node.name, distance };
          }
        }
      });

      // Check if this is AI connection (dragging from/to AI ports using top/bottom port types)
      const isAIConnection =
        dragState.sourcePortType === "top" ||
        dragState.sourcePortType === "bottom" ||
        (dragState.hoveredPortId && dragState.hoveredPortId.startsWith("ai_")) ||
        (dragState.approachingPortId && dragState.approachingPortId.startsWith("ai_")) ||
        (dragState.sourcePortId && dragState.sourcePortId.startsWith("ai_"));

      // Use hovered port if available, otherwise use approaching port
      const targetNodeId = dragState.hoveredNodeId || dragState.approachingNodeId;
      const targetPortId = dragState.hoveredPortId || dragState.approachingPortId;

      if (isAIConnection && targetNodeId && dragState.sourceNodeId && targetPortId) {
        // AI connection: subnode -> AI Agent or AI Agent -> subnode
        const sourceNode = workflow.nodes.find((n) => n.id === dragState.sourceNodeId);
        const targetNode = workflow.nodes.find((n) => n.id === targetNodeId);

        if (!sourceNode || !targetNode) {
          endDrag();
          return;
        }

        try {
          let fromNodeName: string;
          let toNodeName: string;
          let connectionType: string;

          // Determine source port ID (for AI Agent sources)
          const sourcePortId = dragState.sourcePortId;

          // Determine subnode types
          const sourceSubNodeType = getSubNodeType(sourceNode.type, sourceNode.parameters);
          const targetSubNodeType = getSubNodeType(targetNode.type, targetNode.parameters);

          // Check direction: Subnode -> AI Agent OR AI Agent -> Subnode OR Subnode -> Subnode OR BasicNode -> SubNode
          if (
            (dragState.sourcePortType === "top" || dragState.sourcePortType === "bottom") &&
            targetPortId.startsWith("ai_")
          ) {
            // Case 1: Subnode -> AI Agent (drag direction matches n8n format)
            fromNodeName = sourceNode.name;
            toNodeName = targetNode.name;
            connectionType = targetPortId; // ai_tool, ai_languageModel, etc.
          } else if (sourcePortId && sourcePortId.startsWith("ai_") && targetPortId === "output") {
            // Case 2: AI Agent -> Subnode (reverse drag direction)
            // In n8n format, AI connections always go FROM subnode TO AI Agent
            fromNodeName = targetNode.name; // Subnode is the source in config
            toNodeName = sourceNode.name; // AI Agent is the target in config
            connectionType = sourcePortId; // ai_tool, ai_languageModel, etc.
          } else if (sourceSubNodeType && targetSubNodeType && targetPortId === "output") {
            // Case 3: Subnode -> Subnode (e.g., Parser -> Model)
            // Parser (bottom port) -> Model (top port) creates ai_languageModel connection FROM Model TO Parser
            if (sourceSubNodeType === "parser" && (targetSubNodeType === "model" || targetSubNodeType === "tool")) {
              fromNodeName = targetNode.name; // Model/Tool is the source in config
              toNodeName = sourceNode.name; // Parser is the target in config
              connectionType = targetSubNodeType === "model" ? "ai_languageModel" : "ai_tool";
            } else {
              endDrag();
              toast.error("Invalid subnode connection");
              return;
            }
          } else if (
            dragState.sourcePortType === "bottom" &&
            targetPortId === "output" &&
            sourceNode.type === "@n8n/n8n-nodes-langchain.outputParserStructured" &&
            targetSubNodeType &&
            (targetSubNodeType === "model" || targetSubNodeType === "tool")
          ) {
            // Case 4: BasicNode (outputParserStructured bottom port) -> SubNode (Model/Tool top port)
            // Connection goes FROM Model TO Parser in n8n format
            fromNodeName = targetNode.name; // Model/Tool is the source in config
            toNodeName = sourceNode.name; // outputParserStructured is the target in config
            connectionType = targetSubNodeType === "model" ? "ai_languageModel" : "ai_tool";
          } else {
            endDrag();
            toast.error("Invalid AI connection direction");
            return;
          }

          // Calculate index for languageModel (0 or 1, max 2)
          const existingConnections = workflow.connections[fromNodeName]?.[connectionType];
          let index = 0;

          if (connectionType === "ai_languageModel") {
            // Count existing languageModel connections to target
            const existingCount = existingConnections
              ? existingConnections.flat().filter((conn: any) => conn.node === toNodeName).length
              : 0;

            if (existingCount >= 2) {
              toast.error("Maximum 2 language models allowed");
              endDrag();
              return;
            }
            index = existingCount;
          } else if (connectionType === "ai_outputParser") {
            // Only 1 parser allowed
            const existingCount = existingConnections
              ? existingConnections.flat().filter((conn: any) => conn.node === toNodeName).length
              : 0;

            if (existingCount >= 1) {
              toast.error("Maximum 1 output parser allowed");
              endDrag();
              return;
            }
          }

          console.log("Creating AI connection:", {
            fromNodeName,
            toNodeName,
            connectionType,
            index,
          });

          // Update workflow connections
          const updatedWorkflow = { ...workflow };
          if (!updatedWorkflow.connections[fromNodeName]) {
            updatedWorkflow.connections[fromNodeName] = {};
          }
          if (!updatedWorkflow.connections[fromNodeName][connectionType]) {
            updatedWorkflow.connections[fromNodeName][connectionType] = [[]];
          }

          // Add connection
          updatedWorkflow.connections[fromNodeName][connectionType][0].push({
            node: toNodeName,
            type: connectionType,
            index,
          });

          await configApi.updateWorkflow(flowId!, updatedWorkflow);
          toast.success("AI connection created");
        } catch (error) {
          console.error("Failed to create AI connection:", error);
          const errorMessage = error instanceof Error ? error.message : "Failed to create AI connection";
          toast.error(errorMessage);
        }

        endDrag();
        return;
      }

      if (nearestNode && dragState.sourceNodeId) {
        // Create main connection via config API
        const sourceNode = workflow.nodes.find((n) => n.id === dragState.sourceNodeId);
        const targetNode = workflow.nodes.find((n) => n.id === nearestNode.id);

        if (!sourceNode || !targetNode) {
          endDrag();
          return;
        }

        try {
          // Determine source and target based on drag direction
          let fromNodeId: string;
          let toNodeId: string;

          if (dragState.sourcePortType === "output") {
            // Dragging from output to input (normal direction)
            fromNodeId = sourceNode.id;
            toNodeId = nearestNode.id;
          } else {
            // Dragging from input to output (reverse direction)
            fromNodeId = nearestNode.id;
            toNodeId = sourceNode.id;
          }

          // Extract output index from portId (e.g., "main-0" -> 0, "main-1" -> 1)
          let outputIndex = 0;
          if (dragState.sourcePortId && dragState.sourcePortId.includes("-")) {
            const parts = dragState.sourcePortId.split("-");
            const parsedIndex = Number.parseInt(parts[parts.length - 1], 10);
            if (!Number.isNaN(parsedIndex)) {
              outputIndex = parsedIndex;
            }
          }

          console.log("Creating connection:", {
            fromNodeId,
            toNodeId,
            dragDirection: dragState.sourcePortType,
            outputIndex,
            sourcePortId: dragState.sourcePortId,
          });

          const response = await fetch(`${CONFIG_API_URL}/configs/${flowId}/edges/${fromNodeId}/${toNodeId}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              outputIndex,
              inputIndex: 0,
            }),
          });

          if (!response.ok) {
            const errorData = await response.json();
            const errorMessage = errorData.error || "Unknown error";
            console.error("Connection creation failed:", errorMessage);
            throw new Error(errorMessage);
          }

          toast.success("Connection created");
        } catch (error) {
          console.error("Failed to create connection:", error);
          const errorMessage = error instanceof Error ? error.message : "Failed to create connection";
          toast.error(errorMessage);
        }
      }

      endDrag();
      return;
    }

    if (selectionBox && workflow) {
      const isPartialSelect = e.altKey;

      // Selection is already updated in handleMouseMove (both nodes and connections), just finalize
      setSelectionBox(null);

      // Mark as used if user actually used Alt for selection
      if (isPartialSelect) {
        setHasUsedAltSelection(true);
      }

      // Show Alt tip only if user hasn't used Alt selection yet
      if (!hasUsedAltSelection) {
        // Show on unsuccessful selection (nothing selected) without Alt
        if (selectedNodes.size === 0 && !isPartialSelect) {
          toast.info("Tip: Hold Alt for partial selection", {
            duration: 4000,
            position: "bottom-right",
          });
        }
      }

      // Re-enable user select after 300ms
      setTimeout(() => {
        setUserSelectDisabled(false);
      }, 300);
    }

    setIsDragging(false);
  };

  // Shared wheel handler logic
  // Throttle wheel events using RAF for better performance
  const wheelRafRef = useRef<number | null>(null);
  const pendingWheelEventRef = useRef<{ e: WheelEvent; rect: DOMRect } | null>(null);

  const handleWheelLogic = useCallback((e: WheelEvent, rect: DOMRect) => {
    e.preventDefault(); // This works because passive: false
    e.stopPropagation();

    // Store the latest event
    pendingWheelEventRef.current = { e, rect };

    // If already scheduled, don't schedule again
    if (wheelRafRef.current !== null) return;

    // Schedule update on next animation frame
    wheelRafRef.current = requestAnimationFrame(() => {
      wheelRafRef.current = null;

      const pending = pendingWheelEventRef.current;
      if (!pending) return;

      const { e, rect } = pending;
      pendingWheelEventRef.current = null;

      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;

      // Enable CSS optimizations during transform
      setIsTransforming(true);

      // Clear existing timeout
      if (transformTimeoutRef.current) {
        clearTimeout(transformTimeoutRef.current);
      }

      // Disable optimizations 150ms after last wheel event
      transformTimeoutRef.current = setTimeout(() => {
        setIsTransforming(false);
      }, 150);

      // ctrlKey = pinch on macOS trackpad
      if (e.ctrlKey) {
        // Pinch zoom - use refs to get current values
        const currentPan = panRef.current;
        const currentZoom = zoomRef.current;

        // Calculate point under cursor in canvas coordinates
        const canvasX = (mouseX - currentPan.x) / currentZoom;
        const canvasY = (mouseY - currentPan.y) / currentZoom;

        const delta = e.deltaY > 0 ? 0.94 : 1.06;
        const newZoom = Math.min(Math.max(currentZoom * delta, 0.1), 3);

        // Update pan to keep the point under cursor fixed
        const newPan = {
          x: mouseX - canvasX * newZoom,
          y: mouseY - canvasY * newZoom,
        };

        setZoom(newZoom);
        setPan(newPan);
      } else {
        // Pan (swipe up/down/left/right)
        setPan((prevPan) => ({
          x: prevPan.x - e.deltaX,
          y: prevPan.y - e.deltaY,
        }));
      }
    });
  }, []);

  // Native wheel handler with { passive: false } to allow preventDefault
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleWheel = (e: WheelEvent) => {
      const rect = canvas.getBoundingClientRect();
      handleWheelLogic(e, rect);
    };

    canvas.addEventListener("wheel", handleWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", handleWheel);
  }, [handleWheelLogic]);

  // Wheel handler for DrawingLayer overlay
  const handleDrawingWheel = useCallback(
    (e: WheelEvent) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      handleWheelLogic(e, rect);
    },
    [handleWheelLogic],
  );

  // Helper to find connection under cursor (extracted for reuse)
  const findConnectionUnderCursor = useCallback((e: MouseEvent): string | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;

    const svgElements = canvas.querySelectorAll('[data-connection-line="true"], [data-ai-connection-line="true"]');

    for (const svg of Array.from(svgElements)) {
      const svgElement = svg as SVGSVGElement;
      const hitPath = svg.querySelector('[data-hit-area="true"]') as SVGPathElement;
      const container = svg.closest("[data-connection-container], [data-ai-connection]") as HTMLElement;

      if (hitPath && svgElement.createSVGPoint && container) {
        const point = svgElement.createSVGPoint();
        point.x = e.clientX;
        point.y = e.clientY;

        const ctm = svgElement.getScreenCTM();
        if (ctm) {
          const transformedPoint = point.matrixTransform(ctm.inverse());
          point.x = transformedPoint.x;
          point.y = transformedPoint.y;
        }

        if (hitPath.isPointInStroke?.(point)) {
          return container.getAttribute("data-connection-id");
        }
      }
    }
    return null;
  }, []);

  // Connection line hover and click detection with proper coordinate transformation
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleLineClick = (e: MouseEvent) => {
      if (e.button !== 0) return;

      const connectionId = findConnectionUnderCursor(e);
      if (connectionId) {
        e.stopPropagation();

        if (e.metaKey || e.ctrlKey) {
          setSelectedConnections((prev) => {
            const next = new Set(prev);
            if (next.has(connectionId)) {
              next.delete(connectionId);
            } else {
              next.add(connectionId);
            }
            return next;
          });
        } else {
          setSelectedConnections(new Set([connectionId]));
          setSelectedNodes(new Set());
        }
      }
    };

    const handleLineHover = (e: MouseEvent) => {
      const connectionId = findConnectionUnderCursor(e);
      setHoveredConnection(connectionId);
    };

    canvas.addEventListener("click", handleLineClick);
    canvas.addEventListener("mousemove", handleLineHover);
    return () => {
      canvas.removeEventListener("click", handleLineClick);
      canvas.removeEventListener("mousemove", handleLineHover);
    };
  }, []);

  // Touch handlers
  const getTouchDistance = (touch1: React.Touch, touch2: React.Touch) => {
    const dx = touch1.clientX - touch2.clientX;
    const dy = touch1.clientY - touch2.clientY;
    return Math.sqrt(dx * dx + dy * dy);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    e.preventDefault(); // Prevent browser touch actions
    e.stopPropagation(); // Don't bubble to parents

    if (e.touches.length === 1) {
      // Single finger — start pan
      const touch = e.touches[0];
      setTouchStart({ x: touch.clientX, y: touch.clientY });
      setIsDragging(true);
    } else if (e.touches.length === 2) {
      // Two fingers — start pinch zoom
      const distance = getTouchDistance(e.touches[0], e.touches[1]);
      setInitialPinchDistance(distance);
      setInitialZoom(zoom);
      setTouchStart(null);
      setIsDragging(false);
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    e.preventDefault(); // Prevent browser touch actions
    e.stopPropagation(); // Don't bubble to parents

    // Enable CSS optimizations during transform
    setIsTransforming(true);

    if (e.touches.length === 1 && touchStart) {
      // Single finger — pan
      const touch = e.touches[0];
      const dx = touch.clientX - touchStart.x;
      const dy = touch.clientY - touchStart.y;

      setPan({
        x: pan.x + dx,
        y: pan.y + dy,
      });

      setTouchStart({ x: touch.clientX, y: touch.clientY });
    } else if (e.touches.length === 2 && initialPinchDistance) {
      // Two fingers — pinch zoom
      const currentDistance = getTouchDistance(e.touches[0], e.touches[1]);
      const rawScale = currentDistance / initialPinchDistance;
      // Dampen the scale for smoother zoom
      const scale = 1 + (rawScale - 1) * 0.5;
      const newZoom = Math.min(Math.max(initialZoom * scale, 0.1), 3);

      // Get pinch center
      const centerX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
      const centerY = (e.touches[0].clientY + e.touches[1].clientY) / 2;

      // Keep pinch center fixed
      const canvasX = (centerX - pan.x) / zoom;
      const canvasY = (centerY - pan.y) / zoom;

      const newPan = {
        x: centerX - canvasX * newZoom,
        y: centerY - canvasY * newZoom,
      };

      setZoom(newZoom);
      setPan(newPan);
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    e.preventDefault(); // Prevent browser touch actions
    e.stopPropagation(); // Don't bubble to parents

    if (e.touches.length === 0) {
      // All fingers lifted
      setTouchStart(null);
      setInitialPinchDistance(null);

      // Disable CSS optimizations after touch ends
      // Delayed to allow smooth finish
      if (transformTimeoutRef.current) {
        clearTimeout(transformTimeoutRef.current);
      }
      transformTimeoutRef.current = setTimeout(() => {
        setIsTransforming(false);
      }, 150);
      setIsDragging(false);
    } else if (e.touches.length === 1) {
      // One finger remains — switch to pan
      const touch = e.touches[0];
      setTouchStart({ x: touch.clientX, y: touch.clientY });
      setInitialPinchDistance(null);
      setIsDragging(true);
    }
  };

  // Delete selected nodes

  const handleDeleteNodes = async () => {
    if (selectedNodes.size === 0 && selectedConnections.size === 0) return;

    // Save nodes and connections before deletion for undo
    const nodesToDelete = workflow?.nodes.filter((n) => selectedNodes.has(n.id || n.name)) || [];

    // Save connections related to deleted nodes
    const connectionsToDelete: any = {};
    if (workflow?.connections) {
      for (const [sourceName, sourceConnections] of Object.entries(workflow.connections)) {
        // Check if source node is being deleted OR any target nodes are being deleted
        const sourceNode = workflow.nodes.find((n) => n.name === sourceName);
        if (sourceNode && selectedNodes.has(sourceNode.id || sourceNode.name)) {
          connectionsToDelete[sourceName] = sourceConnections;
        } else {
          // Check if any targets are being deleted
          const filteredConnections: any = {};
          for (const [outputType, outputConnections] of Object.entries(sourceConnections)) {
            const affectedConnections = (outputConnections as any[])
              .map((connectionGroup: any[]) =>
                connectionGroup.filter((conn: any) => {
                  const targetNode = workflow.nodes.find((n) => n.name === conn.node);
                  return targetNode && selectedNodes.has(targetNode.id || targetNode.name);
                }),
              )
              .filter((group: any[]) => group.length > 0);

            if (affectedConnections.length > 0) {
              filteredConnections[outputType] = affectedConnections;
            }
          }

          if (Object.keys(filteredConnections).length > 0) {
            connectionsToDelete[sourceName] = filteredConnections;
          }
        }
      }
    }

    try {
      const deletePromises: Promise<any>[] = [];

      // Delete nodes
      if (selectedNodes.size > 0) {
        deletePromises.push(
          ...Array.from(selectedNodes).map(async (nodeId) => {
            const response = await fetch(`${CONFIG_API_URL}/configs/${flowId}/nodes/${nodeId}`, {
              method: "DELETE",
            });

            if (!response.ok) {
              const errorData = await response.json().catch(() => ({ error: "Unknown error" }));
              throw new Error(errorData.error || `HTTP ${response.status}`);
            }

            return response.json();
          }),
        );
      }

      // Delete connections
      if (selectedConnections.size > 0) {
        deletePromises.push(
          ...Array.from(selectedConnections).map(async (connectionId) => {
            // Parse connectionId format: "fromNodeId|fromNodeName->toNodeId|toNodeName:type"
            const parts = connectionId.split(":");
            const nodesPart = parts[0];
            const typeOrIndex = parts[1];

            // Split nodes part
            const [fromPart, toPart] = nodesPart.split("->");
            const [fromNodeId] = fromPart.split("|");
            const [toNodeId] = toPart.split("|");

            // Check if it's AI connection (starts with "ai_")
            if (typeOrIndex && typeOrIndex.startsWith("ai_")) {
              // Parse connectionId: "fromNodeId|fromNodeName->toNodeId|toNodeName:ai_type"
              const [, fromNodeName] = fromPart.split("|");
              const [, toNodeName] = toPart.split("|");
              const aiConnectionType = typeOrIndex;

              // Update workflow connections by removing the AI connection
              const updatedWorkflow = { ...workflow };
              const sourceConnections = updatedWorkflow.connections[fromNodeName];

              if (sourceConnections && sourceConnections[aiConnectionType]) {
                // Filter out the connection to target node
                sourceConnections[aiConnectionType] = sourceConnections[aiConnectionType].map((outputGroup: any[]) =>
                  outputGroup.filter((conn: any) => conn.node !== toNodeName),
                );

                // Remove empty arrays
                sourceConnections[aiConnectionType] = sourceConnections[aiConnectionType].filter(
                  (outputGroup: any[]) => outputGroup.length > 0,
                );

                // Remove connection type if no connections left
                if (sourceConnections[aiConnectionType].length === 0) {
                  delete sourceConnections[aiConnectionType];
                }
              }

              await configApi.updateWorkflow(flowId!, updatedWorkflow);
              return Promise.resolve({ success: true, message: "AI connection deleted" });
            }

            // Main connection - delete via API using node IDs
            const response = await fetch(`${CONFIG_API_URL}/configs/${flowId}/edges/${fromNodeId}/${toNodeId}`, {
              method: "DELETE",
            });

            if (!response.ok) {
              const errorData = await response.json().catch(() => ({ error: "Unknown error" }));
              throw new Error(errorData.error || `HTTP ${response.status}`);
            }

            return response.json();
          }),
        );
      }

      await Promise.all(deletePromises);

      // Add delete operation to history for undo
      if (nodesToDelete.length > 0 || Object.keys(connectionsToDelete).length > 0) {
        localHistory.addPatch({
          type: "deleteNodes",
          nodes: nodesToDelete,
          connections: connectionsToDelete,
        });
      }

      // Clear selection and close dialog
      // Workflow will auto-update via WebSocket
      setSelectedNodes(new Set());
      setSelectedConnections(new Set());
      setShowDeleteDialog(false);
    } catch (error) {
      console.error("Failed to delete items:", error);
      setDeleteErrorMessage(`Ошибка при удалении: ${error instanceof Error ? error.message : String(error)}`);
      setDeleteErrorDialogOpen(true);
      setShowDeleteDialog(false);
    }
  };

  // Copy selected nodes to clipboard (as workflow subgraph)
  const handleCopy = useCallback(async () => {
    if (!workflow || selectedNodes.size === 0) return;

    try {
      // Get selected nodes data
      const nodesToCopy = workflow.nodes.filter((node) => selectedNodes.has(node.id || node.name));

      if (nodesToCopy.length === 0) return;

      // Build set of selected node names for connection filtering
      const selectedNodeNames = new Set(nodesToCopy.map((n) => n.name));

      // Filter connections: only include connections where both source and target are selected
      const filteredConnections: Record<string, any> = {};
      for (const [sourceName, sourceConnections] of Object.entries(workflow.connections || {})) {
        if (!selectedNodeNames.has(sourceName)) continue;

        const filteredSourceConnections: Record<string, any> = {};
        for (const [outputType, outputConnections] of Object.entries(sourceConnections)) {
          const filteredOutputConnections = (outputConnections as any[])
            .map((connectionGroup: any[]) => connectionGroup.filter((conn: any) => selectedNodeNames.has(conn.node)))
            .filter((group: any[]) => group.length > 0);

          if (filteredOutputConnections.length > 0) {
            filteredSourceConnections[outputType] = filteredOutputConnections;
          }
        }

        if (Object.keys(filteredSourceConnections).length > 0) {
          filteredConnections[sourceName] = filteredSourceConnections;
        }
      }

      // Filter pinData: only include data for selected nodes
      const filteredPinData: Record<string, any> = {};
      if (workflow.pinData) {
        for (const nodeName of Array.from(selectedNodeNames)) {
          if (workflow.pinData[nodeName]) {
            filteredPinData[nodeName] = workflow.pinData[nodeName];
          }
        }
      }

      // Build workflow subgraph structure
      const workflowSubgraph = {
        nodes: nodesToCopy,
        connections: filteredConnections,
        ...(Object.keys(filteredPinData).length > 0 && { pinData: filteredPinData }),
        meta: workflow.meta || {},
      };

      // Serialize to JSON
      const jsonData = JSON.stringify(workflowSubgraph, null, 2);

      // Copy to clipboard
      await navigator.clipboard.writeText(jsonData);

      toast.success(`Copied ${nodesToCopy.length} node${nodesToCopy.length > 1 ? "s" : ""}`);
    } catch (error) {
      console.error("Failed to copy nodes:", error);
      toast.error("Failed to copy to clipboard");
    }
  }, [workflow, selectedNodes]);

  // Paste nodes from clipboard (supports workflow subgraph format)
  const handlePaste = useCallback(async () => {
    if (!workflow || !flowId) return;

    try {
      // Read from clipboard
      const clipboardText = await navigator.clipboard.readText();
      if (!clipboardText.trim()) return;

      // Parse JSON
      let parsed: any;
      try {
        parsed = JSON.parse(clipboardText);
      } catch {
        // Not valid JSON - ignore
        return;
      }

      // Determine format: new workflow subgraph format or legacy array format
      let nodesToPaste: any[];
      let connectionsToPaste: Record<string, any> = {};
      let pinDataToPaste: Record<string, any> = {};

      if (parsed.nodes && Array.isArray(parsed.nodes)) {
        // New format: workflow subgraph
        nodesToPaste = parsed.nodes;
        connectionsToPaste = parsed.connections || {};
        pinDataToPaste = parsed.pinData || {};
      } else if (Array.isArray(parsed)) {
        // Legacy format: array of nodes
        nodesToPaste = parsed;
      } else if (parsed.type && parsed.name) {
        // Legacy format: single node
        nodesToPaste = [parsed];
      } else {
        // Unknown format
        return;
      }

      // Validate nodes
      const isValidNodes = nodesToPaste.every((node) => node.type && node.name);
      if (!isValidNodes || nodesToPaste.length === 0) return;

      // Determine paste position
      let baseX: number;
      let baseY: number;

      if (lastMouseCanvasPos) {
        // Use last mouse position, snapped to 20px grid
        baseX = Math.round(lastMouseCanvasPos.x / 20) * 20;
        baseY = Math.round(lastMouseCanvasPos.y / 20) * 20;
      } else {
        // Fallback to viewport center, snapped to 20px grid
        const canvasRect = canvasRef.current?.getBoundingClientRect();
        if (canvasRect) {
          const centerX = (canvasRect.width / 2 - pan.x) / zoom;
          const centerY = (canvasRect.height / 2 - pan.y) / zoom;
          baseX = Math.round(centerX / 20) * 20;
          baseY = Math.round(centerY / 20) * 20;
        } else {
          baseX = 0;
          baseY = 0;
        }
      }

      // Calculate bounding box of nodes to paste (find leftmost/topmost position)
      let minX = Infinity;
      let minY = Infinity;
      for (const node of nodesToPaste) {
        if (node.position && node.position.length >= 2) {
          minX = Math.min(minX, node.position[0]);
          minY = Math.min(minY, node.position[1]);
        }
      }

      // If no positions found, default to 0
      if (minX === Infinity) minX = 0;
      if (minY === Infinity) minY = 0;

      // Build name mapping: old name -> new name
      const nameMapping: Record<string, string> = {};

      // Pre-generate unique names (synchronously) to avoid race conditions
      for (const node of nodesToPaste) {
        const uniqueName = generateUniqueNodeNameFromExisting(node.name, workflow.nodes);
        nameMapping[node.name] = uniqueName;
        // Update workflow.nodes in-memory so next iteration sees the new name
        workflow.nodes.push({ ...node, name: uniqueName } as any);
      }

      // Create nodes with preserved relative positions
      const pastePromises = nodesToPaste.map(async (node) => {
        const uniqueName = nameMapping[node.name];

        // Calculate relative offset from bounding box origin
        const nodeX = node.position?.[0] ?? 0;
        const nodeY = node.position?.[1] ?? 0;
        const relativeX = nodeX - minX;
        const relativeY = nodeY - minY;

        // Final position: cursor/center + relative offset, snapped to grid
        const finalX = Math.round((baseX + relativeX) / 20) * 20;
        const finalY = Math.round((baseY + relativeY) / 20) * 20;

        // Load default parameters from config API
        let defaultParameters: Record<string, unknown> = {};
        try {
          const defaultsRes = await fetch(`${CONFIG_API_URL}/nodes/${encodeURIComponent(node.type)}/defaults`);
          if (defaultsRes.ok) {
            const defaultsData = await defaultsRes.json();
            defaultParameters = defaultsData.defaults || {};
          }
        } catch (error) {
          console.warn("Failed to load node defaults:", error);
        }

        // Merge defaults with copied parameters
        const mergedParameters = { ...defaultParameters, ...(node.parameters || {}) };

        const result = await addNodeMutation.mutateAsync({
          workflowId: flowId,
          nodeData: {
            name: uniqueName,
            type: node.type,
            position: [finalX, finalY],
            parameters: mergedParameters,
            typeVersion: node.typeVersion || 1,
          },
        });

        return { oldName: node.name, newName: uniqueName, nodeId: result.id };
      });

      await Promise.all(pastePromises);

      // Wait a bit for WebSocket to update workflow state
      await new Promise((resolve) => setTimeout(resolve, 300));

      // Fetch fresh workflow to get updated connections
      const freshWorkflow = await configApi.getWorkflow(flowId);

      // Update workflow with connections if present
      if (Object.keys(connectionsToPaste).length > 0) {
        const updatedWorkflow = { ...freshWorkflow };

        // Remap connections to new node names
        for (const [oldSourceName, sourceConnections] of Object.entries(connectionsToPaste)) {
          const newSourceName = nameMapping[oldSourceName];
          if (!newSourceName) continue;

          updatedWorkflow.connections[newSourceName] = updatedWorkflow.connections[newSourceName] || {};

          for (const [outputType, outputConnections] of Object.entries(sourceConnections)) {
            const remappedConnections = (outputConnections as any[]).map((connectionGroup: any[]) =>
              connectionGroup.map((conn: any) => ({
                ...conn,
                node: nameMapping[conn.node] || conn.node,
              })),
            );

            updatedWorkflow.connections[newSourceName][outputType] = remappedConnections;
          }
        }

        await configApi.updateWorkflow(flowId, updatedWorkflow);
      }

      // Update workflow with pinData if present
      if (Object.keys(pinDataToPaste).length > 0) {
        const freshWorkflowForPinData = await configApi.getWorkflow(flowId);
        const updatedWorkflow = { ...freshWorkflowForPinData };
        updatedWorkflow.pinData = updatedWorkflow.pinData || {};

        for (const [oldNodeName, pinData] of Object.entries(pinDataToPaste)) {
          const newNodeName = nameMapping[oldNodeName];
          if (newNodeName) {
            updatedWorkflow.pinData[newNodeName] = pinData;
          }
        }

        await configApi.updateWorkflow(flowId, updatedWorkflow);
      }

      toast.success(`Pasted ${nodesToPaste.length} node${nodesToPaste.length > 1 ? "s" : ""}`);
    } catch (error) {
      console.error("Failed to paste nodes:", error);
      toast.error("Failed to paste from clipboard");
    }
  }, [workflow, flowId, lastMouseCanvasPos, pan, zoom, canvasRef, generateUniqueNodeNameFromExisting, addNodeMutation]);

  // Duplicate selected nodes (copy + paste in place with offset)
  const handleDuplicate = useCallback(async () => {
    if (!workflow || !flowId || selectedNodes.size === 0) return;

    try {
      // Get selected nodes data
      const nodesToDuplicate = workflow.nodes.filter((node) => selectedNodes.has(node.id || node.name));

      if (nodesToDuplicate.length === 0) return;

      // Build set of selected node names for connection filtering
      const selectedNodeNames = new Set(nodesToDuplicate.map((n) => n.name));

      // Filter connections: only include connections where both source and target are selected
      const filteredConnections: Record<string, any> = {};
      for (const [sourceName, sourceConnections] of Object.entries(workflow.connections || {})) {
        if (!selectedNodeNames.has(sourceName)) continue;

        const filteredSourceConnections: Record<string, any> = {};
        for (const [outputType, outputConnections] of Object.entries(sourceConnections)) {
          const filteredOutputConnections = (outputConnections as any[])
            .map((connectionGroup: any[]) => connectionGroup.filter((conn: any) => selectedNodeNames.has(conn.node)))
            .filter((group: any[]) => group.length > 0);

          if (filteredOutputConnections.length > 0) {
            filteredSourceConnections[outputType] = filteredOutputConnections;
          }
        }

        if (Object.keys(filteredSourceConnections).length > 0) {
          filteredConnections[sourceName] = filteredSourceConnections;
        }
      }

      // Build name mapping: old name -> new name
      const nameMapping: Record<string, string> = {};

      // Pre-generate unique names (synchronously) to avoid race conditions
      for (const node of nodesToDuplicate) {
        const uniqueName = generateUniqueNodeNameFromExisting(node.name, workflow.nodes);
        nameMapping[node.name] = uniqueName;
        // Update workflow.nodes in-memory so next iteration sees the new name
        workflow.nodes.push({ ...node, name: uniqueName } as any);
      }

      // Create nodes with offset position (40px down, 40px right)
      const duplicatePromises = nodesToDuplicate.map(async (node) => {
        const uniqueName = nameMapping[node.name];
        const nodeX = node.position?.[0] ?? 0;
        const nodeY = node.position?.[1] ?? 0;

        // Offset by 40px, snapped to 20px grid
        const finalX = Math.round((nodeX + 40) / 20) * 20;
        const finalY = Math.round((nodeY + 40) / 20) * 20;

        // Load default parameters from config API
        let defaultParameters: Record<string, unknown> = {};
        try {
          const defaultsRes = await fetch(`${CONFIG_API_URL}/nodes/${encodeURIComponent(node.type)}/defaults`);
          if (defaultsRes.ok) {
            const defaultsData = await defaultsRes.json();
            defaultParameters = defaultsData.defaults || {};
          }
        } catch (error) {
          console.warn("Failed to load node defaults:", error);
        }

        // Merge defaults with copied parameters
        const mergedParameters = { ...defaultParameters, ...(node.parameters || {}) };

        const result = await addNodeMutation.mutateAsync({
          workflowId: flowId,
          nodeData: {
            name: uniqueName,
            type: node.type,
            position: [finalX, finalY],
            parameters: mergedParameters,
            typeVersion: node.typeVersion || 1,
          },
        });

        return { oldName: node.name, newName: uniqueName, nodeId: result.id };
      });

      const createdNodes = await Promise.all(duplicatePromises);

      // Wait a bit for WebSocket to update workflow state
      await new Promise((resolve) => setTimeout(resolve, 300));

      // Fetch fresh workflow to get updated connections
      const freshWorkflow = await configApi.getWorkflow(flowId);

      // Update workflow with connections if present
      if (Object.keys(filteredConnections).length > 0) {
        const updatedWorkflow = { ...freshWorkflow };

        // Remap connections to use new node names
        const remappedConnections: Record<string, any> = {};
        for (const [sourceName, sourceConnections] of Object.entries(filteredConnections)) {
          const newSourceName = nameMapping[sourceName];
          if (!newSourceName) continue;

          const remappedSourceConnections: Record<string, any> = {};
          for (const [outputType, outputConnections] of Object.entries(sourceConnections)) {
            const remappedOutputConnections = (outputConnections as any[]).map((connectionGroup: any[]) =>
              connectionGroup.map((conn: any) => ({
                ...conn,
                node: nameMapping[conn.node] || conn.node,
              })),
            );

            remappedSourceConnections[outputType] = remappedOutputConnections;
          }

          remappedConnections[newSourceName] = remappedSourceConnections;
        }

        // Merge with existing connections
        updatedWorkflow.connections = {
          ...(updatedWorkflow.connections || {}),
          ...remappedConnections,
        };

        // Update via API
        await configApi.updateWorkflow(flowId, updatedWorkflow);
      }

      // Select newly created nodes
      const newNodeIds = createdNodes.map((n) => n.nodeId);
      setSelectedNodes(new Set(newNodeIds));

      toast.success(`Duplicated ${nodesToDuplicate.length} node${nodesToDuplicate.length > 1 ? "s" : ""}`);
    } catch (error) {
      console.error("Failed to duplicate nodes:", error);
      toast.error("Failed to duplicate nodes");
    }
  }, [workflow, flowId, selectedNodes, generateUniqueNodeNameFromExisting, addNodeMutation]);

  // Extract to Subflow - open dialog with validation
  const handleExtractToSubflow = useCallback(() => {
    if (!workflow || !flowId) return;

    // Use saved selection if available (from context menu), otherwise current selection
    const nodesToExtract = savedSelection || selectedNodes;

    if (nodesToExtract.size < 2) {
      toast.error("Select at least 2 nodes to extract");
      return;
    }

    const selectedNodeIds = Array.from(nodesToExtract);
    const validation = validateSubflowExtraction(workflow, selectedNodeIds);

    if (!validation.valid) {
      // Show validation error as toast, don't open dialog
      toast.error(validation.error || "Cannot extract to subflow");
      return;
    }

    // Validation passed, save node IDs and open dialog
    setExtractToSubflowNodeIds(selectedNodeIds);
    setExtractToSubflowError(null);
    setExtractToSubflowDialogOpen(true);
  }, [workflow, flowId, selectedNodes, savedSelection]);

  // Confirm extraction after dialog
  const handleConfirmExtractToSubflow = useCallback(
    async (subflowName: string) => {
      if (!workflow || !flowId || extractToSubflowNodeIds.length === 0) return;

      try {
        const result = await extractToSubflow({
          workflowId: flowId,
          workflow,
          selectedNodeIds: extractToSubflowNodeIds,
          subflowName,
        });

        if (result.success && result.subflowId) {
          toast.success(`Created ${subflowName}`);

          // Clear selection and saved selection
          setSelectedNodes(new Set());
          setSavedSelection(null);
          setExtractToSubflowNodeIds([]);

          // Close dialog
          setExtractToSubflowDialogOpen(false);

          // Refresh workflow
          await queryClient.invalidateQueries({ queryKey: ["workflow", flowId] });
          await queryClient.invalidateQueries({ queryKey: ["workflows"] });

          // Open the new subflow in editor after a brief delay
          setTimeout(() => {
            window.location.href = `/flows/${result.subflowId}`;
          }, 500);
        } else {
          toast.error(`Failed to extract subflow: ${result.error}`);
        }
      } catch (error) {
        console.error("Failed to extract subflow:", error);
        toast.error("Failed to extract subflow");
      }
    },
    [workflow, flowId, extractToSubflowNodeIds, queryClient],
  );

  // Determine if current selection can be extracted to subflow
  const canExtractToSubflow = useMemo(() => {
    if (!workflow) return false;

    // Use saved selection if available (from context menu), otherwise current selection
    const nodesToCheck = savedSelection || selectedNodes;

    if (nodesToCheck.size < 2) return false;

    const selectedNodeIds = Array.from(nodesToCheck);
    const validation = validateSubflowExtraction(workflow, selectedNodeIds);
    return validation.valid;
  }, [workflow, selectedNodes, savedSelection]);

  // Keyboard shortcuts
  useHotkeys("shift+0", () => {
    setZoom(1);
  });

  useHotkeys("escape", () => {
    if (nodeDragState?.isDragging) {
      setNodeDragState(null);
    } else if (dragState.isDragging) {
      cancelDrag();
    }
  });

  // Undo/Redo keyboard shortcuts
  useHotkeys(
    "mod+z",
    async (e) => {
      console.log("[Undo] Cmd+Z pressed", {
        canUndo: localHistory.canUndo,
        hasWorkflow: !!workflow,
        flowId,
      });

      e.preventDefault();

      if (!workflow || !flowId) {
        console.log("[Undo] No workflow or flowId");
        return;
      }

      if (!localHistory.canUndo) {
        console.log("[Undo] Cannot undo - no history");
        toast.info("Nothing to undo");
        return;
      }

      const patch = localHistory.undo();
      console.log("[Undo] Got patch:", patch);

      if (!patch) {
        console.log("[Undo] No patch returned");
        return;
      }

      try {
        let message = "Change reverted";

        if (patch.type === "deleteNodes") {
          // Restore deleted nodes and connections
          console.log("[Undo] Restoring deleted nodes and connections...");

          // Get current workflow
          const currentWorkflow = await configApi.getWorkflow(flowId);

          // Restore nodes
          for (const nodeData of patch.nodes) {
            currentWorkflow.nodes.push(nodeData);
          }

          // Restore connections
          for (const [sourceName, sourceConnections] of Object.entries(patch.connections)) {
            if (!currentWorkflow.connections[sourceName]) {
              currentWorkflow.connections[sourceName] = {};
            }

            for (const [outputType, outputConnections] of Object.entries(sourceConnections)) {
              if (!currentWorkflow.connections[sourceName][outputType]) {
                currentWorkflow.connections[sourceName][outputType] = [];
              }

              // Merge connections
              for (const connectionGroup of outputConnections as any[]) {
                currentWorkflow.connections[sourceName][outputType].push(connectionGroup);
              }
            }
          }

          await configApi.updateWorkflow(flowId, currentWorkflow);
          console.log("[Undo] Success!");
          message = `Restored ${patch.nodes.length} node${patch.nodes.length !== 1 ? "s" : ""}`;
        } else {
          // Handle patch-based undo (existing logic)
          console.log("[Undo] Applying revertPatch...");
          const updatedWorkflow = revertPatch(workflow, patch);
          console.log("[Undo] Updated workflow:", updatedWorkflow);

          console.log("[Undo] Sending to server...");
          await configApi.updateWorkflow(flowId, updatedWorkflow);
          console.log("[Undo] Success!");

          // Create descriptive message
          if (patch.type === "patchNode") {
            // Find node name by ID
            const node = workflow.nodes.find((n) => n.id === patch.nodeId);
            const nodeName = node?.name || patch.nodeId;

            if (patch.field === "position") {
              message = `"${nodeName}" position reverted`;
            } else if (patch.field.startsWith("parameters.")) {
              const param = patch.field.replace("parameters.", "");
              message = `"${nodeName}" parameter "${param}" reverted`;
            } else {
              message = `"${nodeName}" ${patch.field} reverted`;
            }
          } else if (patch.type === "patchRoot") {
            message = `Workflow ${patch.field} reverted`;
          }
        }

        toast.success(message);
      } catch (error) {
        console.error("Failed to undo:", error);
        toast.error("Failed to undo");
      }
    },
    { enableOnFormTags: false, enabled: !selectedNode && !readonly },
    [localHistory, workflow, flowId, selectedNode, readonly],
  );

  useHotkeys(
    "mod+shift+z",
    async (e) => {
      console.log("[Redo] Cmd+Shift+Z pressed", {
        canRedo: localHistory.canRedo,
        hasWorkflow: !!workflow,
        flowId,
      });

      e.preventDefault();

      if (!workflow || !flowId) {
        console.log("[Redo] No workflow or flowId");
        return;
      }

      if (!localHistory.canRedo) {
        console.log("[Redo] Cannot redo - no history");
        toast.info("Nothing to redo");
        return;
      }

      const patch = localHistory.redo();
      console.log("[Redo] Got patch:", patch);

      if (!patch) {
        console.log("[Redo] No patch returned");
        return;
      }

      try {
        let message = "Change restored";

        if (patch.type === "deleteNodes") {
          // Redo deletion: delete nodes again
          console.log("[Redo] Re-deleting nodes and connections...");

          const currentWorkflow = await configApi.getWorkflow(flowId);

          // Remove nodes
          const nodeNamesToDelete = new Set(patch.nodes.map((n: any) => n.name));
          currentWorkflow.nodes = currentWorkflow.nodes.filter((n) => !nodeNamesToDelete.has(n.name));

          // Remove connections
          for (const [sourceName, sourceConnections] of Object.entries(patch.connections)) {
            if (currentWorkflow.connections[sourceName]) {
              for (const [outputType, outputConnections] of Object.entries(sourceConnections)) {
                if (currentWorkflow.connections[sourceName][outputType]) {
                  // Remove the specific connections
                  const connectionsToRemove = new Set(
                    (outputConnections as any[]).flatMap((group) => group.map((conn: any) => conn.node)),
                  );

                  currentWorkflow.connections[sourceName][outputType] = currentWorkflow.connections[sourceName][
                    outputType
                  ]
                    .map((group: any[]) => group.filter((conn: any) => !connectionsToRemove.has(conn.node)))
                    .filter((group: any[]) => group.length > 0);

                  if (currentWorkflow.connections[sourceName][outputType].length === 0) {
                    delete currentWorkflow.connections[sourceName][outputType];
                  }
                }
              }

              if (Object.keys(currentWorkflow.connections[sourceName]).length === 0) {
                delete currentWorkflow.connections[sourceName];
              }
            }
          }

          await configApi.updateWorkflow(flowId, currentWorkflow);
          console.log("[Redo] Success!");
          message = `Re-deleted ${patch.nodes.length} node${patch.nodes.length !== 1 ? "s" : ""}`;
        } else {
          // Handle patch-based redo (existing logic)
          console.log("[Redo] Applying applyPatch...");
          const updatedWorkflow = applyPatch(workflow, patch);
          console.log("[Redo] Updated workflow:", updatedWorkflow);

          console.log("[Redo] Sending to server...");
          await configApi.updateWorkflow(flowId, updatedWorkflow);
          console.log("[Redo] Success!");

          // Create descriptive message
          if (patch.type === "patchNode") {
            // Find node name by ID
            const node = workflow.nodes.find((n) => n.id === patch.nodeId);
            const nodeName = node?.name || patch.nodeId;

            if (patch.field === "position") {
              message = `"${nodeName}" position restored`;
            } else if (patch.field.startsWith("parameters.")) {
              const param = patch.field.replace("parameters.", "");
              message = `"${nodeName}" parameter "${param}" restored`;
            } else {
              message = `"${nodeName}" ${patch.field} restored`;
            }
          } else if (patch.type === "patchRoot") {
            message = `Workflow ${patch.field} restored`;
          }
        }

        toast.success(message);
      } catch (error) {
        console.error("Failed to redo:", error);
        toast.error("Failed to redo");
      }
    },
    { enableOnFormTags: false, enabled: !selectedNode && !readonly },
    [localHistory, workflow, flowId, selectedNode, readonly],
  );

  // Cursor mode hotkeys (deactivate drawing tools when switching to cursor mode)
  useHotkeys(
    "escape",
    () => {
      // Check ref instead of state to avoid race condition with Sheet closing
      if (nodesPaletteOpen || selectedNode || isHistoryOpenRef.current) {
        return;
      }
      setCursorMode("pan");
      setActiveTool(null);
    },
    { enableOnFormTags: false },
    [nodesPaletteOpen, selectedNode],
  );
  useHotkeys("1", () => {
    setCursorMode("select");
    setActiveTool(null);
  });

  // Drawing tool hotkeys
  useHotkeys(
    "p",
    () => {
      setActiveTool(activeTool === "pen" ? null : "pen");
    },
    { enableOnFormTags: false },
    [activeTool],
  );

  useHotkeys(
    "e",
    () => {
      setActiveTool(activeTool === "eraser" ? null : "eraser");
    },
    { enableOnFormTags: false },
    [activeTool],
  );

  // Color picker hotkey (C) - doesn't need to do anything, handled by toolbar button
  // useHotkeys("c", () => {}, { enableOnFormTags: false });

  // Sticky note hotkey
  useHotkeys(
    "s",
    () => {
      if (!readonly) {
        handleCreateSticky();
      }
    },
    { enableOnFormTags: false, enabled: !readonly },
    [handleCreateSticky, readonly],
  );

  // Extract to Subflow: Cmd+Shift+G
  useHotkeys(
    "mod+shift+g",
    (e) => {
      if (!readonly && selectedNodes.size >= 2) {
        e.preventDefault();
        handleExtractToSubflow();
      }
    },
    { enableOnFormTags: false, enabled: !readonly },
    [readonly, selectedNodes, handleExtractToSubflow],
  );

  // Open nodes palette: A (Add node)
  useHotkeys(
    "a",
    (e) => {
      if (!readonly) {
        e.preventDefault();
        setNodesPaletteOpen(true);
      }
    },
    { enableOnFormTags: false, enabled: !readonly },
    [readonly],
  );

  // Show hotkeys dialog: ?
  useHotkeys(
    "shift+/",
    (e) => {
      e.preventDefault();
      setHotkeysDialogOpen(true);
    },
    { enableOnFormTags: false },
    [],
  );


  // Delete hotkeys: Backspace, Delete
  useHotkeys(
    "backspace,delete",
    (e) => {
      e.preventDefault();
      if (selectedNodes.size > 0 || selectedConnections.size > 0) {
        setShowDeleteDialog(true);
      }
    },
    { enableOnFormTags: false, enabled: !selectedNode && !readonly },
    [selectedNodes, selectedConnections, selectedNode, readonly],
  );

  // Instant delete: Cmd+Backspace (no dialog)
  useHotkeys(
    "mod+backspace",
    (e) => {
      e.preventDefault();
      if (showDeleteDialog) {
        // If dialog is open, confirm it
        handleDeleteNodes();
      } else if (selectedNodes.size > 0 || selectedConnections.size > 0) {
        // If dialog is closed, delete instantly without dialog
        handleDeleteNodes();
      }
    },
    { enableOnFormTags: true, enabled: !selectedNode && !readonly }, // Enable in dialog and everywhere, but not when NodeEditor is open or readonly
    [showDeleteDialog, selectedNodes, selectedConnections, selectedNode, readonly], // Re-bind when state changes
  );

  // Save hotkey: Cmd+S (only when NodeEditor is closed)
  useHotkeys(
    "mod+s",
    (e) => {
      e.preventDefault();
      if (!selectedNode) {
        handleSave();
      }
    },
    { enableOnFormTags: false },
    [selectedNode, commitState, commitMessage, gitStatus],
  );

  // Copy hotkey: Cmd+C
  useHotkeys(
    "mod+c",
    (e) => {
      // Don't prevent default if user has text selected (allow native copy)
      const selection = window.getSelection();
      if (selection && selection.toString().length > 0) {
        return;
      }

      e.preventDefault();
      handleCopy();
    },
    { enableOnFormTags: false, enabled: !selectedNode && !readonly },
    [handleCopy, selectedNode, readonly],
  );

  // Cut hotkey: Cmd+X
  useHotkeys(
    "mod+x",
    (e) => {
      e.preventDefault();
      handleCopy();
      // Delete selected nodes after copying
      if (selectedNodes.size > 0 || selectedConnections.size > 0) {
        handleDeleteNodes();
      }
    },
    { enableOnFormTags: false, enabled: !selectedNode && !readonly },
    [handleCopy, handleDeleteNodes, selectedNodes, selectedConnections, selectedNode, readonly],
  );

  // Paste hotkey: Cmd+V
  useHotkeys(
    "mod+v",
    (e) => {
      e.preventDefault();
      handlePaste();
    },
    { enableOnFormTags: false, enabled: !selectedNode && !readonly },
    [handlePaste, selectedNode, readonly],
  );

  // Select all hotkey: Cmd+A
  useHotkeys(
    "mod+a",
    (e) => {
      e.preventDefault();
      if (workflow?.nodes) {
        const allNodeIds = new Set<string>(workflow.nodes.map((n) => n.id || n.name));
        setSelectedNodes(allNodeIds);
      }
    },
    { enableOnFormTags: false, enabled: !selectedNode && !readonly },
    [workflow, selectedNode, readonly],
  );

  // Duplicate hotkey: Cmd+D
  useHotkeys(
    "mod+d",
    (e) => {
      e.preventDefault();
      if (selectedNodes.size > 0) {
        handleDuplicate();
      }
    },
    { enableOnFormTags: false, enabled: !selectedNode && !readonly },
    [handleDuplicate, selectedNodes, selectedNode, readonly],
  );

  // Helper to get node position with drag offset or optimistic position applied
  const getNodePosition = (nodeId: string, nodeName: string, baseX: number, baseY: number) => {
    // First, check for optimistic position (takes precedence)
    const optimistic = optimisticPositions.get(nodeId);
    if (optimistic) {
      return { x: optimistic[0], y: optimistic[1] };
    }

    let x = baseX;
    let y = baseY;

    // Apply drag offset if this node is being dragged
    if (nodeDragState?.isDragging && nodeDragState.nodeIds.includes(nodeId)) {
      const offset = nodeDragState.currentOffset || { x: 0, y: 0 };
      x += offset.x;
      y += offset.y;
    }

    return { x, y };
  };

  // Pre-calculate connected ports for all nodes to avoid re-creating Sets in render loop
  // This is crucial for React.memo to work properly on BasicNode/AIAgentNode
  const connectedPortsMap = useMemo(() => {
    if (!workflow?.connections) return new Map<string, Set<string>>();

    const portsMap = new Map<string, Set<string>>();

    // Create a map of node names to types for quick lookup
    const nodeTypeMap = new Map<string, string>();
    workflow.nodes?.forEach((node) => {
      portsMap.set(node.name, new Set<string>());
      nodeTypeMap.set(node.name, node.type);
    });

    // Calculate connected ports
    Object.entries(workflow.connections).forEach(([sourceName, conns]) => {
      // Add output ports for source node
      const sourcePorts = portsMap.get(sourceName);
      if (sourcePorts) {
        // Check main output connections
        if (conns.main && Array.isArray(conns.main)) {
          // Get output count for this node type
          const nodeType = nodeTypeMap.get(sourceName);
          const outputCount = nodeType ? nodeMetadata[nodeType]?.outputs?.length || 1 : 1;

          // For nodes with multiple outputs (If, Switch), check each output index
          conns.main.forEach((outputGroup: any, index: number) => {
            if (Array.isArray(outputGroup) && outputGroup.length > 0) {
              // For single output nodes, use "main-output", for multiple use "main-output-0", "main-output-1", etc.
              const portKey = outputCount > 1 ? `main-output-${index}` : "main-output";
              sourcePorts.add(portKey);
            }
          });
        }
        // Check AI output connections (subnodes have output port)
        Object.keys(conns).forEach((key) => {
          if (key.startsWith("ai_")) {
            const connGroup = conns[key];
            if (Array.isArray(connGroup)) {
              const hasConnection = connGroup.some(
                (outputGroup: any) => Array.isArray(outputGroup) && outputGroup.length > 0,
              );
              if (hasConnection) {
                // For subnodes, mark output port as connected
                sourcePorts.add("output");
              }
            }
          }
        });
      }

      // Add input ports for target nodes
      conns.main?.forEach((outputGroup: any) => {
        outputGroup.forEach((conn: any) => {
          const targetPorts = portsMap.get(conn.node);
          if (targetPorts) {
            targetPorts.add("main-input");
          }
        });
      });

      // Check AI input connections
      Object.entries(conns).forEach(([connType, connGroups]) => {
        if (!connType.startsWith("ai_")) return;
        if (!Array.isArray(connGroups)) return;
        connGroups.forEach((outputGroup: any) => {
          if (!Array.isArray(outputGroup)) return;
          outputGroup.forEach((conn: any) => {
            const targetPorts = portsMap.get(conn.node);
            if (targetPorts) {
              targetPorts.add(connType);
            }
          });
        });
      });
    });

    return portsMap;
  }, [workflow?.connections, workflow?.nodes, nodeMetadata]);

  // Render connections from workflow config - memoized to avoid recalculation
  const renderedConnections = useMemo(() => {
    if (!workflow?.connections || !workflow?.nodes) return null;

    const nodePositions = new Map(
      workflow.nodes.map((node) => {
        const baseX = node.position?.[0] ?? 0;
        const baseY = node.position?.[1] ?? 0;
        const { x, y } = getNodePosition(node.id, node.name, baseX, baseY);

        // Get output count from metadata
        const outputCount = nodeMetadata[node.type]?.outputs?.length || 1;

        // Check if node has bottom port (outputParserStructured)
        const hasBottomPort = node.type === "@n8n/n8n-nodes-langchain.outputParserStructured";

        return [
          node.name,
          {
            id: node.id,
            x,
            y,
            isAI: node.type === "@n8n/n8n-nodes-langchain.agent",
            isIf: node.type === "n8n-nodes-base.if",
            outputCount,
            hasBottomPort,
          },
        ];
      }),
    );

    const lines: JSX.Element[] = [];

    Object.entries(workflow.connections).forEach(([fromNodeName, conns]) => {
      const fromNode = nodePositions.get(fromNodeName);
      if (!fromNode) return;

      // Render main connections (solid lines)
      conns.main?.forEach((outputGroup, outputIndex) => {
        outputGroup.forEach((conn, connIndex) => {
          const toNode = nodePositions.get(conn.node);
          if (!toNode) return;

          // AI Agent nodes are 200px wide, basic nodes are 100px
          const fromWidth = fromNode.isAI ? 200 : 100;
          const nodeHeight = 100;

          // Calculate Y position based on output count and index
          let fromY = fromNode.y + nodeHeight / 2;
          if (fromNode.outputCount > 1) {
            // Match the port positioning logic from BasicNode
            let yPercent: number;
            if (fromNode.outputCount === 2) {
              yPercent = outputIndex === 0 ? 0.3 : 0.7;
            } else {
              // For 3+ outputs, distribute evenly with 20% padding
              const usableHeight = 0.6; // 60% of node height
              const step = usableHeight / (fromNode.outputCount - 1);
              yPercent = 0.2 + step * outputIndex;
            }
            fromY = fromNode.y + nodeHeight * yPercent;
          }

          // Include output/connection index for unique ID
          // Format: fromNodeId|fromNodeName->toNodeId|toNodeName:outputIndex
          const connectionId = `${fromNode.id}|${fromNodeName}->${toNode.id}|${conn.node}:${outputIndex}`;
          const isSelected = selectedConnections.has(connectionId);
          const isHovered = hoveredConnection === connectionId;

          lines.push(
            <ConnectionLine
              key={`${fromNodeName}-${conn.node}-${outputIndex}-${connIndex}`}
              x1={fromNode.x + fromWidth}
              y1={fromY}
              x2={toNode.x}
              y2={toNode.y + nodeHeight / 2}
              isSelected={isSelected}
              isHovered={isHovered}
              connectionId={connectionId}
              zIndex={isSelected || isHovered ? 100 : 1}
              readonly={readonly}
            />,
          );
        });
      });

      // Render AI connections (dashed lines from sub-nodes)
      Object.entries(conns).forEach(([connType, connGroups]) => {
        if (!connType.startsWith("ai_")) return; // Only AI connections
        if (!Array.isArray(connGroups)) return;

        connGroups?.forEach((outputGroup: any, outputIndex: number) => {
          if (!Array.isArray(outputGroup)) return;

          outputGroup.forEach((conn: any, connIndex: number) => {
            const toNode = nodePositions.get(conn.node);
            if (!toNode) return;

            // Sub-nodes are 64px wide, 40px tall
            // BasicNode (outputParserStructured) is 100px wide, 100px tall
            const subNodeWidth = 64;
            const subNodeHeight = SUBNODE_HEIGHT;
            const basicNodeWidth = 100;
            const basicNodeHeight = 100;
            const aiNodeWidth = 200;
            const aiNodeHeight = 100;

            // Check if source node (fromNode) is BasicNode with bottom port
            const fromNodeIsBasic = fromNode.hasBottomPort;
            const fromNodeWidth = fromNodeIsBasic ? basicNodeWidth : subNodeWidth;
            const fromNodeHeight = fromNodeIsBasic ? basicNodeHeight : subNodeHeight;

            // Check if toNode is AI Agent or subnode
            const toNodeIsAI = toNode.isAI;
            const toNodeWidth = toNodeIsAI ? aiNodeWidth : subNodeWidth;
            const toNodeHeight = toNodeIsAI ? aiNodeHeight : subNodeHeight;

            // Определяем позиции выхода/входа в зависимости от типа соединения
            let exitX = toNode.x + toNodeWidth / 2; // По умолчанию центр
            let exitY = toNode.y + toNodeHeight; // По умолчанию снизу
            let entryX = fromNode.x + fromNodeWidth / 2; // По умолчанию центр
            let entryY = fromNode.y; // По умолчанию сверху саб-ноды (source)
            let exitFromTop = false; // Выход снизу target ноды
            let entryFromTop = true; // Вход сверху source ноды

            if (toNodeIsAI) {
              // Target is AI Agent - use AI port positions
              if (connType === "ai_languageModel") {
                exitX = toNode.x + aiNodeWidth / 3 / 2; // Середина первой трети
              } else if (connType === "ai_tool") {
                exitX = toNode.x + aiNodeWidth - aiNodeWidth / 3 / 2; // Середина третьей трети
              } else if (connType === "ai_outputParser") {
                exitX = toNode.x + aiNodeWidth * 0.75; // ¾ от ширины AI ноды
                exitY = toNode.y; // Выход сверху AI ноды

                if (fromNodeIsBasic) {
                  // Source is BasicNode with bottom port (outputParserStructured)
                  entryX = fromNode.x + fromNodeWidth; // Right side of BasicNode
                  entryY = fromNode.y + fromNodeHeight / 2; // Middle height
                  entryFromTop = false; // Entry from right side (will use ConnectionLine)
                } else {
                  // Source is SubNode
                  entryY = fromNode.y + subNodeHeight; // Вход снизу саб-ноды
                  entryFromTop = false; // Вход снизу саб-ноды
                }
                exitFromTop = true; // Выход сверху AI ноды
              }
            } else {
              // Target is subnode or BasicNode with bottom port
              const toNodeIsBasic = toNode.hasBottomPort;

              if (toNodeIsBasic) {
                // Target is outputParserStructured (BasicNode with bottom port)
                // Line enters bottom of target, exits TOP of source (lmChatOpenRouter)
                exitX = toNode.x + basicNodeWidth / 2; // Center of BasicNode (x1)
                exitY = toNode.y + basicNodeHeight; // Bottom of BasicNode (y1) - line arrives here
                entryX = fromNode.x + fromNodeWidth / 2; // Center of source SubNode (x2)
                entryY = fromNode.y; // TOP of source SubNode (y2) - line starts here
                // SubConnectionLine: x1,y1=target bottom, x2,y2=source top
                exitFromTop = false; // Control at target (x1 bottom) goes down - line arrives from above
                entryFromTop = true; // Control at source (x2 top) goes up - line exits upward
              } else if (connType === "ai_languageModel" || connType === "ai_tool") {
                // Target is subnode (tool or model)
                if (fromNodeIsBasic) {
                  // Source is outputParserStructured -> Target is tool/model
                  // SubConnectionLine draws from target to source (backwards!)
                  // So x1,y1 = target (where line visually arrives), x2,y2 = source (where line starts)
                  exitX = toNode.x + subNodeWidth / 2; // Center of target subnode (x1)
                  exitY = toNode.y; // Top of target subnode (y1) - line arrives here
                  entryX = fromNode.x + fromNodeWidth / 2; // Center of BasicNode (x2)
                  entryY = fromNode.y + basicNodeHeight; // Bottom of BasicNode (y2) - line starts here
                  // SubConnectionLine: x1,y1=target, x2,y2=source (backwards)
                  // control1 at x1 (target top) - exitTop=true means control above (line enters from above)
                  // control2 at x2 (source bottom) - entryTop=false means control below (line exits from below)
                  exitFromTop = true; // Line enters target from above
                  entryFromTop = false; // Line exits source from below
                } else {
                  // Source is subnode -> Target is subnode
                  // Model/Tool -> Parser: line exits from bottom of Parser -20, enters top of Model +20
                  exitX = toNode.x + subNodeWidth / 2;
                  exitY = toNode.y + SUBNODE_HEIGHT; // Entry 20px below top of target subnode (Model/Tool)
                  entryY = fromNode.y + subNodeHeight - SUBNODE_HEIGHT; // Exit 20px above bottom of source subnode (Parser)
                  exitFromTop = false; // Entry from top
                  entryFromTop = true; // Exit from bottom
                }
              }
            }

            // Format: fromNodeId|fromNodeName->toNodeId|toNodeName:connType
            const connectionId = `${fromNode.id}|${fromNodeName}->${toNode.id}|${conn.node}:${connType}`;
            const isSelected = selectedConnections.has(connectionId);
            const isHovered = hoveredConnection === connectionId;

            // For outputParserStructured -> AI Agent, use ConnectionLine instead of SubConnectionLine
            if (fromNodeIsBasic && toNodeIsAI && connType === "ai_outputParser") {
              lines.push(
                <ConnectionLine
                  key={`${fromNodeName}-${conn.node}-${connType}-${outputIndex}-${connIndex}`}
                  x1={entryX}
                  y1={entryY}
                  x2={exitX}
                  y2={exitY}
                  entryTop={true}
                  isSelected={isSelected}
                  isHovered={isHovered}
                  connectionId={connectionId}
                  zIndex={isSelected || isHovered ? 100 : 1}
                  readonly={readonly}
                />,
              );
            } else {
              lines.push(
                <SubConnectionLine
                  key={`${fromNodeName}-${conn.node}-${connType}-${outputIndex}-${connIndex}`}
                  x1={exitX}
                  y1={exitY}
                  x2={entryX}
                  y2={entryY}
                  exitTop={exitFromTop}
                  entryTop={entryFromTop}
                  isSelected={isSelected}
                  isHovered={isHovered}
                  connectionId={connectionId}
                  zIndex={isSelected || isHovered ? 100 : 1}
                  readonly={readonly}
                />,
              );
            }
          });
        });
      });
    });

    return lines;
  }, [
    workflow?.connections,
    workflow?.nodes,
    selectedConnections,
    hoveredConnection,
    nodeDragState,
    optimisticPositions,
    nodeMetadata,
  ]);

  return (
    <>
      <div
        ref={mainCanvasRef}
        className={cn("main-canvas", sidebarCollapsed && "sidebar-collapsed")}
        style={{
          overflow: "hidden",
          position: "relative",
          userSelect: userSelectDisabled ? "none" : "auto",
        }}
      >
        {/* Background dots - completely separate layer */}
        <svg className="dots-background" style={{ height: "100%", width: "100%" }} aria-label="Canvas background">
          <title>Canvas background</title>
          <pattern
            id={`pattern-${flowId}`}
            x={pan.x % (20 * zoom)}
            y={pan.y % (20 * zoom)}
            width={20 * zoom}
            height={20 * zoom}
            patternUnits="userSpaceOnUse"
          >
            <circle cx={zoom} cy={zoom} r={zoom} className="canvas-dot" />
          </pattern>
          <rect x="0" y="0" width="100%" height="100%" fill={`url(#pattern-${flowId})`} />
        </svg>

        {/* Drawing layer - separate layer above background, below nodes */}
        <DrawingLayer
          strokes={drawings.strokes}
          texts={drawings.texts}
          pan={pan}
          zoom={zoom}
          onStrokeAdd={handleStrokeAdd}
          onTextAdd={handleTextAdd}
          onItemErase={handleItemErase}
          onItemsErase={handleItemsErase}
          width={canvasDimensions.width}
          height={canvasDimensions.height}
          mainCanvasRef={canvasRef}
          onWheel={handleDrawingWheel}
        />

        {/* Interactive canvas layer */}
        <SimpleContextMenu
          readonly={readonly}
          contextType="canvas"
          hasSelection={false}
          connectionUnderCursor={contextMenuConnection}
          disabled={isDragging}
          onPaste={() => {
            if (!readonly) {
              handlePaste();
            }
          }}
          onSelectAll={() => {
            if (!readonly && workflow?.nodes) {
              const allNodeIds = new Set<string>(workflow.nodes.map((n) => n.id || n.name));
              setSelectedNodes(allNodeIds);
            }
          }}
          onAddNode={() => {
            if (!readonly) {
              setNodesPaletteOpen(true);
            }
          }}
          onShowHotkeys={() => {
            setHotkeysDialogOpen(true);
          }}
          onDeleteConnection={() => {
            if (!readonly && contextMenuConnection) {
              setSelectedConnections(new Set([contextMenuConnection]));
              setShowDeleteDialog(true);
            }
          }}
        >
          <div
            ref={canvasRef}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onMouseLeave={() => {
              handleMouseUp({} as React.MouseEvent);
            }}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            onDrop={handleCanvasDrop}
            onDragOver={handleCanvasDragOver}
            onContextMenu={(e) => {
              // Detect if context menu was opened over a connection
              const connectionId = findConnectionUnderCursor(e.nativeEvent);
              setContextMenuConnection(connectionId);
            }}
            style={{
              cursor: nodeDragState?.isDragging
                ? "move"
                : cursorMode === "pan"
                  ? isDragging
                    ? "grabbing"
                    : "grab"
                  : selectionBox
                    ? "crosshair"
                    : "default",
              position: "absolute",
              top: 0,
              left: 0,
              width: "100%",
              height: "100%",
              touchAction: "none",
            }}
          >
            <div
              className="flow-container"
              style={{
                position: "relative",
                width: "100%",
                height: "100%",
                transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
                transformOrigin: "0 0",
                transition: isDragging ? "none" : undefined,
                pointerEvents: isDragging ? "none" : "auto",
                // Enable willChange only during active transform to avoid blur
                // When idle, browser re-renders at native resolution
                willChange: isTransforming ? "transform" : "auto",
                // Isolate layout/style but allow overflow (no paint containment)
                contain: "layout style",
              }}
            >
              {/* Render nodes from workflow config */}
              {workflow?.nodes.map((node) => {
                const nodeId = node.id || node.name;
                const baseX = node.position[0];
                const baseY = node.position[1];

                // Get position with drag offset or optimistic position applied
                const { x, y } = getNodePosition(nodeId, node.name, baseX, baseY);

                const isWebhook = node.type.includes("webhook");
                const isExecuteWorkflow = node.type === "n8n-nodes-base.executeWorkflow";
                const isAI = node.type === "@n8n/n8n-nodes-langchain.agent";
                const isStickyNote = node.type === "n8n-nodes-base.stickyNote";

                // Get pre-calculated connected ports from useMemo map
                // ✅ PERFORMANCE FIX: use stable Set reference from connectedPortsMap
                // This allows React.memo on BasicNode/AIAgentNode to work properly
                const connectedPorts = connectedPortsMap.get(node.name) || new Set<string>();

                // Determine if node is subnode based on node type patterns and parameters.toolName
                const subNodeType = getSubNodeType(node.type, node.parameters);
                const isSubNode = !!subNodeType;

                let status = getNodeStatus(nodeId);

                // If node has pinned data, show as pinned (purple border)
                if (workflow?.pinData?.[node.name]) {
                  // If node was executed (has success/error status), show as "pinned" (bright purple)
                  // If node is idle, show as "pinned-idle" (pale purple)
                  if (status === "success" || status === "error" || status === "executing") {
                    status = "pinned";
                  } else if (status === "idle") {
                    status = "pinned-idle";
                  }
                }

                // Get node variant using pure function (defined outside component)
                const variant = getNodeVariant(node.type);

                const handleNodeMouseDown = (e: React.MouseEvent) => {
                  // Don't start drag if clicking on port or resize handle
                  const target = e.target as HTMLElement;
                  if (target.closest(".connection-port") || target.closest(".resize-handle")) {
                    return; // Let port/resize handler deal with it
                  }

                  e.stopPropagation(); // Prevent canvas panning

                  const now = Date.now();
                  const lastClick = lastClickTimeRef.current[nodeId] || 0;
                  const timeSinceLastClick = now - lastClick;

                  // Double-click detection (within 300ms)
                  if (timeSinceLastClick < 300) {
                    // Double-click - open editor (allowed in readonly mode)
                    console.log("Node double-clicked:", nodeId);
                    const data = getNodeData(nodeId);
                    setSelectedNode({
                      id: nodeId,
                      name: node.name,
                      type: node.type,
                      parameters: node.parameters,
                      input: data?.input,
                      output: data?.output,
                      error: data?.error,
                    });
                    lastClickTimeRef.current[nodeId] = 0; // Reset
                    return;
                  }

                  // Single click - prepare for selection/drag
                  lastClickTimeRef.current[nodeId] = now;

                  // Determine which nodes to drag
                  let nodesToDrag: string[];
                  if (selectedNodes.has(nodeId)) {
                    // Already selected - drag all selected nodes
                    nodesToDrag = Array.from(selectedNodes);
                  } else {
                    // Not selected
                    if (e.metaKey || e.ctrlKey) {
                      // Cmd/Ctrl + click - toggle selection (no drag)
                      setSelectedNodes((prev) => {
                        const next = new Set(prev);
                        if (next.has(nodeId)) {
                          next.delete(nodeId);
                        } else {
                          next.add(nodeId);
                        }
                        return next;
                      });
                      return; // Don't start drag
                    }
                    // Regular click - select this node and prepare to drag
                    setSelectedNodes(new Set([nodeId]));
                    setSelectedConnections(new Set()); // Clear connection selection
                    nodesToDrag = [nodeId];
                  }

                  // Don't allow drag in readonly mode
                  if (readonly) {
                    return;
                  }

                  // Start drag for selected nodes
                  if (!workflow) return;

                  const canvasRect = canvasRef.current?.getBoundingClientRect();
                  if (!canvasRect) return;

                  // Store initial positions
                  const startPositions = new Map<string, { x: number; y: number }>();
                  workflow.nodes.forEach((n) => {
                    if (nodesToDrag.includes(n.id || n.name)) {
                      startPositions.set(n.id || n.name, {
                        x: n.position?.[0] ?? 0,
                        y: n.position?.[1] ?? 0,
                      });
                    }
                  });

                  setNodeDragState({
                    isDragging: true,
                    nodeIds: nodesToDrag,
                    startPositions,
                    dragStart: { x: e.clientX, y: e.clientY },
                  });
                };

                const handleWebhookTrigger = async (e: React.MouseEvent) => {
                  e.stopPropagation();

                  const webhookPath = node.parameters?.path || "/";
                  const cleanPath = webhookPath.startsWith("/") ? webhookPath.slice(1) : webhookPath;
                  const httpMethod = node.parameters?.httpMethod || "POST";

                  console.log("Play button clicked!");

                  try {
                    // Use /webhook-test/ for test mode (with pinData support)
                    const response = await fetch(`${CORE_API_URL}/webhook-test/${cleanPath}`, {
                      method: httpMethod,
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ triggered: true, timestamp: Date.now() }),
                    });

                    if (!response.ok) {
                      console.error("Webhook trigger failed:", await response.text());
                    }
                  } catch (error) {
                    console.error("Failed to trigger webhook:", error);
                  }
                };

                const handleGoToSubflow = (e: React.MouseEvent) => {
                  e.stopPropagation();
                  const subflowId = node.parameters?.workflowId;
                  if (subflowId && flowId) {
                    // Pass parent workflow info in navigation state
                    navigate(`/flows/${subflowId}`, {
                      state: {
                        parentWorkflowId: flowId,
                        parentWorkflowName: workflow?.name,
                      },
                    });
                  }
                };

                const handlePortMouseDown = (
                  nodeId: string,
                  portId: string,
                  portType: PortType,
                  e: React.MouseEvent,
                ) => {
                  e.stopPropagation();
                  e.preventDefault();

                  // Get the port element position
                  const portElement = e.currentTarget as HTMLElement;
                  const portRect = portElement.getBoundingClientRect();
                  const canvasRect = canvasRef.current?.getBoundingClientRect();

                  if (!canvasRect) return;

                  // Calculate port position in canvas coordinates (accounting for zoom and pan)
                  const portX = (portRect.left + portRect.width / 2 - canvasRect.left - pan.x) / zoom;
                  const portY = (portRect.top + portRect.height / 2 - canvasRect.top - pan.y) / zoom;

                  startDrag(nodeId, portId, portType, { x: portX, y: portY });
                };

                const handlePortMouseEnter = (nodeId: string, portId: string, portType: PortType) => {
                  if (!dragState.isDragging) return;

                  // Check port compatibility:
                  // - Main ports: output can connect to input, input can connect to output
                  // - AI ports: bottom can connect to top, top can connect to bottom
                  const isCompatible =
                    (dragState.sourcePortType === "output" && portType === "input") ||
                    (dragState.sourcePortType === "input" && portType === "output") ||
                    (dragState.sourcePortType === "bottom" && portType === "top") ||
                    (dragState.sourcePortType === "top" && portType === "bottom");

                  if (isCompatible && nodeId !== dragState.sourceNodeId) {
                    setHoveredPort(nodeId, portId);
                  }
                };

                const handlePortMouseLeave = () => {
                  if (dragState.isDragging) {
                    setHoveredPort(null, null);
                  }
                };

                const isSelected = selectedNodes.has(nodeId);

                return (
                  <SimpleContextMenu
                    key={node.id}
                    readonly={readonly}
                    contextType="node"
                    hasSelection={isSelected || selectedNodes.has(nodeId)}
                    disabled={isDragging}
                    onOpenChange={(open) => {
                      if (open) {
                        // Save current selection before opening context menu
                        setSavedSelection(new Set(selectedNodes));

                        // If right-clicked node is not in selection, select only it
                        if (!selectedNodes.has(nodeId)) {
                          setSelectedNodes(new Set([nodeId]));
                          setSelectedConnections(new Set());
                        }
                        // Otherwise keep the multi-selection
                      } else {
                        // Clear saved selection when menu closes
                        setSavedSelection(null);
                      }
                    }}
                    onDelete={() => {
                      if (!readonly) {
                        setShowDeleteDialog(true);
                      }
                    }}
                    onCut={() => {
                      if (!readonly) {
                        handleCopy();
                        handleDeleteNodes();
                      }
                    }}
                    onCopy={() => {
                      if (!readonly) {
                        handleCopy();
                      }
                    }}
                    onDuplicate={() => {
                      if (!readonly) {
                        handleDuplicate();
                      }
                    }}
                    onExtractToSubflow={() => {
                      if (!readonly) {
                        handleExtractToSubflow();
                      }
                    }}
                    canExtractToSubflow={canExtractToSubflow}
                  >
                    <div
                      data-node-id={nodeId}
                      className={isSelected ? "node-selected" : ""}
                      style={{
                        position: "absolute",
                        left: `${x}px`,
                        top: `${y}px`,
                        cursor: readonly
                          ? "default"
                          : nodeDragState?.isDragging
                            ? "move"
                            : isSelected || selectedNodes.size > 0
                              ? "move"
                              : status && status !== "idle"
                                ? "pointer"
                                : "default",
                        pointerEvents: "auto", // Ensure node can receive events
                      }}
                      onMouseDown={handleNodeMouseDown}
                      onMouseEnter={() => {
                        if (isWebhook) setHoveredWebhook(nodeId);
                        if (isExecuteWorkflow) setHoveredExecuteWorkflow(nodeId);
                      }}
                      onMouseLeave={() => {
                        if (isWebhook) setHoveredWebhook(null);
                        if (isExecuteWorkflow) setHoveredExecuteWorkflow(null);
                      }}
                    >
                      {isStickyNote ? (
                        <StickyNote
                          content={node.parameters?.content}
                          color={node.parameters?.color}
                          width={node.parameters?.width}
                          height={node.parameters?.height}
                          x={x}
                          y={y}
                          nodeId={nodeId}
                          workflowId={flowId}
                          zoom={zoom}
                          readonly={readonly}
                        />
                      ) : isSubNode ? (
                        <SubNode
                          label={node.name}
                          status={status}
                          inverted={!!node.parameters?.jsonSchemaExample}
                          nodeId={nodeId}
                          subNodeType={subNodeType}
                          onPortMouseDown={handlePortMouseDown}
                          onPortMouseEnter={handlePortMouseEnter}
                          onPortMouseLeave={handlePortMouseLeave}
                          connectedPorts={connectedPorts}
                          hoveredPortId={dragState.hoveredNodeId === nodeId ? dragState.hoveredPortId : null}
                          approachingPortId={
                            dragState.approachingNodeId === nodeId ? dragState.approachingPortId : null
                          }
                          isDragging={dragState.isDragging}
                          dragSourcePortType={dragState.sourcePortType}
                          dragSourceNodeId={dragState.sourceNodeId}
                          readonly={readonly}
                        />
                      ) : isAI ? (
                        <AIAgentNode
                          label={node.name}
                          status={status}
                          nodeId={nodeId}
                          onPortMouseDown={handlePortMouseDown}
                          onPortMouseEnter={handlePortMouseEnter}
                          onPortMouseLeave={handlePortMouseLeave}
                          connectedPorts={connectedPorts}
                          hoveredPortId={dragState.hoveredNodeId === nodeId ? dragState.hoveredPortId : null}
                          approachingPortId={
                            dragState.approachingNodeId === nodeId ? dragState.approachingPortId : null
                          }
                          isDragging={dragState.isDragging}
                          dragSourcePortType={dragState.sourcePortType}
                          dragSourceNodeId={dragState.sourceNodeId}
                          readonly={readonly}
                        />
                      ) : (
                        <BasicNode
                          variant={variant}
                          label={node.name}
                          status={status}
                          showPlayButton={isWebhook && hoveredWebhook === nodeId}
                          onPlayClick={handleWebhookTrigger}
                          nodeId={nodeId}
                          nodeType={node.type}
                          onPortMouseDown={handlePortMouseDown}
                          onPortMouseEnter={handlePortMouseEnter}
                          onPortMouseLeave={handlePortMouseLeave}
                          connectedPorts={connectedPorts}
                          hideInputPort={isWebhook}
                          hoveredPortId={dragState.hoveredNodeId === nodeId ? dragState.hoveredPortId : null}
                          approachingPortId={
                            dragState.approachingNodeId === nodeId ? dragState.approachingPortId : null
                          }
                          isDragging={dragState.isDragging}
                          dragSourcePortType={dragState.sourcePortType}
                          dragSourceNodeId={dragState.sourceNodeId}
                          readonly={readonly}
                          outputCount={nodeMetadata[node.type]?.outputs?.length || 1}
                          showGoToSubflow={
                            isExecuteWorkflow && hoveredExecuteWorkflow === nodeId && !!node.parameters?.workflowId
                          }
                          onGoToSubflow={handleGoToSubflow}
                        />
                      )}
                    </div>
                  </SimpleContextMenu>
                );
              })}

              {/* Render connections */}
              {renderedConnections}

              {/* Temporary dragging connection */}
              {dragState.isDragging &&
                dragState.startPosition &&
                dragState.currentPosition &&
                (() => {
                  // Check if dragging from/to AI ports (top/bottom port types)
                  const isAIDrag =
                    dragState.sourcePortType === "top" ||
                    dragState.sourcePortType === "bottom" ||
                    dragState.hoveredPortId?.startsWith("ai_");

                  if (isAIDrag) {
                    // Render SubConnectionLine for AI connections
                    // exitTop: true if dragging from bottom port (subnode top/parser bottom), false if from top port (AI Agent top)
                    // entryTop: true if hovering over top port (AI Agent top/subnode top), false if over bottom port
                    const exitTop = dragState.sourcePortType === "top";
                    const entryTop = dragState.sourcePortType === "bottom";

                    return (
                      <SubConnectionLine
                        x1={dragState.startPosition.x}
                        y1={dragState.startPosition.y}
                        x2={dragState.currentPosition.x}
                        y2={dragState.currentPosition.y}
                        exitTop={exitTop}
                        entryTop={entryTop}
                        isSelected={false}
                        isHovered={false}
                        connectionId="temp-drag"
                        zIndex={150}
                        stroke="#60a5fa"
                      />
                    );
                  }

                  // Render regular ConnectionLine for main connections
                  return (
                    <ConnectionLine
                      x1={dragState.startPosition.x}
                      y1={dragState.startPosition.y}
                      x2={dragState.currentPosition.x}
                      y2={dragState.currentPosition.y}
                      isSelected={false}
                      isHovered={false}
                      connectionId="temp-drag"
                      zIndex={150}
                      stroke="#60a5fa"
                    />
                  );
                })()}
            </div>

            {/* Selection box */}
            {selectionBox && (
              <div
                style={{
                  position: "absolute",
                  left: Math.min(selectionBox.startX, selectionBox.currentX),
                  top: Math.min(selectionBox.startY, selectionBox.currentY),
                  width: Math.abs(selectionBox.currentX - selectionBox.startX),
                  height: Math.abs(selectionBox.currentY - selectionBox.startY),
                  border: "2px solid var(--selection-color)",
                  background: "color-mix(in srgb, var(--selection-color) 20%, transparent)",
                  pointerEvents: "none",
                  zIndex: 9999,
                }}
              />
            )}
          </div>
        </SimpleContextMenu>
      </div>

      <BottomToolbar
        sidebarCollapsed={sidebarCollapsed}
        cursorMode={cursorMode}
        onCursorModeChange={setCursorMode}
        onCreateSticky={handleCreateSticky}
      />

      {/* Agent Iteration Panel Toggle - show when closed and executionId exists */}
      {!showAgentPanel && currentExecutionId && (
        <button
          onClick={() => setShowAgentPanel(true)}
          className="fixed bottom-16 right-4 z-40 px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg shadow-lg transition-colors text-sm font-medium flex items-center gap-2"
          title="Show Agent Iterations"
        >
          <span>🤖</span>
          <span>Agent Iterations</span>
        </button>
      )}

      {/* Agent Iteration Panel */}
      {showAgentPanel && currentExecutionId && (
        <div
          className="fixed bottom-4 right-4 z-50"
          style={{
            width: "420px",
            height: "600px",
            maxHeight: "calc(100vh - 120px)",
          }}
        >
          <div className="relative h-full shadow-2xl rounded-lg overflow-hidden">
            <button
              onClick={() => setShowAgentPanel(false)}
              className="absolute top-2 right-2 z-10 w-6 h-6 rounded-full bg-background/80 hover:bg-background flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors"
              aria-label="Close Agent Panel"
            >
              ×
            </button>
            <AgentIterationPanel executionId={currentExecutionId} />
          </div>
        </div>
      )}

      {/* Node Editor */}
      <NodeEditor
        node={selectedNode}
        workflowId={flowId || ""}
        onClose={() => setSelectedNode(null)}
        localHistory={localHistory}
        executionMode={executionMode}
        executionData={executionData}
        readonly={readonly}
        workflowData={workflow}
      />

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {selectedNodes.size > 0 && selectedConnections.size > 0
                ? "Удалить выбранные элементы?"
                : selectedNodes.size > 0
                  ? "Удалить выбранные ноды?"
                  : "Удалить выбранные связи?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {selectedNodes.size > 0 && selectedConnections.size > 0 ? (
                <>
                  Вы собираетесь удалить {selectedNodes.size}{" "}
                  {selectedNodes.size === 1 ? "ноду" : selectedNodes.size < 5 ? "ноды" : "нод"} и{" "}
                  {selectedConnections.size}{" "}
                  {selectedConnections.size === 1 ? "связь" : selectedConnections.size < 5 ? "связи" : "связей"}. Это
                  действие нельзя отменить.
                </>
              ) : selectedNodes.size > 0 ? (
                <>
                  Вы собираетесь удалить {selectedNodes.size}{" "}
                  {selectedNodes.size === 1 ? "ноду" : selectedNodes.size < 5 ? "ноды" : "нод"}. Это действие нельзя
                  отменить.
                </>
              ) : (
                <>
                  Вы собираетесь удалить {selectedConnections.size}{" "}
                  {selectedConnections.size === 1 ? "связь" : selectedConnections.size < 5 ? "связи" : "связей"}. Это
                  действие нельзя отменить.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Отмена</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteNodes}>Удалить</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Error Dialog */}
      <AlertDialog open={deleteErrorDialogOpen} onOpenChange={setDeleteErrorDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Error</AlertDialogTitle>
            <AlertDialogDescription>{deleteErrorMessage}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction>OK</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Nodes Palette Sheet */}
      <Sheet open={nodesPaletteOpen} onOpenChange={setNodesPaletteOpen} modal={false}>
        <SheetContent side="right" className="w-[400px] p-0">
          <SheetHeader className="p-4 border-b">
            <SheetTitle>Add Node</SheetTitle>
            <SheetDescription>
              Select a node type to add to your workflow. Press{" "}
              <kbd className="px-2 py-1 text-xs bg-muted rounded">A</kbd> to open this panel.
            </SheetDescription>
          </SheetHeader>
          <NodesPalette onSelectNode={handleSelectNode} />
        </SheetContent>
      </Sheet>

      {/* Extract to Subflow Dialog */}
      <ExtractToSubflowDialog
        open={extractToSubflowDialogOpen}
        onOpenChange={setExtractToSubflowDialogOpen}
        onConfirm={handleConfirmExtractToSubflow}
        validationError={extractToSubflowError}
      />

      {/* Hotkeys Dialog */}
      <HotkeysDialog open={hotkeysDialogOpen} onOpenChange={setHotkeysDialogOpen} />
    </>
  );
};
