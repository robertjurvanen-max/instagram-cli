import { Command } from 'commander';
import { createClientAsync } from '../lib/client.js';
import { printOutput, printError } from '../lib/output.js';
import {
  performOAuthLogin,
  loadTokens,
  deleteTokens,
  isTokenExpired,
  isTokenExpiringSoon,
  refreshAccessToken,
  saveTokens,
  generateState,
  buildAuthorizationUrl,
  exchangeCodeForToken,
  getLongLivedToken,
  type OAuthConfig,
} from '../lib/oauth.js';
import * as readline from 'readline';

const SETUP_GUIDE = `
┌─────────────────────────────────────────────────────────────────┐
│                  INSTAGRAM CLI - OAUTH SETUP                    │
└─────────────────────────────────────────────────────────────────┘

To use this CLI, you need to create a Facebook App with Instagram access.
This is a one-time setup that takes about 5-10 minutes.

STEP 1: Create a Facebook App
─────────────────────────────
  1. Go to: https://developers.facebook.com/apps/
  2. Click "Create App"
  3. Select "Business" or "Consumer" app type
  4. Enter app name (e.g., "My Instagram CLI")
  5. After creation, add the "Instagram" product

STEP 2: Configure Instagram Basic Display
─────────────────────────────────────────
  1. In your app, go to "Instagram" > "Basic Display"
  2. Click "Create New App"
  3. Add OAuth Redirect URI: http://localhost:4001/callback
  4. Add a Deauthorize Callback URL (can be any valid URL)
  5. Add a Data Deletion Request URL (can be any valid URL)

STEP 3: Get Your Credentials
────────────────────────────
  From Instagram Basic Display settings, copy:
  • Instagram App ID
  • Instagram App Secret

STEP 4: Configure the CLI
─────────────────────────
  Option A - Environment variables:
    export INSTAGRAM_CLIENT_ID="your_app_id"
    export INSTAGRAM_CLIENT_SECRET="your_app_secret"

  Option B - Clawdbot config (~/.clawdbot/clawdbot.json):
    {
      "skills": {
        "entries": {
          "instagram": {
            "enabled": true,
            "env": {
              "INSTAGRAM_CLIENT_ID": "your_app_id",
              "INSTAGRAM_CLIENT_SECRET": "your_app_secret"
            }
          }
        }
      }
    }

STEP 5: Add Test Users (Required for Development)
─────────────────────────────────────────────────
  1. Go to "Roles" > "Instagram Testers"
  2. Add your Instagram account as a tester
  3. Log in to Instagram and accept the tester invite:
     Instagram > Settings > Apps and Websites > Tester Invites

STEP 6: Login
─────────────
  Run: instagram auth login

  This will:
  • Open your browser to Instagram
  • Ask you to authorize the app
  • Save your tokens securely (valid for 60 days)

────────────────────────────────────────────────────────────────────
Need help? Visit: https://developers.facebook.com/docs/instagram-basic-display-api/
`;

const LOGIN_INSTRUCTIONS = `
┌─────────────────────────────────────────────────────────────────┐
│                     INSTAGRAM CLI LOGIN                         │
└─────────────────────────────────────────────────────────────────┘

Before you can login, you need to set up OAuth credentials.

Quick Setup:
────────────
1. Go to: https://developers.facebook.com/apps/
2. Create a Facebook App with Instagram Basic Display
3. Add redirect URI: http://localhost:4001/callback
4. Set your credentials:

   export INSTAGRAM_CLIENT_ID="your_app_id"
   export INSTAGRAM_CLIENT_SECRET="your_app_secret"

5. Run this command again: instagram auth login

For detailed instructions, run: instagram auth setup
`;

function getOAuthConfig(): OAuthConfig {
  const clientId = process.env.INSTAGRAM_CLIENT_ID;
  const clientSecret = process.env.INSTAGRAM_CLIENT_SECRET;

  if (!clientId) {
    console.log(LOGIN_INSTRUCTIONS);
    throw new Error('INSTAGRAM_CLIENT_ID not configured');
  }

  if (!clientSecret) {
    console.log(LOGIN_INSTRUCTIONS);
    throw new Error('INSTAGRAM_CLIENT_SECRET not configured');
  }

  return {
    clientId,
    clientSecret,
    port: parseInt(process.env.INSTAGRAM_OAUTH_PORT || '4001'),
    scopes: process.env.INSTAGRAM_SCOPES?.split(',') || [
      'instagram_business_basic',
      'instagram_business_content_publish',
    ],
  };
}

