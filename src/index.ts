#!/usr/bin/env node

import { loadConfig } from './utils/config.js';
import { ObsidianClient } from './client/obsidian.js';
import { createHttpServer } from './server/http.js';
import { parseArgs, showHelp, showVersion } from './cli.js';

async function main() {
  const cliArgs = parseArgs(process.argv);

  if (cliArgs.help) {
    showHelp();
    process.exit(0);
  }

  if (cliArgs.version) {
    showVersion();
    process.exit(0);
  }

  // Handle --setup flag
  if (cliArgs.setup) {
    const { runSetup } = await import('./cli.js');
    await runSetup();
    process.exit(0);
  }

  // Load config from env + CLI overrides
  let config;
  try {
    config = loadConfig();
  } catch (error) {
    console.error('Error loading config:', error instanceof Error ? error.message : error);
    console.error('\nRun "obsidian-http-mcp --setup" to configure, or --help for usage information');
    process.exit(1);
  }

  // CLI args override env vars (and config file)
  if (cliArgs.apiKey) config.apiKey = cliArgs.apiKey;
  if (cliArgs.baseUrl) config.baseUrl = cliArgs.baseUrl;
  if (cliArgs.port) config.port = cliArgs.port;
  if (cliArgs.mcpKey) config.mcpKey = cliArgs.mcpKey;

  // Create Obsidian client
  const client = new ObsidianClient(config.baseUrl, config.apiKey);

  // Create HTTP server
  const app = createHttpServer(client, config.port, config.mcpKey);

  // Start server
  const maskedMcpKey = config.mcpKey
    ? config.mcpKey.substring(0, 3) + '***' + config.mcpKey.slice(-3)
    : undefined;

  const claudeConfig = {
    mcpServers: {
      obsidian: {
        type: 'http',
        url: `http://localhost:${config.port}/mcp`,
        ...(config.mcpKey && {
          headers: {
            Authorization: `Bearer ${maskedMcpKey}`
          }
        })
      }
    }
  };

  console.log(`
Obsidian HTTP MCP Server starting...

Configuration:
  Port: ${config.port}
  Obsidian API: ${config.baseUrl}
  API Key: ${config.apiKey ? 'configured' : 'disabled (bearer tokens will be forwarded from requests)'}
  MCP Auth: ${config.mcpKey ? 'enabled' : 'disabled'}

MCP Endpoint: http://localhost:${config.port}/mcp
Health Check: http://localhost:${config.port}/health

Add to ~/.claude.json:
${JSON.stringify(claudeConfig, null, 2)}

Server is ready!
  `);

  app.listen(config.port, '0.0.0.0', () => {
    console.log(`\n✓ Server listening on 0.0.0.0:${config.port} (accessible from WSL2)\n`);
  });
}

main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
