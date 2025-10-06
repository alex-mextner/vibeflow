import Editor, { type OnMount } from "@monaco-editor/react";
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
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

const CONFIG_API = import.meta.env.VITE_CONFIG_API || "http://localhost:3000";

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

	// Close on CMD+ESC with discard confirmation if dirty
	useEffect(() => {
		const handleKeyDown = (e: KeyboardEvent) => {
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
	}, [onClose, isDirty]);

	const handleSave = async () => {
		if (!node) return;

		try {
			await fetch(`${CONFIG_API}/configs/${workflowId}/nodes/${node.id}`, {
				method: "PATCH",
				headers: { "Content-Type": "application/json" },
				body: JSON.stringify({
					parameters: {
						...node.parameters,
						jsCode: code,
					},
				}),
			});
			setOriginalCode(code); // Mark as saved
			onClose();
		} catch (err) {
			console.error("Failed to save node:", err);
		}
	};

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

		// Create models for input/output panels
		const inputModel = monaco.editor.createModel(
			node?.input ? JSON.stringify(node.input, null, 2) : "// No input data",
			"json",
		);

		const outputModel = monaco.editor.createModel(
			node?.output ? JSON.stringify(node.output, null, 2) : "// No output data",
			"json",
		);

		// Add input/output panel toggle actions
		editor.addAction({
			id: "toggle-input-panel",
			label: "Toggle Input Panel",
			keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyI],
			run: () => {
				// Monaco's panel API - показываем input в отдельной панели
				console.log("Show input panel", inputModel.getValue());
			},
		});

		editor.addAction({
			id: "toggle-output-panel",
			label: "Toggle Output Panel",
			keybindings: [monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyO],
			run: () => {
				console.log("Show output panel", outputModel.getValue());
			},
		});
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

				{/* Monaco Editor with panels */}
				<div className="flex-1 overflow-hidden">
					{loading ? (
						<div className="flex items-center justify-center h-full text-gray-500">Loading...</div>
					) : editableField ? (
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
