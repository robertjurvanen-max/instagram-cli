import * as http from 'http';
import * as fs from 'fs';
import * as path from 'path';
import type { OAuthConfig, TokenData, LongLivedTokenData } from './types.js';

// Instagram OAuth endpoints
const INSTAGRAM_AUTH_URL = 'https://api.instagram.com/oauth/authorize';
const INSTAGRAM_TOKEN_URL = 'https://api.instagram.com/oauth/access_token';
const INSTAGRAM_GRAPH_URL = 'https://graph.instagram.com';

// Default configuration
const DEFAULT_PORT = 4001;
const DEFAULT_REDIRECT_PATH = '/callback';

// Get the credentials directory path
function getCredentialsDir(): string {
  const homeDir = process.env.HOME || process.env.USERPROFILE || '';

  // Check for existing clawdbot credentials directory
  const clawdbotDir = path.join(homeDir, '.clawdbot', 'credentials');
  if (fs.existsSync(clawdbotDir)) {
    return clawdbotDir;
  }

  // Check for existing moltbot credentials directory
  const moltbotDir = path.join(homeDir, '.moltbot', 'credentials');
  if (fs.existsSync(moltbotDir)) {
    return moltbotDir;
  }

  // Default to clawdbot for new installations
  return clawdbotDir;
}

function getTokenPath(): string {
  return path.join(getCredentialsDir(), 'instagram.json');
}

// Find existing token file (check both locations)
function findExistingTokenPath(): string | null {
  const homeDir = process.env.HOME || process.env.USERPROFILE || '';

  const clawdbotPath = path.join(homeDir, '.clawdbot', 'credentials', 'instagram.json');
  if (fs.existsSync(clawdbotPath)) {
    return clawdbotPath;
  }

  const moltbotPath = path.join(homeDir, '.moltbot', 'credentials', 'instagram.json');
  if (fs.existsSync(moltbotPath)) {
    return moltbotPath;
  }

  return null;
}

/**
 * Build the authorization URL for Instagram OAuth
 */
export function buildAuthorizationUrl(config: OAuthConfig, state: string): string {
  const port = config.port || DEFAULT_PORT;
  const redirectUri = config.redirectUri || `http://localhost:${port}${DEFAULT_REDIRECT_PATH}`;

  const scopes = config.scopes || [
    'instagram_business_basic',
    'instagram_business_content_publish',
  ];

  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: scopes.join(','),
    state: state,
  });

  return `${INSTAGRAM_AUTH_URL}?${params.toString()}`;
}

/**
 * Generate a random state parameter for CSRF protection
 */
export function generateState(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let i = 0; i < 32; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

/**
 * Exchange authorization code for short-lived access token
 */
export async function exchangeCodeForToken(
  code: string,
  config: OAuthConfig
): Promise<TokenData> {
  const port = config.port || DEFAULT_PORT;
  const redirectUri = config.redirectUri || `http://localhost:${port}${DEFAULT_REDIRECT_PATH}`;

  // Instagram uses form-urlencoded for token exchange
  const body = new URLSearchParams({
    client_id: config.clientId,
    client_secret: config.clientSecret || '',
    grant_type: 'authorization_code',
    redirect_uri: redirectUri,
    code: code,
  });

  const response = await fetch(INSTAGRAM_TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Token exchange failed: ${response.status} - ${errorBody}`);
  }

  const tokenData = await response.json() as TokenData;
  return tokenData;
}

/**
 * Exchange short-lived token for long-lived token (60 days)
 */
export async function getLongLivedToken(
  shortLivedToken: string,
  config: OAuthConfig
): Promise<LongLivedTokenData> {
  const params = new URLSearchParams({
    grant_type: 'ig_exchange_token',
    client_secret: config.clientSecret || '',
    access_token: shortLivedToken,
  });

  const response = await fetch(`${INSTAGRAM_GRAPH_URL}/access_token?${params.toString()}`);

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Long-lived token exchange failed: ${response.status} - ${errorBody}`);
  }

  const tokenData = await response.json() as LongLivedTokenData;
  
  // Calculate expiration timestamp
  if (tokenData.expires_in) {
    tokenData.expires_at = Date.now() + (tokenData.expires_in * 1000);
  }

  return tokenData;
}

/**
 * Refresh a long-lived token (extends by 60 more days)
 */
