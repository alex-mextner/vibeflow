import type { N8nWorkflow, ValidationError, ValidationResult } from './types';
import { readdir, stat, unlink } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { watch } from 'node:fs';
import { generateUniqueId } from './id-generator';
import { throttle } from 'lodash';

export class ConfigManager {
	private workflows: Map<string, N8nWorkflow> = new Map();
	private configDir: string;
	private watchers: Map<string, Set<() => void>> = new Map();
	private dirWatcher: any = null;
	private throttledReloads: Map<string, ReturnType<typeof throttle>> = new Map();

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

		this.dirWatcher = watch(this.configDir, async (eventType, filename) => {
			if (!filename || !filename.endsWith('.json')) return;

			const filePath = join(this.configDir, filename);
			const workflowId = filename.replace('.json', '');

			if (eventType === 'change') {
				console.log(`[ConfigManager] File change detected: ${filename}`);
				// File was modified - use TRAILING THROTTLE (process last event every 500ms)
				// Create throttled reload function for this workflow (if not exists)
				if (!this.throttledReloads.has(workflowId)) {
					const throttledFn = throttle(
						async () => {
							try {
								console.log(`[ConfigManager] Reloading workflow from file: ${filename}`);
								const workflow = await this.readFile(filePath);
								this.workflows.set(workflow.id, workflow);
								console.log(`[ConfigManager] Notifying watchers for: ${workflow.id}`);
								// Notify watchers (will trigger history save in index.ts)
								this.notifyWatchers(workflow.id);
							} catch (err) {
								console.error(`[ConfigManager] Failed to reload ${filename}:`, err);
							}
						},
						500,
						{ leading: false, trailing: true } // Only process LAST event every 500ms
					);
					this.throttledReloads.set(workflowId, throttledFn);
				}

				// Call throttled function
				const throttledFn = this.throttledReloads.get(workflowId)!;
				throttledFn();

			} else if (eventType === 'rename') {
				// Check if file exists (added) or not (deleted)
				try {
					const workflow = await this.readFile(filePath);
					this.workflows.set(workflow.id, workflow);
					this.notifyWatchers(workflow.id);
				} catch (err) {
					// File was deleted, remove from map
					if (this.workflows.delete(workflowId)) {
						this.notifyWatchers(workflowId);
						// Clean up throttled function
						this.throttledReloads.delete(workflowId);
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
		const workflows = Array.from(this.workflows.values());

		const withMetadata = await Promise.all(
			workflows.map(async (workflow) => {
				const filePath = join(this.configDir, `${workflow.id}.json`);
				try {
					const stats = await stat(filePath);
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

	/**
	 * Validate partial workflow update
	 * Only validates fields that are present, doesn't require all fields
	 * Also checks for unexpected fields
	 */
	validatePartial(partial: Partial<N8nWorkflow>): ValidationResult {
		const errors: ValidationError[] = [];

		// Check for unexpected top-level fields
		const allowedFields = new Set(['id', 'name', 'nodes', 'connections', 'active', 'settings', 'staticData', 'pinData', 'versionId', 'meta', 'tags', 'belongsTo']);
		const providedFields = Object.keys(partial);
		const unexpectedFields = providedFields.filter(f => !allowedFields.has(f));

		if (unexpectedFields.length > 0) {
			errors.push({
				field: 'workflow',
				message: `Unexpected fields: ${unexpectedFields.join(', ')}`
			});
		}

		// Only validate fields that are present
		if ('id' in partial && !partial.id) {
			errors.push({ field: 'id', message: 'Workflow ID cannot be empty' });
		}

		if ('name' in partial && !partial.name) {
			errors.push({ field: 'name', message: 'Workflow name cannot be empty' });
		}

		if ('nodes' in partial) {
			if (!Array.isArray(partial.nodes)) {
				errors.push({ field: 'nodes', message: 'Nodes must be an array' });
				return { valid: false, errors };
			}

			// Build maps for validation
			const nodeIds = new Set<string>();
			const nodeNames = new Set<string>();

			// Validate only the fields that are present in each node
			partial.nodes.forEach((node, i) => {
				// Check for unexpected node fields
				const allowedNodeFields = new Set(['id', 'name', 'type', 'typeVersion', 'position', 'parameters', 'credentials', 'disabled', 'notes', 'notesInFlow', 'retryOnFail', 'maxTries', 'waitBetweenTries', 'alwaysOutputData', 'executeOnce', 'onError', 'continueOnFail', 'webhookId']);
				const providedNodeFields = Object.keys(node);
				const unexpectedNodeFields = providedNodeFields.filter(f => !allowedNodeFields.has(f));

				if (unexpectedNodeFields.length > 0) {
					errors.push({
						field: `nodes[${i}]`,
						message: `Unexpected node fields: ${unexpectedNodeFields.join(', ')}`
					});
				}

				// id is optional in partial update, but if present must be valid
				if ('id' in node) {
					if (!node.id) {
						errors.push({ field: `nodes[${i}].id`, message: 'Node ID cannot be empty if provided' });
					} else if (nodeIds.has(node.id)) {
						errors.push({ field: `nodes[${i}].id`, message: `Duplicate node ID: ${node.id}` });
					} else {
						nodeIds.add(node.id);
					}
				}

				// name is optional in partial, but if present must be valid
				if ('name' in node) {
					if (!node.name) {
						errors.push({ field: `nodes[${i}].name`, message: 'Node name cannot be empty if provided' });
					} else if (nodeNames.has(node.name)) {
						errors.push({ field: `nodes[${i}].name`, message: `Duplicate node name: ${node.name}` });
					} else {
						nodeNames.add(node.name);
					}
				}

				// type is optional in partial, but if present must be string
				if ('type' in node && !node.type) {
					errors.push({ field: `nodes[${i}].type`, message: 'Node type cannot be empty if provided' });
				}

				// position is optional in partial, but if present must be valid array
				if ('position' in node && (!Array.isArray(node.position) || node.position.length !== 2)) {
					errors.push({ field: `nodes[${i}].position`, message: 'Node position must be [x, y] array if provided' });
				}

				// parameters is optional in partial, but if present must be object
				if ('parameters' in node && (node.parameters === undefined || typeof node.parameters !== 'object')) {
					errors.push({ field: `nodes[${i}].parameters`, message: 'Node parameters must be an object if provided' });
				}
			});
		}

		// connections validation (if present)
		if ('connections' in partial && partial.connections !== undefined && typeof partial.connections !== 'object') {
			errors.push({ field: 'connections', message: 'Connections must be an object' });
		}

		return {
			valid: errors.length === 0,
			errors
		};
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

		// Directory watcher handles all file changes, no need for per-file watchers
		// Just register the callback - watchDirectory() will call notifyWatchers()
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

		// Create new workflow object with new node instead of mutating original
		// This prevents state corruption if validation fails in write()
		const updatedWorkflow = {
			...workflow,
			nodes: [...workflow.nodes, newNode],
		};

		await this.write(workflowId, updatedWorkflow);

		console.log(`✅ Node added successfully: ${newNode.id}`);
		return newNode;
	}

	/**
	 * Rename all references to a node in connections and all string parameters
	 * @private
	 */
	private renameNodeReferences(workflow: N8nWorkflow, oldName: string, newName: string): void {
		// 1. Rename connections keys
		if (workflow.connections[oldName]) {
			workflow.connections[newName] = workflow.connections[oldName];
			delete workflow.connections[oldName];
		}

		// 2. Rename connections values (conn.node)
		for (const [, conns] of Object.entries(workflow.connections)) {
			if (conns.main) {
				for (const group of conns.main) {
					for (const conn of group) {
						if (conn.node === oldName) {
							conn.node = newName;
						}
					}
				}
			}
		}

		// 3. Rename references in all string parameters (jsCode, url, text, etc.)
		// Escape special regex characters in node names
		const escapeRegex = (str: string) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
		const oldNameEscaped = escapeRegex(oldName);
		const patterns = [
			// $node['oldName'] -> $node['newName']
			{ regex: new RegExp(`\\$node\\['${oldNameEscaped}'\\]`, 'g'), replacement: `$node['${newName}']` },
			// $node["oldName"] -> $node["newName"]
			{ regex: new RegExp(`\\$node\\["${oldNameEscaped}"\\]`, 'g'), replacement: `$node["${newName}"]` },
			// $('oldName') -> $('newName')
			{ regex: new RegExp(`\\$\\('${oldNameEscaped}'\\)`, 'g'), replacement: `$('${newName}')` },
			// $("oldName") -> $("newName")
			{ regex: new RegExp(`\\$\\("${oldNameEscaped}"\\)`, 'g'), replacement: `$("${newName}")` },
		];

		// Recursively process all parameters
		const processValue = (value: any, path: string): any => {
			if (typeof value === 'string') {
				let updated = value;
				for (const { regex, replacement } of patterns) {
					updated = updated.replace(regex, replacement);
				}
				if (updated !== value) {
					console.log(`  ↳ Updated references in ${path}: ${value.substring(0, 50)}...`);
				}
				return updated;
			}
			if (Array.isArray(value)) {
				return value.map((item, i) => processValue(item, `${path}[${i}]`));
			}
			if (value && typeof value === 'object') {
				const result: any = {};
				for (const [key, val] of Object.entries(value)) {
					result[key] = processValue(val, `${path}.${key}`);
				}
				return result;
			}
			return value;
		};

		for (const node of workflow.nodes) {
			if (node.parameters) {
				node.parameters = processValue(node.parameters, `${node.name}.parameters`);
			}
		}
	}

	async updateNode(workflowId: string, nodeId: string, updates: Partial<N8nWorkflow['nodes'][0]>) {
		const workflow = this.workflows.get(workflowId);
		if (!workflow) throw new Error(`Workflow ${workflowId} not found`);

		const index = workflow.nodes.findIndex((n) => n.id === nodeId);
		if (index === -1) throw new Error(`Node ${nodeId} not found`);

		const currentNode = workflow.nodes[index];
		if (!currentNode) throw new Error(`Node at index ${index} not found`);

		console.log(`🔄 Updating node: ${nodeId} (${currentNode.name}) in workflow ${workflowId}`);

		// Create deep copy of workflow to avoid mutating original
		// We need deep copy because renameNodeReferences mutates connections
		const updatedWorkflow: N8nWorkflow = JSON.parse(JSON.stringify(workflow));

		// Handle name change - validate uniqueness and update references
		if (updates.name && updates.name !== currentNode.name) {
			const newName = updates.name;

			// Validate uniqueness
			const existingNode = workflow.nodes.find((n) => n.name === newName && n.id !== nodeId);
			if (existingNode) {
				throw new Error(`Node with name "${newName}" already exists`);
			}

			console.log(`  ↳ Renaming node from "${currentNode.name}" to "${newName}"`);

			// Update all references in the NEW workflow object
			this.renameNodeReferences(updatedWorkflow, currentNode.name, newName);
		}

		// Deep merge parameters to avoid overwriting other parameter fields
		const updatedNode = updatedWorkflow.nodes[index];
		if (!updatedNode) throw new Error(`Node at index ${index} not found in updated workflow`);

		const mergedParameters = updates.parameters
			? { ...updatedNode.parameters, ...updates.parameters }
			: updatedNode.parameters;

		// Filter out undefined values and parameters (handled separately)
		const cleanUpdates: Record<string, unknown> = {};
		for (const [key, value] of Object.entries(updates)) {
			if (value !== undefined && key !== 'parameters') {
				cleanUpdates[key] = value;
			}
		}

		// Apply updates to the node in the cloned workflow
		updatedWorkflow.nodes[index] = {
			...updatedNode,
			...cleanUpdates,
			parameters: mergedParameters
		};

		console.log(`✅ Node updated successfully: ${nodeId}`);
		await this.write(workflowId, updatedWorkflow);
		return updatedWorkflow.nodes[index];
	}

	async deleteNode(workflowId: string, nodeIdOrName: string) {
		const workflow = this.workflows.get(workflowId);
		if (!workflow) throw new Error(`Workflow ${workflowId} not found`);

		// Find by id or name
		const index = workflow.nodes.findIndex((n) => n.id === nodeIdOrName || n.name === nodeIdOrName);
		if (index === -1) throw new Error(`Node ${nodeIdOrName} not found`);

		const nodeToDelete = workflow.nodes[index];
		if (!nodeToDelete) throw new Error(`Node at index ${index} not found`);

		const nodeName = nodeToDelete.name;
		const nodeId = nodeToDelete.id;

		console.log(`🗑️  Deleting node: ${nodeId} (${nodeName}) from workflow ${workflowId}`);

		// Create deep copy to avoid mutating connections object
		const updatedWorkflow: N8nWorkflow = JSON.parse(JSON.stringify(workflow));

		// Remove node from array
		updatedWorkflow.nodes = updatedWorkflow.nodes.filter((_, i) => i !== index);

		// Clean up connections using node name (connections use names as keys)
		delete updatedWorkflow.connections[nodeName];

		for (const [, conns] of Object.entries(updatedWorkflow.connections)) {
			if (conns.main) {
				conns.main = conns.main.map((group) =>
					group.filter((conn) => conn.node !== nodeName)
				);
			}
		}

		console.log(`✅ Node deleted successfully: ${nodeId}`);

		await this.write(workflowId, updatedWorkflow);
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

		// Create deep copy to avoid mutating connections
		const updatedWorkflow: N8nWorkflow = JSON.parse(JSON.stringify(workflow));

		if (!updatedWorkflow.connections[fromNodeName]) {
			updatedWorkflow.connections[fromNodeName] = { main: [] };
		}

		if (!updatedWorkflow.connections[fromNodeName].main) {
			updatedWorkflow.connections[fromNodeName].main = [];
		}
		if (!updatedWorkflow.connections[fromNodeName].main[outputIndex]) {
			updatedWorkflow.connections[fromNodeName].main[outputIndex] = [];
		}

		// Check if connection already exists
		const connectionExists = updatedWorkflow.connections[fromNodeName].main[outputIndex].some(
			(conn) => conn.node === toNodeName && conn.index === inputIndex
		);

		if (connectionExists) {
			throw new Error(`Connection already exists: ${fromNodeName} -> ${toNodeName} (output ${outputIndex} -> input ${inputIndex})`);
		}

		updatedWorkflow.connections[fromNodeName].main[outputIndex].push({
			node: toNodeName,
			type: 'main',
			index: inputIndex,
		});

		console.log(`✅ Edge added successfully: ${fromNodeName} -> ${toNodeName}`);
		await this.write(workflowId, updatedWorkflow);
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

		// Create deep copy to avoid mutating connections
		const updatedWorkflow: N8nWorkflow = JSON.parse(JSON.stringify(workflow));

		const conns = updatedWorkflow.connections[fromNodeName];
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

		await this.write(workflowId, updatedWorkflow);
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

		// Clean up throttled function
		const throttledFn = this.throttledReloads.get(id);
		if (throttledFn) {
			throttledFn.cancel(); // Cancel any pending throttled calls
			this.throttledReloads.delete(id);
		}

		// Remove watchers
		this.watchers.delete(id);

		// Delete file
		const filePath = join(this.configDir, `${id}.json`);
		await unlink(filePath);

		console.log(`✅ Workflow deleted successfully: ${id}`);
	}
}
