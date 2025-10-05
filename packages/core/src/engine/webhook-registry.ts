/**
 * Webhook Registry - maps webhook URLs to execution resume points
 */

import type { IWorkflowBase } from '../types/index.ts';

export interface WebhookInfo {
  executionId: string;
  workflowId: string;
  nodeName: string;
  webhookId?: string;
}

export interface ActivationWebhookInfo {
  workflow: IWorkflowBase;
  webhookNodeName: string;
  path: string;
  httpMethod: string;
}

export class WebhookRegistry {
  // Map: "executionId/suffix" -> WebhookInfo (for Wait node webhooks)
  private webhooks = new Map<string, WebhookInfo>();

  // Map: "path" -> ActivationWebhookInfo (for workflow activation webhooks)
  private activationWebhooks = new Map<string, ActivationWebhookInfo>();

  register(path: string, info: WebhookInfo): void {
    this.webhooks.set(path, info);
  }

  get(path: string): WebhookInfo | undefined {
    return this.webhooks.get(path);
  }

  unregister(path: string): void {
    this.webhooks.delete(path);
  }

  clear(): void {
    this.webhooks.clear();
  }

  getAllWebhooks(): Map<string, WebhookInfo> {
    return new Map(this.webhooks);
  }

  /**
   * Register an activation webhook (workflow starts from webhook node)
   */
  registerActivation(path: string, info: ActivationWebhookInfo): void {
    this.activationWebhooks.set(path, info);
  }

  /**
   * Get activation webhook info by path
   */
  getActivation(path: string): ActivationWebhookInfo | undefined {
    return this.activationWebhooks.get(path);
  }

  /**
   * Unregister activation webhook
   */
  unregisterActivation(path: string): void {
    this.activationWebhooks.delete(path);
  }

  /**
   * Get all activation webhooks
   */
  getAllActivationWebhooks(): Map<string, ActivationWebhookInfo> {
    return new Map(this.activationWebhooks);
  }

  /**
   * Build webhook path from execution ID and suffix
   */
  static buildPath(executionId: string, suffix: string): string {
    // Remove leading slash from suffix if present
    const cleanSuffix = suffix.startsWith('/') ? suffix.slice(1) : suffix;
    return `${executionId}/${cleanSuffix}`;
  }
}