export async function refreshAccessToken(accessToken: string): Promise<LongLivedTokenData> {
  const params = new URLSearchParams({
    grant_type: 'ig_refresh_token',
    access_token: accessToken,
  });

  const response = await fetch(`${INSTAGRAM_GRAPH_URL}/refresh_access_token?${params.toString()}`);

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Token refresh failed: ${response.status} - ${errorBody}`);
  }

  const tokenData = await response.json() as LongLivedTokenData;

  if (tokenData.expires_in) {
    tokenData.expires_at = Date.now() + (tokenData.expires_in * 1000);
  }

  return tokenData;
}

/**
 * Save tokens to the credentials file
 */
export function saveTokens(tokens: TokenData): void {
  const credentialsDir = getCredentialsDir();

  // Ensure credentials directory exists
  if (!fs.existsSync(credentialsDir)) {
    fs.mkdirSync(credentialsDir, { recursive: true, mode: 0o700 });
  }

  const tokenPath = getTokenPath();
  const tokenData = {
    ...tokens,
    saved_at: new Date().toISOString(),
  };

  fs.writeFileSync(tokenPath, JSON.stringify(tokenData, null, 2), { mode: 0o600 });
}

/**
 * Load tokens from the credentials file
 */
export function loadTokens(): TokenData | null {
  const tokenPath = findExistingTokenPath();

  if (!tokenPath) {
    return null;
  }

  try {
    const data = fs.readFileSync(tokenPath, 'utf-8');
    return JSON.parse(data) as TokenData;
  } catch {
    return null;
  }
}

/**
 * Delete stored tokens
 */
export function deleteTokens(): boolean {
  const homeDir = process.env.HOME || process.env.USERPROFILE || '';
  let deleted = false;

  // Check and delete from clawdbot location
  const clawdbotPath = path.join(homeDir, '.clawdbot', 'credentials', 'instagram.json');
  if (fs.existsSync(clawdbotPath)) {
    fs.unlinkSync(clawdbotPath);
    deleted = true;
  }

  // Check and delete from moltbot location
  const moltbotPath = path.join(homeDir, '.moltbot', 'credentials', 'instagram.json');
  if (fs.existsSync(moltbotPath)) {
    fs.unlinkSync(moltbotPath);
    deleted = true;
  }

  return deleted;
}

/**
 * Check if tokens are expired or about to expire (within 1 day buffer)
 */
export function isTokenExpired(tokens: TokenData): boolean {
  if (!tokens.expires_at) {
    return false; // No expiration info, assume valid
  }

  const bufferMs = 24 * 60 * 60 * 1000; // 1 day buffer for long-lived tokens
  return Date.now() > (tokens.expires_at - bufferMs);
}

/**
 * Check if token is expiring soon (within 7 days) - good time to refresh
 */
export function isTokenExpiringSoon(tokens: TokenData): boolean {
  if (!tokens.expires_at) {
    return false;
  }

  const bufferMs = 7 * 24 * 60 * 60 * 1000; // 7 days
  return Date.now() > (tokens.expires_at - bufferMs);
}

/**
 * Get a valid access token, refreshing if necessary
 */
export async function getValidAccessToken(): Promise<string | null> {
  const tokens = loadTokens();

  if (!tokens) {
    return null;
  }

  if (isTokenExpired(tokens)) {
    return null;
  }

  // Auto-refresh if expiring soon
  if (isTokenExpiringSoon(tokens)) {
    try {
      const newTokens = await refreshAccessToken(tokens.access_token);
      saveTokens({ ...tokens, ...newTokens });
      return newTokens.access_token;
    } catch (error) {
      console.warn('Failed to refresh token:', error);
      // Return existing token if refresh fails but not yet expired
      return tokens.access_token;
    }
  }

  return tokens.access_token;
}

/**
 * Start a local server to handle the OAuth callback
 */
export function startCallbackServer(
  config: OAuthConfig,
  expectedState: string
): Promise<string> {
  return new Promise((resolve, reject) => {
    const port = config.port || DEFAULT_PORT;
    const redirectPath = DEFAULT_REDIRECT_PATH;

    const server = http.createServer(async (req, res) => {
      const url = new URL(req.url || '', `http://localhost:${port}`);

      if (url.pathname === redirectPath) {
        const code = url.searchParams.get('code');
        const state = url.searchParams.get('state');
        const error = url.searchParams.get('error');
        const errorReason = url.searchParams.get('error_reason');
        const errorDescription = url.searchParams.get('error_description');

        if (error) {
          res.writeHead(400, { 'Content-Type': 'text/html' });
          res.end(`
            <!DOCTYPE html>
            <html>
              <head>
                <title>Instagram CLI - Error</title>
                <style>
                  * { margin: 0; padding: 0; box-sizing: border-box; }
                  body {
                    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                    background: linear-gradient(135deg, #833ab4 0%, #fd1d1d 50%, #fcb045 100%);
                    min-height: 100vh;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                  }
                  .card {
                    background: white;
                    border-radius: 16px;
                    padding: 48px;
                    text-align: center;
                    box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25);
                    max-width: 400px;
                  }
                  .icon {
                    width: 64px;
                    height: 64px;
                    background: #ef4444;
                    border-radius: 50%;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    margin: 0 auto 24px;
                  }
                  .icon svg { width: 32px; height: 32px; color: white; }
                  h1 { color: #1f2937; font-size: 24px; font-weight: 600; margin-bottom: 12px; }
                  p { color: #6b7280; font-size: 16px; line-height: 1.5; }
                  .brand { margin-top: 32px; padding-top: 24px; border-top: 1px solid #e5e7eb; color: #9ca3af; font-size: 14px; }
                </style>
              </head>
              <body>
                <div class="card">
                  <div class="icon">
                    <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"></path>
                    </svg>
                  </div>
                  <h1>Authorization Failed</h1>
                  <p>${errorDescription || errorReason || error}</p>
                  <div class="brand">Instagram CLI</div>
                </div>
              </body>
            </html>
          `);
          server.close();
          reject(new Error(errorDescription || errorReason || error));
          return;
        }

        if (state !== expectedState) {
          res.writeHead(400, { 'Content-Type': 'text/html' });
          res.end(`
            <html>
              <body style="font-family: system-ui; padding: 40px; text-align: center;">
                <h1 style="color: #dc2626;">Security Error</h1>
                <p>State mismatch - possible CSRF attack.</p>
                <p>You can close this window.</p>
              </body>
            </html>
          `);
          server.close();
          reject(new Error('State mismatch - possible CSRF attack'));
          return;
        }

        if (!code) {
          res.writeHead(400, { 'Content-Type': 'text/html' });
          res.end(`
            <html>
              <body style="font-family: system-ui; padding: 40px; text-align: center;">
                <h1 style="color: #dc2626;">Error</h1>
                <p>No authorization code received.</p>
              </body>
            </html>
          `);
          server.close();
          reject(new Error('No authorization code received'));
          return;
        }

        // Success!
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(`
          <!DOCTYPE html>
          <html>
            <head>
              <title>Instagram CLI - Connected</title>
              <style>
                * { margin: 0; padding: 0; box-sizing: border-box; }
                body {
                  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
                  background: linear-gradient(135deg, #833ab4 0%, #fd1d1d 50%, #fcb045 100%);
                  min-height: 100vh;
                  display: flex;
                  align-items: center;
                  justify-content: center;
                }
                .card {
                  background: white;
                  border-radius: 16px;
                  padding: 48px;
                  text-align: center;
                  box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25);
                  max-width: 400px;
                }
                .icon {
                  width: 64px;
                  height: 64px;
                  background: #10b981;
                  border-radius: 50%;
                  display: flex;
                  align-items: center;
                  justify-content: center;
                  margin: 0 auto 24px;
                }
                .icon svg { width: 32px; height: 32px; color: white; }
                h1 {
                  color: #1f2937;
                  font-size: 24px;
                  font-weight: 600;
                  margin-bottom: 12px;
                }
                p {
                  color: #6b7280;
                  font-size: 16px;
                  line-height: 1.5;
                }
                .brand {
                  margin-top: 32px;
                  padding-top: 24px;
                  border-top: 1px solid #e5e7eb;
                  color: #9ca3af;
                  font-size: 14px;
                }
              </style>
            </head>
            <body>
              <div class="card">
                <div class="icon">
                  <svg fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7"></path>
                  </svg>
                </div>
                <h1>Connected to Instagram</h1>
                <p>Authorization successful! You can close this window and return to your terminal.</p>
                <div class="brand">Instagram CLI</div>
              </div>
            </body>
          </html>
        `);

        server.close();
        resolve(code);
      } else {
        res.writeHead(404);
        res.end('Not found');
      }
    });

    server.on('error', (err) => {
      reject(err);
    });

    server.listen(port, () => {
      console.log(`Callback server listening on http://localhost:${port}`);
    });

    // Timeout after 5 minutes
    setTimeout(() => {
      server.close();
      reject(new Error('Authorization timeout - no callback received within 5 minutes'));
    }, 5 * 60 * 1000);
  });
}

