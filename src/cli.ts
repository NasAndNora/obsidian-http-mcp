#!/usr/bin/env node

import { VERSION } from './utils/version.js';
import { createInterface } from 'readline';
import { mkdirSync, writeFileSync, existsSync, chmodSync, readFileSync } from 'fs';
import { CONFIG_DIR, CONFIG_FILE } from './utils/config.js';

interface CliArgs {
  apiKey?: string;
  baseUrl?: string;
  port?: number;
  mcpKey?: string;
  setup?: boolean;
  help?: boolean;
  version?: boolean;
}

export function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = {};

  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];

    if (arg === '--help' || arg === '-h') {
      args.help = true;
    } else if (arg === '--version' || arg === '-v') {
      args.version = true;
    } else if (arg === '--setup') {
      args.setup = true;
    } else if (arg === '--api-key' && i + 1 < argv.length) {
      args.apiKey = argv[++i];
    } else if (arg === '--base-url' && i + 1 < argv.length) {
      args.baseUrl = argv[++i];
    } else if (arg === '--port' && i + 1 < argv.length) {
      args.port = parseInt(argv[++i], 10);
    } else if (arg === '--mcp-key' && i + 1 < argv.length) {
      args.mcpKey = argv[++i];
    }
  }

  return args;
}

export function showHelp(): void {
  console.log(`
Obsidian HTTP MCP Server

USAGE:
  obsidian-http-mcp [OPTIONS]

OPTIONS:
  --setup              Interactive setup (saves config to ~/.obsidian-mcp/config.json)
  --api-key <key>      Obsidian REST API key (optional; if not set, bearer tokens from HTTP requests will be used; used when calling Obsidian APIs)
  --base-url <url>     Obsidian REST API URL (default: http://127.0.0.1:27123)
  --port <number>      Server port (default: 3000)
  --mcp-key <key>      MCP server API key (optional; protects inbound /mcp requests, including list-tools and call-tool)
  --help, -h           Show this help message
  --version, -v        Show version

CONFIG PRIORITY:
  1. CLI arguments (--api-key, --base-url, --port, --mcp-key)
  2. Environment variables (OBSIDIAN_API_KEY, OBSIDIAN_BASE_URL, PORT, MCP_API_KEY)
  3. Config file (~/.obsidian-mcp/config.json)
  4. .env file in current directory

EXAMPLES:
  obsidian-http-mcp --setup
  obsidian-http-mcp
  obsidian-http-mcp --api-key YOUR_API_KEY --port 3000
  OBSIDIAN_API_KEY=xxx obsidian-http-mcp

For more info: https://github.com/yourusername/obsidian-http-mcp
  `);
}

export function showVersion(): void {
  console.log(`obsidian-http-mcp v${VERSION}`);
}

/**
 * Prompt user for input (async)
 */
function prompt(question: string, defaultValue?: string): Promise<string> {
  const rl = createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) => {
    const displayQuestion = defaultValue
      ? `${question} (default: ${defaultValue}): `
      : `${question}: `;

    rl.question(displayQuestion, (answer) => {
      rl.close();
      resolve(answer.trim() || defaultValue || '');
    });
  });
}

/**
 * Interactive setup wizard
 */
export async function runSetup(): Promise<void> {
  console.log('\n=== Obsidian HTTP MCP Setup ===\n');

  // Check if config already exists
  let existingConfig: any = {};
  if (existsSync(CONFIG_FILE)) {
    try {
      const content = readFileSync(CONFIG_FILE, 'utf-8');
      existingConfig = JSON.parse(content);

      // Show current config (mask API keys)
      console.log('Current configuration found:');
      if (existingConfig.apiKey) {
        const masked = existingConfig.apiKey.substring(0, 3) + '***' + existingConfig.apiKey.slice(-3);
        console.log(`  API Key: ${masked}`);
      } else {
        console.log(`  API Key: (none - using bearer tokens from requests)`);
      }
      if (existingConfig.baseUrl) {
        console.log(`  Base URL: ${existingConfig.baseUrl}`);
      }
      if (existingConfig.port) {
        console.log(`  Port: ${existingConfig.port}`);
      }
      if (existingConfig.mcpKey) {
        const masked = existingConfig.mcpKey.substring(0, 3) + '***' + existingConfig.mcpKey.slice(-3);
        console.log(`  MCP Key: ${masked}`);
      }
      console.log('');

      // Ask for confirmation
      const confirm = await prompt('Update configuration? (y/n)', 'n');
      if (confirm.toLowerCase() !== 'y') {
        console.log('Setup cancelled.');
        process.exit(0);
      }
      console.log('');
    } catch (error) {
      // Invalid config file, proceed with fresh setup
      console.log('Warning: Could not read existing config. Creating new configuration.\n');
    }
  }

  // Prompt for API key (optional - can forward from HTTP requests instead)
  const defaultApiKey = existingConfig.apiKey || '';
  const apiKeyPrompt = existingConfig.apiKey
    ? 'Enter your Obsidian REST API key (press Enter to keep current, or leave blank to use bearer tokens from requests)'
    : 'Enter your Obsidian REST API key (optional - leave blank to use bearer tokens from HTTP requests)';
  const apiKey = await prompt(apiKeyPrompt, defaultApiKey);

  if (!apiKey) {
    console.log('Note: No static API key configured. Bearer tokens will be forwarded from HTTP requests.');
  }

  // Prompt for base URL (use existing as default if available)
  const defaultBaseUrl = existingConfig.baseUrl || 'http://127.0.0.1:27123';
  const baseUrl = await prompt(
    'Enter Obsidian REST API URL',
    defaultBaseUrl
  );

  // Prompt for port (use existing as default if available)
  const defaultPort = existingConfig.port ? String(existingConfig.port) : '3000';
  const portStr = await prompt(
    'Enter server port',
    defaultPort
  );

  const port = parseInt(portStr, 10);
  if (isNaN(port) || port < 1 || port > 65535) {
    console.error(`Error: Invalid port "${portStr}". Must be a number between 1 and 65535.`);
    process.exit(1);
  }

  // Prompt for MCP key (optional)
  const defaultMcpKey = existingConfig.mcpKey || '';
  const mcpKey = await prompt(
    'Enter MCP server API key (optional - leave blank for no auth)',
    defaultMcpKey
  );

  // Create config directory
  if (!existsSync(CONFIG_DIR)) {
    mkdirSync(CONFIG_DIR, { recursive: true });
  }

  // Create config object
  const config: Record<string, unknown> = {
    baseUrl,
    port,
  };

  // Add apiKey only if provided (optional - can use bearer tokens from HTTP requests)
  if (apiKey) {
    config.apiKey = apiKey;
  }

  // Add mcpKey only if provided (to keep config clean)
  if (mcpKey) {
    config.mcpKey = mcpKey;
  }

  // Write config file
  try {
    writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2), 'utf-8');

    // Set file permissions to 0600 (owner read/write only)
    // Note: chmod doesn't work on Windows, but won't throw error
    try {
      chmodSync(CONFIG_FILE, 0o600);
    } catch {
      // Ignore on Windows
    }

    console.log(`\n✓ Configuration saved to: ${CONFIG_FILE}`);
    console.log('\nYou can now start the server with:');
    console.log('  obsidian-http-mcp\n');
  } catch (error) {
    console.error('Error writing config file:', error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
