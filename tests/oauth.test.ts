import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import * as fs from 'fs';

// Mock fs module
vi.mock('fs', async () => {
  const actual = await vi.importActual('fs');
  return {
    ...actual,
    existsSync: vi.fn(),
    readFileSync: vi.fn(),
    writeFileSync: vi.fn(),
    unlinkSync: vi.fn(),
    mkdirSync: vi.fn(),
  };
});

// Mock fetch
const mockFetch = vi.fn();
global.fetch = mockFetch;

// Import after mocking
import {
  buildAuthorizationUrl,
  generateState,
  exchangeCodeForToken,
  getLongLivedToken,
  refreshAccessToken,
  saveTokens,
  loadTokens,
  deleteTokens,
  isTokenExpired,
  isTokenExpiringSoon,
  type OAuthConfig,
  type TokenData,
} from '../src/lib/oauth.js';

describe('OAuth Module', () => {
  const mockConfig: OAuthConfig = {
    clientId: 'test-client-id',
    clientSecret: 'test-client-secret',
    port: 4001,
    scopes: ['instagram_business_basic', 'instagram_business_content_publish'],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.HOME = '/home/testuser';
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('generateState', () => {
    it('should generate a random state string', () => {
      const state = generateState();

      expect(state).toBeTruthy();
      expect(state.length).toBe(32);
    });

    it('should generate unique values each time', () => {
      const state1 = generateState();
      const state2 = generateState();

      expect(state1).not.toBe(state2);
    });

    it('should only contain alphanumeric characters', () => {
      const state = generateState();
      expect(state).toMatch(/^[A-Za-z0-9]+$/);
    });
  });

  describe('buildAuthorizationUrl', () => {
    it('should build correct authorization URL', () => {
      const state = 'test-state';
      const url = buildAuthorizationUrl(mockConfig, state);

      expect(url).toContain('https://api.instagram.com/oauth/authorize');
      expect(url).toContain('client_id=test-client-id');
      expect(url).toContain('response_type=code');
      expect(url).toContain('state=test-state');
    });

    it('should include redirect URI', () => {
      const url = buildAuthorizationUrl(mockConfig, 'state');

      expect(url).toContain('redirect_uri=http%3A%2F%2Flocalhost%3A4001%2Fcallback');
    });

    it('should include scopes', () => {
      const url = buildAuthorizationUrl(mockConfig, 'state');

      expect(url).toContain('scope=instagram_business_basic');
      expect(url).toContain('instagram_business_content_publish');
    });

    it('should use default scopes when not specified', () => {
      const configWithoutScopes: OAuthConfig = {
        clientId: 'test-client-id',
      };
      const url = buildAuthorizationUrl(configWithoutScopes, 'state');

      expect(url).toContain('scope=');
    });

    it('should use custom redirect URI when provided', () => {
      const customConfig: OAuthConfig = {
        ...mockConfig,
        redirectUri: 'https://myapp.com/oauth/callback',
      };
      const url = buildAuthorizationUrl(customConfig, 'state');

      expect(url).toContain('redirect_uri=https%3A%2F%2Fmyapp.com%2Foauth%2Fcallback');
    });
  });

  describe('exchangeCodeForToken', () => {
    it('should exchange code for tokens successfully', async () => {
      const mockTokens = {
        access_token: 'test-access-token',
        user_id: '12345',
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockTokens),
      });

      const tokens = await exchangeCodeForToken('auth-code-123', mockConfig);

      expect(tokens.access_token).toBe('test-access-token');
      expect(tokens.user_id).toBe('12345');
      expect(mockFetch).toHaveBeenCalledWith(
        'https://api.instagram.com/oauth/access_token',
        expect.objectContaining({
          method: 'POST',
          headers: expect.objectContaining({
            'Content-Type': 'application/x-www-form-urlencoded',
          }),
        })
      );
    });

    it('should throw error on failed token exchange', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 400,
        text: () => Promise.resolve('invalid_grant'),
      });

      await expect(
        exchangeCodeForToken('bad-code', mockConfig)
      ).rejects.toThrow('Token exchange failed');
    });
  });

  describe('getLongLivedToken', () => {
    it('should exchange for long-lived token', async () => {
      const mockLongLivedToken = {
        access_token: 'long-lived-token',
        token_type: 'bearer',
        expires_in: 5184000, // 60 days
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockLongLivedToken),
      });

      const tokens = await getLongLivedToken('short-token', mockConfig);

      expect(tokens.access_token).toBe('long-lived-token');
      expect(tokens.expires_in).toBe(5184000);
      expect(tokens.expires_at).toBeDefined();
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('https://graph.instagram.com/access_token')
      );
    });

    it('should calculate expires_at from expires_in', async () => {
      const now = Date.now();
      vi.spyOn(Date, 'now').mockReturnValue(now);

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve({
          access_token: 'token',
          token_type: 'bearer',
          expires_in: 5184000,
        }),
      });

      const tokens = await getLongLivedToken('short-token', mockConfig);

      expect(tokens.expires_at).toBe(now + 5184000 * 1000);
    });
  });

  describe('refreshAccessToken', () => {
    it('should refresh token successfully', async () => {
      const mockNewToken = {
        access_token: 'new-access-token',
        token_type: 'bearer',
        expires_in: 5184000,
      };

      mockFetch.mockResolvedValueOnce({
        ok: true,
        json: () => Promise.resolve(mockNewToken),
      });

      const tokens = await refreshAccessToken('old-token');

      expect(tokens.access_token).toBe('new-access-token');
      expect(mockFetch).toHaveBeenCalledWith(
        expect.stringContaining('grant_type=ig_refresh_token')
      );
    });

    it('should throw error on failed refresh', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 401,
        text: () => Promise.resolve('invalid_token'),
      });

      await expect(
        refreshAccessToken('expired-token')
      ).rejects.toThrow('Token refresh failed');
    });
  });

  describe('saveTokens', () => {
    it('should save tokens to credentials file', () => {
      const mockExistsSync = vi.mocked(fs.existsSync);
      const mockWriteFileSync = vi.mocked(fs.writeFileSync);

      mockExistsSync.mockReturnValue(true);

      const tokens: TokenData = {
        access_token: 'test-token',
        token_type: 'bearer',
        expires_at: Date.now() + 5184000000,
        user_id: '12345',
      };

      saveTokens(tokens);

      expect(mockWriteFileSync).toHaveBeenCalledWith(
        expect.stringContaining('instagram.json'),
        expect.stringContaining('test-token'),
        expect.objectContaining({ mode: 0o600 })
      );
    });

    it('should create credentials directory if it does not exist', () => {
      const mockExistsSync = vi.mocked(fs.existsSync);
      const mockMkdirSync = vi.mocked(fs.mkdirSync);
      const mockWriteFileSync = vi.mocked(fs.writeFileSync);

      mockExistsSync.mockReturnValue(false);

      saveTokens({ access_token: 'token' });

      expect(mockMkdirSync).toHaveBeenCalledWith(
        expect.stringContaining('credentials'),
        expect.objectContaining({ recursive: true, mode: 0o700 })
      );
    });
  });

  describe('loadTokens', () => {
    it('should load tokens from file', () => {
      const mockExistsSync = vi.mocked(fs.existsSync);
      const mockReadFileSync = vi.mocked(fs.readFileSync);

      const storedTokens = {
        access_token: 'stored-token',
        token_type: 'bearer',
        user_id: '12345',
      };

      mockExistsSync.mockReturnValue(true);
      mockReadFileSync.mockReturnValue(JSON.stringify(storedTokens));

      const tokens = loadTokens();

      expect(tokens).toEqual(storedTokens);
    });

    it('should return null if no credentials file exists', () => {
      const mockExistsSync = vi.mocked(fs.existsSync);
      mockExistsSync.mockReturnValue(false);

      const tokens = loadTokens();

      expect(tokens).toBeNull();
    });

    it('should return null if file is invalid JSON', () => {
      const mockExistsSync = vi.mocked(fs.existsSync);
      const mockReadFileSync = vi.mocked(fs.readFileSync);

      mockExistsSync.mockReturnValue(true);
      mockReadFileSync.mockReturnValue('invalid json {{{');

      const tokens = loadTokens();

      expect(tokens).toBeNull();
    });
  });

  describe('deleteTokens', () => {
    it('should delete tokens file if it exists', () => {
      const mockExistsSync = vi.mocked(fs.existsSync);
      const mockUnlinkSync = vi.mocked(fs.unlinkSync);

      mockExistsSync.mockReturnValue(true);

      const result = deleteTokens();

      expect(result).toBe(true);
      expect(mockUnlinkSync).toHaveBeenCalled();
    });

    it('should return false if no tokens file exists', () => {
      const mockExistsSync = vi.mocked(fs.existsSync);
      mockExistsSync.mockReturnValue(false);

      const result = deleteTokens();

      expect(result).toBe(false);
    });
  });

  describe('isTokenExpired', () => {
    it('should return false for non-expired token', () => {
      const tokens: TokenData = {
        access_token: 'token',
        expires_at: Date.now() + 30 * 24 * 60 * 60 * 1000, // 30 days from now
      };

      expect(isTokenExpired(tokens)).toBe(false);
    });

    it('should return true for expired token', () => {
      const tokens: TokenData = {
        access_token: 'token',
        expires_at: Date.now() - 1000, // 1 second ago
      };

      expect(isTokenExpired(tokens)).toBe(true);
    });

    it('should return true for token expiring within 1 day buffer', () => {
      const tokens: TokenData = {
        access_token: 'token',
        expires_at: Date.now() + 12 * 60 * 60 * 1000, // 12 hours (within 1 day buffer)
      };

      expect(isTokenExpired(tokens)).toBe(true);
    });

    it('should return false if no expires_at', () => {
      const tokens: TokenData = {
        access_token: 'token',
      };

      expect(isTokenExpired(tokens)).toBe(false);
    });
  });

  describe('isTokenExpiringSoon', () => {
    it('should return false for token with plenty of time', () => {
      const tokens: TokenData = {
        access_token: 'token',
        expires_at: Date.now() + 30 * 24 * 60 * 60 * 1000, // 30 days
      };

      expect(isTokenExpiringSoon(tokens)).toBe(false);
    });

    it('should return true for token expiring within 7 days', () => {
      const tokens: TokenData = {
        access_token: 'token',
        expires_at: Date.now() + 5 * 24 * 60 * 60 * 1000, // 5 days
      };

      expect(isTokenExpiringSoon(tokens)).toBe(true);
    });
  });
});