/**
 * Perform the full OAuth login flow
 */
export async function performOAuthLogin(config: OAuthConfig): Promise<TokenData> {
  const state = generateState();
  const authUrl = buildAuthorizationUrl(config, state);

  console.log('\nOpening browser for Instagram authorization...');
  console.log('If the browser does not open automatically, visit:');
  console.log(`\n${authUrl}\n`);

  // Try to open the browser
  const openCommand = process.platform === 'darwin'
    ? 'open'
    : process.platform === 'win32'
      ? 'start'
      : 'xdg-open';

  const { exec } = await import('child_process');
  exec(`${openCommand} "${authUrl}"`);

  // Wait for the callback
  const code = await startCallbackServer(config, state);

  console.log('Received authorization code, exchanging for tokens...');

  // Exchange code for short-lived token
  const shortLivedTokens = await exchangeCodeForToken(code, config);

  console.log('Got short-lived token, exchanging for long-lived token...');

  // Exchange for long-lived token
  const longLivedTokens = await getLongLivedToken(shortLivedTokens.access_token, config);

  // Combine token data
  const tokens: TokenData = {
    access_token: longLivedTokens.access_token,
    token_type: longLivedTokens.token_type,
    expires_in: longLivedTokens.expires_in,
    expires_at: longLivedTokens.expires_at,
    user_id: shortLivedTokens.user_id,
  };

  // Save tokens
  saveTokens(tokens);

  console.log('Tokens saved successfully!');

  return tokens;
}

export { OAuthConfig, TokenData };
