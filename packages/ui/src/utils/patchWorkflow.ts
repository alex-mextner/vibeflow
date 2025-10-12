import type { N8nWorkflow } from '@/api/config';
import type { LocalPatch } from '@/hooks/useLocalHistory';

/**
 * Применяет патч к workflow и возвращает новый workflow
 */
export function applyPatch(workflow: N8nWorkflow, patch: LocalPatch): N8nWorkflow {
  console.log('[applyPatch] Called with patch:', patch);
  const newWorkflow = JSON.parse(JSON.stringify(workflow)) as N8nWorkflow;

  if (patch.type === 'patchNode') {
    // Найти ноду по ID
    const nodeIndex = newWorkflow.nodes.findIndex((n) => n.id === patch.nodeId);
    console.log('[applyPatch] Found node at index:', nodeIndex, 'for nodeId:', patch.nodeId);

    if (nodeIndex === -1) {
      console.warn('[applyPatch] Node not found:', patch.nodeId);
      return workflow;
    }

    // Применить изменение к полю ноды
    const node = newWorkflow.nodes[nodeIndex];
    const keys = patch.field.split('.');
    console.log('[applyPatch] Field keys:', keys);

    // Навигация к нужному полю
    let current: any = node;
    for (let i = 0; i < keys.length - 1; i++) {
      if (!current[keys[i]]) {
        current[keys[i]] = {};
      }
      current = current[keys[i]];
    }

    // Установить новое значение
    const lastKey = keys[keys.length - 1];
    console.log('[applyPatch] Setting', lastKey, 'from', current[lastKey], 'to', patch.newValue);
    current[lastKey] = patch.newValue;
  } else if (patch.type === 'patchRoot') {
    // Изменение корневого поля workflow
    const keys = patch.field.split('.');
    console.log('[applyPatch] Root field keys:', keys);
    let current: any = newWorkflow;

    for (let i = 0; i < keys.length - 1; i++) {
      if (!current[keys[i]]) {
        current[keys[i]] = {};
      }
      current = current[keys[i]];
    }

    const lastKey = keys[keys.length - 1];
    console.log('[applyPatch] Setting root', lastKey, 'from', current[lastKey], 'to', patch.newValue);
    current[lastKey] = patch.newValue;
  } else if (patch.type === 'deleteNodes') {
    // Apply node deletion - remove nodes
    console.log('[applyPatch] Deleting', patch.nodes.length, 'nodes');
    const nodeIds = patch.nodes.map((n) => n.id);
    newWorkflow.nodes = newWorkflow.nodes.filter((n) => !nodeIds.includes(n.id));
    // Remove connections
    const nodeNames = patch.nodes.map((n) => n.name);
    for (const nodeName of nodeNames) {
      delete newWorkflow.connections[nodeName];
    }
  } else if (patch.type === 'createNodes') {
    // Apply node creation - this is no-op for redo (nodes already exist)
    console.log('[applyPatch] createNodes is a no-op (nodes already created)');
  } else if (patch.type === 'deleteConnections') {
    // Apply connection deletion - remove connections
    console.log('[applyPatch] Deleting', patch.connections.length, 'connections');
    for (const conn of patch.connections) {
      if (newWorkflow.connections[conn.sourceName]?.[conn.outputType]) {
        (newWorkflow.connections[conn.sourceName] as any)[conn.outputType] = (
          (newWorkflow.connections[conn.sourceName] as any)[conn.outputType] as any[]
        ).filter((connectionGroup: any[]) =>
          connectionGroup.some((c: any) => c.node !== conn.targetName)
        );
      }
    }
  } else if (patch.type === 'createConnections') {
    // Apply connection creation - add connections
    console.log('[applyPatch] Creating', patch.connections.length, 'connections');
    for (const conn of patch.connections) {
      if (!newWorkflow.connections[conn.sourceName]) {
        newWorkflow.connections[conn.sourceName] = {};
      }
      if (!(newWorkflow.connections[conn.sourceName] as any)[conn.outputType]) {
        (newWorkflow.connections[conn.sourceName] as any)[conn.outputType] = [];
      }
      (newWorkflow.connections[conn.sourceName] as any)[conn.outputType].push([conn.connectionData]);
    }
  }

  console.log('[applyPatch] Returning modified workflow');
  return newWorkflow;
}

/**
 * Отменяет патч (применяет oldValue вместо newValue)
 */
