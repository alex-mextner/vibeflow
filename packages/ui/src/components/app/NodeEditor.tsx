import Editor, { type OnMount } from "@monaco-editor/react";
import { X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels";
import { Button } from "../ui/button";

interface NodeEditorProps {
	node: {
		id: string;
		name: string;
		type: string;
		parameters?: Record<string, any>;
		input?: any;
		output?: any;
	} | null;
	workflowId: string;
	onClose: () => void;
}

const CONFIG_API = import.meta.env.VITE_CONFIG_API || "http://localhost:7575";

export const NodeEditor: React.FC<NodeEditorProps> = ({ node, workflowId, onClose }) => {
	const [code, setCode] = useState("");
	const [originalCode, setOriginalCode] = useState("");
	const [loading, setLoading] = useState(true);
	const editorRef = useRef<any>(null);
	const monacoRef = useRef<any>(null);

	// Detect system theme
	const isDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;

	// Check if there are unsaved changes
	const isDirty = code !== originalCode;

	useEffect(() => {
		if (!node) return;

		// Load node data from config API
		const loadNode = async () => {
			try {
				const res = await fetch(`${CONFIG_API}/configs/${workflowId}/nodes/${node.id}`);
				if (res.ok) {
					const nodeData = await res.json();
					const initialCode = nodeData.parameters?.jsCode || "";
					setCode(initialCode);
					setOriginalCode(initialCode);
				}
			} catch (err) {
				console.error("Failed to load node:", err);
			} finally {
				setLoading(false);
			}
		};

		loadNode();
	}, [node, workflowId]);

	// Save handler
	const handleSave = useCallback(async () => {
		if (!node) return;

		const url = `${CONFIG_API}/configs/${workflowId}/nodes/${node.id}`;
		// Only send changed parameters, not the whole node
		const payload = {
			parameters: {
				jsCode: code,
			},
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

			setOriginalCode(code); // Mark as saved
			onClose();
		} catch (err) {
			console.error("Failed to save node:", err);
			alert(`Ошибка сохранения: ${err instanceof Error ? err.message : String(err)}`);
		}
	}, [node, workflowId, code, onClose]);

	// Keyboard shortcuts
	useEffect(() => {
		const handleKeyDown = (e: KeyboardEvent) => {
			// CMD+S / CTRL+S - Save
			if (e.key === "s" && (e.metaKey || e.ctrlKey)) {
				e.preventDefault();
				if (isDirty) {
					handleSave();
				}
				return;
			}

			// CMD+ESC - Close with confirmation if dirty
			if (e.key === "Escape" && (e.metaKey || e.ctrlKey)) {
				e.preventDefault();

				if (isDirty) {
					const shouldDiscard = window.confirm(
						"У вас есть несохраненные изменения. Отменить изменения и закрыть?",
					);
					if (shouldDiscard) {
						onClose();
					}
				} else {
					onClose();
				}
			}
		};

		window.addEventListener("keydown", handleKeyDown);
		return () => window.removeEventListener("keydown", handleKeyDown);
	}, [onClose, isDirty, handleSave]);

	const handleBackdropClick = async (e: React.MouseEvent) => {
		// Only close if clicking the backdrop itself
		if (e.target === e.currentTarget) {
			if (isDirty) {
				// Auto-save on backdrop click if dirty
				await handleSave();
			} else {
				onClose();
			}
		}
	};

	const handleEditorDidMount: OnMount = (editor, monaco) => {
		editorRef.current = editor;
		monacoRef.current = monaco;
	};

	if (!node) return null;

	const editableField = node.parameters?.jsCode !== undefined ? "jsCode" : null;

	return (
		<div
			className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm flex items-center justify-center"
			onClick={handleBackdropClick}
		>
			<div className="bg-white dark:bg-gray-900 rounded-lg shadow-xl w-[95vw] h-[90vh] flex flex-col">
				{/* Header */}
				<div className="flex items-center justify-between px-6 py-4 border-b dark:border-gray-700">
					<div>
						<h2 className="text-xl font-semibold dark:text-white">{node.name}</h2>
						<p className="text-sm text-gray-500 dark:text-gray-400">{node.type}</p>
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

				{/* Monaco Editor with resizable sidebars */}
				<div className="flex-1 overflow-hidden">
					{loading ? (
						<div className="flex items-center justify-center h-full text-gray-500">Loading...</div>
					) : editableField ? (
						<PanelGroup direction="horizontal">
							{/* Left Sidebar - Input */}
							<Panel defaultSize={20} minSize={15} maxSize={40}>
								<div className="h-full flex flex-col bg-gray-50 dark:bg-gray-800">
									<div className="px-4 py-2 border-b dark:border-gray-700 bg-gray-100 dark:bg-gray-900">
										<h3 className="text-xs font-semibold text-gray-600 dark:text-gray-400">INPUT</h3>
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
											}}
										/>
									</div>
								</div>
							</Panel>

							<PanelResizeHandle className="w-1 bg-gray-300 dark:bg-gray-600 hover:bg-blue-500 dark:hover:bg-blue-400 transition-colors" />

							{/* Center - Code Editor */}
							<Panel defaultSize={60} minSize={30}>
								<Editor
									height="100%"
									defaultLanguage="javascript"
									value={code}
									onChange={(value) => setCode(value || "")}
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
							</Panel>

							<PanelResizeHandle className="w-1 bg-gray-300 dark:bg-gray-600 hover:bg-blue-500 dark:hover:bg-blue-400 transition-colors" />

							{/* Right Sidebar - Output */}
							<Panel defaultSize={20} minSize={15} maxSize={40}>
								<div className="h-full flex flex-col bg-gray-50 dark:bg-gray-800">
									<div className="px-4 py-2 border-b dark:border-gray-700 bg-gray-100 dark:bg-gray-900">
										<h3 className="text-xs font-semibold text-gray-600 dark:text-gray-400">OUTPUT</h3>
									</div>
									<div className="flex-1 overflow-auto">
										<Editor
											height="100%"
											defaultLanguage="json"
											value={node.output ? JSON.stringify(node.output, null, 2) : "// No output data"}
											theme={isDark ? "vs-dark" : "vs"}
											options={{
												readOnly: true,
												minimap: { enabled: false },
												fontSize: 12,
												lineNumbers: "off",
												scrollBeyondLastLine: false,
												automaticLayout: true,
											}}
										/>
									</div>
								</div>
							</Panel>
						</PanelGroup>
					) : (
						<div className="flex-1 overflow-auto p-6">
							<div className="prose dark:prose-invert max-w-none">
								<h3 className="text-lg font-medium mb-4">Node Parameters</h3>
								<div className="bg-gray-50 dark:bg-gray-800 rounded p-4 border dark:border-gray-700">
									<pre className="text-sm whitespace-pre-wrap break-words">
										{JSON.stringify(node.parameters, null, 2)}
									</pre>
								</div>
							</div>
						</div>
					)}
				</div>
			</div>
		</div>
	);
};
