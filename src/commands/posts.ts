import { Command } from 'commander';
import { createClientAsync } from '../lib/client.js';
import { printOutput, printError, formatDate, truncate, formatNumber } from '../lib/output.js';
import {
  schedulePost,
  getUpcomingPosts,
  getAllScheduledPosts,
  removeScheduledPost,
  clearPostsByStatus,
  getScheduledPost,
} from '../lib/schedule.js';
import type { OutputFormat } from '../lib/output.js';

export function createPostsCommand(): Command {
  const posts = new Command('posts').description('Manage Instagram posts - list, create, schedule');

  // List posts
  posts
    .command('list')
    .description('List recent posts')
    .option('-l, --limit <number>', 'Number of posts to fetch', '10')
    .option('--after <cursor>', 'Pagination cursor for next page')
    .option('--format <format>', 'Output format (json/table)', 'table')
    .action(async (options) => {
      try {
        const client = await createClientAsync();
        const userId = await client.getUserId();
        
        const response = await client.listMedia(userId, {
          limit: parseInt(options.limit),
          after: options.after,
        });

        if (options.format === 'json') {
          printOutput(response, 'json');
          return;
        }

        if (response.data.length === 0) {
          console.log('No posts found.');
          return;
        }

        console.log(`\n📸 Your Recent Posts\n${'─'.repeat(50)}\n`);

        for (const post of response.data) {
          const typeEmoji = post.media_type === 'VIDEO' ? '🎬' : 
                           post.media_type === 'CAROUSEL_ALBUM' ? '🖼️' : '📷';
          
          console.log(`${typeEmoji} ${post.id}`);
          console.log(`   Type:      ${post.media_type}`);
          if (post.caption) {
            console.log(`   Caption:   ${truncate(post.caption, 60)}`);
          }
          if (post.timestamp) {
            console.log(`   Posted:    ${formatDate(post.timestamp)}`);
          }
          if (post.like_count !== undefined) {
            console.log(`   Likes:     ${formatNumber(post.like_count)}`);
          }
          if (post.comments_count !== undefined) {
            console.log(`   Comments:  ${formatNumber(post.comments_count)}`);
          }
          if (post.permalink) {
            console.log(`   Link:      ${post.permalink}`);
          }
          console.log('');
        }

        if (response.paging?.cursors?.after) {
          console.log(`Next page: instagram posts list --after "${response.paging.cursors.after}"`);
        }
      } catch (error) {
        printError((error as Error).message);
        process.exit(1);
      }
    });

  // Get single post
  posts
    .command('get <postId>')
    .description('Get details of a specific post')
    .option('--format <format>', 'Output format (json/table)', 'json')
    .action(async (postId, options) => {
      try {
        const client = await createClientAsync();
        const post = await client.getMedia(postId);

        printOutput(post, options.format as OutputFormat);
      } catch (error) {
        printError((error as Error).message);
        process.exit(1);
      }
    });

  // Create post
  posts
    .command('create')
    .description('Create a new post')
    .requiredOption('-i, --image <url>', 'Image URL (must be publicly accessible)')
    .option('-c, --caption <text>', 'Post caption')
    .option('--format <format>', 'Output format (json/table)', 'json')
    .action(async (options) => {
      try {
        const client = await createClientAsync();
        const userId = await client.getUserId();

        console.log('Creating post...');
        console.log('  Image URL:', options.image);
        if (options.caption) {
          console.log('  Caption:', truncate(options.caption, 50));
        }

        // Create media container
        console.log('\n1. Creating media container...');
        const container = await client.createMediaContainer(userId, {
          image_url: options.image,
          caption: options.caption,
        });
        console.log(`   Container ID: ${container.id}`);

        // Wait for processing
        console.log('\n2. Waiting for media processing...');
        await new Promise(resolve => setTimeout(resolve, 10000));

        // Publish
        console.log('\n3. Publishing post...');
        const post = await client.publishMedia(userId, container.id);

        console.log('\n✅ Post published successfully!\n');
        printOutput(post, options.format as OutputFormat);
      } catch (error) {
        printError((error as Error).message);
        process.exit(1);
      }
    });

  // Schedule post
  posts
    .command('schedule')
    .description('Schedule a post for later')
    .requiredOption('-i, --image <url>', 'Image URL (must be publicly accessible)')
    .requiredOption('-t, --time <datetime>', 'Scheduled time (ISO format or natural language)')
    .option('-c, --caption <text>', 'Post caption')
    .option('--format <format>', 'Output format (json/table)', 'json')
    .action(async (options) => {
      try {
        // Parse the time
        let scheduledTime: Date;
        
        // Try ISO format first
        const parsed = new Date(options.time);
        if (!isNaN(parsed.getTime())) {
          scheduledTime = parsed;
        } else {
          // Try relative time (e.g., "+1h", "+30m", "tomorrow 9am")
          printError(`Invalid time format: ${options.time}`);
          console.log('\nExamples of valid formats:');
          console.log('  2024-12-25T10:00:00');
          console.log('  2024-12-25 10:00');
          console.log('  Dec 25, 2024 10:00 AM');
          process.exit(1);
          return;
        }

        if (scheduledTime <= new Date()) {
          printError('Scheduled time must be in the future');
          process.exit(1);
          return;
        }

        const post = schedulePost({
          imageUrl: options.image,
          caption: options.caption,
          scheduledTime,
          mediaType: 'IMAGE',
        });

        console.log('\n✅ Post scheduled successfully!\n');
        console.log(`  ID:         ${post.id}`);
        console.log(`  Scheduled:  ${formatDate(post.scheduled_time)}`);
        console.log(`  Image:      ${post.image_url}`);
        if (post.caption) {
          console.log(`  Caption:    ${truncate(post.caption, 50)}`);
        }
        console.log(`\nNote: You'll need to run a cron job or background process to publish`);
        console.log(`scheduled posts. Check: instagram posts publish-scheduled`);

        if (options.format === 'json') {
          console.log('');
          printOutput(post, 'json');
        }
      } catch (error) {
        printError((error as Error).message);
        process.exit(1);
      }
    });

  // List scheduled posts
  posts
    .command('scheduled')
    .description('List all scheduled posts')
    .option('--all', 'Show all posts including published and failed')
    .option('--format <format>', 'Output format (json/table)', 'table')
    .action(async (options) => {
      try {
        const scheduledPosts = options.all ? getAllScheduledPosts() : getUpcomingPosts();

        if (options.format === 'json') {
          printOutput(scheduledPosts, 'json');
          return;
        }

        if (scheduledPosts.length === 0) {
          console.log('No scheduled posts found.');
          return;
        }

        console.log(`\n📅 Scheduled Posts\n${'─'.repeat(50)}\n`);

        for (const post of scheduledPosts) {
          const statusEmoji = post.status === 'pending' ? '⏳' : 
                              post.status === 'published' ? '✅' : '❌';
          
          console.log(`${statusEmoji} ${post.id}`);
          console.log(`   Status:     ${post.status}`);
          console.log(`   Scheduled:  ${formatDate(post.scheduled_time)}`);
          if (post.image_url) {
            console.log(`   Image:      ${truncate(post.image_url, 50)}`);
          }
          if (post.caption) {
            console.log(`   Caption:    ${truncate(post.caption, 50)}`);
          }
          if (post.error) {
            console.log(`   Error:      ${post.error}`);
          }
          console.log('');
        }
      } catch (error) {
        printError((error as Error).message);
        process.exit(1);
      }
    });

  // Cancel scheduled post
  posts
    .command('cancel <postId>')
    .description('Cancel a scheduled post')
    .action(async (postId) => {
      try {
        const post = getScheduledPost(postId);
        
        if (!post) {
          printError(`Scheduled post not found: ${postId}`);
          process.exit(1);
          return;
        }

        if (post.status !== 'pending') {
          printError(`Cannot cancel post with status: ${post.status}`);
          process.exit(1);
          return;
        }

        const removed = removeScheduledPost(postId);
        
        if (removed) {
          console.log(`✅ Scheduled post cancelled: ${postId}`);
        } else {
          printError('Failed to cancel post');
          process.exit(1);
        }
      } catch (error) {
        printError((error as Error).message);
        process.exit(1);
      }
    });

  // Publish scheduled posts (for cron/background job)
  posts
    .command('publish-scheduled')
    .description('Publish all pending scheduled posts that are due')
    .option('--dry-run', 'Show what would be published without actually publishing')
    .action(async (options) => {
      try {
        const { getPendingPosts, updatePostStatus } = await import('../lib/schedule.js');
        const pendingPosts = getPendingPosts();

        if (pendingPosts.length === 0) {
          console.log('No posts due for publishing.');
          return;
        }

        console.log(`Found ${pendingPosts.length} post(s) to publish...\n`);

        if (options.dryRun) {
          console.log('DRY RUN - Would publish:\n');
          for (const post of pendingPosts) {
            console.log(`  • ${post.id} (scheduled for ${formatDate(post.scheduled_time)})`);
          }
          return;
        }

        const client = await createClientAsync();
        const userId = await client.getUserId();

        for (const post of pendingPosts) {
          console.log(`Publishing: ${post.id}`);
          
          try {
            // Create container
            const container = await client.createMediaContainer(userId, {
              image_url: post.image_url,
              video_url: post.video_url,
              caption: post.caption,
            });

            updatePostStatus(post.id, 'pending', { container_id: container.id });

            // Wait for processing
            await new Promise(resolve => setTimeout(resolve, 10000));

            // Publish
            await client.publishMedia(userId, container.id);

            updatePostStatus(post.id, 'published');
            console.log(`  ✅ Published successfully`);
          } catch (error) {
            const errorMsg = (error as Error).message;
            updatePostStatus(post.id, 'failed', { error: errorMsg });
            console.log(`  ❌ Failed: ${errorMsg}`);
          }
        }
      } catch (error) {
        printError((error as Error).message);
        process.exit(1);
      }
    });

  // Clear published/failed posts from schedule
  posts
    .command('clear-history')
    .description('Clear published or failed posts from schedule history')
    .option('--status <status>', 'Status to clear (published/failed)', 'published')
    .action(async (options) => {
      try {
        const status = options.status as 'published' | 'failed';
        
        if (status !== 'published' && status !== 'failed') {
          printError('Status must be "published" or "failed"');
          process.exit(1);
          return;
        }

        const count = clearPostsByStatus(status);
        console.log(`Cleared ${count} ${status} post(s) from history.`);
      } catch (error) {
        printError((error as Error).message);
        process.exit(1);
      }
    });

  return posts;
}
