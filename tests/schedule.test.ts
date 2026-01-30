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
    mkdirSync: vi.fn(),
  };
});

import {
  loadSchedule,
  saveSchedule,
  schedulePost,
  getPendingPosts,
  getAllScheduledPosts,
  getUpcomingPosts,
  updatePostStatus,
  removeScheduledPost,
  clearPostsByStatus,
  getScheduledPost,
} from '../src/lib/schedule.js';
import type { ScheduleQueueData, ScheduledPost } from '../src/lib/types.js';

describe('Schedule Module', () => {
  const mockExistsSync = vi.mocked(fs.existsSync);
  const mockReadFileSync = vi.mocked(fs.readFileSync);
  const mockWriteFileSync = vi.mocked(fs.writeFileSync);
  const mockMkdirSync = vi.mocked(fs.mkdirSync);

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.HOME = '/home/testuser';
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('loadSchedule', () => {
    it('should return empty schedule if file does not exist', () => {
      mockExistsSync.mockReturnValue(false);

      const schedule = loadSchedule();

      expect(schedule).toEqual({ posts: [] });
    });

    it('should load schedule from file', () => {
      const mockData: ScheduleQueueData = {
        posts: [
          {
            id: 'post_1',
            image_url: 'https://example.com/image.jpg',
            caption: 'Test',
            scheduled_time: '2024-12-25T10:00:00Z',
            status: 'pending',
            created_at: '2024-01-01T00:00:00Z',
          },
        ],
      };

      mockExistsSync.mockReturnValue(true);
      mockReadFileSync.mockReturnValue(JSON.stringify(mockData));

      const schedule = loadSchedule();

      expect(schedule.posts).toHaveLength(1);
      expect(schedule.posts[0].id).toBe('post_1');
    });

    it('should return empty schedule on parse error', () => {
      mockExistsSync.mockReturnValue(true);
      mockReadFileSync.mockReturnValue('invalid json');

      const schedule = loadSchedule();

      expect(schedule).toEqual({ posts: [] });
    });
  });

  describe('saveSchedule', () => {
    it('should create directory if it does not exist', () => {
      mockExistsSync.mockReturnValue(false);

      saveSchedule({ posts: [] });

      expect(mockMkdirSync).toHaveBeenCalledWith(
        expect.stringContaining('instagram'),
        expect.objectContaining({ recursive: true, mode: 0o700 })
      );
    });

    it('should write schedule to file', () => {
      mockExistsSync.mockReturnValue(true);

      const data: ScheduleQueueData = { posts: [] };
      saveSchedule(data);

      expect(mockWriteFileSync).toHaveBeenCalledWith(
        expect.stringContaining('schedule.json'),
        JSON.stringify(data, null, 2),
        expect.objectContaining({ mode: 0o600 })
      );
    });
  });

  describe('schedulePost', () => {
    it('should add post to schedule', () => {
      mockExistsSync.mockReturnValue(false);

      const post = schedulePost({
        imageUrl: 'https://example.com/image.jpg',
        caption: 'Test caption',
        scheduledTime: new Date('2024-12-25T10:00:00Z'),
      });

      expect(post.id).toBeTruthy();
      expect(post.image_url).toBe('https://example.com/image.jpg');
      expect(post.caption).toBe('Test caption');
      expect(post.status).toBe('pending');
      expect(post.scheduled_time).toBe('2024-12-25T10:00:00.000Z');
    });

    it('should accept string scheduled time', () => {
      mockExistsSync.mockReturnValue(false);

      const post = schedulePost({
        imageUrl: 'https://example.com/image.jpg',
        scheduledTime: '2024-12-25T10:00:00Z',
      });

      expect(post.scheduled_time).toBe('2024-12-25T10:00:00Z');
    });

    it('should generate unique IDs', () => {
      mockExistsSync.mockReturnValue(false);

      const post1 = schedulePost({
        imageUrl: 'https://example.com/1.jpg',
        scheduledTime: new Date(),
      });

      const post2 = schedulePost({
        imageUrl: 'https://example.com/2.jpg',
        scheduledTime: new Date(),
      });

      expect(post1.id).not.toBe(post2.id);
    });
  });

  describe('getPendingPosts', () => {
    it('should return posts that are due', () => {
      const pastDate = new Date(Date.now() - 1000).toISOString();
      const futureDate = new Date(Date.now() + 100000).toISOString();

      const mockData: ScheduleQueueData = {
        posts: [
          { id: '1', scheduled_time: pastDate, status: 'pending', created_at: '' },
          { id: '2', scheduled_time: futureDate, status: 'pending', created_at: '' },
          { id: '3', scheduled_time: pastDate, status: 'published', created_at: '' },
        ],
      };

      mockExistsSync.mockReturnValue(true);
      mockReadFileSync.mockReturnValue(JSON.stringify(mockData));

      const pending = getPendingPosts();

      expect(pending).toHaveLength(1);
      expect(pending[0].id).toBe('1');
    });
  });

  describe('getAllScheduledPosts', () => {
    it('should return all posts sorted by time', () => {
      const mockData: ScheduleQueueData = {
        posts: [
          { id: '2', scheduled_time: '2024-12-26T10:00:00Z', status: 'pending', created_at: '' },
          { id: '1', scheduled_time: '2024-12-25T10:00:00Z', status: 'pending', created_at: '' },
          { id: '3', scheduled_time: '2024-12-27T10:00:00Z', status: 'published', created_at: '' },
        ],
      };

      mockExistsSync.mockReturnValue(true);
      mockReadFileSync.mockReturnValue(JSON.stringify(mockData));

      const all = getAllScheduledPosts();

      expect(all).toHaveLength(3);
      expect(all[0].id).toBe('1');
      expect(all[1].id).toBe('2');
      expect(all[2].id).toBe('3');
    });
  });

  describe('getUpcomingPosts', () => {
    it('should return only pending posts sorted by time', () => {
      const mockData: ScheduleQueueData = {
        posts: [
          { id: '2', scheduled_time: '2024-12-26T10:00:00Z', status: 'pending', created_at: '' },
          { id: '1', scheduled_time: '2024-12-25T10:00:00Z', status: 'pending', created_at: '' },
          { id: '3', scheduled_time: '2024-12-27T10:00:00Z', status: 'published', created_at: '' },
        ],
      };

      mockExistsSync.mockReturnValue(true);
      mockReadFileSync.mockReturnValue(JSON.stringify(mockData));

      const upcoming = getUpcomingPosts();

      expect(upcoming).toHaveLength(2);
      expect(upcoming[0].id).toBe('1');
      expect(upcoming[1].id).toBe('2');
    });
  });

  describe('updatePostStatus', () => {
    it('should update post status', () => {
      const mockData: ScheduleQueueData = {
        posts: [
          { id: '1', scheduled_time: '', status: 'pending', created_at: '' },
        ],
      };

      mockExistsSync.mockReturnValue(true);
      mockReadFileSync.mockReturnValue(JSON.stringify(mockData));

      const updated = updatePostStatus('1', 'published');

      expect(updated?.status).toBe('published');
      expect(mockWriteFileSync).toHaveBeenCalled();
    });

    it('should add extra fields', () => {
      const mockData: ScheduleQueueData = {
        posts: [
          { id: '1', scheduled_time: '', status: 'pending', created_at: '' },
        ],
      };

      mockExistsSync.mockReturnValue(true);
      mockReadFileSync.mockReturnValue(JSON.stringify(mockData));

      const updated = updatePostStatus('1', 'failed', { error: 'API Error' });

      expect(updated?.status).toBe('failed');
      expect(updated?.error).toBe('API Error');
    });

    it('should return null for non-existent post', () => {
      mockExistsSync.mockReturnValue(true);
      mockReadFileSync.mockReturnValue(JSON.stringify({ posts: [] }));

      const updated = updatePostStatus('nonexistent', 'published');

      expect(updated).toBeNull();
    });
  });

  describe('removeScheduledPost', () => {
    it('should remove post from schedule', () => {
      const mockData: ScheduleQueueData = {
        posts: [
          { id: '1', scheduled_time: '', status: 'pending', created_at: '' },
          { id: '2', scheduled_time: '', status: 'pending', created_at: '' },
        ],
      };

      mockExistsSync.mockReturnValue(true);
      mockReadFileSync.mockReturnValue(JSON.stringify(mockData));

      const result = removeScheduledPost('1');

      expect(result).toBe(true);
      expect(mockWriteFileSync).toHaveBeenCalled();
    });

    it('should return false for non-existent post', () => {
      mockExistsSync.mockReturnValue(true);
      mockReadFileSync.mockReturnValue(JSON.stringify({ posts: [] }));

      const result = removeScheduledPost('nonexistent');

      expect(result).toBe(false);
    });
  });

  describe('clearPostsByStatus', () => {
    it('should clear posts with given status', () => {
      const mockData: ScheduleQueueData = {
        posts: [
          { id: '1', scheduled_time: '', status: 'pending', created_at: '' },
          { id: '2', scheduled_time: '', status: 'published', created_at: '' },
          { id: '3', scheduled_time: '', status: 'published', created_at: '' },
        ],
      };

      mockExistsSync.mockReturnValue(true);
      mockReadFileSync.mockReturnValue(JSON.stringify(mockData));

      const count = clearPostsByStatus('published');

      expect(count).toBe(2);
    });

    it('should return 0 if no posts match', () => {
      const mockData: ScheduleQueueData = {
        posts: [
          { id: '1', scheduled_time: '', status: 'pending', created_at: '' },
        ],
      };

      mockExistsSync.mockReturnValue(true);
      mockReadFileSync.mockReturnValue(JSON.stringify(mockData));

      const count = clearPostsByStatus('failed');

      expect(count).toBe(0);
    });
  });

  describe('getScheduledPost', () => {
    it('should return post by ID', () => {
      const mockData: ScheduleQueueData = {
        posts: [
          { id: '1', scheduled_time: '', status: 'pending', created_at: '', caption: 'Test' },
        ],
      };

      mockExistsSync.mockReturnValue(true);
      mockReadFileSync.mockReturnValue(JSON.stringify(mockData));

      const post = getScheduledPost('1');

      expect(post).not.toBeNull();
      expect(post?.caption).toBe('Test');
    });

    it('should return null for non-existent post', () => {
      mockExistsSync.mockReturnValue(true);
      mockReadFileSync.mockReturnValue(JSON.stringify({ posts: [] }));

      const post = getScheduledPost('nonexistent');

      expect(post).toBeNull();
    });
  });
});
