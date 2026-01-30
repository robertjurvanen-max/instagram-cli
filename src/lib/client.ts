import type {
  InstagramConfig,
  InstagramUser,
  InstagramMedia,
  MediaContainer,
  CreateMediaParams,
  MediaListResponse,
} from './types.js';
import { loadTokens, isTokenExpired, refreshAccessToken, saveTokens } from './oauth.js';

const GRAPH_API_URL = 'https://graph.instagram.com';

export class InstagramClient {
  private accessToken: string;
  private userId?: string;

  constructor(config: InstagramConfig) {
    this.accessToken = config.accessToken;
    this.userId = config.userId;
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    // Add access token to URL
    const separator = endpoint.includes('?') ? '&' : '?';
    const url = `${GRAPH_API_URL}/${endpoint}${separator}access_token=${this.accessToken}`;

    const headers: Record<string, string> = {
      ...(options.headers as Record<string, string>),
    };

    // Only set Content-Type for POST requests with body
    if (options.method === 'POST' && options.body) {
      headers['Content-Type'] = 'application/json';
    }

    const response = await fetch(url, {
      ...options,
      headers,
    });

    if (!response.ok) {
      const errorBody = await response.json().catch(() => ({}));
      const errorMessage =
        (errorBody as { error?: { message?: string } })?.error?.message ||
        `HTTP ${response.status}: ${response.statusText}`;
      throw new Error(`Instagram API Error: ${errorMessage}`);
    }

    return response.json() as Promise<T>;
  }

  // ============ User Operations ============

  /**
   * Get current user info
   */
  async getMe(fields?: string[]): Promise<InstagramUser> {
    const defaultFields = ['id', 'username', 'account_type', 'media_count'];
    const requestFields = fields || defaultFields;
    
    return this.request<InstagramUser>(`me?fields=${requestFields.join(',')}`);
  }

  /**
   * Get user info by ID
   */
  async getUser(userId: string, fields?: string[]): Promise<InstagramUser> {
    const defaultFields = ['id', 'username'];
    const requestFields = fields || defaultFields;
    
    return this.request<InstagramUser>(`${userId}?fields=${requestFields.join(',')}`);
  }

  // ============ Media Operations ============

  /**
   * List user's media
   */
  async listMedia(
    userId?: string,
    options: { limit?: number; after?: string; before?: string } = {}
  ): Promise<MediaListResponse> {
    const targetUserId = userId || this.userId || 'me';
    const fields = 'id,media_type,media_url,thumbnail_url,permalink,caption,timestamp,username,like_count,comments_count';
    
    let endpoint = `${targetUserId}/media?fields=${fields}`;
    
    if (options.limit) {
      endpoint += `&limit=${options.limit}`;
    }
    if (options.after) {
      endpoint += `&after=${options.after}`;
    }
    if (options.before) {
      endpoint += `&before=${options.before}`;
    }

    return this.request<MediaListResponse>(endpoint);
  }

  /**
   * Get a single media item by ID
   */
  async getMedia(mediaId: string, fields?: string[]): Promise<InstagramMedia> {
    const defaultFields = ['id', 'media_type', 'media_url', 'thumbnail_url', 'permalink', 'caption', 'timestamp', 'username', 'like_count', 'comments_count'];
    const requestFields = fields || defaultFields;
    
    return this.request<InstagramMedia>(`${mediaId}?fields=${requestFields.join(',')}`);
  }

  // ============ Publishing Operations ============

  /**
   * Create a media container (first step in publishing)
   * For single images, videos, reels, or stories
   */
  async createMediaContainer(
    userId: string,
    params: CreateMediaParams
  ): Promise<MediaContainer> {
    const body: Record<string, string | boolean | undefined> = {};

    if (params.image_url) {
      body.image_url = params.image_url;
    }
    if (params.video_url) {
      body.video_url = params.video_url;
    }
    if (params.caption) {
      body.caption = params.caption;
    }
    if (params.media_type) {
      body.media_type = params.media_type;
    }
    if (params.is_carousel_item !== undefined) {
      body.is_carousel_item = params.is_carousel_item;
    }
    if (params.children) {
      body.children = params.children.join(',');
    }
    if (params.share_to_feed !== undefined) {
      body.share_to_feed = params.share_to_feed;
    }
    if (params.thumb_offset !== undefined) {
      body.thumb_offset = String(params.thumb_offset);
    }
    if (params.location_id) {
      body.location_id = params.location_id;
    }
    if (params.user_tags) {
      body.user_tags = JSON.stringify(params.user_tags);
    }
    if (params.product_tags) {
      body.product_tags = JSON.stringify(params.product_tags);
    }

    // Build query string from body
    const queryParams = new URLSearchParams();
    for (const [key, value] of Object.entries(body)) {
      if (value !== undefined) {
        queryParams.set(key, String(value));
      }
    }

    return this.request<MediaContainer>(`${userId}/media?${queryParams.toString()}`, {
      method: 'POST',
    });
  }

  /**
   * Check container status (for videos which take time to process)
   */
  async getContainerStatus(containerId: string): Promise<MediaContainer> {
    return this.request<MediaContainer>(`${containerId}?fields=id,status,status_code`);
  }

