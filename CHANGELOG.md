# Discord-dev-bot

## 0.0.1

- Finish POC and init first version of this bot.
- Init Prisma
- Init Heroku config
- Init Github Actions

## 0.0.2

- Fix error with `/mission-list` command

## 0.0.3

Total overhaul of commands : `/daily` and `/mission`

1. `/daily` :

- Remove `'daily-list` command
- Change all commands `/daily` to have them commands :
    - `/daily list`
    - `/daily enable ...opts`
    - `/daily disabled`

2. `/mission`

- Remove `'mission-list` command
- Change all commands `/mission` to have them commands :
    - `/mission list`
    - `/mission enable ...opts`
    - `/mission disabled`

## 0.0.4

- Fix link of mission

## 0.0.5

- Added forbidden words list in `Missions` table and generate migration file.
- Implement forbidden words list in `/mission enable` command.
- Implement forbidden words list in `/mission list` command.

## 0.0.6

- Create `/mission update` command
- Export all logic of `/mission` command to services files
- Set all message of command to ephemeral
- Added `userId` in `Missions` table for check if user is the owner of the mission
- Added `env.example` file
- Update `procfile` to deploy command on Heroku
- Update `README.md` file

## 1.0.0 (first release production)

### Refactoring

- Complete refactoring of the project to improve code structure and maintainability.
- Separation of command logic into dedicated service files.
- Implementation of a Dockerfile for production deployment.

### New Features

- Added /ad-tracker list, /ad-tracker enable, /ad-tracker disable, /ad-tracker update commands to manage ads that members - can subscribe to for notifications of new ads.
- Created scraping scripts for local debugging with ts-node.

### Bug Fixes

- Fixed errors in the /mission-list command.
- Fixed mission links.

### Other Improvements

- All command messages are now ephemeral for a better user experience.
- Updated project dependencies and fixed security vulnerabilities.
- Updated documentation.
- Updated deprecated elements.

## 1.0.1

### Bug Fixes

- Bug fix on the LBC tracker which no longer worked following a change to the DOM on the site in question

## 2.0.0

### Breaking Changes

- Node.js 26 LTS is now required (was 22).
- The package manager is now pnpm (was Yarn): use `pnpm install` and `pnpm run deploy` (`pnpm deploy` is a pnpm built-in).
- Prisma 7: the database URL is read from `prisma.config.ts` and the client must be generated with `pnpm db:generate` before building.
- Heroku deployment has been removed: the bot is now shipped as a Docker image published to `ghcr.io/jboucly/discord-scrapping-bot`.

### New Features

- Pushing a version tag creates a GitHub release and publishes the Docker image.
- Lighter Docker image (multi-stage build, system Chromium, production dependencies only).

### Bug Fixes

- Ad tracker scrapers updated to the current LeBonCoin, OuestFrance Immo and Immobilier Notaire pages.
- An ad is marked as sent only after it was actually sent to Discord.
- A deleted ad tracker or a missing channel no longer stops the other trackers.
- Cron runs no longer overlap, which could send the same notification twice.

### Other Improvements

- All dependencies upgraded to their latest versions (TypeScript 7, discord.js 14.28, Puppeteer 26, cron 4…).
- Native `fetch` replaces `node-fetch`; unused dependencies removed.
