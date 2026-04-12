import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { loadConfig, loadConfigFile } from './config.js';
import { existsSync, readFileSync } from 'fs';

// Mock fs functions
vi.mock('fs');

describe('Config Loading', () => {
  beforeEach(() => {
    // Clear env vars before each test
    delete process.env.OBSIDIAN_API_KEY;
    delete process.env.OBSIDIAN_BASE_URL;
    delete process.env.PORT;
    delete process.env.MCP_API_KEY;
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('loadConfigFile', () => {
    it('should return empty object if config file does not exist', () => {
      vi.mocked(existsSync).mockReturnValue(false);
      const config = loadConfigFile();
      expect(config).toEqual({});
    });

    it('should parse valid config file', () => {
      vi.mocked(existsSync).mockReturnValue(true);
      vi.mocked(readFileSync).mockReturnValue(
        JSON.stringify({
          apiKey: 'test-key',
          baseUrl: 'http://localhost:27123',
          port: 3000,
          mcpKey: 'mcp-test-key',
        })
      );

      const config = loadConfigFile();
      expect(config.apiKey).toBe('test-key');
      expect(config.baseUrl).toBe('http://localhost:27123');
      expect(config.port).toBe(3000);
      expect(config.mcpKey).toBe('mcp-test-key');
    });

    it('should handle config file without apiKey', () => {
      vi.mocked(existsSync).mockReturnValue(true);
      vi.mocked(readFileSync).mockReturnValue(
        JSON.stringify({
          baseUrl: 'http://localhost:27123',
          port: 3000,
        })
      );

      const config = loadConfigFile();
      expect(config.apiKey).toBeUndefined();
      expect(config.baseUrl).toBe('http://localhost:27123');
      expect(config.port).toBe(3000);
    });

    it('should handle broken config file', () => {
      vi.mocked(existsSync).mockReturnValue(true);
      vi.mocked(readFileSync).mockReturnValue(
        '{"baseUrl": "http://localhost:27123", "port": 3000,}'
      );

      expect(() => loadConfigFile()).toThrow('Invalid JSON in');
    });
  });

  describe('loadConfig', () => {
    beforeEach(() => {
      vi.mocked(existsSync).mockReturnValue(false);
      vi.mocked(readFileSync).mockReturnValue('{}');
    });

    it('should use environment variables when available', () => {
      process.env.OBSIDIAN_API_KEY = 'env-api-key';
      process.env.OBSIDIAN_BASE_URL = 'http://test:27123';
      process.env.PORT = '4000';

      const config = loadConfig();
      expect(config.apiKey).toBe('env-api-key');
      expect(config.baseUrl).toBe('http://test:27123');
      expect(config.port).toBe(4000);
    });

    it('should use default baseUrl when not configured', () => {
      const config = loadConfig();
      expect(config.baseUrl).toBe('http://127.0.0.1:27123');
    });

    it('should use default port when not configured', () => {
      const config = loadConfig();
      expect(config.port).toBe(3000);
    });

    it('should allow apiKey to be undefined', () => {
      const config = loadConfig();
      expect(config.apiKey).toBeUndefined();
    });

    it('should allow mcpKey to be undefined', () => {
      const config = loadConfig();
      expect(config.mcpKey).toBeUndefined();
    });

    it('should not include apiKey in result if not provided', () => {
      const config = loadConfig();
      expect('apiKey' in config).toBe(false);
    });

    it('should validate port range', () => {
      process.env.PORT = '99999';
      expect(() => loadConfig()).toThrow('Invalid PORT value');
    });

    it('should validate port is a number', () => {
      process.env.PORT = 'invalid';
      expect(() => loadConfig()).toThrow('Invalid PORT value');
    });
  });
});
