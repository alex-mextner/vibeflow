import type { N8nWorkflow, ValidationError, ValidationResult } from './types';

export class ConfigManager {
	private workflow: N8nWorkflow | null = null;
	private filePath: string;
	private watchers: Set<() => void> = new Set();

	constructor(filePath: string) {
		this.filePath = filePath;
	}

	async read(): Promise<N8nWorkflow> {
		const file = Bun.file(this.filePath);
		const text = await file.text();
		this.workflow = JSON.parse(text);
		return this.workflow!;
	}

	async write(workflow: N8nWorkflow): Promise<void> {
		const validation = this.validate(workflow);
		if (!validation.valid) {
			throw new Error(`Validation failed: ${JSON.stringify(validation.errors)}`);
		}

		this.workflow = workflow;
		await Bun.write(this.filePath, JSON.stringify(workflow, null, '\t'));
		this.notifyWatchers();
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

				if (!conns.main || !Array.isArray(conns.main)) {
					errors.push({
						field: `connections.${fromNodeName}.main`,
						message: 'Connection.main must be an array'
					});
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

		// Check for cycles (optional but useful)
		if (errors.length === 0) {
			const hasCycle = this.detectCycles(workflow);
			if (hasCycle) {
				errors.push({ field: 'connections', message: 'Workflow contains circular dependencies' });
			}
		}

		return {
			valid: errors.length === 0,
			errors,
		};
	}

	private detectCycles(workflow: N8nWorkflow): boolean {
		const visited = new Set<string>();
		const recStack = new Set<string>();

		const hasCycleDFS = (nodeName: string): boolean => {
			if (recStack.has(nodeName)) return true;
			if (visited.has(nodeName)) return false;

			visited.add(nodeName);
			recStack.add(nodeName);

			const conns = workflow.connections[nodeName]?.main;
			if (conns) {
				for (const group of conns) {
					for (const conn of group) {
						if (hasCycleDFS(conn.node)) return true;
					}
				}
			}

			recStack.delete(nodeName);
			return false;
		};

		for (const node of workflow.nodes) {
			if (hasCycleDFS(node.name)) return true;
		}

		return false;
	}

	async watch(callback: () => void): Promise<void> {
		this.watchers.add(callback);

		// Watch file for changes
		const watcher = Bun.file(this.filePath);
		// Note: Bun's file watching is handled via fs.watch in practice
		// For now, we'll implement manual polling or use node:fs
		const fs = await import('node:fs');
		fs.watch(this.filePath, async (eventType) => {
			if (eventType === 'change') {
				await this.read();
				this.notifyWatchers();
			}
		});
	}

	unwatch(callback: () => void): void {
		this.watchers.delete(callback);
	}

	private notifyWatchers(): void {
		this.watchers.forEach((cb) => cb());
	}

	getWorkflow(): N8nWorkflow | null {
		return this.workflow;
	}

	// Node operations
	getNode(id: string) {
		return this.workflow?.nodes.find((n) => n.id === id);
	}

	async addNode(node: Omit<N8nWorkflow['nodes'][0], 'id'> & { id?: string }) {
		if (!this.workflow) throw new Error('Workflow not loaded');

		const newNode = {
			...node,
			id: node.id || crypto.randomUUID(),
		};

		this.workflow.nodes.push(newNode);
		await this.write(this.workflow);
		return newNode;
	}

	async updateNode(id: string, updates: Partial<N8nWorkflow['nodes'][0]>) {
		if (!this.workflow) throw new Error('Workflow not loaded');

		const index = this.workflow.nodes.findIndex((n) => n.id === id);
		if (index === -1) throw new Error(`Node ${id} not found`);

		this.workflow.nodes[index] = { ...this.workflow.nodes[index], ...updates };
		await this.write(this.workflow);
		return this.workflow.nodes[index];
	}

	async deleteNode(id: string) {
		if (!this.workflow) throw new Error('Workflow not loaded');

		const index = this.workflow.nodes.findIndex((n) => n.id === id);
		if (index === -1) throw new Error(`Node ${id} not found`);

		this.workflow.nodes.splice(index, 1);

		// Clean up connections
		for (const [nodeName, conns] of Object.entries(this.workflow.connections)) {
			if (conns.main) {
				conns.main = conns.main.map((group) =>
					group.filter((conn) => conn.node !== id)
				);
			}
		}

		await this.write(this.workflow);
	}

	// Edge operations
	async addEdge(fromNodeName: string, toNodeName: string, outputIndex = 0, inputIndex = 0) {
		if (!this.workflow) throw new Error('Workflow not loaded');

		if (!this.workflow.connections[fromNodeName]) {
			this.workflow.connections[fromNodeName] = { main: [] };
		}

		const mainConns = this.workflow.connections[fromNodeName].main!;
		if (!mainConns[outputIndex]) {
			mainConns[outputIndex] = [];
		}

		mainConns[outputIndex].push({
			node: toNodeName,
			type: 'main',
			index: inputIndex,
		});

		await this.write(this.workflow);
	}

	async deleteEdge(fromNodeName: string, toNodeName: string) {
		if (!this.workflow) throw new Error('Workflow not loaded');

		const conns = this.workflow.connections[fromNodeName];
		if (conns?.main) {
			conns.main = conns.main.map((group) =>
				group.filter((conn) => conn.node !== toNodeName)
			);
		}

		await this.write(this.workflow);
	}

	getEdges(nodeName?: string) {
		if (!this.workflow) return [];

		if (nodeName) {
			return this.workflow.connections[nodeName]?.main?.flat() || [];
		}

		return Object.entries(this.workflow.connections).flatMap(([name, conns]) =>
			conns.main?.flat().map((conn) => ({ from: name, ...conn })) || []
		);
	}
}
