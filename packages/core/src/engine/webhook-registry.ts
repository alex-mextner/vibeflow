/**
 * Webhook Registry - maps webhook URLs to execution resume points
 */

export interface WebhookInfo {
  executionId: string;
  workflowId: string;
  nodeName: string;
  webhookId?: string;
}

export class WebhookRegistry {
  // Map: "executionId/suffix" -> WebhookInfo
  private webhooks = new Map<string, WebhookInfo>();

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
   * Build webhook path from execution ID and suffix
   */
  static buildPath(executionId: string, suffix: string): string {
    // Remove leading slash from suffix if present
    const cleanSuffix = suffix.startsWith('/') ? suffix.slice(1) : suffix;
    return `${executionId}/${cleanSuffix}`;
  }
}
