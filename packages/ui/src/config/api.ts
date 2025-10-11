/**
 * API configuration
 * Environment variables can be set in .env file
 */

// Config Server API (workflow CRUD, validation, git operations)
export const CONFIG_API_URL = import.meta.env.VITE_CONFIG_API || 'http://localhost:7575';

// Core Execution API (workflow execution, node defaults, webhooks)
export const CORE_API_URL = import.meta.env.VITE_CORE_API || 'http://localhost:7576';

// WebSocket URLs (derived from HTTP URLs)
export const CONFIG_WS_URL = CONFIG_API_URL.replace('http://', 'ws://').replace('https://', 'wss://');
export const CORE_WS_URL = CORE_API_URL.replace('http://', 'ws://').replace('https://', 'wss://');
