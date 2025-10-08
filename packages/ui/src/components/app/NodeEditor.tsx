import Editor, { type OnMount } from "@monaco-editor/react";
import { ChevronDown, ChevronRight, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useHotkeys } from "react-hotkeys-hook";
import { Panel, PanelGroup, PanelResizeHandle } from "react-resizable-panels";
import { Button } from "../ui/button";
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

// Recursive parameter form component
interface ParameterFormProps {
	parameters: Record<string, any>;
	onChange: (path: string, value: any) => void;
	prefix?: string;
	isDark?: boolean;
}

const ParameterForm: React.FC<ParameterFormProps> = ({ parameters, onChange, prefix = "", isDark = false }) => {
	const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

	const toggleCollapse = (key: string) => {
		setCollapsed((prev) => ({ ...prev, [key]: !prev[key] }));
	};

	const renderField = (key: string, value: any, path: string) => {
		// Object or Array - render as collapsible section
		if (value && typeof value === "object" && !Array.isArray(value)) {
			const isCollapsed = collapsed[path];
			return (
				<div key={path} className="space-y-2">
					<button
						type="button"
						onClick={() => toggleCollapse(path)}
						className={`flex items-center gap-1 text-xs font-medium ${isDark ? 'text-gray-200 hover:text-white' : 'text-gray-700 hover:text-blue-600'}`}
					>
						{isCollapsed ? <ChevronRight className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
						{key}
					</button>
					{!isCollapsed && (
						<div className={`ml-4 pl-3 border-l-2 ${isDark ? 'border-[#3e3e3e]' : 'border-gray-300'} space-y-3`}>
							<ParameterForm parameters={value} onChange={onChange} prefix={path} isDark={isDark} />
						</div>
					)}
				</div>
			);
		}

		// Array - render as JSON for now (could be enhanced with array editor)
		if (Array.isArray(value)) {
			return (
				<div key={path} className="space-y-1">
					<label className={`text-xs font-medium ${isDark ? 'text-gray-200' : 'text-gray-700'}`}>{key}</label>
					<div className={`text-xs ${isDark ? 'text-gray-300 bg-[#1E1E1E]' : 'text-gray-500 bg-gray-100'} font-mono p-2 rounded`}>
						{JSON.stringify(value, null, 2)}
					</div>
				</div>
			);
		}

		// Primitive values
		return (
			<div key={path} className="space-y-1">
				<label className={`text-xs font-medium ${isDark ? 'text-gray-200' : 'text-gray-700'}`}>{key}</label>
				{typeof value === "boolean" ? (
					<label className="flex items-center gap-2">
						<input
							type="checkbox"
							checked={value}
							onChange={(e) => onChange(path, e.target.checked)}
							className="rounded"
						/>
						<span className={`text-xs ${isDark ? 'text-gray-300' : 'text-gray-600'}`}>
							{value ? "Enabled" : "Disabled"}
						</span>
					</label>
				) : typeof value === "number" ? (
					<input
						type="number"
						value={value}
						onChange={(e) => onChange(path, Number(e.target.value))}
						className={`w-full px-2 py-1 text-sm border rounded ${isDark ? 'bg-[#1E1E1E] border-[#3e3e3e] text-white' : 'bg-white border-gray-300 text-gray-900'}`}
					/>
				) : typeof value === "string" ? (
					(() => {
						const hasNewlines = value.includes('\n');
						const newlineCount = (value.match(/\n/g) || []).length;
						const isLongText = newlineCount > 10 || value.length > 100;

						return hasNewlines || value.length > 100 ? (
							<textarea
								value={value}
								onChange={(e) => onChange(path, e.target.value)}
								rows={isLongText ? 15 : Math.min(newlineCount + 2, 6)}
								className={`w-full px-2 py-1 text-sm border rounded font-mono resize-y ${isDark ? 'bg-[#1E1E1E] border-[#3e3e3e] text-white' : 'bg-white border-gray-300 text-gray-900'}`}
							/>
						) : (
							<input
								type="text"
								value={value}
								onChange={(e) => onChange(path, e.target.value)}
								className={`w-full px-2 py-1 text-sm border rounded ${isDark ? 'bg-[#1E1E1E] border-[#3e3e3e] text-white' : 'bg-white border-gray-300 text-gray-900'}`}
							/>
						);
					})()
				) : (
					<div className={`text-xs ${isDark ? 'text-gray-300 bg-[#1E1E1E]' : 'text-gray-500 bg-gray-100'} font-mono p-2 rounded`}>
						{JSON.stringify(value)}
					</div>
				)}
			</div>
		);
	};

	return (
		<>
			{Object.entries(parameters).map(([key, value]) => {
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
		output?: Array<Array<{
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
		}>>;
		error?: { message: string; stack?: string };
	} | null;
	workflowId: string;
	onClose: () => void;
}

const CONFIG_API = import.meta.env.VITE_CONFIG_API || "http://localhost:7575";

export const NodeEditor: React.FC<NodeEditorProps> = ({ node, workflowId, onClose }) => {
	const [parameters, setParameters] = useState<Record<string, any>>({});
	const [originalParameters, setOriginalParameters] = useState<Record<string, any>>({});
	const [loading, setLoading] = useState(true);
	const editorRef = useRef<any>(null);
	const monacoRef = useRef<any>(null);
	const [errorDialogOpen, setErrorDialogOpen] = useState(false);
	const [errorMessage, setErrorMessage] = useState("");
	const [discardDialogOpen, setDiscardDialogOpen] = useState(false);

	// Detect system theme
	const isDark = window.matchMedia?.("(prefers-color-scheme: dark)").matches;

	// Check if there are unsaved changes
	const isDirty = JSON.stringify(parameters) !== JSON.stringify(originalParameters);

	useEffect(() => {
		if (!node) return;

		// Load node data from config API
		const loadNode = async () => {
			try {
				const res = await fetch(`${CONFIG_API}/configs/${workflowId}/nodes/${node.id}`);
				if (res.ok) {
					const nodeData = await res.json();
					const initialParams = nodeData.parameters || {};
					setParameters(initialParams);
					setOriginalParameters(initialParams);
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
		if (!node || !isDirty) return;

		const url = `${CONFIG_API}/configs/${workflowId}/nodes/${node.id}`;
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
		[discardDialogOpen]
	);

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

			// Navigate to the parent of the target key
			for (let i = 0; i < keys.length - 1; i++) {
				if (!current[keys[i]]) current[keys[i]] = {};
				current = current[keys[i]];
			}

			// Set the value
			current[keys[keys.length - 1]] = value;
			return newParams;
		});
	};

	if (!node) return null;

	// Check if this is a code node (has jsCode parameter)
	const isCodeNode = parameters.jsCode !== undefined;

	return (
		<div
			className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm flex items-center justify-center"
			onClick={handleBackdropClick}
		>
			<div className={`${isDark ? 'bg-[#252525]' : 'bg-white'} rounded-lg shadow-xl w-[95vw] h-[90vh] flex flex-col`}>
				{/* Header */}
				<div className={`flex items-center justify-between px-6 py-4 border-b ${isDark ? 'border-[#3e3e3e]' : 'border-gray-200'}`}>
					<div>
						<h2 className={`text-xl font-semibold ${isDark ? 'text-white' : 'text-gray-900'}`}>{node.name}</h2>
						<p className={`text-sm ${isDark ? 'text-gray-400' : 'text-gray-500'}`}>{node.type}</p>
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
					) : (
						<PanelGroup direction="horizontal">
							{/* Left Sidebar - Input */}
							<Panel defaultSize={20} minSize={15} maxSize={40}>
								<div className={`h-full flex flex-col ${isDark ? 'bg-[#1E1E1E]' : 'bg-gray-50'}`}>
									<div className={`px-4 py-2 border-b ${isDark ? 'border-[#3e3e3e] bg-[#252525]' : 'border-gray-200 bg-gray-100'}`}>
										<h3 className={`text-xs font-semibold ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>INPUT</h3>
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

							<PanelResizeHandle className={`w-1 ${isDark ? 'bg-[#3e3e3e] hover:bg-[#505050]' : 'bg-gray-300 hover:bg-blue-500'} transition-colors`} />

							{/* Center - Code Editor or Parameters Editor & Settings */}
							<Panel defaultSize={60} minSize={30}>
								{isCodeNode ? (
									/* Code Node - Just Monaco with JavaScript code */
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
								) : (
									/* Other Nodes - Parameters JSON + Settings Form */
									<PanelGroup direction="vertical">
										{/* Top - Monaco JSON Editor */}
										<Panel defaultSize={60} minSize={30}>
											<div className="h-full flex flex-col">
												<div className={`px-4 py-2 border-b ${isDark ? 'border-[#3e3e3e] bg-[#252525]' : 'border-gray-200 bg-gray-100'}`}>
													<h3 className={`text-xs font-semibold ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
														PARAMETERS (JSON)
													</h3>
												</div>
												<div className="flex-1">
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
											</div>
										</Panel>

										<PanelResizeHandle className={`h-1 ${isDark ? 'bg-[#3e3e3e] hover:bg-[#505050]' : 'bg-gray-300 hover:bg-blue-500'} transition-colors`} />

										{/* Bottom - Settings Form */}
										<Panel defaultSize={40} minSize={20}>
											<div className={`h-full flex flex-col ${isDark ? 'bg-[#2a2a2a]' : 'bg-gray-50'}`}>
												<div className={`px-4 py-2 border-b ${isDark ? 'border-[#3e3e3e] bg-[#252525]' : 'border-gray-200 bg-gray-100'}`}>
													<h3 className={`text-xs font-semibold ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>
														SETTINGS
													</h3>
												</div>
												<div className="flex-1 overflow-auto p-4 space-y-3">
													<ParameterForm parameters={parameters} onChange={handleFormChange} isDark={isDark} />
												</div>
											</div>
										</Panel>
									</PanelGroup>
								)}
							</Panel>

							<PanelResizeHandle className={`w-1 ${isDark ? 'bg-[#3e3e3e] hover:bg-[#505050]' : 'bg-gray-300 hover:bg-blue-500'} transition-colors`} />

							{/* Right Sidebar - Output & Errors */}
							<Panel defaultSize={20} minSize={15} maxSize={40}>
								<PanelGroup direction="vertical">
									{/* Output Panel */}
									<Panel defaultSize={node.error || node.output?.[0]?.[0]?.json?.metadata?.parserError ? 50 : 100} minSize={30}>
										<div className={`h-full flex flex-col ${isDark ? 'bg-[#1E1E1E]' : 'bg-gray-50'}`}>
											<div className={`px-4 py-2 border-b ${isDark ? 'border-[#3e3e3e] bg-[#252525]' : 'border-gray-200 bg-gray-100'}`}>
												<h3 className={`text-xs font-semibold ${isDark ? 'text-gray-400' : 'text-gray-600'}`}>OUTPUT</h3>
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

									{/* Errors Panel - show if there's a node error OR parser error */}
									{(node.error || node.output?.[0]?.[0]?.json?.metadata?.parserError) && (
										<>
											<PanelResizeHandle className={`h-1 ${isDark ? 'bg-[#3e3e3e] hover:bg-[#505050]' : 'bg-gray-300 hover:bg-blue-500'} transition-colors`} />
											<Panel defaultSize={50} minSize={20}>
												<div className={`h-full flex flex-col ${isDark ? 'bg-[#2a1010]' : 'bg-red-50'}`}>
													<div className={`px-4 py-2 border-b ${isDark ? 'border-red-900/50 bg-red-900/20' : 'border-red-200 bg-red-100'}`}>
														<h3 className={`text-xs font-semibold ${isDark ? 'text-red-400' : 'text-red-700'}`}>ERRORS</h3>
													</div>
													<div className="flex-1 overflow-auto p-4">
														<div className={`${isDark ? 'text-red-300' : 'text-red-900'}`}>
															{/* Show node execution error */}
															{node.error && (
																<>
																	<div className="font-semibold mb-2">{node.error.message}</div>
																	{node.error.stack && (
																		<details className="mt-2">
																			<summary className="text-xs cursor-pointer hover:underline">Stack trace</summary>
																			<pre className={`mt-2 text-xs overflow-x-auto ${isDark ? 'text-red-400' : 'text-red-800'}`}>
																				{node.error.stack}
																			</pre>
																		</details>
																	)}
																</>
															)}

															{/* Show parser error */}
															{node.output?.[0]?.[0]?.json?.metadata?.parserError && (
																<>
																	{node.error && <hr className={`my-4 ${isDark ? 'border-red-900/50' : 'border-red-200'}`} />}
																	<div className="font-semibold mb-2">{node.output[0][0].json.metadata.parserError.message}</div>
																	{node.output[0][0].json.metadata.parserError.rawOutput && (
																		<details className="mt-2" open>
																			<summary className="text-xs cursor-pointer hover:underline">Raw output from agent</summary>
																			<pre className={`mt-2 text-xs overflow-x-auto ${isDark ? 'text-red-400 bg-[#1a0000] p-2 rounded' : 'text-red-800 bg-red-100 p-2 rounded'}`}>
																				{node.output[0][0].json.metadata.parserError.rawOutput}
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
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Ошибка</AlertDialogTitle>
						<AlertDialogDescription>{errorMessage}</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogAction>OK</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>

			{/* Discard Changes Dialog */}
			<AlertDialog open={discardDialogOpen} onOpenChange={setDiscardDialogOpen}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Несохраненные изменения</AlertDialogTitle>
						<AlertDialogDescription>
							У вас есть несохраненные изменения. Отменить изменения и закрыть?
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel>Отмена</AlertDialogCancel>
						<AlertDialogAction onClick={handleDiscardChanges}>Отменить изменения</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</div>
	);
};
