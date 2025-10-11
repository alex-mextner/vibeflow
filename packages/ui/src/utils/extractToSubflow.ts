import { configApi, type N8nWorkflow } from '@/api/config';

// Generate unique ID for nodes
const generateId = () => crypto.randomUUID();

export interface ExtractToSubflowOptions {
  workflowId: string;
  workflow: N8nWorkflow;
  selectedNodeIds: string[];
  subflowName: string;
}

export interface ExtractToSubflowResult {
  success: boolean;
  subflowId?: string;
  error?: string;
}

interface ValidationResult {
  valid: boolean;
  error?: string;
  entryNode?: any;
  exitNode?: any;
  externalInputs?: Array<{
    sourceNode: string;
    targetNode: string;
    outputIndex: number;
    inputIndex: number;
  }>;
  externalOutputs?: Array<{
    sourceNode: string;
    targetNode: string;
    outputIndex: number;
    inputIndex: number;
  }>;
}

/**
 * Validate that selected nodes can be extracted into a subflow
 * Requirements:
 * - At least 2 nodes
 * - Exactly one external input connection (from outside → selected nodes)
 * - Exactly one external output connection (from selected nodes → outside)
 */
export function validateSubflowExtraction(
  workflow: N8nWorkflow,
  selectedNodeIds: string[]
): ValidationResult {
  if (selectedNodeIds.length < 2) {
    return { valid: false, error: 'At least 2 nodes must be selected' };
  }

  const selectedSet = new Set(selectedNodeIds);
  const selectedNodes = workflow.nodes.filter(n => selectedSet.has(n.id));

  if (selectedNodes.length !== selectedNodeIds.length) {
    return { valid: false, error: 'Some selected nodes not found in workflow' };
  }

  // Find external input connections (from outside → selected)
  const externalInputs: ValidationResult['externalInputs'] = [];
  const internalInputs = new Map<string, number>(); // Track internal connections per node

  for (const [sourceNodeName, connections] of Object.entries(workflow.connections)) {
    const sourceNode = workflow.nodes.find(n => n.name === sourceNodeName);
    if (!sourceNode) continue;

    const isSourceSelected = selectedSet.has(sourceNode.id);

    // Check main connections
    if (connections.main) {
      for (let outputIndex = 0; outputIndex < connections.main.length; outputIndex++) {
        const outputConns = connections.main[outputIndex];
        if (!outputConns) continue;

        for (const conn of outputConns) {
          if (!conn) continue;
          const targetNode = workflow.nodes.find(n => n.name === conn.node);
          if (!targetNode) continue;

          const isTargetSelected = selectedSet.has(targetNode.id);

          if (!isSourceSelected && isTargetSelected) {
            // External input
            externalInputs.push({
              sourceNode: sourceNode.name,
              targetNode: targetNode.name,
              outputIndex,
              inputIndex: conn.index,
            });
          } else if (isSourceSelected && isTargetSelected) {
            // Internal connection
            internalInputs.set(targetNode.id, (internalInputs.get(targetNode.id) || 0) + 1);
          }
        }
      }
    }
  }

  // Find external output connections (from selected → outside)
  const externalOutputs: ValidationResult['externalOutputs'] = [];

  for (const [sourceNodeName, connections] of Object.entries(workflow.connections)) {
    const sourceNode = workflow.nodes.find(n => n.name === sourceNodeName);
    if (!sourceNode) continue;

    const isSourceSelected = selectedSet.has(sourceNode.id);

    if (connections.main) {
      for (let outputIndex = 0; outputIndex < connections.main.length; outputIndex++) {
        const outputConns = connections.main[outputIndex];
        if (!outputConns) continue;

        for (const conn of outputConns) {
          if (!conn) continue;
          const targetNode = workflow.nodes.find(n => n.name === conn.node);
          if (!targetNode) continue;

          const isTargetSelected = selectedSet.has(targetNode.id);

          if (isSourceSelected && !isTargetSelected) {
            // External output
            externalOutputs.push({
              sourceNode: sourceNode.name,
              targetNode: targetNode.name,
              outputIndex,
              inputIndex: conn.index,
            });
          }
        }
      }
    }
  }

  // Validation: exactly one external input and one external output
  if (externalInputs.length === 0) {
    return { valid: false, error: 'No external input connection found. Selected nodes must have exactly one input from outside.' };
  }

  if (externalInputs.length > 1) {
    return { valid: false, error: 'Multiple external input connections found. Only one input from outside is supported.' };
  }

  if (externalOutputs.length === 0) {
    return { valid: false, error: 'No external output connection found. Selected nodes must have exactly one output to outside.' };
  }

  if (externalOutputs.length > 1) {
    return { valid: false, error: 'Multiple external output connections found. Only one output to outside is supported.' };
  }

  // Find entry and exit nodes
  const entryNodeName = externalInputs[0]!.targetNode;
  const exitNodeName = externalOutputs[0]!.sourceNode;

  const entryNode = selectedNodes.find(n => n.name === entryNodeName);
  const exitNode = selectedNodes.find(n => n.name === exitNodeName);

  return {
    valid: true,
    entryNode,
    exitNode,
    externalInputs,
    externalOutputs,
  };
}

/**
 * Extract selected nodes into a new subflow
 * Steps:
 * 1. Validate selection
 * 2. Create new workflow with belongsTo = parent workflow ID
 * 3. Add ExecuteWorkflowTrigger at the beginning
 * 4. Copy selected nodes to new workflow
 * 5. Replace selected nodes in parent with ExecuteWorkflow node
 * 6. Update connections
 */
