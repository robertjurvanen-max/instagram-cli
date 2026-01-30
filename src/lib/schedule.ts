import * as fs from 'fs';
import * as path from 'path';
import type { ScheduledPost, ScheduleQueueData } from './types.js';

// Get the schedule queue file path
function getScheduleDir(): string {
  const homeDir = process.env.HOME || process.env.USERPROFILE || '';
  
  // Check for existing clawdbot directory
  const clawdbotDir = path.join(homeDir, '.clawdbot', 'instagram');
  if (fs.existsSync(path.join(homeDir, '.clawdbot'))) {
    return clawdbotDir;
  }

  // Check for existing moltbot directory
  const moltbotDir = path.join(homeDir, '.moltbot', 'instagram');
  if (fs.existsSync(path.join(homeDir, '.moltbot'))) {
    return moltbotDir;
  }

  // Default to clawdbot
  return clawdbotDir;
}

function getSchedulePath(): string {
  return path.join(getScheduleDir(), 'schedule.json');
}

/**
 * Generate a unique ID for scheduled posts
 */
function generateId(): string {
  return `post_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
}

/**
 * Load the schedule queue
 */
export function loadSchedule(): ScheduleQueueData {
  const schedulePath = getSchedulePath();
  
  if (!fs.existsSync(schedulePath)) {
    return { posts: [] };
  }

  try {
    const data = fs.readFileSync(schedulePath, 'utf-8');
    return JSON.parse(data) as ScheduleQueueData;
  } catch {
    return { posts: [] };
  }
}

/**
 * Save the schedule queue
 */
export function saveSchedule(data: ScheduleQueueData): void {
  const scheduleDir = getScheduleDir();

  // Ensure directory exists
  if (!fs.existsSync(scheduleDir)) {
    fs.mkdirSync(scheduleDir, { recursive: true, mode: 0o700 });
  }

  const schedulePath = getSchedulePath();
  fs.writeFileSync(schedulePath, JSON.stringify(data, null, 2), { mode: 0o600 });
}

/**
 * Add a post to the schedule
 */
export function schedulePost(params: {
  imageUrl?: string;
  videoUrl?: string;
  caption?: string;
  scheduledTime: Date | string;
  mediaType?: string;
}): ScheduledPost {
  const schedule = loadSchedule();

  const post: ScheduledPost = {
    id: generateId(),
    image_url: params.imageUrl,
    video_url: params.videoUrl,
    caption: params.caption,
    scheduled_time: params.scheduledTime instanceof Date 
      ? params.scheduledTime.toISOString() 
      : params.scheduledTime,
    status: 'pending',
    created_at: new Date().toISOString(),
    media_type: params.mediaType,
  };

  schedule.posts.push(post);
  saveSchedule(schedule);

  return post;
}

/**
 * Get all pending posts that should be published
 */
export function getPendingPosts(): ScheduledPost[] {
  const schedule = loadSchedule();
  const now = new Date();

  return schedule.posts.filter(
    post => post.status === 'pending' && new Date(post.scheduled_time) <= now
  );
}

/**
 * Get all scheduled posts
 */
export function getAllScheduledPosts(): ScheduledPost[] {
  const schedule = loadSchedule();
  return schedule.posts.sort(
    (a, b) => new Date(a.scheduled_time).getTime() - new Date(b.scheduled_time).getTime()
  );
}

/**
 * Get pending (not yet published) posts
 */
export function getUpcomingPosts(): ScheduledPost[] {
  const schedule = loadSchedule();
  return schedule.posts
    .filter(post => post.status === 'pending')
    .sort(
      (a, b) => new Date(a.scheduled_time).getTime() - new Date(b.scheduled_time).getTime()
    );
}

/**
 * Update a scheduled post's status
 */
export function updatePostStatus(
  postId: string,
  status: ScheduledPost['status'],
  extra?: { container_id?: string; error?: string }
): ScheduledPost | null {
  const schedule = loadSchedule();
  const postIndex = schedule.posts.findIndex(p => p.id === postId);

  if (postIndex === -1) {
    return null;
  }

  schedule.posts[postIndex] = {
    ...schedule.posts[postIndex],
    status,
    ...extra,
  };

  saveSchedule(schedule);
  return schedule.posts[postIndex];
}

/**
 * Remove a scheduled post
 */
export function removeScheduledPost(postId: string): boolean {
  const schedule = loadSchedule();
  const initialLength = schedule.posts.length;
  schedule.posts = schedule.posts.filter(p => p.id !== postId);

  if (schedule.posts.length < initialLength) {
    saveSchedule(schedule);
    return true;
  }

  return false;
}

/**
 * Clear all posts with a specific status
 */
export function clearPostsByStatus(status: ScheduledPost['status']): number {
  const schedule = loadSchedule();
  const initialLength = schedule.posts.length;
  schedule.posts = schedule.posts.filter(p => p.status !== status);
  
  const removed = initialLength - schedule.posts.length;
  if (removed > 0) {
    saveSchedule(schedule);
  }

  return removed;
}

/**
 * Get a specific scheduled post by ID
 */
export function getScheduledPost(postId: string): ScheduledPost | null {
  const schedule = loadSchedule();
  return schedule.posts.find(p => p.id === postId) || null;
}
