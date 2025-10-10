/**
 * Pure utility functions for generating unique node names
 */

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
  // Extract base name from node type
  const parts = nodeType.split(".");
  let baseName = parts[parts.length - 1];

  // Convert to Title Case
  baseName = baseName
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (str) => str.toUpperCase())
    .trim();

  // Check if name is unique
  const existingNames = new Set(existingNodes.map((n) => n.name));
  if (!existingNames.has(baseName)) {
    return baseName;
  }

  // Find next available number
  let counter = 1;
  while (existingNames.has(`${baseName} ${counter}`)) {
    counter++;
  }

  return `${baseName} ${counter}`;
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

  // Parse existing name to extract base and counter
  // Support formats: "Name", "Name 1", "Name 01", "Name 123"
  const match = originalName.match(/^(.+?)(?:\s+(\d+))?$/);
  if (!match) {
    // Fallback to original name with " 1"
    return existingNames.has(originalName) ? `${originalName} 1` : originalName;
  }

  const baseName = match[1].trim();
  const existingCounter = match[2] ? parseInt(match[2], 10) : 0;

  // If original name is free, return it
  if (!existingNames.has(originalName)) {
    return originalName;
  }

  // Find next available number starting from existingCounter + 1
  let counter = existingCounter + 1;

  // Use zero-padded format if original had it (01, 02, etc.), otherwise plain number
  const hasZeroPadding = match[2]?.startsWith('0') && match[2].length > 1;
  const padLength = hasZeroPadding ? match[2].length : 0;

  while (true) {
    const formattedCounter = hasZeroPadding ? counter.toString().padStart(padLength, '0') : counter.toString();
    const candidateName = `${baseName} ${formattedCounter}`;

    if (!existingNames.has(candidateName)) {
      return candidateName;
    }

    counter++;
  }
}