export async function extractToSubflow(
  options: ExtractToSubflowOptions
): Promise<ExtractToSubflowResult> {
  const { workflowId, workflow, selectedNodeIds, subflowName } = options;

  // Validate
  const validation = validateSubflowExtraction(workflow, selectedNodeIds);
  if (!validation.valid) {
    return { success: false, error: validation.error };
  }

  const { entryNode, exitNode, externalInputs, externalOutputs } = validation;

  try {
    // Step 1: Create new subflow
    const { id: subflowId } = await configApi.createWorkflow(subflowName);

    // Step 2: Load the newly created workflow
    const subflowWorkflow = await configApi.getWorkflow(subflowId);

    // Step 3: Set belongsTo field
    subflowWorkflow.belongsTo = workflowId;

    // Step 4: Add ExecuteWorkflowTrigger node at the beginning
    const triggerId = generateId();
    const triggerNode = {
      id: triggerId,
      name: 'When Called by Another Workflow',
      type: 'n8n-nodes-base.executeWorkflowTrigger',
      typeVersion: 1,
      position: [entryNode!.position[0] - 200, entryNode!.position[1]] as [number, number],
      parameters: {
        mode: 'acceptAll',
      },
    };

    // Step 5: Copy selected nodes to subflow
    const selectedSet = new Set(selectedNodeIds);
    const selectedNodes = workflow.nodes.filter(n => selectedSet.has(n.id));

    subflowWorkflow.nodes = [triggerNode, ...selectedNodes];

    // Step 6: Copy internal connections and connect trigger to entry node
    subflowWorkflow.connections = {
      [triggerNode.name]: {
        main: [[{ node: entryNode!.name, type: 'main', index: 0 }]],
      },
    };

    // Copy internal connections between selected nodes
    for (const [sourceNodeName, connections] of Object.entries(workflow.connections)) {
      const sourceNode = workflow.nodes.find(n => n.name === sourceNodeName);
      if (!sourceNode || !selectedSet.has(sourceNode.id)) continue;

      const filteredConnections: any = {};

      if (connections.main) {
        filteredConnections.main = connections.main.map((outputConns: any[]) => {
          if (!outputConns) return [];
          return outputConns.filter(conn => {
            if (!conn) return false;
            const targetNode = workflow.nodes.find(n => n.name === conn.node);
            return targetNode && selectedSet.has(targetNode.id);
          });
        });
      }

      if (Object.keys(filteredConnections).length > 0) {
        subflowWorkflow.connections[sourceNodeName] = filteredConnections;
      }
    }

    // Step 7: Save subflow
    await configApi.updateWorkflow(subflowId, subflowWorkflow);

    // Step 8: Replace selected nodes in parent with ExecuteWorkflow node
    const executeWorkflowId = generateId();
    const executeWorkflowNode = {
      id: executeWorkflowId,
      name: subflowName,
      type: 'n8n-nodes-base.executeWorkflow',
      typeVersion: 1,
      position: entryNode!.position,
      parameters: {
        source: 'database',
        workflowId: subflowId,
        mode: 'once',
        options: {
          waitForSubWorkflow: true,
        },
      },
    };

    // Step 9: Remove selected nodes from parent
    const updatedWorkflow = { ...workflow };
    updatedWorkflow.nodes = workflow.nodes.filter(n => !selectedSet.has(n.id));
    updatedWorkflow.nodes.push(executeWorkflowNode);

    // Step 10: Update connections in parent
    // Remove connections from/to selected nodes, add connections for ExecuteWorkflow node
    const updatedConnections: any = {};

    for (const [sourceNodeName, connections] of Object.entries(workflow.connections)) {
      const sourceNode = workflow.nodes.find(n => n.name === sourceNodeName);
      if (!sourceNode) continue;

      if (selectedSet.has(sourceNode.id)) {
        // Skip connections from selected nodes (except if it's the exit node)
        if (sourceNode.id === exitNode!.id) {
          // Exit node connections go to ExecuteWorkflow node
          updatedConnections[executeWorkflowNode.name] = {
            main: connections.main?.map((outputConns: any[]) => {
              if (!outputConns) return [];
              return outputConns.filter(conn => {
                if (!conn) return false;
                const targetNode = workflow.nodes.find(n => n.name === conn.node);
                return targetNode && !selectedSet.has(targetNode.id);
              });
            }) || [],
          };
        }
        continue;
      }

      // For non-selected nodes, filter out connections to selected nodes
      const filteredConnections: any = {};

      if (connections.main) {
        filteredConnections.main = connections.main.map((outputConns: any[]) => {
          if (!outputConns) return [];
          return outputConns.map(conn => {
            if (!conn) return null;
            const targetNode = workflow.nodes.find(n => n.name === conn.node);
            if (!targetNode) return null;

            if (selectedSet.has(targetNode.id)) {
              // Redirect to ExecuteWorkflow node if this was connected to entry node
              if (targetNode.id === entryNode!.id) {
                return { node: executeWorkflowNode.name, type: 'main', index: 0 };
              }
              return null;
            }

            return conn;
          }).filter(Boolean);
        });
      }

      if (Object.keys(filteredConnections).length > 0) {
        updatedConnections[sourceNodeName] = filteredConnections;
      }
    }

    updatedWorkflow.connections = updatedConnections;

    // Step 11: Save parent workflow
    await configApi.updateWorkflow(workflowId, updatedWorkflow);

    return { success: true, subflowId };
  } catch (error) {
    console.error('Failed to extract to subflow:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Unknown error',
    };
  }
}
