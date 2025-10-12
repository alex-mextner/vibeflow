/**
 * ParameterManager - Business logic for node parameter management
 * Handles get/set/validate/reset parameters
 */

import type { NodeDefaults, NodeProperty, ValidationError } from '@vibeflowapp/mcp-shared';
import { getValueAtPath, setValueAtPath } from '@vibeflowapp/mcp-shared';

export interface ParameterManagerOptions {
  configApiUrl: string;
  coreApiUrl: string;
}

export interface ParameterValidationResult {
  valid: boolean;
  errors: ValidationError[];
  warnings: ValidationError[];
}

export class ParameterManager {
  private configApiUrl: string;
  private coreApiUrl: string;

  constructor(options: ParameterManagerOptions) {
    this.configApiUrl = options.configApiUrl;
    this.coreApiUrl = options.coreApiUrl;
  }

  /**
   * Generate headers for API requests
   * Includes X-Change-Source: ai to mark changes as coming from AI
   */
  private getHeaders(): Record<string, string> {
    return {
      'Content-Type': 'application/json',
      'X-Change-Source': 'ai',
    };
  }

  /**
   * Get node parameters with defaults and schema
   * Returns actual values (from node or defaults) for each parameter
   */
  async getNodeParameters(
    workflowId: string,
    nodeId: string,
  ): Promise<{
    parameters: Record<string, any>;
    properties: Array<NodeProperty & { value: any }>;
  }> {
    // Get current node data
    const nodeResponse = await fetch(`${this.configApiUrl}/configs/${workflowId}/nodes/${nodeId}`);
    if (!nodeResponse.ok) {
      throw new Error(`Failed to get node: ${nodeResponse.statusText}`);
    }
    const nodeData = await nodeResponse.json();

    // Get node defaults and properties from Core
    const defaultsResponse = await fetch(`${this.coreApiUrl}/nodes/${encodeURIComponent(nodeData.type)}/defaults`);
    if (!defaultsResponse.ok) {
      throw new Error(`Failed to get node defaults: ${defaultsResponse.statusText}`);
    }
    const defaultsData: NodeDefaults = await defaultsResponse.json();

    const currentParams = nodeData.parameters || {};
    const defaults = defaultsData.defaults || {};
    const properties = defaultsData.properties || [];

    // Enrich properties with actual values
    const enrichedProperties = properties.map((prop) => {
      const actualValue = getValueAtPath(currentParams, prop.name);
      const defaultValue = getValueAtPath(defaults, prop.name);

      return {
        ...prop,
        value: actualValue !== undefined ? actualValue : defaultValue,
      };
    });

    return {
      parameters: currentParams,
      properties: enrichedProperties,
    };
  }

  /**
   * Update a single parameter at path (supports nested paths like "options.timeout")
   */
  async updateNodeParameter(workflowId: string, nodeId: string, path: string, value: any): Promise<{ success: boolean }> {
    // Get current parameters
    const nodeResponse = await fetch(`${this.configApiUrl}/configs/${workflowId}/nodes/${nodeId}`);
    if (!nodeResponse.ok) {
      throw new Error(`Failed to get node: ${nodeResponse.statusText}`);
    }
    const nodeData = await nodeResponse.json();
    const currentParams = nodeData.parameters || {};

    // Set value at path
    const updatedParams = setValueAtPath(currentParams, path, value);

    // Update node
    const updateResponse = await fetch(`${this.configApiUrl}/configs/${workflowId}/nodes/${nodeId}`, {
      method: 'PATCH',
      headers: this.getHeaders(),
      body: JSON.stringify({ parameters: updatedParams }),
    });

    if (!updateResponse.ok) {
      const errorText = await updateResponse.text();
      throw new Error(`Failed to update parameter: ${errorText}`);
    }

    return { success: true };
  }

