/**
 * Generate human-readable description for workflow changes
 * Compares two workflow snapshots and returns a description of what changed
 */

interface N8nNode {
  id: string;
  name: string;
  type: string;
  position: [number, number];
  parameters?: Record<string, any>;
}

interface N8nWorkflow {
  nodes: N8nNode[];
  connections: Record<string, any>;
  [key: string]: any;
}

export function generateWorkflowChangeDescription(
  previous: N8nWorkflow | null | undefined,
  current: N8nWorkflow
): string {
  if (!previous) {
    return 'Initial version';
  }

  const descriptions: string[] = [];

  // Check for added nodes
  const prevNodeIds = new Set(previous.nodes.map((n) => n.id));
  const currNodeIds = new Set(current.nodes.map((n) => n.id));

  const addedNodes = current.nodes.filter((n) => !prevNodeIds.has(n.id));
  const deletedNodes = previous.nodes.filter((n) => !currNodeIds.has(n.id));

  if (addedNodes.length > 0) {
    if (addedNodes.length === 1) {
      descriptions.push(`Added "${addedNodes[0].name}"`);
    } else {
      descriptions.push(`Added ${addedNodes.length} nodes`);
    }
  }

  if (deletedNodes.length > 0) {
    if (deletedNodes.length === 1) {
      descriptions.push(`Deleted "${deletedNodes[0].name}"`);
    } else {
      descriptions.push(`Deleted ${deletedNodes.length} nodes`);
    }
  }

  // Check for modified nodes (same ID but different content)
  for (const currNode of current.nodes) {
    const prevNode = previous.nodes.find((n) => n.id === currNode.id);
    if (!prevNode) continue; // Skip added nodes (already handled)

    // Check position change
    if (JSON.stringify(prevNode.position) !== JSON.stringify(currNode.position)) {
      descriptions.push(`Moved "${currNode.name}"`);
      continue; // Don't check other changes for moved nodes
    }

    // Check name change
    if (prevNode.name !== currNode.name) {
      descriptions.push(`Renamed "${prevNode.name}" → "${currNode.name}"`);
      continue;
    }

    // Check parameter changes
    const prevParams = JSON.stringify(prevNode.parameters || {});
    const currParams = JSON.stringify(currNode.parameters || {});
    if (prevParams !== currParams) {
      // Try to detect specific parameter changes
      const prevP = prevNode.parameters || {};
      const currP = currNode.parameters || {};

      if (prevP.jsCode !== currP.jsCode) {
        descriptions.push(`Updated code in "${currNode.name}"`);
      } else if (prevP.content !== currP.content) {
        descriptions.push(`Updated content in "${currNode.name}"`);
      } else if (prevP.url !== currP.url) {
        descriptions.push(`Changed URL in "${currNode.name}"`);
      } else if (prevP.mode !== currP.mode) {
        descriptions.push(`Changed mode in "${currNode.name}"`);
      } else {
        descriptions.push(`Modified "${currNode.name}"`);
      }
    }
  }

  // Check for connection changes
  const prevConnStr = JSON.stringify(previous.connections || {});
  const currConnStr = JSON.stringify(current.connections || {});
  if (prevConnStr !== currConnStr && descriptions.length === 0) {
    // Only mention connections if no other changes
    descriptions.push('Updated connections');
  }

  // Check for other root-level changes (name, settings, etc.)
  if (previous.name !== current.name) {
    descriptions.push(`Renamed workflow to "${current.name}"`);
  }

  if (previous.active !== current.active) {
    descriptions.push(current.active ? 'Activated workflow' : 'Deactivated workflow');
  }

  if (descriptions.length === 0) {
    return 'Updated workflow';
  }

  // Return first description (most relevant)
  return descriptions[0];
}
