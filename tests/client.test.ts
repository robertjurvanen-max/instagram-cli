import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Mock oauth module before importing client
vi.mock('../src/lib/oauth.js', () => ({
  loadTokens: vi.fn(() => null),
  isTokenExpired: vi.fn(() => true),
  refreshAccessToken: vi.fn(),
  saveTokens: vi.fn(),
}));

import { InstagramClient, createClient } from '../src/lib/client.js';
import { loadTokens } from '../src/lib/oauth.js';

// Mock fetch globally
const mockFetch = vi.fn();
global.fetch = mockFetch;

describe('InstagramClient', () => {
  let client: InstagramClient;

  beforeEach(() => {
    client = new InstagramClient({ accessToken: 'test-access-token' });
    mockFetch.mockReset();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe('constructor', () => {
    it('should create a client with the provided access token', () => {
      const client = new InstagramClient({ accessToken: 'my-token' });
      expect(client).toBeInstanceOf(InstagramClient);
    });

    it('should accept user ID', () => {
      const client = new InstagramClient({ accessToken: 'my-token', userId: '12345' });
      expect(client).toBeInstanceOf(InstagramClient);
    });
  });

  describe('createClient helper', () => {
    it('should create client with provided access token', () => {
      const client = createClient('my-access-token');
      expect(client).toBeInstanceOf(InstagramClient);
    });

    it('should throw error when no credentials available', () => {
      expect(() => createClient()).toThrow(
        'No Instagram credentials found'
      );
    });
  });

  describe('User Operations', () => {
    describe('getMe', () => {
      it('should get current user info', async () => {
        const mockUser = {
          id: '12345',
          username: 'testuser',
          account_type: 'BUSINESS',
          media_count: 100,
        };

        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockUser),
        });

        const user = await client.getMe();

        expect(mockFetch).toHaveBeenCalledWith(
          expect.stringContaining('https://graph.instagram.com/me'),
          expect.any(Object)
        );
        expect(user).toEqual(mockUser);
      });

      it('should include custom fields', async () => {
        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ id: '12345' }),
        });

        await client.getMe(['id', 'username', 'biography']);

        expect(mockFetch).toHaveBeenCalledWith(
          expect.stringContaining('fields=id,username,biography'),
          expect.any(Object)
        );
      });
    });

    describe('getUser', () => {
      it('should get user by ID', async () => {
        const mockUser = {
          id: '67890',
          username: 'otheruser',
        };

        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockUser),
        });

        const user = await client.getUser('67890');

        expect(mockFetch).toHaveBeenCalledWith(
          expect.stringContaining('67890'),
          expect.any(Object)
        );
        expect(user).toEqual(mockUser);
      });
    });
  });

  describe('Media Operations', () => {
    describe('listMedia', () => {
      it('should list user media', async () => {
        const mockResponse = {
          data: [
            { id: 'media1', media_type: 'IMAGE', caption: 'Test' },
            { id: 'media2', media_type: 'VIDEO', caption: 'Video' },
          ],
          paging: {
            cursors: { after: 'cursor123' },
          },
        };

        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockResponse),
        });

        const response = await client.listMedia('12345');

        expect(mockFetch).toHaveBeenCalledWith(
          expect.stringContaining('12345/media'),
          expect.any(Object)
        );
        expect(response.data).toHaveLength(2);
      });

      it('should include pagination options', async () => {
        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ data: [] }),
        });

        await client.listMedia('12345', { limit: 25, after: 'cursor123' });

        expect(mockFetch).toHaveBeenCalledWith(
          expect.stringContaining('limit=25'),
          expect.any(Object)
        );
        expect(mockFetch).toHaveBeenCalledWith(
          expect.stringContaining('after=cursor123'),
          expect.any(Object)
        );
      });
    });

    describe('getMedia', () => {
      it('should get single media by ID', async () => {
        const mockMedia = {
          id: 'media123',
          media_type: 'IMAGE',
          caption: 'Test post',
          permalink: 'https://instagram.com/p/abc',
        };

        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockMedia),
        });

        const media = await client.getMedia('media123');

        expect(mockFetch).toHaveBeenCalledWith(
          expect.stringContaining('media123'),
          expect.any(Object)
        );
        expect(media).toEqual(mockMedia);
      });
    });
  });

  describe('Publishing Operations', () => {
    describe('createMediaContainer', () => {
      it('should create image container', async () => {
        const mockContainer = {
          id: 'container123',
        };

        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockContainer),
        });

        const container = await client.createMediaContainer('12345', {
          image_url: 'https://example.com/image.jpg',
          caption: 'Test caption',
        });

        expect(mockFetch).toHaveBeenCalledWith(
          expect.stringContaining('12345/media'),
          expect.objectContaining({ method: 'POST' })
        );
        expect(container.id).toBe('container123');
      });

      it('should create video container', async () => {
        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ id: 'video-container' }),
        });

        await client.createMediaContainer('12345', {
          video_url: 'https://example.com/video.mp4',
          media_type: 'REELS',
        });

        expect(mockFetch).toHaveBeenCalledWith(
          expect.stringContaining('video_url'),
          expect.objectContaining({ method: 'POST' })
        );
      });

      it('should create carousel item', async () => {
        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ id: 'carousel-item' }),
        });

        await client.createMediaContainer('12345', {
          image_url: 'https://example.com/image.jpg',
          is_carousel_item: true,
        });

        expect(mockFetch).toHaveBeenCalledWith(
          expect.stringContaining('is_carousel_item=true'),
          expect.any(Object)
        );
      });
    });

    describe('getContainerStatus', () => {
      it('should get container status', async () => {
        const mockStatus = {
          id: 'container123',
          status: 'FINISHED',
        };

        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockStatus),
        });

        const status = await client.getContainerStatus('container123');

        expect(status.status).toBe('FINISHED');
      });
    });

    describe('publishMedia', () => {
      it('should publish container', async () => {
        const mockPost = {
          id: 'published-post-123',
        };

        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve(mockPost),
        });

        const post = await client.publishMedia('12345', 'container123');

        expect(mockFetch).toHaveBeenCalledWith(
          expect.stringContaining('12345/media_publish'),
          expect.objectContaining({ method: 'POST' })
        );
        expect(mockFetch).toHaveBeenCalledWith(
          expect.stringContaining('creation_id=container123'),
          expect.any(Object)
        );
        expect(post.id).toBe('published-post-123');
      });
    });

    describe('createPost', () => {
      it('should create and publish a post', async () => {
        // Use fake timers to avoid actual delays
        vi.useFakeTimers();

        // Mock container creation
        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ id: 'container123' }),
        });

        // Mock publish
        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ id: 'post123' }),
        });

        const postPromise = client.createPost('12345', {
          imageUrl: 'https://example.com/image.jpg',
          caption: 'Test',
        });

        // Fast-forward timers
        await vi.advanceTimersByTimeAsync(5000);

        const post = await postPromise;

        expect(post.id).toBe('post123');
        expect(mockFetch).toHaveBeenCalledTimes(2);

        vi.useRealTimers();
      });
    });

    describe('getUserId', () => {
      it('should return cached userId if available', async () => {
        const clientWithId = new InstagramClient({ 
          accessToken: 'token', 
          userId: 'cached123' 
        });

        const userId = await clientWithId.getUserId();
        expect(userId).toBe('cached123');
        expect(mockFetch).not.toHaveBeenCalled();
      });

      it('should fetch and cache userId if not available', async () => {
        mockFetch.mockResolvedValueOnce({
          ok: true,
          json: () => Promise.resolve({ id: 'fetched123' }),
        });

        const userId = await client.getUserId();
        expect(userId).toBe('fetched123');

        // Second call should use cached value
        const userId2 = await client.getUserId();
        expect(userId2).toBe('fetched123');
        expect(mockFetch).toHaveBeenCalledTimes(1);
      });
    });
  });

  describe('Error Handling', () => {
    it('should throw error on API failure', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 400,
        statusText: 'Bad Request',
        json: () => Promise.resolve({
          error: {
            message: 'Invalid access token',
            type: 'OAuthException',
            code: 190,
          },
        }),
      });

      await expect(client.getMe()).rejects.toThrow('Invalid access token');
    });

    it('should handle non-JSON error responses', async () => {
      mockFetch.mockResolvedValueOnce({
        ok: false,
        status: 500,
        statusText: 'Internal Server Error',
        json: () => Promise.reject(new Error('Not JSON')),
      });

      await expect(client.getMe()).rejects.toThrow('HTTP 500');
    });
  });
});
