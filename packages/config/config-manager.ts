import type { N8nWorkflow, ValidationError, ValidationResult } from './types';
import { readdir } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { generateUniqueId } from './id-generator';

export class ConfigManager {
	private workflows: Map<string, N8nWorkflow> = new Map();
	private configDir: string;
	private watchers: Map<string, Set<() => void>> = new Map();
	private fileWatchers: Map<string, any> = new Map();
	private dirWatcher: any = null;
	private fileWatcherTimeouts: Map<string, NodeJS.Timeout> = new Map();

	constructor(configDir: string) {
		this.configDir = configDir;
	}

	async loadAll(): Promise<void> {
		const files = await readdir(this.configDir);
		const jsonFiles = files.filter(f => extname(f) === '.json');

		for (const file of jsonFiles) {
			const filePath = join(this.configDir, file);
			try {
				const workflow = await this.readFile(filePath);
				this.workflows.set(workflow.id, workflow);
			} catch (err) {
				console.error(`Failed to load ${file}:`, err);
			}
		}

		// Watch directory for new files
		this.watchDirectory();
	}

	private async watchDirectory(): Promise<void> {
		if (this.dirWatcher) return;

		const fs = await import('node:fs');
		this.dirWatcher = fs.watch(this.configDir, async (eventType, filename) => {
			if (!filename || !filename.endsWith('.json')) return;

			const filePath = join(this.configDir, filename);

			if (eventType === 'change') {
				// File was modified, reload it
				try {
					const workflow = await this.readFile(filePath);
					this.workflows.set(workflow.id, workflow);
					console.log(`🔄 Workflow reloaded: ${workflow.id}`);
					this.notifyWatchers(workflow.id);
				} catch (err) {
					console.error(`Failed to reload ${filename}:`, err);
				}
			} else if (eventType === 'rename') {
				// Check if file exists (added) or not (deleted)
				try {
					const workflow = await this.readFile(filePath);
					this.workflows.set(workflow.id, workflow);
					console.log(`📄 New workflow loaded: ${workflow.id}`);
					this.notifyWatchers(workflow.id);
				} catch (err) {
					// File was deleted, remove from map
					const id = filename.replace('.json', '');
					if (this.workflows.delete(id)) {
						console.log(`🗑️  Workflow removed: ${id}`);
						this.notifyWatchers(id);
					}
				}
			}
		});
	}

	private async readFile(filePath: string): Promise<N8nWorkflow> {
		const file = Bun.file(filePath);
		const text = await file.text();
		return JSON.parse(text);
	}

	async read(id: string): Promise<N8nWorkflow | null> {
		return this.workflows.get(id) || null;
	}

	async write(id: string, workflow: N8nWorkflow): Promise<void> {
		const validation = this.validate(workflow);
		if (!validation.valid) {
			throw new Error(`Validation failed: ${JSON.stringify(validation.errors)}`);
		}

		if (workflow.id !== id) {
			throw new Error(`Workflow ID mismatch: expected ${id}, got ${workflow.id}`);
		}

		this.workflows.set(id, workflow);
		const filePath = join(this.configDir, `${id}.json`);
		await Bun.write(filePath, JSON.stringify(workflow, null, '\t'));
		this.notifyWatchers(id);
	}

	list(): N8nWorkflow[] {
		return Array.from(this.workflows.values());
	}

	async listWithMetadata(): Promise<Array<N8nWorkflow & { updatedAt?: number; createdAt?: number }>> {
		const fs = await import('node:fs/promises');
		const workflows = Array.from(this.workflows.values());
		
		const withMetadata = await Promise.all(
			workflows.map(async (workflow) => {
				const filePath = join(this.configDir, `${workflow.id}.json`);
				try {
					const stats = await fs.stat(filePath);
					return {
						...workflow,
						updatedAt: stats.mtimeMs,
						createdAt: stats.birthtimeMs,
					};
				} catch (err) {
					// If file doesn't exist, return workflow without metadata
					return workflow;
				}
			})
		);
		
		return withMetadata;
	}

	async create(name: string): Promise<{ id: string }> {
		const existingIds = Array.from(this.workflows.keys());
		const id = generateUniqueId(name, existingIds);

		const workflow: N8nWorkflow = {
			id,
			name,
			nodes: [],
			connections: {},
			active: false,
			settings: {},
		};

		await this.write(id, workflow);
		return { id };
	}

