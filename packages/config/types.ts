export interface N8nNode {
	id: string;
	name: string;
	type: string;
	typeVersion: number;
	position: [number, number];
	parameters: Record<string, any>;
}

export interface N8nConnection {
	node: string;
	type: string;
	index: number;
}

export interface N8nConnections {
	[nodeName: string]: {
		main?: N8nConnection[][];
	};
}

export interface N8nPinData {
	[nodeName: string]: Array<{
		json: Record<string, any>;
	}>;
}

export interface N8nWorkflowSettings {
	saveDataSuccessExecution?: string;
	saveExecutionProgress?: boolean;
	saveManualExecutions?: boolean;
	timezone?: string;
	callerPolicy?: string;
	executionOrder?: string;
	errorWorkflow?: string;
}

export interface N8nWorkflowMeta {
	instanceId?: string;
	templateCredsSetupCompleted?: boolean;
}

export interface DrawingStroke {
	id: string;
	points: [number, number][];
	color: string;
	width: number;
	timestamp: number;
}

export interface DrawingText {
	id: string;
	x: number;
	y: number;
	text: string;
	color: string;
	fontSize: number;
	timestamp: number;
}

export interface DrawingsData {
	strokes: DrawingStroke[];
	texts: DrawingText[];
}

export interface N8nWorkflow {
	id: string;
	name: string;
	nodes: N8nNode[];
	connections: N8nConnections;
	active: boolean;
	settings?: N8nWorkflowSettings;
	versionId?: string;
	meta?: N8nWorkflowMeta;
	pinData?: N8nPinData;
	tags?: string[];
	drawings?: DrawingsData;
	belongsTo?: string; // Parent workflow ID if this is a subflow
}

export interface ValidationError {
	field: string;
	message: string;
}

export interface ValidationResult {
	valid: boolean;
	errors: ValidationError[];
}
