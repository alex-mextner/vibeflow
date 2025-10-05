/**
 * Test script for external n8n nodes
 *
 * Tests:
 * - @brave/n8n-nodes-brave-search
 * - n8n-nodes-playwright-scripts
 */

import {
  VibeflowServer,
  Wait,
  If,
  Code,
  HttpRequest,
  Switch,
  SplitOut,
  Webhook,
  Telegram,
  Markdown,
  SplitInBatches,
} from './index.ts';

console.log('🧪 Testing External Node Loading\n');

// Create server with builtin nodes
const server = new VibeflowServer(
  {
    'n8n-nodes-base.wait': Wait,
    'n8n-nodes-base.if': If,
    'n8n-nodes-base.code': Code,
    'n8n-nodes-base.httpRequest': HttpRequest,
    'n8n-nodes-base.switch': Switch,
    'n8n-nodes-base.splitOut': SplitOut,
    'n8n-nodes-base.webhook': Webhook,
    'n8n-nodes-base.telegram': Telegram,
    'n8n-nodes-base.markdown': Markdown,
    'n8n-nodes-base.splitInBatches': SplitInBatches,
  },
  {
    port: 3001,
    baseUrl: 'http://localhost:3001',
    autoLoadExternalNodes: true,
  }
);

// Initialize (this will load external nodes)
console.log('Initializing server and loading external nodes...\n');
await server.init();

// Start server
server.start();

console.log('\n📊 Test Results:');
console.log(`   Loaded external packages: ${server.getLoadedNodes().join(', ') || 'none'}`);
console.log('\n✅ To see all available nodes:');
console.log('   curl http://localhost:3001/nodes\n');
console.log('✅ To see server status:');
console.log('   curl http://localhost:3001/status\n');