	validate(workflow: N8nWorkflow): ValidationResult {
		const errors: ValidationError[] = [];

		if (!workflow.id) {
			errors.push({ field: 'id', message: 'Workflow ID is required' });
		}

		if (!workflow.name) {
			errors.push({ field: 'name', message: 'Workflow name is required' });
		}

		if (!Array.isArray(workflow.nodes)) {
			errors.push({ field: 'nodes', message: 'Nodes must be an array' });
			return { valid: false, errors };
		}

		// Build maps for validation
		const nodeIds = new Set<string>();
		const nodeNames = new Set<string>();
		const nodeNameToId = new Map<string, string>();

		// Validate nodes
		workflow.nodes.forEach((node, i) => {
			if (!node.id) {
				errors.push({ field: `nodes[${i}].id`, message: 'Node ID is required' });
			} else {
				if (nodeIds.has(node.id)) {
					errors.push({ field: `nodes[${i}].id`, message: `Duplicate node ID: ${node.id}` });
				}
				nodeIds.add(node.id);
			}

			if (!node.name) {
				errors.push({ field: `nodes[${i}].name`, message: 'Node name is required' });
			} else {
				if (nodeNames.has(node.name)) {
					errors.push({ field: `nodes[${i}].name`, message: `Duplicate node name: ${node.name}` });
				}
				nodeNames.add(node.name);
				nodeNameToId.set(node.name, node.id);
			}

			if (!node.type) {
				errors.push({ field: `nodes[${i}].type`, message: 'Node type is required' });
			}

			if (!node.position || !Array.isArray(node.position) || node.position.length !== 2) {
				errors.push({ field: `nodes[${i}].position`, message: 'Node position must be [x, y] array' });
			}

			if (node.parameters === undefined || typeof node.parameters !== 'object') {
				errors.push({ field: `nodes[${i}].parameters`, message: 'Node parameters must be an object' });
			}
		});

		// Validate connections
		if (!workflow.connections || typeof workflow.connections !== 'object') {
			errors.push({ field: 'connections', message: 'Connections must be an object' });
		} else {
			Object.entries(workflow.connections).forEach(([fromNodeName, conns]) => {
				// Check that source node exists
				if (!nodeNames.has(fromNodeName)) {
					errors.push({
						field: `connections.${fromNodeName}`,
						message: `Connection references non-existent node: ${fromNodeName}`
					});
				}

				// main is optional for AI nodes that only have ai_* connections
				if (conns.main !== undefined && !Array.isArray(conns.main)) {
					errors.push({
						field: `connections.${fromNodeName}.main`,
						message: 'Connection.main must be an array'
					});
					return;
				}

				// Skip validation if node has no main connections (AI nodes with only ai_* connections)
				if (!conns.main) {
					return;
				}

				conns.main.forEach((outputGroup, outputIdx) => {
					if (!Array.isArray(outputGroup)) {
						errors.push({
							field: `connections.${fromNodeName}.main[${outputIdx}]`,
							message: 'Output group must be an array'
						});
						return;
					}

					// Track seen connections to detect duplicates
					const seenConnections = new Set<string>();

					outputGroup.forEach((conn, connIdx) => {
						if (!conn.node) {
							errors.push({
								field: `connections.${fromNodeName}.main[${outputIdx}][${connIdx}].node`,
								message: 'Connection target node is required'
							});
						} else if (!nodeNames.has(conn.node)) {
							errors.push({
								field: `connections.${fromNodeName}.main[${outputIdx}][${connIdx}].node`,
								message: `Connection target node does not exist: ${conn.node}`
							});
						} else {
							// Check for duplicate connections
							const connectionKey = `${conn.node}:${conn.index}`;
							if (seenConnections.has(connectionKey)) {
								errors.push({
									field: `connections.${fromNodeName}.main[${outputIdx}][${connIdx}]`,
									message: `Duplicate connection: ${fromNodeName} -> ${conn.node} (input ${conn.index})`
								});
							}
							seenConnections.add(connectionKey);
						}

						if (!conn.type) {
							errors.push({
								field: `connections.${fromNodeName}.main[${outputIdx}][${connIdx}].type`,
								message: 'Connection type is required'
							});
						}

						if (typeof conn.index !== 'number') {
							errors.push({
								field: `connections.${fromNodeName}.main[${outputIdx}][${connIdx}].index`,
								message: 'Connection index must be a number'
							});
						}
					});
				});
			});
		}

		// Cycle validation removed - loops are a core feature in n8n workflows
		// (Loop nodes, Split Out, etc. intentionally create cycles for iteration)

		return {
			valid: errors.length === 0,
			errors,
		};
	}


