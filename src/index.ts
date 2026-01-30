#!/usr/bin/env node

import { Command } from 'commander';
import { config } from 'dotenv';
import { createAuthCommand } from './commands/auth.js';
import { createPostsCommand } from './commands/posts.js';
import { createMediaCommand } from './commands/media.js';
import { createAccountCommand } from './commands/account.js';

// Load environment variables from .env file
config();

const program = new Command();

program
  .name('instagram')
  .description('A comprehensive CLI for interacting with the Instagram Platform API')
  .version('1.0.0');

// Add all command groups
program.addCommand(createAuthCommand());
program.addCommand(createPostsCommand());
program.addCommand(createMediaCommand());
program.addCommand(createAccountCommand());

// Parse and execute
program.parse();
