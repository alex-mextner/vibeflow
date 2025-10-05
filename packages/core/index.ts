/**
 * Vibeflow Core - Workflow execution engine
 *
 * Example usage:
 *
 * ```ts
 * import { VibeflowServer, Wait } from 'core';
 *
 * const server = new VibeflowServer({
 *   'n8n-nodes-base.wait': Wait,
 * }, {
 *   port: 3000,
 *   baseUrl: 'http://localhost:3000'
 * });
 *
 * server.start();
 * ```
 */

export * from './src/index.ts';