	async watch(id: string, callback: () => void): Promise<void> {
		if (!this.watchers.has(id)) {
			this.watchers.set(id, new Set());
		}
		this.watchers.get(id)!.add(callback);

		// Watch file for changes (only set up once per id)
		if (!this.fileWatchers.has(id)) {
			const filePath = join(this.configDir, `${id}.json`);

			// Check if file exists before creating watcher
			const file = Bun.file(filePath);
			const exists = await file.exists();

			if (!exists) {
				console.warn(`⚠️  Cannot watch ${id}: file does not exist`);
				return;
			}

			const fs = await import('node:fs');
			const watcher = fs.watch(filePath, async (eventType) => {
				if (eventType === 'change') {
					// Debounce file watcher to prevent multiple callbacks from a single file change
					// fs.watch fires multiple events (open, write, write, close) for single save
					const existingTimeout = this.fileWatcherTimeouts.get(id);
					if (existingTimeout) {
						clearTimeout(existingTimeout);
					}

					const timeout = setTimeout(async () => {
						try {
							const workflow = await this.readFile(filePath);
							this.workflows.set(id, workflow);
							this.notifyWatchers(id);
						} catch (err) {
							console.error(`Failed to reload ${id}:`, err);
						} finally {
							this.fileWatcherTimeouts.delete(id);
						}
					}, 100);

					this.fileWatcherTimeouts.set(id, timeout);
				}
			});
			this.fileWatchers.set(id, watcher);
		}
	}

	unwatch(id: string, callback: () => void): void {
		this.watchers.get(id)?.delete(callback);
	}

	private notifyWatchers(id: string): void {
		this.watchers.get(id)?.forEach((cb) => cb());
	}

	getWorkflow(id: string): N8nWorkflow | null {
		return this.workflows.get(id) || null;
	}

	// Node operations
	getNode(workflowId: string, nodeId: string) {
		const workflow = this.workflows.get(workflowId);
		return workflow?.nodes.find((n) => n.id === nodeId);
	}

	async addNode(workflowId: string, node: Omit<N8nWorkflow['nodes'][0], 'id'> & { id?: string }) {
		const workflow = this.workflows.get(workflowId);
		if (!workflow) throw new Error(`Workflow ${workflowId} not found`);

		const newNode = {
			...node,
			id: node.id || crypto.randomUUID(),
		};

		console.log(`➕ Adding node: ${newNode.id} (${newNode.name}) type ${newNode.type} to workflow ${workflowId}`);

		workflow.nodes.push(newNode);
		await this.write(workflowId, workflow);

		console.log(`✅ Node added successfully: ${newNode.id}`);
		return newNode;
	}

	async updateNode(workflowId: string, nodeId: string, updates: Partial<N8nWorkflow['nodes'][0]>) {
		const workflow = this.workflows.get(workflowId);
		if (!workflow) throw new Error(`Workflow ${workflowId} not found`);

		const index = workflow.nodes.findIndex((n) => n.id === nodeId);
		if (index === -1) throw new Error(`Node ${nodeId} not found`);

		const currentNode = workflow.nodes[index];
		console.log(`🔄 Updating node: ${nodeId} (${currentNode.name}) in workflow ${workflowId}`);

		// Deep merge parameters to avoid overwriting other parameter fields
		workflow.nodes[index] = {
			...currentNode,
			...updates,
			parameters: updates.parameters
				? { ...currentNode.parameters, ...updates.parameters }
				: currentNode.parameters
		};

		console.log(`✅ Node updated successfully: ${nodeId}`);
		await this.write(workflowId, workflow);
		return workflow.nodes[index];
	}

	async deleteNode(workflowId: string, nodeIdOrName: string) {
		const workflow = this.workflows.get(workflowId);
		if (!workflow) throw new Error(`Workflow ${workflowId} not found`);

		// Find by id or name
		const index = workflow.nodes.findIndex((n) => n.id === nodeIdOrName || n.name === nodeIdOrName);
		if (index === -1) throw new Error(`Node ${nodeIdOrName} not found`);

		const nodeName = workflow.nodes[index].name;
		const nodeId = workflow.nodes[index].id;

		console.log(`🗑️  Deleting node: ${nodeId} (${nodeName}) from workflow ${workflowId}`);

		workflow.nodes.splice(index, 1);

		// Clean up connections using node name (connections use names as keys)
		delete workflow.connections[nodeName];

		for (const [, conns] of Object.entries(workflow.connections)) {
			if (conns.main) {
				conns.main = conns.main.map((group) =>
					group.filter((conn) => conn.node !== nodeName)
				);
			}
		}

		console.log(`✅ Node deleted successfully: ${nodeId}`);

		await this.write(workflowId, workflow);
	}

