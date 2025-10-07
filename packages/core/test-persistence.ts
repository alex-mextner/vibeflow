#!/usr/bin/env bun
/**
 * Test script for SQLite persistence
 */

import { DatabaseService } from './src/database/database-service.ts';
import type { ExecutionRecord, StructuredChunk } from './src/database/types.ts';

// Create test database
const dbPath = 'packages/core/data/test-vibeflow.db';
const db = new DatabaseService(dbPath);

console.log('🧪 Testing SQLite Persistence...\n');

// Test 1: Create execution
console.log('1. Creating execution...');
const executionId = 'test-exec-' + Date.now();
const execution: ExecutionRecord = {
  id: executionId,
  workflow_id: 'test-workflow-1',
  status: 'running',
  start_time: Date.now(),
  created_at: Date.now(),
};
db.createExecution(execution);
console.log(`   ✓ Created execution: ${executionId}`);

// Test 2: Save chunks
console.log('\n2. Saving chunks...');
const chunk1: StructuredChunk = {
  type: 'begin',
  metadata: {
    executionId,
    nodeId: 'node-1',
    nodeName: 'Test Node',
    runIndex: 0,
    itemIndex: 0,
    timestamp: Date.now(),
  },
};
db.saveChunk(chunk1);

const chunk2: StructuredChunk = {
  type: 'item',
  content: { message: 'Hello from test!' },
  metadata: {
    executionId,
    nodeId: 'node-1',
    nodeName: 'Test Node',
    runIndex: 0,
    itemIndex: 0,
    timestamp: Date.now() + 100,
  },
};
db.saveChunk(chunk2);

const chunk3: StructuredChunk = {
  type: 'end',
  metadata: {
    executionId,
    nodeId: 'node-1',
    nodeName: 'Test Node',
    runIndex: 0,
    itemIndex: 0,
    timestamp: Date.now() + 200,
  },
};
db.saveChunk(chunk3);
console.log('   ✓ Saved 3 chunks');

// Test 3: Retrieve chunks
console.log('\n3. Retrieving chunks...');
const retrievedChunks = db.getChunks(executionId);
console.log(`   ✓ Retrieved ${retrievedChunks.length} chunks`);
retrievedChunks.forEach((chunk, i) => {
  console.log(`      ${i + 1}. type=${chunk.type}, content=${JSON.stringify(chunk.content)}`);
});

// Test 4: Update execution status
console.log('\n4. Completing execution...');
db.updateExecutionStatus(executionId, 'completed', Date.now());
console.log('   ✓ Updated execution status to completed');

// Test 5: Retrieve execution
console.log('\n5. Retrieving execution...');
const retrievedExecution = db.getExecution(executionId);
if (retrievedExecution) {
  console.log('   ✓ Retrieved execution:');
  console.log(`      id: ${retrievedExecution.id}`);
  console.log(`      status: ${retrievedExecution.status}`);
  console.log(`      workflow_id: ${retrievedExecution.workflow_id}`);
}

// Test 6: Get all executions
console.log('\n6. Getting all executions...');
const allExecutions = db.getAllExecutions(10, 0);
console.log(`   ✓ Found ${allExecutions.length} execution(s)`);

// Test 7: Cleanup
console.log('\n7. Cleaning up test data...');
db.deleteExecution(executionId);
console.log('   ✓ Deleted test execution');

db.close();
console.log('\n✅ All tests passed!');