  /**
   * Update multiple parameters at once
   */
  async updateNodeParameters(
    workflowId: string,
    nodeId: string,
    parameters: Record<string, any>,
  ): Promise<{ success: boolean }> {
    const response = await fetch(`${this.configApiUrl}/configs/${workflowId}/nodes/${nodeId}`, {
      method: 'PATCH',
      headers: this.getHeaders(),
      body: JSON.stringify({ parameters }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`Failed to update parameters: ${errorText}`);
    }

    return { success: true };
  }

  /**
   * Reset parameter to default value
   */
  async resetParameterToDefault(workflowId: string, nodeId: string, path: string): Promise<{ success: boolean; value: any }> {
    const { parameters, defaults, properties } = await this.getNodeParameters(workflowId, nodeId);

    // Find default value for this path
    const defaultValue = getValueAtPath(defaults, path);

    if (defaultValue === undefined) {
      // Check if property exists
      const property = this.findPropertyByPath(properties, path);
      if (!property) {
        throw new Error(`Parameter "${path}" not found in node schema`);
      }
      if (property.default === undefined) {
        throw new Error(`Parameter "${path}" has no default value`);
      }
    }

    // Update parameter to default
    await this.updateNodeParameter(workflowId, nodeId, path, defaultValue);

    return { success: true, value: defaultValue };
  }

  /**
   * Get parameter schema for a specific path
   */
  async getParameterSchema(
    nodeType: string,
    parameterPath: string,
  ): Promise<{
    property: NodeProperty;
    schema: Record<string, any>;
  }> {
    // Get node defaults
    const response = await fetch(`${this.coreApiUrl}/nodes/${encodeURIComponent(nodeType)}/defaults`);
    if (!response.ok) {
      throw new Error(`Failed to get node defaults: ${response.statusText}`);
    }
    const defaultsData: NodeDefaults = await response.json();
    const properties = defaultsData.properties || [];

    // Find property by path
    const property = this.findPropertyByPath(properties, parameterPath);

    if (!property) {
      throw new Error(`Property "${parameterPath}" not found in node type "${nodeType}"`);
    }

    // Build JSON schema from property
    const schema: Record<string, any> = {
      type: this.mapPropertyTypeToJsonSchema(property.type),
      description: property.description,
    };

    if (property.default !== undefined) {
      schema.default = property.default;
    }

    if (property.required) {
      schema.required = true;
    }

    if (property.options) {
      schema.enum = property.options.map((opt) => opt.value);
      schema.enumDescriptions = property.options.map((opt) => opt.description || opt.name);
    }

    return { property, schema };
  }

  /**
   * Validate node parameters against schema
   */
  async validateNode(workflowId: string, nodeId: string): Promise<ParameterValidationResult> {
    const { parameters, properties } = await this.getNodeParameters(workflowId, nodeId);

    const errors: ValidationError[] = [];
    const warnings: ValidationError[] = [];

    // Check required parameters
    for (const property of properties) {
      if (property.required) {
        const value = getValueAtPath(parameters, property.name);
        if (value === undefined || value === null || value === '') {
          errors.push({
            path: property.name,
            message: `${property.displayName || property.name} is required`,
            severity: 'error',
          });
        }
      }
    }

    // Type validation
    for (const property of properties) {
      const value = getValueAtPath(parameters, property.name);
      if (value !== undefined && value !== null) {
        const typeError = this.validatePropertyType(property, value);
        if (typeError) {
          errors.push({
            path: property.name,
            message: typeError,
            severity: 'error',
          });
        }
      }
    }

    // Check for unused parameters (warnings)
    const knownPaths = properties.map((p) => p.name);
    for (const key in parameters) {
      if (!knownPaths.includes(key)) {
        warnings.push({
          path: key,
          message: `Unknown parameter "${key}" - not defined in node schema`,
          severity: 'warning',
        });
      }
    }

    return {
      valid: errors.length === 0,
      errors,
      warnings,
    };
  }

  /**
   * Helper: Find property by path in properties array
   */
  private findPropertyByPath(properties: NodeProperty[], path: string): NodeProperty | null {
    // Simple case: direct match
    const direct = properties.find((p) => p.name === path);
    if (direct) return direct;

    // Nested case: "options.timeout" -> find "options", then "timeout" in its sub-properties
    const parts = path.split('.');
    if (parts.length > 1) {
      const parentName = parts[0];
      const parent = properties.find((p) => p.name === parentName);

      if (parent && parent.options) {
        // For collection/fixedCollection types, options contain nested properties
        const nestedPath = parts.slice(1).join('.');
        return this.findPropertyByPath(parent.options as any, nestedPath);
      }
    }

    return null;
  }

  /**
   * Helper: Map n8n property type to JSON Schema type
   */
  private mapPropertyTypeToJsonSchema(type: string): string {
    const typeMap: Record<string, string> = {
      string: 'string',
      number: 'number',
      boolean: 'boolean',
      options: 'string', // enum
      collection: 'object',
      fixedCollection: 'object',
      json: 'string',
      notice: 'null', // informational only
    };

    return typeMap[type] || 'string';
  }

  /**
   * Helper: Validate value matches property type
   */
  private validatePropertyType(property: NodeProperty, value: any): string | null {
    const { type } = property;

    switch (type) {
      case 'string':
      case 'json':
        if (typeof value !== 'string') {
          return `Expected string, got ${typeof value}`;
        }
        break;

      case 'number':
        if (typeof value !== 'number') {
          return `Expected number, got ${typeof value}`;
        }
        break;

      case 'boolean':
        if (typeof value !== 'boolean') {
          return `Expected boolean, got ${typeof value}`;
        }
        break;

      case 'options':
        if (property.options) {
          const validValues = property.options.map((opt) => opt.value);
          if (!validValues.includes(value)) {
            return `Invalid value "${value}". Must be one of: ${validValues.join(', ')}`;
          }
        }
        break;

      case 'collection':
      case 'fixedCollection':
        if (typeof value !== 'object' || value === null) {
          return `Expected object, got ${typeof value}`;
        }
        break;
    }

    return null;
  }
}
