import type { LocalPatch } from '@/hooks/useLocalHistory';
import type { N8nWorkflow } from '@/api/config';

/**
 * Generate human-readable description for a patch
 */
export function getPatchDescription(patch: LocalPatch, workflow?: N8nWorkflow | null): string {
  if (patch.type === 'patchNode') {
    // Find node name
    const node = workflow?.nodes.find((n) => n.id === patch.nodeId);
    const nodeName = node?.name || patch.nodeId;

    if (patch.field === 'position') {
      return `Moved "${nodeName}"`;
    }

    if (patch.field === 'name') {
      return `Renamed "${patch.oldValue}" → "${patch.newValue}"`;
    }

    if (patch.field.startsWith('parameters.')) {
      const paramPath = patch.field.replace('parameters.', '');

      // Special cases for common parameters
      if (paramPath === 'jsCode') {
        return `Updated code in "${nodeName}"`;
      }

      if (paramPath === 'content') {
        return `Updated content in "${nodeName}"`;
      }

      if (paramPath === 'mode') {
        return `Changed mode in "${nodeName}"`;
      }

      if (paramPath === 'language') {
        return `Changed language in "${nodeName}"`;
      }

      if (paramPath === 'url') {
        return `Changed URL in "${nodeName}"`;
      }

      if (paramPath === 'method') {
        return `Changed HTTP method in "${nodeName}"`;
      }

      if (paramPath === 'authentication') {
        return `Changed authentication in "${nodeName}"`;
      }

      // For nested parameters, show the last part
      const parts = paramPath.split('.');
      const lastPart = parts[parts.length - 1];

      return `Changed "${lastPart}" in "${nodeName}"`;
    }

    return `Modified "${nodeName}" ${patch.field}`;
  }

  if (patch.type === 'patchRoot') {
    return `Changed workflow ${patch.field}`;
  }

  if (patch.type === 'deleteNodes') {
    const count = patch.nodes.length;
    if (count === 1) {
      return `Deleted node "${patch.nodes[0].name}"`;
    }
    return `Deleted ${count} nodes`;
  }

  if (patch.type === 'createNodes') {
    const count = patch.nodeNames.length;
    if (count === 1) {
      return `Created node "${patch.nodeNames[0]}"`;
    }
    return `Created ${count} nodes`;
  }

  if (patch.type === 'deleteConnections') {
    const count = patch.connections.length;
    if (count === 1) {
      const conn = patch.connections[0];
      return `Deleted connection ${conn.sourceName} → ${conn.targetName}`;
    }
    return `Deleted ${count} connections`;
  }

  if (patch.type === 'createConnections') {
    const count = patch.connections.length;
    if (count === 1) {
      const conn = patch.connections[0];
      return `Created connection ${conn.sourceName} → ${conn.targetName}`;
    }
    return `Created ${count} connections`;
  }

  return 'Unknown change';
}

/**
 * Get icon/emoji for patch type
 */
export function getPatchIcon(patch: LocalPatch): string {
  if (patch.type === 'patchNode') {
    if (patch.field === 'position') return '􀅺'; // move icon
    if (patch.field === 'name') return '􀅴'; // rename icon
    if (patch.field.startsWith('parameters.')) return '􀍟'; // settings icon
    return '􀅴'; // edit icon
  }

  if (patch.type === 'patchRoot') {
    return '􀍟'; // settings icon
  }

  if (patch.type === 'deleteNodes') {
    return '􀈑'; // trash icon
  }

  if (patch.type === 'createNodes') {
    return '􀅼'; // plus icon
  }

  if (patch.type === 'deleteConnections') {
    return '􀄪'; // disconnect icon
  }

  if (patch.type === 'createConnections') {
    return '􀆅'; // connect icon
  }

  return '􀅴'; // default edit icon
}
