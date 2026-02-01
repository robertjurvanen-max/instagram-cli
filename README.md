# Instagram CLI

A comprehensive command-line interface for interacting with the Instagram Platform API.

## Features

- **OAuth Authentication** - Secure login with automatic token refresh
- **Post Management** - List, create, and schedule posts
- **Media Upload** - Upload images and videos with processing status
- **Carousel Support** - Create multi-image/video posts
- **Scheduling** - Queue posts for future publishing
- **Account Info** - View profile details and statistics

## Installation

```bash
cd instagram-cli
npm install
npm run build
```

## Quick Start

There are two ways to authenticate:

### Option A: Direct Token (Recommended for your own account)

The simplest approach — generate a token directly from Meta's developer console:

1. Go to [Facebook Developers](https://developers.facebook.com/apps/) and create/open your app
2. Add the **Instagram** product to your app
3. Go to **Instagram > API setup with Instagram login**
4. Under **Generate access tokens**, click **Add account**
5. Authorize your Instagram account
6. Click **Generate token** and copy it

Then save the token:

```bash
mkdir -p ~/.clawdbot/credentials

cat > ~/.clawdbot/credentials/instagram.json << 'EOF'
{
  "access_token": "YOUR_TOKEN_HERE",
  "user_id": "YOUR_INSTAGRAM_USER_ID",
  "username": "your_username",
  "token_type": "bearer"
}
EOF
```

Verify it works:

```bash
instagram auth status
instagram account info
```

> **Note**: Tokens generated this way last ~60 days. Set a reminder to refresh.

---

### Option B: OAuth Flow (For multi-user apps)

For apps where multiple users will connect their accounts:

#### 1. Set up OAuth Credentials

1. Go to [Facebook Developers](https://developers.facebook.com/apps/)
2. Create a new app and add the Instagram product
3. Go to **Instagram > API setup with Instagram login > Set up Instagram business login**
4. Add your redirect URI (must be HTTPS): `https://yourdomain.com/callback`
5. Get your Instagram App ID and App Secret

#### 2. Configure Environment

```bash
export INSTAGRAM_CLIENT_ID="your_app_id"
export INSTAGRAM_CLIENT_SECRET="your_app_secret"
```

Or create `.env` in the CLI directory:

```bash
INSTAGRAM_CLIENT_ID=your_app_id
INSTAGRAM_CLIENT_SECRET=your_app_secret
INSTAGRAM_OAUTH_PORT=4001
```

#### 3. Login

```bash
instagram auth login
```

> **Note**: OAuth requires HTTPS redirect URIs. For local development, use [ngrok](https://ngrok.com) or similar to get an HTTPS URL.

## Commands

### Authentication

```bash
# Show setup instructions
instagram auth setup

# Login with OAuth
instagram auth login

# Login in manual mode (for remote/headless setups)
instagram auth login --manual

# Check authentication status
instagram auth status

# Refresh token manually
instagram auth refresh

# Logout
instagram auth logout
```

### Account

```bash
# Get your account information
instagram account info

# Get user by ID (limited info)
instagram account get <userId>
```

### Posts

```bash
# List recent posts
instagram posts list
instagram posts list --limit 25
instagram posts list --format json

# Get post details
instagram posts get <postId>

# Create a new post
instagram posts create --image "https://example.com/image.jpg" --caption "Hello!"

# Schedule a post
instagram posts schedule --image "https://example.com/image.jpg" --time "2024-12-25T10:00:00" --caption "Merry Christmas!"

# List scheduled posts
instagram posts scheduled
instagram posts scheduled --all  # Include published/failed

# Cancel a scheduled post
instagram posts cancel <postId>

# Publish due scheduled posts (for cron)
instagram posts publish-scheduled
instagram posts publish-scheduled --dry-run

# Clear history
instagram posts clear-history --status published
```

### Media

```bash
# Upload image (get container ID)
instagram media upload --image "https://example.com/image.jpg" --caption "Test"

# Upload video
instagram media upload-video --video "https://example.com/video.mp4" --type REELS

# Check container processing status
instagram media status <containerId>
instagram media status <containerId> --wait

# Create carousel container
instagram media carousel --items "container1,container2,container3" --caption "Carousel!"

# Publish a container
instagram media publish <containerId>
```

## Publishing Workflow

Instagram's API requires a two-step publishing process:

1. **Create Container** - Upload media and get a container ID
2. **Publish Container** - Publish the processed container

For images:
```bash
# Step 1: Create container
instagram media upload --image "https://example.com/image.jpg" --caption "Test"
# Returns: container123

# Step 2: Wait ~10 seconds, then publish
instagram media publish container123
```

For videos (longer processing):
```bash
# Step 1: Create container
instagram media upload-video --video "https://example.com/video.mp4"
# Returns: container456

# Step 2: Wait for processing
instagram media status container456 --wait

# Step 3: Publish
instagram media publish container456
```

Or use the convenience command:
```bash
instagram posts create --image "https://example.com/image.jpg" --caption "Test"
```

## Scheduling Posts

The CLI includes a local scheduling system:

```bash
# Schedule a post
instagram posts schedule --image "https://example.com/image.jpg" --time "2024-12-25T10:00:00" --caption "Scheduled post"

# View scheduled posts
instagram posts scheduled

# Publish due posts
instagram posts publish-scheduled
```

For automated publishing, set up a cron job:

```cron
# Run every 5 minutes
*/5 * * * * cd /path/to/instagram-cli && npm run start -- posts publish-scheduled
```

## Output Formats

Most commands support `--format` option:

- `json` - JSON output (default for data commands)
- `table` - Human-readable table format

```bash
instagram posts list --format json
instagram account info --format table
```

## Credential Storage

Credentials are stored at:
- `~/.clawdbot/credentials/instagram.json`

Schedule data is stored at:
- `~/.clawdbot/instagram/schedule.json`

## Development

```bash
# Run in development mode
npm run dev -- auth status

# Run tests
npm test

# Run tests with watch
npm run test:watch

# Build
npm run build
```

## API Reference

This CLI uses the Instagram Platform API (Graph API). Key endpoints:

- **OAuth**: `https://api.instagram.com/oauth/authorize`
- **Token Exchange**: `https://api.instagram.com/oauth/access_token`
- **Long-lived Token**: `https://graph.instagram.com/access_token`
- **Token Refresh**: `https://graph.instagram.com/refresh_access_token`
- **Graph API**: `https://graph.instagram.com/{user-id}/...`

## Token Lifecycle

- Short-lived tokens: ~1 hour
- Long-lived tokens: ~60 days
- Tokens can be refreshed to extend validity
- The CLI auto-refreshes tokens when expiring within 7 days

## Limitations

- Images must be publicly accessible URLs (no local file upload)
- Video processing can take several minutes
- Rate limits apply (see Instagram API documentation)
- Some features require a Business or Creator account

## License

MIT