export function revertPatch(workflow: N8nWorkflow, patch: LocalPatch): N8nWorkflow {
  console.log('[revertPatch] Called with patch:', patch);
  const newWorkflow = JSON.parse(JSON.stringify(workflow)) as N8nWorkflow;

  if (patch.type === 'patchNode') {
    const nodeIndex = newWorkflow.nodes.findIndex((n) => n.id === patch.nodeId);
    console.log('[revertPatch] Found node at index:', nodeIndex, 'for nodeId:', patch.nodeId);

    if (nodeIndex === -1) {
      console.warn('[revertPatch] Node not found:', patch.nodeId);
      return workflow;
    }

    const node = newWorkflow.nodes[nodeIndex];
    const keys = patch.field.split('.');
    console.log('[revertPatch] Field keys:', keys);

    let current: any = node;
    for (let i = 0; i < keys.length - 1; i++) {
      if (!current[keys[i]]) {
        current[keys[i]] = {};
      }
      current = current[keys[i]];
    }

    // Установить старое значение
    const lastKey = keys[keys.length - 1];
    console.log('[revertPatch] Setting', lastKey, 'from', current[lastKey], 'to', patch.oldValue);
    current[lastKey] = patch.oldValue;
  } else if (patch.type === 'patchRoot') {
    const keys = patch.field.split('.');
    console.log('[revertPatch] Root field keys:', keys);
    let current: any = newWorkflow;

    for (let i = 0; i < keys.length - 1; i++) {
      if (!current[keys[i]]) {
        current[keys[i]] = {};
      }
      current = current[keys[i]];
    }

    const lastKey = keys[keys.length - 1];
    console.log('[revertPatch] Setting root', lastKey, 'from', current[lastKey], 'to', patch.oldValue);
    current[lastKey] = patch.oldValue;
  } else if (patch.type === 'deleteNodes') {
    // Revert node deletion - restore deleted nodes
    console.log('[revertPatch] Restoring', patch.nodes.length, 'deleted nodes');
    newWorkflow.nodes.push(...patch.nodes);
    // Restore connections
    if (patch.connections) {
      newWorkflow.connections = {
        ...newWorkflow.connections,
        ...patch.connections,
      };
    }
  } else if (patch.type === 'createNodes') {
    // Revert node creation - remove created nodes
    console.log('[revertPatch] Removing', patch.nodeIds.length, 'created nodes');
    newWorkflow.nodes = newWorkflow.nodes.filter((n) => !patch.nodeIds.includes(n.id));
    // Remove connections to/from deleted nodes
    for (const nodeName of patch.nodeNames) {
      delete newWorkflow.connections[nodeName];
    }
    // Remove connections from other nodes to deleted nodes
    for (const [sourceName, sourceConnections] of Object.entries(newWorkflow.connections)) {
      for (const [outputType, outputConnections] of Object.entries(sourceConnections)) {
        (newWorkflow.connections[sourceName] as any)[outputType] = (outputConnections as any[]).map((connectionGroup: any[]) =>
          connectionGroup.filter((conn: any) => !patch.nodeNames.includes(conn.node))
        ).filter((group: any[]) => group.length > 0);
      }
    }
  } else if (patch.type === 'deleteConnections') {
    // Revert connection deletion - restore connections
    console.log('[revertPatch] Restoring', patch.connections.length, 'deleted connections');
    for (const conn of patch.connections) {
      if (!newWorkflow.connections[conn.sourceName]) {
        newWorkflow.connections[conn.sourceName] = {};
      }
      if (!(newWorkflow.connections[conn.sourceName] as any)[conn.outputType]) {
        (newWorkflow.connections[conn.sourceName] as any)[conn.outputType] = [];
      }
      (newWorkflow.connections[conn.sourceName] as any)[conn.outputType].push([conn.connectionData]);
    }
  } else if (patch.type === 'createConnections') {
    // Revert connection creation - remove connections
    console.log('[revertPatch] Removing', patch.connections.length, 'created connections');
    for (const conn of patch.connections) {
      if (newWorkflow.connections[conn.sourceName]?.[conn.outputType]) {
        (newWorkflow.connections[conn.sourceName] as any)[conn.outputType] = (
          (newWorkflow.connections[conn.sourceName] as any)[conn.outputType] as any[]
        ).filter((connectionGroup: any[]) =>
          connectionGroup.some((c: any) => c.node !== conn.targetName)
        );
      }
    }
  }

  console.log('[revertPatch] Returning modified workflow');
  return newWorkflow;
}

/**
 * Создает патч для изменения ноды
 */
export function createNodePatch(
  nodeId: string,
  field: string,
  oldValue: any,
  newValue: any
): LocalPatch {
  return {
    type: 'patchNode',
    nodeId,
    field,
    oldValue,
    newValue,
  };
}

/**
 * Создает патч для изменения корневого поля workflow
 */
export function createRootPatch(
  field: string,
  oldValue: any,
  newValue: any
): LocalPatch {
  return {
    type: 'patchRoot',
    field,
    oldValue,
    newValue,
  };
}
