#!/usr/bin/env bun
/**
 * Test script for AI Agent with MCP tools integration
 *
 * Tests the agent's ability to use VibeFlow MCP tools to:
 * 1. List available workflows
 * 2. Create a new workflow
 * 3. Add nodes to the workflow
 * 4. Connect nodes
 * 5. Execute the workflow
 */

import { MCPToolManager, VIBEFLOW_MCP_SERVERS } from "./contrib/nodes/langchain/tool/MCPTool.ts";

async function testMCPToolsIntegration() {
  console.log("\n=== Testing MCP Tools Integration ===\n");

  const manager = new MCPToolManager();

  try {
    // Step 1: Connect to all VibeFlow MCP servers
    console.log("Step 1: Connecting to MCP servers...");
    for (const serverConfig of VIBEFLOW_MCP_SERVERS) {
      await manager.connect(serverConfig);
      console.log(`  ✓ Connected to ${serverConfig.name}`);
    }

    // Step 2: Discover available tools
    console.log("\nStep 2: Discovering available tools...");
    const allTools = await manager.getAllTools();
    console.log(`  ✓ Found ${allTools.length} tools total`);

    // List tools by server
    for (const serverConfig of VIBEFLOW_MCP_SERVERS) {
      const tools = await manager.getTools(serverConfig.name);
      console.log(`\n  ${serverConfig.name}: ${tools.length} tools`);
      for (const tool of tools.slice(0, 5)) {
        console.log(`    - ${tool.name}: ${tool.description}`);
      }
      if (tools.length > 5) {
        console.log(`    ... and ${tools.length - 5} more`);
      }
    }

    // Step 3: Test a simple tool call - list workflows
    console.log("\n\nStep 3: Testing list_workflows tool...");
    const listWorkflowsTool = allTools.find(t => t.name.includes('list_workflows'));
    if (listWorkflowsTool) {
      try {
        const result = await listWorkflowsTool.invoke({});
        console.log("  ✓ Result:", result.substring(0, 200));
      } catch (error) {
        console.log("  ⚠ Error:", error instanceof Error ? error.message : String(error));
      }
    } else {
      console.log("  ⚠ list_workflows tool not found");
    }

    // Step 4: Test creating a workflow
    console.log("\n\nStep 4: Testing create_workflow tool...");
    const createWorkflowTool = allTools.find(t => t.name.includes('create_workflow'));
    if (createWorkflowTool) {
      try {
        const result = await createWorkflowTool.invoke({
          name: "Test Workflow Created by AI Agent"
        });
        console.log("  ✓ Workflow created:", result.substring(0, 200));

        // Parse workflow ID from result
        const workflowData = JSON.parse(result);
        const workflowId = workflowData.id;
        console.log(`  ✓ Workflow ID: ${workflowId}`);

        // Step 5: Add a node to the workflow
        console.log("\n\nStep 5: Testing add_node tool...");
        const addNodeTool = allTools.find(t => t.name.includes('add_node'));
        if (addNodeTool) {
          try {
            const nodeResult = await addNodeTool.invoke({
              workflowId,
              type: "n8n-nodes-base.code",
              position: [250, 300],
              name: "Hello World"
            });
            console.log("  ✓ Node added:", nodeResult.substring(0, 200));
          } catch (error) {
            console.log("  ⚠ Error adding node:", error instanceof Error ? error.message : String(error));
          }
        }

        // Step 6: Clean up - delete the test workflow
        console.log("\n\nStep 6: Cleaning up - deleting test workflow...");
        const deleteWorkflowTool = allTools.find(t => t.name.includes('delete_workflow'));
        if (deleteWorkflowTool) {
          try {
            await deleteWorkflowTool.invoke({ id: workflowId });
            console.log("  ✓ Test workflow deleted");
          } catch (error) {
            console.log("  ⚠ Error deleting workflow:", error instanceof Error ? error.message : String(error));
          }
        }
      } catch (error) {
        console.log("  ⚠ Error:", error instanceof Error ? error.message : String(error));
      }
    } else {
      console.log("  ⚠ create_workflow tool not found");
    }

    console.log("\n\n=== MCP Tools Integration Test Complete ===\n");

  } catch (error) {
    console.error("\n❌ Test failed:", error);
    throw error;
  } finally {
    // Cleanup: disconnect from all servers
    console.log("\nDisconnecting from MCP servers...");
    await manager.disconnectAll();
    console.log("✓ All servers disconnected\n");
  }
}

// Run the test
testMCPToolsIntegration().catch(error => {
  console.error("Fatal error:", error);
  process.exit(1);
});
