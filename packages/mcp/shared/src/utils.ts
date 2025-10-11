/**
 * Shared utilities for MCP servers
 */

/**
 * Generate a unique node name based on type
 */
export function generateNodeName(type: string, existingNames: string[]): string {
  const baseType = type.split('.').pop() || 'node';
  const baseName = baseType.charAt(0).toUpperCase() + baseType.slice(1);

  let counter = 0;
  let name = baseName;

  while (existingNames.includes(name)) {
    counter++;
    name = `${baseName}${counter}`;
  }

  return name;
}

/**
 * Get value at path in object
 */
export function getValueAtPath(obj: any, path: string): any {
  const keys = path.split('.');
  let current = obj;

  for (const key of keys) {
    if (current === null || current === undefined) {
      return undefined;
    }
    current = current[key];
  }

  return current;
}

/**
 * Set value at path in object (immutable)
 */
export function setValueAtPath(obj: any, path: string, value: any): any {
  const keys = path.split('.');
  const result = JSON.parse(JSON.stringify(obj)); // Deep clone
  let current = result;

  for (let i = 0; i < keys.length - 1; i++) {
    const key = keys[i];
    if (!(key in current) || typeof current[key] !== 'object') {
      current[key] = {};
    }
    current = current[key];
  }

  current[keys[keys.length - 1]] = value;
  return result;
}

/**
 * Format error for MCP response
 */
export function formatError(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}

/**
 * Validate workflow structure
 */
export function validateWorkflowStructure(workflow: any): { valid: boolean; error?: string } {
  if (!workflow) {
    return { valid: false, error: 'Workflow is null or undefined' };
  }

  if (!workflow.nodes || !Array.isArray(workflow.nodes)) {
    return { valid: false, error: 'Workflow must have a nodes array' };
  }

  if (!workflow.connections || typeof workflow.connections !== 'object') {
    return { valid: false, error: 'Workflow must have a connections object' };
  }

  return { valid: true };
}

/**
 * Find node by ID in workflow
 */
export function findNodeById(workflow: any, nodeId: string): any | null {
  return workflow.nodes?.find((n: any) => n.id === nodeId) || null;
}

/**
 * Find node by name in workflow
 */
export function findNodeByName(workflow: any, nodeName: string): any | null {
  return workflow.nodes?.find((n: any) => n.name === nodeName) || null;
}