	// Edge operations
	async addEdge(workflowId: string, fromNodeIdOrName: string, toNodeIdOrName: string, outputIndex = 0, inputIndex = 0) {
		const workflow = this.workflows.get(workflowId);
		if (!workflow) throw new Error(`Workflow ${workflowId} not found`);

		// Find nodes by id or name to get their names (connections use names as keys)
		const fromNode = workflow.nodes.find((n) => n.id === fromNodeIdOrName || n.name === fromNodeIdOrName);
		const toNode = workflow.nodes.find((n) => n.id === toNodeIdOrName || n.name === toNodeIdOrName);

		if (!fromNode) throw new Error(`From node ${fromNodeIdOrName} not found`);
		if (!toNode) throw new Error(`To node ${toNodeIdOrName} not found`);

		const fromNodeName = fromNode.name;
		const toNodeName = toNode.name;

		console.log(`➕ Adding edge: ${fromNode.id} (${fromNodeName}) -> ${toNode.id} (${toNodeName}) in workflow ${workflowId}`);

		if (!workflow.connections[fromNodeName]) {
			workflow.connections[fromNodeName] = { main: [] };
		}

		const mainConns = workflow.connections[fromNodeName].main!;
		if (!mainConns[outputIndex]) {
			mainConns[outputIndex] = [];
		}

		// Check if connection already exists
		const connectionExists = mainConns[outputIndex].some(
			(conn) => conn.node === toNodeName && conn.index === inputIndex
		);

		if (connectionExists) {
			throw new Error(`Connection already exists: ${fromNodeName} -> ${toNodeName} (output ${outputIndex} -> input ${inputIndex})`);
		}

		mainConns[outputIndex].push({
			node: toNodeName,
			type: 'main',
			index: inputIndex,
		});

		console.log(`✅ Edge added successfully: ${fromNodeName} -> ${toNodeName}`);
		await this.write(workflowId, workflow);
	}

	async deleteEdge(workflowId: string, fromNodeIdOrName: string, toNodeIdOrName: string) {
		const workflow = this.workflows.get(workflowId);
		if (!workflow) throw new Error(`Workflow ${workflowId} not found`);

		// Find nodes by id or name to get their names (connections use names as keys)
		const fromNode = workflow.nodes.find((n) => n.id === fromNodeIdOrName || n.name === fromNodeIdOrName);
		const toNode = workflow.nodes.find((n) => n.id === toNodeIdOrName || n.name === toNodeIdOrName);

		if (!fromNode) throw new Error(`From node ${fromNodeIdOrName} not found`);
		if (!toNode) throw new Error(`To node ${toNodeIdOrName} not found`);

		const fromNodeName = fromNode.name;
		const toNodeName = toNode.name;

		console.log(`🗑️  Deleting edge: ${fromNode.id} (${fromNodeName}) -> ${toNode.id} (${toNodeName}) in workflow ${workflowId}`);

		const conns = workflow.connections[fromNodeName];
		if (conns?.main) {
			const beforeLength = conns.main.flat().length;
			conns.main = conns.main.map((group) =>
				group.filter((conn) => conn.node !== toNodeName)
			);
			const afterLength = conns.main.flat().length;

			if (beforeLength === afterLength) {
				console.warn(`⚠️  No edge found to delete: ${fromNodeName} -> ${toNodeName}`);
			} else {
				console.log(`✅ Edge deleted successfully: ${fromNodeName} -> ${toNodeName}`);
			}
		} else {
			console.warn(`⚠️  No connections found for node: ${fromNodeName}`);
		}

		await this.write(workflowId, workflow);
	}

	getEdges(workflowId: string, nodeName?: string) {
		const workflow = this.workflows.get(workflowId);
		if (!workflow) return [];

		if (nodeName) {
			return workflow.connections[nodeName]?.main?.flat() || [];
		}

		return Object.entries(workflow.connections).flatMap(([name, conns]) =>
			conns.main?.flat().map((conn) => ({ from: name, ...conn })) || []
		);
	}

	async delete(id: string): Promise<void> {
		const workflow = this.workflows.get(id);
		if (!workflow) throw new Error(`Workflow ${id} not found`);

		console.log(`🗑️  Deleting workflow: ${id} (${workflow.name})`);

		// Remove from memory
		this.workflows.delete(id);

		// Clear any pending timeouts
		const timeout = this.fileWatcherTimeouts.get(id);
		if (timeout) {
			clearTimeout(timeout);
			this.fileWatcherTimeouts.delete(id);
		}

		// Stop watching file
		const watcher = this.fileWatchers.get(id);
		if (watcher) {
			watcher.close();
			this.fileWatchers.delete(id);
		}

		// Remove watchers
		this.watchers.delete(id);

		// Delete file
		const filePath = join(this.configDir, `${id}.json`);
		const fs = await import('node:fs/promises');
		await fs.unlink(filePath);

		console.log(`✅ Workflow deleted successfully: ${id}`);
	}
}