export function createAuthCommand(): Command {
  const auth = new Command('auth').description('Authentication commands - login, logout, status');

  // Setup Guide
  auth
    .command('setup')
    .description('Show step-by-step OAuth setup instructions')
    .action(() => {
      console.log(SETUP_GUIDE);
    });

  // OAuth Login
  auth
    .command('login')
    .description('Login to Instagram using OAuth (opens browser)')
    .option('--port <port>', 'Local callback server port', '4001')
    .option('--manual', 'Manual mode: copy code from redirect URL (for remote/headless setups)')
    .action(async (options) => {
      try {
        // Check for existing valid tokens
        const existingTokens = loadTokens();
        if (existingTokens && !isTokenExpired(existingTokens)) {
          console.log(`
┌─────────────────────────────────────────────────────────────────┐
│                    ALREADY LOGGED IN                            │
└─────────────────────────────────────────────────────────────────┘

You are already authenticated with Instagram.

Options:
  • Check status:  instagram auth status
  • Log out:       instagram auth logout
  • Test API:      instagram account info
`);
          return;
        }

        // Check if tokens exist but are expired
        if (existingTokens && isTokenExpired(existingTokens)) {
          console.log('Your session has expired. Starting new login...\n');
        }

        const config = {
          ...getOAuthConfig(),
          ...(options.port && { port: parseInt(options.port) }),
        };

        // Manual mode for remote setups
        if (options.manual) {
          const state = generateState();
          const authUrl = buildAuthorizationUrl(config, state);

          console.log(`
┌─────────────────────────────────────────────────────────────────┐
│                INSTAGRAM CLI LOGIN (Manual Mode)                │
└─────────────────────────────────────────────────────────────────┘

STEP 1: Open this URL in your browser (phone, laptop, anywhere):

${authUrl}

STEP 2: Sign in to Instagram and click "Authorize"

STEP 3: You'll see an ERROR PAGE - that's normal!
        Look at the URL bar in your browser. It looks like:

        http://localhost:4001/callback?code=abc123xyz#_
                                            ─────────
                                            ↑ COPY THIS PART (before #_)

STEP 4: Paste that code below.

`);

          const rl = readline.createInterface({
            input: process.stdin,
            output: process.stdout,
          });

          const code = await new Promise<string>((resolve) => {
            rl.question('Enter the code from the URL: ', (answer) => {
              rl.close();
              // Remove trailing #_ if present
              resolve(answer.trim().replace(/#_$/, ''));
            });
          });

          if (!code) {
            throw new Error('No code provided');
          }

          console.log('\nExchanging code for tokens...');
          const shortLivedTokens = await exchangeCodeForToken(code, config);
          
          console.log('Getting long-lived token...');
          const longLivedTokens = await getLongLivedToken(shortLivedTokens.access_token, config);
          
          saveTokens({
            access_token: longLivedTokens.access_token,
            token_type: longLivedTokens.token_type,
            expires_in: longLivedTokens.expires_in,
            expires_at: longLivedTokens.expires_at,
            user_id: shortLivedTokens.user_id,
          });

          console.log(`
┌─────────────────────────────────────────────────────────────────┐
│                    LOGIN SUCCESSFUL!                            │
└─────────────────────────────────────────────────────────────────┘

You're now connected to Instagram.
Your token is valid for 60 days.
`);
          return;
        }

        // Normal mode with callback server
        console.log(`
┌─────────────────────────────────────────────────────────────────┐
│                    INSTAGRAM CLI LOGIN                          │
└─────────────────────────────────────────────────────────────────┘

Starting OAuth authentication flow...

What will happen:
  1. Your browser will open to Instagram's authorization page
  2. Sign in to Instagram (if not already)
  3. Click "Authorize" to allow this CLI
  4. You'll be redirected back and logged in automatically

TIP: Running remotely? Use: instagram auth login --manual

`);

        await performOAuthLogin(config);

        console.log(`
┌─────────────────────────────────────────────────────────────────┐
│                    LOGIN SUCCESSFUL!                            │
└─────────────────────────────────────────────────────────────────┘

You're now connected to Instagram.

Your credentials are stored securely at:
  ~/.clawdbot/credentials/instagram.json

Your token is valid for 60 days and will auto-refresh.

Try these commands:
  • instagram account info        - See your account info
  • instagram posts list          - List your recent posts
  • instagram auth status         - Check your session
`);
      } catch (error) {
        const errorMsg = (error as Error).message;
        if (!errorMsg.includes('not configured')) {
          printError(errorMsg);
        }
        process.exit(1);
      }
    });

  // OAuth Logout
  auth
    .command('logout')
    .description('Log out and delete stored credentials')
    .action(async () => {
      try {
        const deleted = deleteTokens();
        if (deleted) {
          console.log(`
┌─────────────────────────────────────────────────────────────────┐
│                    LOGGED OUT                                   │
└─────────────────────────────────────────────────────────────────┘

Your Instagram credentials have been deleted.

To log in again, run: instagram auth login
`);
        } else {
          console.log('No stored credentials found. You are not logged in.');
        }
      } catch (error) {
        printError((error as Error).message);
        process.exit(1);
      }
    });

  // Auth Status
  auth
    .command('status')
    .description('Check authentication status')
    .option('--format <format>', 'Output format (json/table)', 'table')
    .action(async (options) => {
      try {
        const tokens = loadTokens();

        if (!tokens) {
          console.log(`
┌─────────────────────────────────────────────────────────────────┐
│                    NOT LOGGED IN                                │
└─────────────────────────────────────────────────────────────────┘

You are not currently authenticated.

To get started:
  • First time?    Run: instagram auth setup
  • Ready to go?   Run: instagram auth login
`);
          return;
        }

        const expired = isTokenExpired(tokens);
        const expiringSoon = isTokenExpiringSoon(tokens);

        if (options.format === 'json') {
          const status = {
            authenticated: true,
            user_id: tokens.user_id,
            token_type: tokens.token_type,
            expires_at: tokens.expires_at
              ? new Date(tokens.expires_at).toISOString()
              : 'unknown',
            expired,
            expiring_soon: expiringSoon,
          };
          printOutput(status, 'json');
          return;
        }

        const expiresAt = tokens.expires_at
          ? new Date(tokens.expires_at).toLocaleString()
          : 'Unknown';

        const daysRemaining = tokens.expires_at
          ? Math.floor((tokens.expires_at - Date.now()) / (24 * 60 * 60 * 1000))
          : 0;

        console.log(`
┌─────────────────────────────────────────────────────────────────┐
│                    AUTHENTICATION STATUS                        │
└─────────────────────────────────────────────────────────────────┘

  Status:        ${expired ? '❌ Expired' : expiringSoon ? '⚠️  Expiring Soon' : '✅ Authenticated'}
  User ID:       ${tokens.user_id || 'Unknown'}
  Token Type:    ${tokens.token_type || 'Bearer'}
  Expires:       ${expiresAt}
  Days Left:     ${daysRemaining > 0 ? daysRemaining : 0}
`);

        if (expired) {
          console.log(`
  Your session has expired.
  Run: instagram auth login
`);
        } else if (expiringSoon) {
          console.log(`
  Your token is expiring soon. Refreshing...`);
          try {
            const newTokens = await refreshAccessToken(tokens.access_token);
            saveTokens({ ...tokens, ...newTokens });
            console.log('  ✅ Token refreshed successfully!\n');
          } catch {
            console.log('  ⚠️  Failed to refresh. Run: instagram auth login\n');
          }
        } else {
          // Verify the token works
          try {
            const client = await createClientAsync(tokens.access_token);
            const userInfo = await client.getMe(['id', 'username']);
            console.log(`  Username:      @${userInfo.username || 'Unknown'}\n`);
          } catch {
            console.log(`
  ⚠️  Warning: Token validation failed.
  Your token may be revoked. Run: instagram auth login
`);
          }
        }
      } catch (error) {
        printError((error as Error).message);
        process.exit(1);
      }
    });

  // Refresh token manually
  auth
    .command('refresh')
    .description('Manually refresh the access token')
    .action(async () => {
      try {
        const tokens = loadTokens();

        if (!tokens) {
          console.log('No stored credentials found. Run: instagram auth login');
          process.exit(1);
          return;
        }

        console.log('Refreshing token...');
        const newTokens = await refreshAccessToken(tokens.access_token);
        saveTokens({ ...tokens, ...newTokens });

        const daysRemaining = newTokens.expires_at
          ? Math.floor((newTokens.expires_at - Date.now()) / (24 * 60 * 60 * 1000))
          : 60;

        console.log(`
✅ Token refreshed successfully!
   New expiration: ${daysRemaining} days from now
`);
      } catch (error) {
        printError((error as Error).message);
        console.log('\nToken refresh failed. You may need to login again:');
        console.log('  instagram auth login');
        process.exit(1);
      }
    });

  return auth;
}
