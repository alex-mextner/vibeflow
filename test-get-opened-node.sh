#!/usr/bin/env bash
# Test get_opened_node MCP tool

echo "Testing get_opened_node MCP tool..."
echo ""

# First, check UI state endpoint directly
echo "1. Checking UI state (HTTP):"
curl -s http://localhost:7579/ui-state | jq .
echo ""
echo ""

# Now test via MCP UI server (simulated)
echo "2. Simulating MCP tool call:"
echo "   Tool: get_opened_node"
echo "   Expected: Returns openedNodeId from UI state"
echo ""
echo "To test properly, you need to:"
echo "1. Open vibeflow UI in browser"
echo "2. Open any node in NodeEditor"
echo "3. Run this script again"
echo "4. Check that openedNodeId is not null"
