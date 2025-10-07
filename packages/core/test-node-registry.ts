/**
 * Test node registry - verify Brave Search is registered correctly
 */

import { NodeLoader } from './src/engine/node-loader.ts';

async function testNodeRegistry() {
  console.log('\n🧪 Testing Node Registry\n');

  const loader = new NodeLoader();
  const result = await loader.loadExternalNodes({});

  console.log(`✓ Loaded ${result.loaded.length} packages`);
  console.log(`  Packages:`, result.loaded);

  if (result.failed.length > 0) {
    console.warn(`⚠ Failed ${result.failed.length}:`, result.failed);
  }

  // Check for Brave Search
  const registry = result.registry;
  const braveSearchVariants = [
    'braveSearch',
    '@brave/n8n-nodes-brave-search',
    '@brave/n8n-nodes-brave-search.braveSearch',
    '@brave/n8n-nodes-brave-search.braveSearchTool',
  ];

  console.log('\n📋 Checking Brave Search registration:\n');
  for (const variant of braveSearchVariants) {
    const found = registry[variant];
    console.log(`  ${found ? '✅' : '❌'} ${variant}`);

    if (found) {
      try {
        const instance = new found();
        console.log(`      - displayName: ${instance.description?.displayName}`);
        console.log(`      - usableAsTool: ${instance.description?.usableAsTool}`);
      } catch (error) {
        console.log(`      - Error creating instance:`, error);
      }
    }
  }

  console.log('\n📦 All registered node types:\n');
  const allKeys = Object.keys(registry).filter(k => k.includes('brave') || k.includes('Brave'));
  allKeys.forEach(key => {
    console.log(`  - ${key}`);
  });
}

testNodeRegistry().catch(console.error);
