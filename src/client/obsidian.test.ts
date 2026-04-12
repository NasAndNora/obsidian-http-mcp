import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ObsidianClient } from './obsidian.js';
import axios from 'axios';

// Mock axios
vi.mock('axios');

describe('ObsidianClient', () => {
  let mockInstance: any;

  beforeEach(() => {
    mockInstance = {
      get: vi.fn().mockResolvedValue({ data: { files: [] } }),
      put: vi.fn().mockResolvedValue({ data: {} }),
      patch: vi.fn().mockResolvedValue({ data: {} }),
      delete: vi.fn().mockResolvedValue({ data: {} }),
      defaults: {
        headers: {
          common: {} as Record<string, string>,
        },
      },
    };
    vi.mocked(axios.create).mockReturnValue(mockInstance);
    vi.clearAllMocks();
  });

  describe('constructor with apiKey', () => {
    it('should set Authorization header in requests when apiKey is provided', async () => {
      const client = new ObsidianClient('http://localhost:27123', 'test-api-key');
      await client.listVault();

      const createCall = vi.mocked(axios.create).mock.calls[0]?.[0];
      expect(createCall?.headers).toEqual(
        expect.objectContaining({
          Authorization: 'Bearer test-api-key',
          'Content-Type': 'application/json',
        })
      );
      expect(mockInstance.get).toHaveBeenCalled();
    });
  });

  describe('constructor without apiKey', () => {
    it('should not set Authorization header when apiKey is not provided', async () => {
      const client = new ObsidianClient('http://localhost:27123');
      await client.listVault();

      expect(mockInstance.defaults.headers.common.Authorization).toBeUndefined();
      expect(mockInstance.get).toHaveBeenCalled();
    });
  });

  describe('setAuthToken and clearAuthToken', () => {
    it('should use setAuthToken for subsequent requests', async () => {
      const client = new ObsidianClient('http://localhost:27123');
      client.setAuthToken('bearer-token-xyz');

      await client.listVault();

      expect(mockInstance.defaults.headers.common.Authorization).toBe(
        'Bearer bearer-token-xyz'
      );
      expect(mockInstance.get).toHaveBeenCalled();
    });

    it('should remove token after clearAuthToken', async () => {
      const client = new ObsidianClient('http://localhost:27123');
      client.setAuthToken('bearer-token-xyz');
      client.clearAuthToken();

      await client.listVault();

      expect((mockInstance.defaults.headers.common as Record<string, string | undefined>).Authorization).toBeUndefined();
      expect(mockInstance.get).toHaveBeenCalled();
    });

    it('should override initial apiKey with setAuthToken in requests', async () => {
      const client = new ObsidianClient('http://localhost:27123', 'initial-key');

      // Verify initial key was set in constructor
      const createCall = vi.mocked(axios.create).mock.calls[0]?.[0];
      expect(createCall?.headers).toEqual(
        expect.objectContaining({
          Authorization: 'Bearer initial-key',
        })
      );

      // Override with setAuthToken
      client.setAuthToken('override-token');
      await client.listVault();

      expect(mockInstance.defaults.headers.common.Authorization).toBe(
        'Bearer override-token'
      );
      expect(mockInstance.get).toHaveBeenCalled();
    });

    it('should restore initial apiKey after clearAuthToken', async () => {
      const client = new ObsidianClient('http://localhost:27123', 'initial-key');

      // Override with setAuthToken
      client.setAuthToken('override-token');
      expect(mockInstance.defaults.headers.common.Authorization).toBe(
        'Bearer override-token'
      );

      // Clear the override
      client.clearAuthToken();
      await client.listVault();

      // Should restore to initial key from constructor
      expect(mockInstance.defaults.headers.common.Authorization).toBe(
        'Bearer initial-key'
      );
      expect(mockInstance.get).toHaveBeenCalled();
    });
  });
});
