import { describe, it, expect, vi, beforeEach } from 'vitest';

describe('Commands', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Auth Command', () => {
    it('should create auth command with subcommands', async () => {
      const { createAuthCommand } = await import('../src/commands/auth.js');
      const authCmd = createAuthCommand();

      expect(authCmd.name()).toBe('auth');
      expect(authCmd.commands.length).toBeGreaterThan(0);

      const subcommandNames = authCmd.commands.map(c => c.name());
      expect(subcommandNames).toContain('login');
      expect(subcommandNames).toContain('logout');
      expect(subcommandNames).toContain('status');
      expect(subcommandNames).toContain('setup');
      expect(subcommandNames).toContain('refresh');
    });

    it('login command should have manual option', async () => {
      const { createAuthCommand } = await import('../src/commands/auth.js');
      const authCmd = createAuthCommand();
      const loginCmd = authCmd.commands.find(c => c.name() === 'login');

      expect(loginCmd).toBeDefined();
      const options = loginCmd!.options;
      const manualOption = options.find(o => o.long === '--manual');
      expect(manualOption).toBeDefined();
    });

    it('login command should have port option', async () => {
      const { createAuthCommand } = await import('../src/commands/auth.js');
      const authCmd = createAuthCommand();
      const loginCmd = authCmd.commands.find(c => c.name() === 'login');

      const options = loginCmd!.options;
      const portOption = options.find(o => o.long === '--port');
      expect(portOption).toBeDefined();
    });

    it('status command should have format option', async () => {
      const { createAuthCommand } = await import('../src/commands/auth.js');
      const authCmd = createAuthCommand();
      const statusCmd = authCmd.commands.find(c => c.name() === 'status');

      const options = statusCmd!.options;
      const formatOption = options.find(o => o.long === '--format');
      expect(formatOption).toBeDefined();
    });
  });

  describe('Posts Command', () => {
    it('should create posts command with subcommands', async () => {
      const { createPostsCommand } = await import('../src/commands/posts.js');
      const postsCmd = createPostsCommand();

      expect(postsCmd.name()).toBe('posts');

      const subcommandNames = postsCmd.commands.map(c => c.name());
      expect(subcommandNames).toContain('list');
      expect(subcommandNames).toContain('get');
      expect(subcommandNames).toContain('create');
      expect(subcommandNames).toContain('schedule');
      expect(subcommandNames).toContain('scheduled');
      expect(subcommandNames).toContain('cancel');
      expect(subcommandNames).toContain('publish-scheduled');
    });

    it('list command should have limit and format options', async () => {
      const { createPostsCommand } = await import('../src/commands/posts.js');
      const postsCmd = createPostsCommand();
      const listCmd = postsCmd.commands.find(c => c.name() === 'list');

      const options = listCmd!.options;
      expect(options.find(o => o.long === '--limit')).toBeDefined();
      expect(options.find(o => o.long === '--format')).toBeDefined();
    });

    it('create command should require image option', async () => {
      const { createPostsCommand } = await import('../src/commands/posts.js');
      const postsCmd = createPostsCommand();
      const createCmd = postsCmd.commands.find(c => c.name() === 'create');

      const options = createCmd!.options;
      const imageOption = options.find(o => o.long === '--image');
      expect(imageOption).toBeDefined();
      expect(imageOption!.required).toBe(true);
    });

    it('schedule command should require image and time options', async () => {
      const { createPostsCommand } = await import('../src/commands/posts.js');
      const postsCmd = createPostsCommand();
      const scheduleCmd = postsCmd.commands.find(c => c.name() === 'schedule');

      const options = scheduleCmd!.options;
      const imageOption = options.find(o => o.long === '--image');
      const timeOption = options.find(o => o.long === '--time');
      expect(imageOption?.required).toBe(true);
      expect(timeOption?.required).toBe(true);
    });
  });

  describe('Media Command', () => {
    it('should create media command with subcommands', async () => {
      const { createMediaCommand } = await import('../src/commands/media.js');
      const mediaCmd = createMediaCommand();

      expect(mediaCmd.name()).toBe('media');

      const subcommandNames = mediaCmd.commands.map(c => c.name());
      expect(subcommandNames).toContain('upload');
      expect(subcommandNames).toContain('upload-video');
      expect(subcommandNames).toContain('carousel');
      expect(subcommandNames).toContain('status');
      expect(subcommandNames).toContain('publish');
    });

    it('upload command should require image option', async () => {
      const { createMediaCommand } = await import('../src/commands/media.js');
      const mediaCmd = createMediaCommand();
      const uploadCmd = mediaCmd.commands.find(c => c.name() === 'upload');

      const options = uploadCmd!.options;
      const imageOption = options.find(o => o.long === '--image');
      expect(imageOption?.required).toBe(true);
    });

    it('status command should have wait option', async () => {
      const { createMediaCommand } = await import('../src/commands/media.js');
      const mediaCmd = createMediaCommand();
      const statusCmd = mediaCmd.commands.find(c => c.name() === 'status');

      const options = statusCmd!.options;
      expect(options.find(o => o.long === '--wait')).toBeDefined();
    });

    it('carousel command should require items option', async () => {
      const { createMediaCommand } = await import('../src/commands/media.js');
      const mediaCmd = createMediaCommand();
      const carouselCmd = mediaCmd.commands.find(c => c.name() === 'carousel');

      const options = carouselCmd!.options;
      const itemsOption = options.find(o => o.long === '--items');
      expect(itemsOption?.required).toBe(true);
    });
  });

  describe('Account Command', () => {
    it('should create account command with info subcommand', async () => {
      const { createAccountCommand } = await import('../src/commands/account.js');
      const accountCmd = createAccountCommand();

      expect(accountCmd.name()).toBe('account');

      const subcommandNames = accountCmd.commands.map(c => c.name());
      expect(subcommandNames).toContain('info');
      expect(subcommandNames).toContain('get');
    });

    it('info command should have format option', async () => {
      const { createAccountCommand } = await import('../src/commands/account.js');
      const accountCmd = createAccountCommand();
      const infoCmd = accountCmd.commands.find(c => c.name() === 'info');

      const options = infoCmd!.options;
      expect(options.find(o => o.long === '--format')).toBeDefined();
    });
  });

  describe('Main Program', () => {
    it('should have all command groups defined', async () => {
      // Verify command creators are exported and work
      const { createAuthCommand } = await import('../src/commands/auth.js');
      const { createPostsCommand } = await import('../src/commands/posts.js');
      const { createMediaCommand } = await import('../src/commands/media.js');
      const { createAccountCommand } = await import('../src/commands/account.js');

      expect(createAuthCommand()).toBeDefined();
      expect(createPostsCommand()).toBeDefined();
      expect(createMediaCommand()).toBeDefined();
      expect(createAccountCommand()).toBeDefined();
    });
  });
});
