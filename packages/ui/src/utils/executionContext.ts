/**
 * Helpers for building execution context for expression evaluation
 */

export interface Node {
  id: string;
  name: string;
  type: string;
  parameters?: Record<string, any>;
  output?: any;
}

export interface Workflow {
  nodes: Node[];
  connections: Record<string, any>;
  pinData?: Record<string, any>;
}

/**
 * Get list of nodes that are executed before the current node
 * Based on workflow graph topology
 */
export function getExecutedNodes(currentNode: Node, workflow: Workflow): string[] {
  if (!workflow?.connections) return [];

  const executedNodes: string[] = [];
  const visited = new Set<string>();

  // BFS to find all upstream nodes
  const queue: string[] = [];

  // Find nodes that connect TO current node
  Object.entries(workflow.connections).forEach(([sourceName, connections]) => {
    const mainConnections = connections.main || [];
    mainConnections.forEach((outputs: any[]) => {
      if (outputs) {
        outputs.forEach((conn: any) => {
          if (conn && conn.node === currentNode.name) {
            queue.push(sourceName);
          }
        });
      }
    });
  });

  // Traverse upstream
  while (queue.length > 0) {
    const nodeName = queue.shift()!;
    if (visited.has(nodeName)) continue;

    visited.add(nodeName);
    executedNodes.push(nodeName);

    // Find nodes that connect to this node
    Object.entries(workflow.connections).forEach(([sourceName, connections]) => {
      const mainConnections = connections.main || [];
      mainConnections.forEach((outputs: any[]) => {
        if (outputs) {
          outputs.forEach((conn: any) => {
            if (conn && conn.node === nodeName && !visited.has(sourceName)) {
              queue.push(sourceName);
            }
          });
        }
      });
    });
  }

  return executedNodes;
}

/**
 * Get output data from the previous node (first upstream node)
 */
export function getPrevNodeOutput(
  currentNode: Node,
  workflow: Workflow,
  executionData?: any
): Record<string, any> | undefined {
  console.log('[getPrevNodeOutput] Called for node:', currentNode.name);

  if (!workflow?.connections) {
    console.log('[getPrevNodeOutput] No workflow connections');
    return undefined;
  }

  // Find first node that connects to current node
  let prevNodeName: string | undefined;

  Object.entries(workflow.connections).forEach(([sourceName, connections]) => {
    if (prevNodeName) return; // Already found

    const mainConnections = connections.main || [];
    mainConnections.forEach((outputs: any[]) => {
      if (outputs) {
        outputs.forEach((conn: any) => {
          if (conn && conn.node === currentNode.name) {
            prevNodeName = sourceName;
          }
        });
      }
    });
  });

  if (!prevNodeName) {
    console.log('[getPrevNodeOutput] No previous node found for:', currentNode.name);
    return undefined;
  }

  console.log('[getPrevNodeOutput] Previous node:', prevNodeName);

  // Try to get from pinData first
  if (workflow.pinData?.[prevNodeName]) {
    const pinData = workflow.pinData[prevNodeName];
    console.log('[getPrevNodeOutput] Found pinData for', prevNodeName, ':', pinData);
    if (Array.isArray(pinData) && pinData.length > 0) {
      const result = pinData[0]?.json;
      console.log('[getPrevNodeOutput] Returning from pinData:', result);
      return result;
    }
  }

  // Try to get from execution data
  if (executionData?.nodeStates) {
    const nodeState = executionData.nodeStates.find(
      (state: any) => state.node_name === prevNodeName
    );
    if (nodeState?.output_data) {
      try {
        const output = JSON.parse(nodeState.output_data);
        if (Array.isArray(output) && output.length > 0) {
          if (Array.isArray(output[0]) && output[0].length > 0) {
            const result = output[0][0]?.json;
            console.log('[getPrevNodeOutput] Returning from executionData:', result);
            return result;
          }
        }
      } catch (err) {
        console.error('[getPrevNodeOutput] Failed to parse execution output:', err);
      }
    }
  }

  // Try to get from node.output (real-time)
  const prevNode = workflow.nodes.find(n => n.name === prevNodeName);
  if (prevNode?.output) {
    console.log('[getPrevNodeOutput] Found node.output for', prevNodeName, ':', prevNode.output);
    if (Array.isArray(prevNode.output) && prevNode.output.length > 0) {
      if (Array.isArray(prevNode.output[0]) && prevNode.output[0].length > 0) {
        const result = prevNode.output[0][0]?.json;
        console.log('[getPrevNodeOutput] Returning from node.output:', result);
        return result;
      }
    }
  }

  console.log('[getPrevNodeOutput] No output found, returning undefined');
  return undefined;
}

/**
 * Get all node outputs (for $node['name'] access)
 */
export function getAllNodeOutputs(
  workflow: Workflow,
  executionData?: any
): Record<string, any> {
  const outputs: Record<string, any> = {};

  console.log('[getAllNodeOutputs] executionData:', executionData);
  console.log('[getAllNodeOutputs] workflow.nodes count:', workflow?.nodes?.length);

  if (!workflow?.nodes) return outputs;

  workflow.nodes.forEach((node) => {
    console.log(`[getAllNodeOutputs] Processing node: ${node.name}`);

    // Try pinData first
    if (workflow.pinData?.[node.name]) {
      const pinData = workflow.pinData[node.name];
      console.log(`[getAllNodeOutputs] ${node.name} has pinData:`, pinData);
      if (Array.isArray(pinData) && pinData.length > 0) {
        outputs[node.name] = pinData[0];
        console.log(`[getAllNodeOutputs] ${node.name} set from pinData`);
      }
    }

    // Try execution data
    if (executionData?.nodeStates) {
      const nodeState = executionData.nodeStates.find(
        (state: any) => state.node_name === node.name
      );
      console.log(`[getAllNodeOutputs] ${node.name} nodeState:`, nodeState ? 'found' : 'not found');
      if (nodeState?.output_data) {
        try {
          const output = JSON.parse(nodeState.output_data);
          console.log(`[getAllNodeOutputs] ${node.name} parsed output:`, output);
          if (Array.isArray(output) && output.length > 0) {
            if (Array.isArray(output[0]) && output[0].length > 0) {
              outputs[node.name] = output[0][0];
              console.log(`[getAllNodeOutputs] ${node.name} set from executionData`);
            }
          }
        } catch (err) {
          console.error('Failed to parse execution output:', err);
        }
      }
    }

    // Try real-time output
    console.log(`[getAllNodeOutputs] ${node.name} node.output:`, node.output);
    if (node.output && !outputs[node.name]) {
      if (Array.isArray(node.output) && node.output.length > 0) {
        if (Array.isArray(node.output[0]) && node.output[0].length > 0) {
          outputs[node.name] = node.output[0][0];
          console.log(`[getAllNodeOutputs] ${node.name} set from node.output`);
        }
      }
    }
  });

  return outputs;
}
