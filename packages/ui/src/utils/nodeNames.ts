/**
 * Pure utility functions for generating unique node names
 */

/**
 * Parse node type to base name with Title Case
 * @private
 */
function parseNodeTypeToBaseName(nodeType: string): string {
  const parts = nodeType.split(".");
  const baseName = parts[parts.length - 1];

  // Convert to Title Case
  return baseName
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (str) => str.toUpperCase())
    .trim();
}

/**
 * Parse node name to extract base name, counter, and format info
 * @private
 */
function parseNodeName(name: string): {
  baseName: string;
  counter: number;
  hasZeroPadding: boolean;
  padLength: number;
} {
  const match = name.match(/^(.+?)(?:\s+(\d+))?$/);
  if (!match) {
    return { baseName: name, counter: 0, hasZeroPadding: false, padLength: 0 };
  }

  const baseName = match[1].trim();
  const counterStr = match[2];
  const counter = counterStr ? parseInt(counterStr, 10) : 0;
  const hasZeroPadding = counterStr?.startsWith('0') && counterStr.length > 1;
  const padLength = hasZeroPadding ? counterStr.length : 0;

  return { baseName, counter, hasZeroPadding, padLength };
}

/**
 * Find next available name from candidate names
 * @private
 */
function findNextAvailableName(
  baseName: string,
  startCounter: number,
  existingNames: Set<string>,
  formatCounter: (counter: number) => string
): string {
  let counter = startCounter;

  while (true) {
    const formattedCounter = formatCounter(counter);
    const candidateName = `${baseName} ${formattedCounter}`;

    if (!existingNames.has(candidateName)) {
      return candidateName;
    }

    counter++;
  }
}

/**
 * Generate unique node name from node type (for new nodes)
 * @param nodeType - Node type string (e.g., "n8n-nodes-base.code")
 * @param existingNodes - Array of existing nodes with name property
 * @returns Unique node name
 *
 * @example
 * generateUniqueNodeName("n8n-nodes-base.code", []) // "Code"
 * generateUniqueNodeName("n8n-nodes-base.code", [{name: "Code"}]) // "Code 1"
 * generateUniqueNodeName("n8n-nodes-base.code", [{name: "Code"}, {name: "Code 1"}]) // "Code 2"
 */
export function generateUniqueNodeName(nodeType: string, existingNodes: Array<{ name: string }>): string {
  const baseName = parseNodeTypeToBaseName(nodeType);
  const existingNames = new Set(existingNodes.map((n) => n.name));

  // Check if base name is unique
  if (!existingNames.has(baseName)) {
    return baseName;
  }

  // Find next available with plain number format
  return findNextAvailableName(baseName, 1, existingNames, (n) => n.toString());
}

/**
 * Generate unique node name from existing node name (for copy-paste)
 * Preserves numbering format (zero-padded or plain)
 *
 * @param originalName - Original node name
 * @param existingNodes - Array of existing nodes with name property
 * @returns Unique node name with incremented counter
 *
 * @example
 * generateUniqueNodeNameFromExisting("Status", []) // "Status"
 * generateUniqueNodeNameFromExisting("Status 01", [{name: "Status 01"}]) // "Status 02"
 * generateUniqueNodeNameFromExisting("Status 09", [{name: "Status 09"}]) // "Status 10"
 * generateUniqueNodeNameFromExisting("Status 1", [{name: "Status 1"}]) // "Status 2"
 */
export function generateUniqueNodeNameFromExisting(
  originalName: string,
  existingNodes: Array<{ name: string }>
): string {
  const existingNames = new Set(existingNodes.map((n) => n.name));

  // If original name is free, return it
  if (!existingNames.has(originalName)) {
    return originalName;
  }

  // Parse existing name to extract base and counter
  const { baseName, counter, hasZeroPadding, padLength } = parseNodeName(originalName);

  // Find next available with preserved format
  return findNextAvailableName(
    baseName,
    counter + 1,
    existingNames,
    (n) => (hasZeroPadding ? n.toString().padStart(padLength, '0') : n.toString())
  );
}
