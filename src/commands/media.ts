import { Command } from 'commander';
import { createClientAsync } from '../lib/client.js';
import { printOutput, printError } from '../lib/output.js';
import type { OutputFormat } from '../lib/output.js';

export function createMediaCommand(): Command {
  const media = new Command('media').description('Media operations - upload, status');

  // Upload media (create container)
  media
    .command('upload')
    .description('Upload media and get container ID (first step in publishing)')
    .requiredOption('-i, --image <url>', 'Image URL (must be publicly accessible)')
    .option('-c, --caption <text>', 'Post caption')
    .option('--carousel', 'Mark as carousel item')
    .option('--format <format>', 'Output format (json/table)', 'json')
    .action(async (options) => {
      try {
        const client = await createClientAsync();
        const userId = await client.getUserId();

        console.log('Creating media container...');
        
        const container = await client.createMediaContainer(userId, {
          image_url: options.image,
          caption: options.carousel ? undefined : options.caption,
          is_carousel_item: options.carousel,
        });

        console.log('\n✅ Media container created!\n');
        console.log(`Container ID: ${container.id}`);
        console.log('\nNext steps:');
        console.log(`  1. Check status: instagram media status ${container.id}`);
        console.log(`  2. Publish:      instagram media publish ${container.id}`);

        if (options.format === 'json') {
          console.log('');
          printOutput(container, 'json');
        }
      } catch (error) {
        printError((error as Error).message);
        process.exit(1);
      }
    });

  // Upload video
  media
    .command('upload-video')
    .description('Upload video and get container ID')
    .requiredOption('-v, --video <url>', 'Video URL (must be publicly accessible)')
    .option('-c, --caption <text>', 'Post caption')
    .option('--type <type>', 'Media type (VIDEO or REELS)', 'REELS')
    .option('--thumb-offset <ms>', 'Thumbnail offset in milliseconds')
    .option('--carousel', 'Mark as carousel item')
    .option('--format <format>', 'Output format (json/table)', 'json')
    .action(async (options) => {
      try {
        const client = await createClientAsync();
        const userId = await client.getUserId();

        console.log('Creating video container...');
        console.log('(Video processing may take several minutes)\n');
        
        const container = await client.createMediaContainer(userId, {
          video_url: options.video,
          caption: options.carousel ? undefined : options.caption,
          media_type: options.type as 'VIDEO' | 'REELS',
          thumb_offset: options.thumbOffset ? parseInt(options.thumbOffset) : undefined,
          is_carousel_item: options.carousel,
        });

        console.log('✅ Video container created!\n');
        console.log(`Container ID: ${container.id}`);
        console.log('\nVideo is being processed. This may take several minutes.');
        console.log(`Check status: instagram media status ${container.id}`);

        if (options.format === 'json') {
          console.log('');
          printOutput(container, 'json');
        }
      } catch (error) {
        printError((error as Error).message);
        process.exit(1);
      }
    });

  // Create carousel
  media
    .command('carousel')
    .description('Create a carousel post with multiple images/videos')
    .requiredOption('--items <ids>', 'Comma-separated container IDs of carousel items')
    .option('-c, --caption <text>', 'Carousel caption')
    .option('--format <format>', 'Output format (json/table)', 'json')
    .action(async (options) => {
      try {
        const client = await createClientAsync();
        const userId = await client.getUserId();

        const itemIds = options.items.split(',').map((id: string) => id.trim());

        if (itemIds.length < 2) {
          printError('Carousel must have at least 2 items');
          process.exit(1);
          return;
        }

        if (itemIds.length > 10) {
          printError('Carousel cannot have more than 10 items');
          process.exit(1);
          return;
        }

        console.log(`Creating carousel with ${itemIds.length} items...`);
        
        const container = await client.createMediaContainer(userId, {
          media_type: 'CAROUSEL',
          children: itemIds,
          caption: options.caption,
        });

        console.log('\n✅ Carousel container created!\n');
        console.log(`Container ID: ${container.id}`);
        console.log('\nNext steps:');
        console.log(`  1. Wait a few seconds for processing`);
        console.log(`  2. Publish: instagram media publish ${container.id}`);

        if (options.format === 'json') {
          console.log('');
          printOutput(container, 'json');
        }
      } catch (error) {
        printError((error as Error).message);
        process.exit(1);
      }
    });

  // Check container status
  media
    .command('status <containerId>')
    .description('Check the processing status of a media container')
    .option('--wait', 'Wait for processing to complete')
    .option('--format <format>', 'Output format (json/table)', 'json')
    .action(async (containerId, options) => {
      try {
        const client = await createClientAsync();

        if (options.wait) {
          console.log('Waiting for media processing...');
          const container = await client.waitForContainer(containerId, {
            maxAttempts: 60,
            intervalMs: 5000,
          });
          console.log('\n✅ Media processing complete!\n');
          printOutput(container, options.format as OutputFormat);
        } else {
          const container = await client.getContainerStatus(containerId);
          
          const statusEmoji = container.status === 'FINISHED' ? '✅' : 
                              container.status === 'ERROR' ? '❌' : '⏳';
          
          console.log(`\n${statusEmoji} Container Status: ${container.status || 'PROCESSING'}\n`);
          
          if (container.status === 'FINISHED') {
            console.log(`Ready to publish: instagram media publish ${containerId}`);
          } else if (container.status === 'ERROR') {
            console.log(`Error: ${container.status_code || 'Unknown error'}`);
          } else {
            console.log('Still processing. Check again in a few seconds.');
            console.log(`Or wait: instagram media status ${containerId} --wait`);
          }

          if (options.format === 'json') {
            console.log('');
            printOutput(container, 'json');
          }
        }
      } catch (error) {
        printError((error as Error).message);
        process.exit(1);
      }
    });

  // Publish container
  media
    .command('publish <containerId>')
    .description('Publish a media container')
    .option('--format <format>', 'Output format (json/table)', 'json')
    .action(async (containerId, options) => {
      try {
        const client = await createClientAsync();
        const userId = await client.getUserId();

        console.log('Publishing media...');
        
        const post = await client.publishMedia(userId, containerId);

        console.log('\n✅ Media published successfully!\n');
        printOutput(post, options.format as OutputFormat);
      } catch (error) {
        printError((error as Error).message);
        process.exit(1);
      }
    });

  return media;
}
