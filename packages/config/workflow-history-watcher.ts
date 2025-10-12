/**
 * WorkflowHistoryWatcher - Manages workflow change tracking and history generation
 *
 * Responsibilities:
 * - Track pending change descriptions from API handlers
 * - Detect source of changes (local UI vs external file edits)
 * - Generate human-readable descriptions for external changes
 * - Manage undo/redo skip flags
 * - Integrate with file watcher for real-time history tracking
 */

import { generateWorkflowChangeDescription } from './workflow-description';
import type { ConfigDatabase, HistorySource } from './database';

interface N8nNode {
  id: string;
  name: string;
  type: string;
  position: [number, number];
  parameters?: Record<string, any>;
}

interface N8nWorkflow {
  id: string;
  name: string;
  active?: boolean;
  nodes: N8nNode[];
  connections: Record<string, any>;
  [key: string]: any;
}

export class WorkflowHistoryWatcher {
  private workflowId: string;
  private dbService: ConfigDatabase;

  // State management
  private pendingDescription: string | null = null;
  private pendingSource: HistorySource | null = null; // Track if change is from AI or UI
  private previousWorkflow: N8nWorkflow | null = null;
  private skipHistorySaveUntil: number | null = null;

  // Processing queue - ensures only one change is processed at a time
  private processingQueue: Promise<void> = Promise.resolve();
  private isProcessing: boolean = false;

  constructor(workflowId: string, dbService: ConfigDatabase, initialWorkflow: N8nWorkflow | null) {
    this.workflowId = workflowId;
    this.dbService = dbService;
    this.previousWorkflow = initialWorkflow;
  }

  /**
   * Set pending description for the next change
   * Called by API handlers BEFORE making changes
   * @param description - Human-readable description of the change
   * @param source - Source of the change ('local' for UI, 'ai' for AI agent)
   */
  setPendingDescription(description: string, source: 'local' | 'ai' = 'local'): void {
    if (this.pendingDescription !== null) {
      console.warn(`[WorkflowHistoryWatcher] Overwriting pending description: "${this.pendingDescription}" → "${description}"`);
    }
    this.pendingDescription = description;
    this.pendingSource = source;
    console.log(`[WorkflowHistoryWatcher] Set pending description: "${description}", source: ${source}`);
  }

  /**
   * Clear pending description after use
   */
  private clearPendingDescription(): void {
    this.pendingDescription = null;
    this.pendingSource = null;
  }

  /**
   * Skip history saves until specified timestamp (for undo/redo)
   */
  skipHistoryUntil(timestamp: number): void {
    this.skipHistorySaveUntil = timestamp;
    console.log(`[WorkflowHistoryWatcher] Skip history saves until ${timestamp}`);
  }

  /**
   * Check if history save should be skipped
   */
  private shouldSkipHistory(): boolean {
    if (!this.skipHistorySaveUntil) return false;

    const shouldSkip = Date.now() < this.skipHistorySaveUntil;
    if (shouldSkip) {
      console.log(`[WorkflowHistoryWatcher] Skipping history save (undo/redo flag)`);
    }
    return shouldSkip;
  }

  /**
   * Determine source of change: 'local' (UI), 'ai' (AI agent), or 'external' (git, file editor)
   */
  private getSource(): HistorySource {
    // If pendingSource is explicitly set (e.g., 'ai' or 'local'), use it
    if (this.pendingSource) {
      return this.pendingSource;
    }
    // If pendingDescription exists but no explicit source, default to 'local' (UI)
    if (this.pendingDescription) {
      return 'local';
    }
    // No pending description = external change
    return 'external';
  }

  /**
   * Get description for the change
   * Uses pending description if available, otherwise generates from workflow diff
   */
  private getDescription(currentWorkflow: N8nWorkflow): string {
    // Use pending description if available
    if (this.pendingDescription) {
      return this.pendingDescription;
    }

    // Generate description by comparing workflows
    const description = generateWorkflowChangeDescription(this.previousWorkflow, currentWorkflow);
    return description || 'Updated workflow';
  }

  /**
   * Handle workflow change event from file watcher
   * This is the main entry point called when a workflow file changes
   * Uses a queue to ensure only one change is processed at a time
   */
  async handleWorkflowChange(currentWorkflow: N8nWorkflow | null): Promise<void> {
    // Add to queue - wait for previous operation to complete
    this.processingQueue = this.processingQueue.then(() =>
      this.processWorkflowChange(currentWorkflow)
    );

    return this.processingQueue;
  }

  /**
   * Internal method to process workflow change
   * Called sequentially from the queue
   */
  private async processWorkflowChange(currentWorkflow: N8nWorkflow | null): Promise<void> {
    if (this.isProcessing) {
      console.warn(`[WorkflowHistoryWatcher] Already processing a change, this shouldn't happen!`);
    }

    this.isProcessing = true;

    try {
      if (!currentWorkflow) {
        console.warn(`[WorkflowHistoryWatcher] No workflow provided, skipping history save`);
        return;
      }

      console.log(`[WorkflowHistoryWatcher] Change detected for workflow ${this.workflowId}`);

      // Check if we should skip history save (undo/redo)
      if (this.shouldSkipHistory()) {
        this.clearPendingDescription();
        this.previousWorkflow = currentWorkflow;
        return;
      }

      // Determine source and description
      const source = this.getSource();
      const description = this.getDescription(currentWorkflow);

      console.log(`[WorkflowHistoryWatcher] Description: "${description}", source: ${source}`);

      try {
        // Save to history with deduplication
        const versionId = this.dbService.addHistoryVersion(
          this.workflowId,
          currentWorkflow,
          source,
          description
        );

        console.log(`[WorkflowHistoryWatcher] addHistoryVersion returned: ${versionId}`);

        // Clear pending description after use
        this.clearPendingDescription();

        // Update cursor to new version (if not duplicate)
        if (versionId !== null) {
          this.dbService.setCurrentHistoryPosition(this.workflowId, versionId);
          console.log(`[WorkflowHistoryWatcher] Cursor updated to version ${versionId}`);
        }

        // Update previous workflow state
        this.previousWorkflow = currentWorkflow;
      } catch (error) {
        console.error(`[WorkflowHistoryWatcher] Failed to save history:`, error);
        // Clear pending description even on error
        this.clearPendingDescription();
        // Update previous workflow state to keep cache in sync
        this.previousWorkflow = currentWorkflow;
      }
    } finally {
      this.isProcessing = false;
    }
  }

  /**
   * Get current previous workflow state (for testing)
   */
  getPreviousWorkflow(): N8nWorkflow | null {
    return this.previousWorkflow;
  }

  /**
   * Check if there's a pending description (for testing)
   */
  hasPendingDescription(): boolean {
    return this.pendingDescription !== null;
  }

  /**
   * Get pending description (for testing)
   */
  getPendingDescription(): string | null {
    return this.pendingDescription;
  }

  /**
   * Check if queue is currently processing (for testing/debugging)
   */
  isQueueProcessing(): boolean {
    return this.isProcessing;
  }
}
