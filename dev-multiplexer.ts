#!/usr/bin/env bun

/**
 * Simple development server multiplexer
 * Runs all VibeFlow dev servers in parallel with colored output
 */

import { spawn } from "bun";
import path from "path";

interface DevServer {
  name: string;
  cwd: string;
  command: string[];
  color: string;
}

const COLORS = {
  reset: "\x1b[0m",
  bright: "\x1b[1m",
  dim: "\x1b[2m",
  // Foreground colors
  cyan: "\x1b[36m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  magenta: "\x1b[35m",
  blue: "\x1b[34m",
  red: "\x1b[31m",
};

const servers: DevServer[] = [
  {
    name: "UI",
    cwd: path.join(import.meta.dir, "packages/ui"),
    command: ["bun", "run", "dev"],
    color: COLORS.cyan,
  },
  {
    name: "Core",
    cwd: path.join(import.meta.dir, "packages/core"),
    command: ["bun", "run", "dev"],
    color: COLORS.green,
  },
  {
    name: "Config",
    cwd: path.join(import.meta.dir, "packages/config"),
    command: ["bun", "run", "dev"],
    color: COLORS.yellow,
  },
  {
    name: "MCP:Executor",
    cwd: path.join(import.meta.dir, "packages/mcp/executor"),
    command: ["bun", "run", "dev"],
    color: COLORS.magenta,
  },
  {
    name: "MCP:Flow",
    cwd: path.join(import.meta.dir, "packages/mcp/flow-editor"),
    command: ["bun", "run", "dev"],
    color: COLORS.blue,
  },
  {
    name: "MCP:Node",
    cwd: path.join(import.meta.dir, "packages/mcp/node-editor"),
    command: ["bun", "run", "dev"],
    color: COLORS.red,
  },
];

const processes: any[] = [];

function formatPrefix(name: string, color: string): string {
  const timestamp = new Date().toLocaleTimeString("en-US", { hour12: false });
  return `${COLORS.dim}[${timestamp}]${COLORS.reset} ${color}${COLORS.bright}[${name}]${COLORS.reset} `;
}

function cleanupAndExit(signal?: string) {
  console.log(`\n${COLORS.yellow}Shutting down all servers...${COLORS.reset}`);
  processes.forEach((proc) => {
    try {
      proc.kill();
    } catch (e) {
      // Ignore errors during cleanup
    }
  });
  process.exit(0);
}

// Handle shutdown signals
process.on("SIGINT", () => cleanupAndExit("SIGINT"));
process.on("SIGTERM", () => cleanupAndExit("SIGTERM"));

console.log(`${COLORS.bright}${COLORS.cyan}VibeFlow Development Server${COLORS.reset}`);
console.log(`${COLORS.dim}Starting ${servers.length} servers...${COLORS.reset}\n`);

// Start all servers
for (const server of servers) {
  const proc = spawn(server.command, {
    cwd: server.cwd,
    stdout: "pipe",
    stderr: "pipe",
    env: { ...process.env },
  });

  processes.push(proc);

  // Pipe stdout with colored prefix
  if (proc.stdout) {
    const reader = proc.stdout.getReader();
    (async () => {
      const decoder = new TextDecoder();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const text = decoder.decode(value);
        const lines = text.split("\n");
        for (const line of lines) {
          if (line.trim()) {
            console.log(`${formatPrefix(server.name, server.color)}${line}`);
          }
        }
      }
    })();
  }

  // Pipe stderr with colored prefix
  if (proc.stderr) {
    const reader = proc.stderr.getReader();
    (async () => {
      const decoder = new TextDecoder();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const text = decoder.decode(value);
        const lines = text.split("\n");
        for (const line of lines) {
          if (line.trim()) {
            console.error(`${formatPrefix(server.name, server.color)}${COLORS.red}${line}${COLORS.reset}`);
          }
        }
      }
    })();
  }

  // Handle process exit
  proc.exited.then((exitCode) => {
    if (exitCode !== 0) {
      console.error(`${formatPrefix(server.name, server.color)}${COLORS.red}Process exited with code ${exitCode}${COLORS.reset}`);
    }
  });
}

console.log(`${COLORS.green}All servers started!${COLORS.reset}`);
console.log(`${COLORS.dim}Press Ctrl+C to stop all servers${COLORS.reset}\n`);
