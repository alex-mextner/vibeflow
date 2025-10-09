/**
 * Sync existing workflows to database
 * Run this script once to populate the database with existing workflows
 */

import { ConfigManager } from "./config-manager";
import { DatabaseService } from "../core/src/database/database-service";
import { stat } from 'node:fs/promises';
import { join } from 'node:path';

const CONFIGS_DIR = process.env.CONFIGS_DIR || "./configs";
const DB_PATH = process.env.DB_PATH || "../core/data/vibeflow.db";

async function syncWorkflows() {
  console.log('🔄 Starting workflow synchronization...');
  
  const manager = new ConfigManager(CONFIGS_DIR);
  await manager.loadAll();
  
  const dbService = new DatabaseService(DB_PATH);
  const workflows = manager.list();
  
  console.log(`📄 Found ${workflows.length} workflows to sync`);
  
  for (const workflow of workflows) {
    try {
      const filePath = join(CONFIGS_DIR, `${workflow.id}.json`);
      const stats = await stat(filePath);
      
      dbService.upsertWorkflow(
        workflow.id,
        workflow.name,
        workflow.active
      );
      
      console.log(`✅ Synced: ${workflow.id} (${workflow.name})`);
      console.log(`   Created: ${new Date(stats.birthtimeMs).toISOString()}`);
      console.log(`   Updated: ${new Date(stats.mtimeMs).toISOString()}`);
    } catch (error) {
      console.error(`❌ Failed to sync ${workflow.id}:`, error);
    }
  }
  
  console.log('✨ Synchronization complete!');
  dbService.close();
}

syncWorkflows().catch(console.error);
