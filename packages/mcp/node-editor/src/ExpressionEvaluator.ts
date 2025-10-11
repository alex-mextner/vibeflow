/**
 * ExpressionEvaluator - Evaluate n8n expressions
 * Supports $json, $node, $input, $() syntax
 */

export interface EvaluationContext {
  json?: Record<string, any>; // Previous node output (current input)
  nodes?: Record<string, any>; // All node outputs via $node['Name']
  pinData?: Record<string, any>; // Pinned data
  workflow?: any; // Full workflow for context
}

export interface EvaluationResult {
  result: any;
  error?: string;
}

export class ExpressionEvaluator {
  /**
   * Evaluate an n8n expression
   * Supports: $json, $node['Name'], $input, $()
   */
  evaluate(expression: string, context: EvaluationContext): EvaluationResult {
    try {
      // Check if expression contains n8n syntax
      if (!this.hasN8nSyntax(expression)) {
        // Plain value, return as-is
        return { result: expression };
      }

      // Build evaluation context
      const evalContext = this.buildEvalContext(context);

      // Replace n8n syntax with JavaScript
      const jsExpression = this.transformExpression(expression);

      // Evaluate in sandbox
      const result = this.evaluateInSandbox(jsExpression, evalContext);

      return { result };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return { result: null, error: `Evaluation error: ${message}` };
    }
  }

  /**
   * Check if expression contains n8n syntax
   */
  private hasN8nSyntax(expression: string): boolean {
    return /\{\{.*\}\}|\$json|\$node|\$input|\$\(/.test(expression);
  }

  /**
   * Build evaluation context with n8n variables
   */
  private buildEvalContext(context: EvaluationContext): Record<string, any> {
    return {
      $json: context.json || {},
      $node: this.buildNodeAccessor(context.nodes || {}, context.pinData || {}),
      $input: { all: () => [{ json: context.json || {} }] },
      $: (selector: string) => this.dollarSelector(selector, context),
    };
  }

  /**
   * Build $node accessor for $node['Name'].json
   */
  private buildNodeAccessor(nodes: Record<string, any>, pinData: Record<string, any>): Record<string, any> {
    const accessor: Record<string, any> = {};

    // Combine nodes and pinData
    const allData = { ...nodes, ...pinData };

    for (const nodeName in allData) {
      accessor[nodeName] = {
        json: allData[nodeName],
      };
    }

    return accessor;
  }

  /**
   * $() selector - complex queries like $('NodeName').item.json.field
   */
  private dollarSelector(selector: string, context: EvaluationContext): any {
    // Simple implementation: return node data
    const nodes = context.nodes || {};
    const pinData = context.pinData || {};
    const allData = { ...nodes, ...pinData };

    return {
      item: {
        json: allData[selector] || {},
      },
    };
  }

  /**
   * Transform n8n expression syntax to JavaScript
   * {{ $json.field }} -> $json.field
   * {{ $node['Name'].json.field }} -> $node['Name'].json.field
   */
  private transformExpression(expression: string): string {
    // Remove {{ }} wrappers
    return expression.replace(/\{\{(.+?)\}\}/g, (_, expr) => {
      return expr.trim();
    });
  }

  /**
   * Evaluate JavaScript expression in sandboxed context
   */
  private evaluateInSandbox(expression: string, context: Record<string, any>): any {
    // Create function with context variables
    const contextKeys = Object.keys(context);
    const contextValues = Object.values(context);

    // Build function string
    const functionBody = `
      "use strict";
      try {
        return (${expression});
      } catch (e) {
        throw new Error('Expression evaluation failed: ' + e.message);
      }
    `;

    // Create and call function
    const func = new Function(...contextKeys, functionBody);
    return func(...contextValues);
  }

  /**
   * Suggest completions for expression editor
   */
  suggestCompletions(
    partialExpression: string,
    context: EvaluationContext,
  ): Array<{ label: string; value: string; description?: string }> {
    const suggestions: Array<{ label: string; value: string; description?: string }> = [];

    // Check what user is typing
    if (partialExpression.includes('$json.')) {
      // Suggest fields from $json
      const json = context.json || {};
      for (const key in json) {
        suggestions.push({
          label: `$json.${key}`,
          value: `$json.${key}`,
          description: `Value: ${JSON.stringify(json[key])}`,
        });
      }
    } else if (partialExpression.includes('$node[')) {
      // Suggest node names
      const nodes = context.nodes || {};
      for (const nodeName in nodes) {
        suggestions.push({
          label: `$node['${nodeName}']`,
          value: `$node['${nodeName}'].json`,
          description: `Access output from ${nodeName}`,
        });
      }
    } else if (partialExpression === '' || partialExpression === '$') {
      // Suggest top-level variables
      suggestions.push(
        { label: '$json', value: '$json', description: 'Previous node output' },
        { label: '$node', value: "$node['']", description: 'Access specific node output' },
        { label: '$input', value: '$input.all()', description: 'Input data' },
      );
    }

    return suggestions;
  }

  /**
   * Validate expression syntax
   */
  validateExpression(expression: string): { valid: boolean; error?: string } {
    try {
      // Plain text without n8n syntax is always valid
      if (!this.hasN8nSyntax(expression)) {
        return { valid: true };
      }

      // Check for balanced braces
      const openCount = (expression.match(/\{\{/g) || []).length;
      const closeCount = (expression.match(/\}\}/g) || []).length;

      if (openCount !== closeCount) {
        return { valid: false, error: 'Unbalanced {{ }} braces' };
      }

      // Try to transform and parse
      const transformed = this.transformExpression(expression);

      // Basic syntax check (try to create function)
      try {
        new Function('$json', '$node', '$input', '$', `return (${transformed})`);
      } catch (syntaxError) {
        return { valid: false, error: `Syntax error: ${syntaxError instanceof Error ? syntaxError.message : String(syntaxError)}` };
      }

      return { valid: true };
    } catch (error) {
      return { valid: false, error: error instanceof Error ? error.message : String(error) };
    }
  }
}