  /**
   * Wait for container to be ready (polls status)
   */
  async waitForContainer(
    containerId: string,
    options: { maxAttempts?: number; intervalMs?: number } = {}
  ): Promise<MediaContainer> {
    const maxAttempts = options.maxAttempts || 30;
    const intervalMs = options.intervalMs || 5000;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const status = await this.getContainerStatus(containerId);
      
      if (status.status === 'FINISHED') {
        return status;
      }
      
      if (status.status === 'ERROR') {
        throw new Error(`Media container processing failed: ${status.status_code || 'Unknown error'}`);
      }

      // Wait before next check
      await new Promise(resolve => setTimeout(resolve, intervalMs));
    }

    throw new Error(`Media container processing timeout after ${maxAttempts} attempts`);
  }

  /**
   * Publish a media container (second step in publishing)
   */
  async publishMedia(userId: string, creationId: string): Promise<InstagramMedia> {
    return this.request<InstagramMedia>(`${userId}/media_publish?creation_id=${creationId}`, {
      method: 'POST',
    });
  }

  /**
   * Create and publish a single image post
   * Convenience method that combines container creation and publishing
   */
  async createPost(
    userId: string,
    params: { imageUrl: string; caption?: string }
  ): Promise<InstagramMedia> {
    // Step 1: Create media container
    const container = await this.createMediaContainer(userId, {
      image_url: params.imageUrl,
      caption: params.caption,
    });

    // Step 2: Wait a bit for processing (images are usually quick)
    await new Promise(resolve => setTimeout(resolve, 5000));

    // Step 3: Publish
    return this.publishMedia(userId, container.id);
  }

  /**
   * Create and publish a video/reel
   */
  async createVideoPost(
    userId: string,
    params: { videoUrl: string; caption?: string; mediaType?: 'VIDEO' | 'REELS' }
  ): Promise<InstagramMedia> {
    // Step 1: Create media container
    const container = await this.createMediaContainer(userId, {
      video_url: params.videoUrl,
      caption: params.caption,
      media_type: params.mediaType || 'REELS',
    });

    // Step 2: Wait for video processing (can take a while)
    await this.waitForContainer(container.id);

    // Step 3: Publish
    return this.publishMedia(userId, container.id);
  }

  // ============ Carousel Operations ============

  /**
   * Create a carousel post with multiple images/videos
   */
  async createCarouselPost(
    userId: string,
    params: { items: Array<{ imageUrl?: string; videoUrl?: string }>; caption?: string }
  ): Promise<InstagramMedia> {
    // Step 1: Create containers for each item
    const childContainerIds: string[] = [];

    for (const item of params.items) {
      const container = await this.createMediaContainer(userId, {
        image_url: item.imageUrl,
        video_url: item.videoUrl,
        is_carousel_item: true,
      });
      childContainerIds.push(container.id);

      // If video, wait for processing
      if (item.videoUrl) {
        await this.waitForContainer(container.id);
      }
    }

    // Step 2: Create carousel container
    const carouselContainer = await this.createMediaContainer(userId, {
      media_type: 'CAROUSEL',
      children: childContainerIds,
      caption: params.caption,
    });

    // Step 3: Wait a bit for carousel processing
    await new Promise(resolve => setTimeout(resolve, 5000));

    // Step 4: Publish carousel
    return this.publishMedia(userId, carouselContainer.id);
  }

  // ============ User ID Helper ============

  /**
   * Get or fetch the user ID
   */
  async getUserId(): Promise<string> {
    if (this.userId) {
      return this.userId;
    }

    const me = await this.getMe(['id']);
    this.userId = me.id;
    return me.id;
  }
}

/**
 * Create an Instagram client with automatic credential resolution
 */
export function createClient(accessToken?: string): InstagramClient {
  // If access token is explicitly provided, use it
  if (accessToken) {
    return new InstagramClient({ accessToken });
  }

  // Try to load OAuth tokens
  const tokens = loadTokens();

  if (tokens) {
    // Check if token is expired
    if (isTokenExpired(tokens)) {
      console.warn('OAuth token expired. Run "instagram auth login" to refresh.');
    } else {
      return new InstagramClient({
        accessToken: tokens.access_token,
        userId: tokens.user_id,
      });
    }
  }

  throw new Error(
    'No Instagram credentials found.\n' +
    'Run "instagram auth login" to authenticate with OAuth'
  );
}

/**
 * Create an Instagram client with async credential resolution (supports token refresh)
 */
export async function createClientAsync(accessToken?: string): Promise<InstagramClient> {
  // If access token is explicitly provided, use it
  if (accessToken) {
    return new InstagramClient({ accessToken });
  }

  // Try to load OAuth tokens with refresh support
  const tokens = loadTokens();

  if (tokens) {
    // Check if token is expired
    if (isTokenExpired(tokens)) {
      // Try to refresh
      try {
        const newTokens = await refreshAccessToken(tokens.access_token);
        saveTokens({ ...tokens, ...newTokens });
        return new InstagramClient({
          accessToken: newTokens.access_token,
          userId: tokens.user_id,
        });
      } catch {
        console.warn('Failed to refresh token. Please run "instagram auth login".');
      }
    } else {
      return new InstagramClient({
        accessToken: tokens.access_token,
        userId: tokens.user_id,
      });
    }
  }

  throw new Error(
    'No Instagram credentials found.\n' +
    'Run "instagram auth login" to authenticate with OAuth'
  );
}