describe('OAuth Auth Commands Integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.HOME = '/home/testuser';
  });

  it('should have login command', async () => {
    const { createAuthCommand } = await import('../src/commands/auth.js');
    const authCmd = createAuthCommand();

    const loginCmd = authCmd.commands.find(c => c.name() === 'login');
    expect(loginCmd).toBeDefined();
    expect(loginCmd?.description()).toContain('OAuth');
  });

  it('should have logout command', async () => {
    const { createAuthCommand } = await import('../src/commands/auth.js');
    const authCmd = createAuthCommand();

    const logoutCmd = authCmd.commands.find(c => c.name() === 'logout');
    expect(logoutCmd).toBeDefined();
  });

  it('should have status command', async () => {
    const { createAuthCommand } = await import('../src/commands/auth.js');
    const authCmd = createAuthCommand();

    const statusCmd = authCmd.commands.find(c => c.name() === 'status');
    expect(statusCmd).toBeDefined();
  });

  it('should have refresh command', async () => {
    const { createAuthCommand } = await import('../src/commands/auth.js');
    const authCmd = createAuthCommand();

    const refreshCmd = authCmd.commands.find(c => c.name() === 'refresh');
    expect(refreshCmd).toBeDefined();
  });

  it('should have setup command', async () => {
    const { createAuthCommand } = await import('../src/commands/auth.js');
    const authCmd = createAuthCommand();

    const setupCmd = authCmd.commands.find(c => c.name() === 'setup');
    expect(setupCmd).toBeDefined();
  });
});
