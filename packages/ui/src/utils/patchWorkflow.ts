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
