import { Command } from 'commander';
import { createClientAsync } from '../lib/client.js';
import { printOutput, printError, formatNumber } from '../lib/output.js';
import type { OutputFormat } from '../lib/output.js';

export function createAccountCommand(): Command {
  const account = new Command('account').description('Account information');

  // Get account info
  account
    .command('info')
    .description('Get your Instagram account information')
    .option('--format <format>', 'Output format (json/table)', 'table')
    .action(async (options) => {
      try {
        const client = await createClientAsync();
        
        const user = await client.getMe([
          'id',
          'username',
          'name',
          'account_type',
          'profile_picture_url',
          'followers_count',
          'follows_count',
          'media_count',
          'biography',
          'website',
        ]);

        if (options.format === 'json') {
          printOutput(user, 'json');
          return;
        }

        console.log(`
┌─────────────────────────────────────────────────────────────────┐
│                     ACCOUNT INFORMATION                         │
└─────────────────────────────────────────────────────────────────┘

  Username:      @${user.username || 'Unknown'}
  Name:          ${user.name || 'Not set'}
  Account Type:  ${user.account_type || 'Unknown'}
  User ID:       ${user.id}
`);

        if (user.biography) {
          console.log(`  Biography:     ${user.biography}`);
        }

        if (user.website) {
          console.log(`  Website:       ${user.website}`);
        }

        console.log('');

        if (user.followers_count !== undefined || user.follows_count !== undefined || user.media_count !== undefined) {
          console.log('  Stats:');
          if (user.media_count !== undefined) {
            console.log(`    Posts:       ${formatNumber(user.media_count)}`);
          }
          if (user.followers_count !== undefined) {
            console.log(`    Followers:   ${formatNumber(user.followers_count)}`);
          }
          if (user.follows_count !== undefined) {
            console.log(`    Following:   ${formatNumber(user.follows_count)}`);
          }
          console.log('');
        }

        if (user.profile_picture_url) {
          console.log(`  Profile Pic:   ${user.profile_picture_url}\n`);
        }
      } catch (error) {
        printError((error as Error).message);
        process.exit(1);
      }
    });

  // Get user by ID
  account
    .command('get <userId>')
    .description('Get information about a specific user by ID')
    .option('--format <format>', 'Output format (json/table)', 'json')
    .action(async (userId, options) => {
      try {
        const client = await createClientAsync();
        
        const user = await client.getUser(userId, [
          'id',
          'username',
        ]);

        printOutput(user, options.format as OutputFormat);
      } catch (error) {
        printError((error as Error).message);
        process.exit(1);
      }
    });

  return account;
}
