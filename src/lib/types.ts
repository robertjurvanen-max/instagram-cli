// Instagram API Types

export interface InstagramConfig {
  accessToken: string;
  userId?: string;
}

export interface OAuthConfig {
  clientId: string;
  clientSecret?: string;
  redirectUri?: string;
  port?: number;
  scopes?: string[];
}

export interface TokenData {
  access_token: string;
  token_type?: string;
  expires_in?: number;
  expires_at?: number;
  user_id?: string;
  permissions?: string[];
}

export interface LongLivedTokenData extends TokenData {
  token_type: string;
  expires_in: number;
}

// Instagram Graph API Types

export interface InstagramUser {
  id: string;
  username?: string;
  name?: string;
  account_type?: 'BUSINESS' | 'MEDIA_CREATOR' | 'PERSONAL';
  profile_picture_url?: string;
  followers_count?: number;
  follows_count?: number;
  media_count?: number;
  biography?: string;
  website?: string;
}

export interface InstagramMedia {
  id: string;
  media_type: 'IMAGE' | 'VIDEO' | 'CAROUSEL_ALBUM';
  media_url?: string;
  thumbnail_url?: string;
  permalink?: string;
  caption?: string;
  timestamp?: string;
  username?: string;
  like_count?: number;
  comments_count?: number;
  children?: { data: InstagramMedia[] };
}

export interface MediaContainer {
  id: string;
  status?: 'IN_PROGRESS' | 'FINISHED' | 'ERROR';
  status_code?: string;
}

export interface CreateMediaParams {
  image_url?: string;
  video_url?: string;
  caption?: string;
  media_type?: 'IMAGE' | 'VIDEO' | 'CAROUSEL' | 'REELS' | 'STORIES';
  is_carousel_item?: boolean;
  children?: string[];
  share_to_feed?: boolean;
  thumb_offset?: number;
  location_id?: string;
  user_tags?: UserTag[];
  product_tags?: ProductTag[];
}

export interface UserTag {
  username: string;
  x?: number;
  y?: number;
}

export interface ProductTag {
  product_id: string;
  x?: number;
  y?: number;
}

export interface PublishMediaParams {
  creation_id: string;
}

export interface MediaListResponse {
  data: InstagramMedia[];
  paging?: {
    cursors?: {
      before?: string;
      after?: string;
    };
    next?: string;
    previous?: string;
  };
}

export interface InsightsResponse {
  data: Insight[];
  paging?: {
    cursors?: {
      before?: string;
      after?: string;
    };
  };
}

export interface Insight {
  id: string;
  name: string;
  period: string;
  values: { value: number; end_time?: string }[];
  title: string;
  description: string;
}

export interface ScheduledPost {
  id: string;
  image_url?: string;
  video_url?: string;
  caption?: string;
  scheduled_time: string;
  status: 'pending' | 'published' | 'failed';
  created_at: string;
  media_type?: string;
  container_id?: string;
  error?: string;
}

export interface ScheduleQueueData {
  posts: ScheduledPost[];
}

// API Error Types
export interface InstagramError {
  error: {
    message: string;
    type: string;
    code: number;
    error_subcode?: number;
    fbtrace_id?: string;
  };
}
