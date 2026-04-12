import axios, { type AxiosInstance } from 'axios';

export class ObsidianClient {
  private client: AxiosInstance;
  private initialApiKey?: string;

  constructor(baseUrl: string, apiKey?: string) {
    this.initialApiKey = apiKey;
    this.client = axios.create({
      baseURL: baseUrl,
      headers: {
        ...(apiKey && { Authorization: `Bearer ${apiKey}` }),
        'Content-Type': 'application/json',
      },
      timeout: 10000,
    });
  }

  /**
   * Set the bearer token for subsequent requests
   * Used when apiKey is not configured but forwarded from HTTP requests
   */
  setAuthToken(token: string): void {
    this.client.defaults.headers.common.Authorization = `Bearer ${token}`;
  }

  /**
   * Clear the bearer token
   */
  clearAuthToken(): void {
    if (this.initialApiKey) {
      this.client.defaults.headers.common.Authorization = `Bearer ${this.initialApiKey}`;
    } else {
      delete this.client.defaults.headers.common.Authorization;
    }
  }

  private validatePath(path: string): void {
    // Decode URL encoding to prevent bypass via %2e%2e
    const decoded = decodeURIComponent(path);
    if (decoded.includes('..') || decoded.startsWith('/') || decoded.includes('//')) {
      throw new Error('Invalid path: traversal not allowed');
    }
  }

  private encodePath(path: string): string {
    // Encode each path segment separately to preserve '/' separators
    // Handles emojis, spaces, special chars (e.g., "🧪Test.md" → "%F0%9F%A7%AATest.md")
    return path.split('/').map(segment =>
      segment ? encodeURIComponent(segment) : ''
    ).join('/');
  }

  async listVault(path: string = ''): Promise<{ files: string[]; folders: string[] }> {
    this.validatePath(path);
    // Add trailing / for directory listing (API requirement)
    const dirPath = path && !path.endsWith('/') ? `${path}/` : path;
    const encoded = this.encodePath(dirPath);
    const response = await this.client.get(`/vault/${encoded}`);

    // Obsidian API returns { files: [...] } where files contains BOTH files and folders
    // Folders end with '/', files do not
    const items: string[] = response.data.files || [];

    const files = items.filter(item => !item.endsWith('/'));
    const folders = items
      .filter(item => item.endsWith('/'))
      .map(folder => folder.slice(0, -1)); // Remove trailing '/'

    return { files, folders };
  }

  async readFile(path: string): Promise<string> {
    this.validatePath(path);
    const encoded = this.encodePath(path);
    const response = await this.client.get(`/vault/${encoded}`);
    return response.data;
  }

  async writeFile(path: string, content: string): Promise<void> {
    this.validatePath(path);
    const encoded = this.encodePath(path);
    await this.client.put(`/vault/${encoded}`, content, {
      headers: { 'Content-Type': 'text/markdown' },
    });
  }

  async appendFile(path: string, content: string): Promise<void> {
    this.validatePath(path);
    const encoded = this.encodePath(path);
    await this.client.patch(`/vault/${encoded}`, content, {
      headers: { 'Content-Type': 'text/markdown' },
    });
  }

  async deleteFile(path: string): Promise<void> {
    this.validatePath(path);
    const encoded = this.encodePath(path);
    await this.client.delete(`/vault/${encoded}`);
  }

  async fileExists(path: string): Promise<boolean> {
    this.validatePath(path);
    const encoded = this.encodePath(path);
    try {
      await this.client.get(`/vault/${encoded}`);
      return true;
    } catch {
      return false;
    }
  }

  async getFileInfo(path: string): Promise<{ size: number; modified: string }> {
    this.validatePath(path);
    const encoded = this.encodePath(path);

    const response = await this.client.get(`/vault/${encoded}`, {
      validateStatus: (status) => status === 200 || status === 404,
    });

    if (response.status === 404) {
      throw new Error('File not found');
    }

    // Extract from headers (fallback if not available)
    const size = parseInt(response.headers['content-length'] || '0', 10);
    const modified = response.headers['last-modified'] || '';

    return { size, modified };
  }

  async createDirectory(path: string): Promise<{ created: boolean }> {
    this.validatePath(path);

    // Force trailing slash for directory
    const dirPath = path.endsWith('/') ? path : `${path}/`;
    const encoded = this.encodePath(dirPath);

    // Check if exists first
    const exists = await this.directoryExists(dirPath);

    if (!exists) {
      // PUT empty content to create directory
      await this.client.put(`/vault/${encoded}`, '', {
        headers: { 'Content-Type': 'text/plain' },
      });
      return { created: true };
    }

    return { created: false };
  }

  async directoryExists(path: string): Promise<boolean> {
    try {
      const dirPath = path.endsWith('/') ? path : `${path}/`;
      const encoded = this.encodePath(dirPath);
      await this.client.get(`/vault/${encoded}`, {
        validateStatus: (status) => status === 200 || status === 404,
      });
      return true;
    } catch (error) {
      // Only catch 404 (not found) - re-throw auth/server errors
      if (error instanceof Error && error.message.includes('404')) {
        return false;
      }
      throw error;
    }
  }
}
