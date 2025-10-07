/**
 * Node Loader - discovers and loads n8n nodes from packages
 */

import { readdir, stat } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import type { NodeRegistry } from './workflow-executor.ts';
import type { Node } from '../../contrib/nodes/base/index.ts';

interface PackageJson {
  name: string;
  version?: string;
  n8n?: {
    nodes?: string[];
    credentials?: string[];
  };
}

export interface NodeLoadResult {
  registry: NodeRegistry;
  loaded: string[];
  failed: Array<{ package: string; error: string }>;
}

export class NodeLoader {
  private projectRoot: string;

  constructor(projectRoot?: string) {
    // Find project root by looking for package.json
    this.projectRoot = projectRoot || this.findProjectRoot();
  }

  /**
   * Load all n8n nodes from node_modules
   */
  async loadExternalNodes(builtinRegistry: NodeRegistry = {}): Promise<NodeLoadResult> {
    const registry: NodeRegistry = { ...builtinRegistry };
    const loaded: string[] = [];
    const failed: Array<{ package: string; error: string }> = [];

    try {
      const nodeModulesPath = join(this.projectRoot, 'node_modules');
      const packages = await this.findN8nPackages(nodeModulesPath);

      for (const pkg of packages) {
        try {
          const nodes = await this.loadPackageNodes(pkg);
          Object.assign(registry, nodes);
          loaded.push(pkg.name);
        } catch (error) {
          failed.push({
            package: pkg.name,
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }
    } catch (error) {
      console.warn('Failed to scan node_modules:', error);
    }

    return { registry, loaded, failed };
  }

  /**
   * Find all packages with n8n nodes
   */
  private async findN8nPackages(nodeModulesPath: string): Promise<PackageJson[]> {
    const packages: PackageJson[] = [];

    try {
      const entries = await readdir(nodeModulesPath, { withFileTypes: true });

      for (const entry of entries) {
        if (entry.isDirectory()) {
          // Handle scoped packages (@scope/package)
          if (entry.name.startsWith('@')) {
            const scopePath = join(nodeModulesPath, entry.name);
            const scopedEntries = await readdir(scopePath, { withFileTypes: true });

            for (const scopedEntry of scopedEntries) {
              if (scopedEntry.isDirectory()) {
                const pkg = await this.readPackageJson(join(scopePath, scopedEntry.name));
                if (pkg?.n8n?.nodes && pkg.n8n.nodes.length > 0) {
                  packages.push(pkg);
                }
              }
            }
          } else {
            // Regular packages
            const pkg = await this.readPackageJson(join(nodeModulesPath, entry.name));
            if (pkg?.n8n?.nodes && pkg.n8n.nodes.length > 0) {
              packages.push(pkg);
            }
          }
        }
      }
    } catch (error) {
      // node_modules might not exist
      return [];
    }

    return packages;
  }

  /**
   * Read and parse package.json
   */
  private async readPackageJson(packagePath: string): Promise<PackageJson | null> {
    try {
      const packageJsonPath = join(packagePath, 'package.json');
      const file = Bun.file(packageJsonPath);
      const text = await file.text();
      return JSON.parse(text) as PackageJson;
    } catch {
      return null;
    }
  }

  /**
   * Load nodes from a package
   */
  private async loadPackageNodes(pkg: PackageJson): Promise<NodeRegistry> {
    const registry: NodeRegistry = {};

    if (!pkg.n8n?.nodes) {
      return registry;
    }

    const packagePath = join(this.projectRoot, 'node_modules', pkg.name);

    for (const nodePath of pkg.n8n.nodes) {
      try {
        // Resolve the full path to the node file
        const fullPath = join(packagePath, nodePath);

        // Import the module
        const module = await import(fullPath);

        // Find exported node classes
        // n8n nodes typically export the node class directly or as a property
        const nodeClasses = this.extractNodeClasses(module, pkg.name);

        for (const [nodeType, NodeClass] of Object.entries(nodeClasses)) {
          registry[nodeType] = NodeClass;
        }
      } catch (error) {
        console.warn(`Failed to load node from ${pkg.name}:${nodePath}:`, error);
        throw error;
      }
    }

    return registry;
  }

  /**
   * Extract node classes from imported module
   */
  private extractNodeClasses(module: any, packageName?: string): Record<string, new () => Node> {
    const classes: Record<string, new () => Node> = {};

    // Handle CommonJS modules (exports are in module.default for Bun)
    const exports = module.default || module;

    // Check all exports
    for (const [key, value] of Object.entries(exports)) {
      if (this.isNodeClass(value)) {
        try {
          // Create instance to get description
          const instance = new (value as any)();
          if (instance.description?.name) {
            const NodeClass = value as new () => Node;
            const shortName = instance.description.name;

            // Register by short name (e.g., "braveSearch")
            classes[shortName] = NodeClass;

            // For external nodes, also register by package-based names
            if (packageName) {
              // Register by package name (e.g., "@brave/n8n-nodes-brave-search")
              classes[packageName] = NodeClass;

              // Register by package.nodeName (e.g., "@brave/n8n-nodes-brave-search.braveSearch")
              classes[`${packageName}.${shortName}`] = NodeClass;

              // If usableAsTool, register with Tool suffix
              // (e.g., "@brave/n8n-nodes-brave-search.braveSearchTool")
              if (instance.description?.usableAsTool) {
                classes[`${packageName}.${shortName}Tool`] = NodeClass;
                console.log(`✓ Registered tool node: ${packageName}.${shortName}Tool`);
              }
            }
          }
        } catch (error) {
          console.warn(`Failed to instantiate node class ${key}:`, error);
        }
      }
    }

    return classes;
  }

  /**
   * Check if value is a node class
   */
  private isNodeClass(value: any): boolean {
    return (
      typeof value === 'function' &&
      value.prototype &&
      (value.prototype.execute || value.prototype.webhook || value.prototype.description)
    );
  }

  /**
   * Find project root by looking for package.json
   */
  private findProjectRoot(): string {
    let current = process.cwd();
    const root = '/';

    while (current !== root) {
      try {
        const packageJsonPath = join(current, 'package.json');
        const file = Bun.file(packageJsonPath);
        if (file.size > 0) {
          return current;
        }
      } catch {
        // Continue searching
      }

      const parent = dirname(current);
      if (parent === current) break;
      current = parent;
    }

    return process.cwd();
  }

  /**
   * Load nodes from a specific package name
   */
  async loadPackage(packageName: string, builtinRegistry: NodeRegistry = {}): Promise<NodeRegistry> {
    const registry: NodeRegistry = { ...builtinRegistry };

    try {
      const packagePath = join(this.projectRoot, 'node_modules', packageName);
      const pkg = await this.readPackageJson(packagePath);

      if (!pkg) {
        throw new Error(`Package ${packageName} not found or has no package.json`);
      }

      if (!pkg.n8n?.nodes) {
        throw new Error(`Package ${packageName} does not contain n8n nodes`);
      }

      const nodes = await this.loadPackageNodes(pkg);
      Object.assign(registry, nodes);
    } catch (error) {
      throw new Error(
        `Failed to load package ${packageName}: ${error instanceof Error ? error.message : String(error)}`
      );
    }

    return registry;
  }
}
