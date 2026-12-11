# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Discord bot (discord.js v14, TypeScript, Prisma/PostgreSQL) that posts scheduled notifications to Discord channels: daily stand-up reminders, freelance mission alerts (Free-Work / Pylote APIs) and real-estate ad tracking scraped with Puppeteer (LeBonCoin, OuestFrance Immo, Immobilier Notaire, Moteur Immo). Node 26.14.0 (`.nvmrc`), pnpm 12 (`packageManager` field).

## Commands

```bash
pnpm install --frozen-lockfile  # install (build scripts allowed in pnpm-workspace.yaml `allowBuilds`)
cp .env.example .env            # then fill TOKEN, CLIENT_ID, GUILD_ID, crons, DATABASE_URL…
docker-compose up -d postgresql # local Postgres on port 5455 (omit service name to also start pgAdmin on :3500)
pnpm db:generate                # generate Prisma client into src/common/prisma/generated (gitignored, required before build/dev)

pnpm dev                        # nodemon: build + deploy slash commands + run with --inspect=9234 on every change in src/
pnpm build                      # rimraf dist && tsc
pnpm start                      # node dist/index.js
pnpm run deploy                 # register slash commands (node dist/deploy-commands.js, needs a build). NOT `pnpm deploy`, a pnpm built-in

pnpm prettier                   # check formatting (CI runs this + build)
pnpm prettier:fix

pnpm db:migrate:create          # create a migration without applying
pnpm db:migrate:dev             # create/apply migrations in dev
pnpm db:deploy                  # apply migrations (prod)
```

There is no test suite and no linter besides Prettier; CI (`.github/workflows/default.yml`) only runs `pnpm prettier`, `pnpm db:generate` and `pnpm build`. Pushing a semver tag (`2.0.0` / `v2.0.0`, must equal `package.json` version) runs `release.yml`: builds the multi-stage `Dockerfile` (build stage, then a slim runtime with system Chromium and prod deps only), pushes it to `ghcr.io/jboucly/discord-scrapping-bot` and creates the GitHub release. If the repository variable `DEPLOY_DISPATCH_REPO` is set, it then sends a `repository_dispatch` (`deploy-discord-bot`, `client_payload.version`) to that repository with the `DEPLOY_DISPATCH_TOKEN` secret, so a private repository can deploy the release. Build-only tools (typescript, prettier, rimraf) must stay in `devDependencies`; the `prisma` CLI stays in `dependencies` to run `pnpm db:deploy` from the image.

## Production

Deployed with [docker-compose.prod.yml](docker-compose.prod.yml) (saved as `compose.yaml` in the deployment folder) and `.env.prd` (template [.env.prd.example](.env.prd.example)). Services: `postgres` (named volume, no published port), `migrate` (one-shot `pnpm db:deploy`) and `bot` (starts after `migrate` completed, `shm_size: 1gb` for Chromium, rotated logs). Image pinned to `:2`, updated by hand with `docker compose pull && docker compose up -d`. Slash commands are registered with `docker compose exec bot node dist/deploy-commands.js`. [scripts/backup-db.sh](scripts/backup-db.sh) is the daily `pg_dump` cron (last 2 dumps kept). Public guide: [docs/deployment.md](docs/deployment.md); a change to the compose file, the env variables or the backup script must be reflected there. Keep the repository free of details about the maintainer's own server (host names, IDs, storage, network, backup schedule): they belong to the private homelab documentation, not here.

## Architecture

- **Entry**: [src/index.ts](src/index.ts) loads `dotenv` and `module-alias/register`, then [src/discord-bot.ts](src/discord-bot.ts) logs in and initialises two event classes in [src/events/](src/events/):
  - `BotGlobalEvent`: ready log + message listeners (`ping` → latency, `quoi` → `Feur`).
  - `BotCommandEvent`: builds the command collection from [src/commands/index.ts](src/commands/index.ts), dispatches `InteractionCreate` to `command.execute(interaction, client)`, and **starts each feature's cron jobs** via a `switch` on the command name.
- **Path aliases** `@common/*`, `@events/*`, `@commands/*` are declared twice: in `tsconfig.json` (`paths`, for tsc) and in `package.json` `_moduleAliases` (pointing to `./dist/...`, for runtime). Keep both in sync when adding an alias; code only runs from compiled `dist/`. `scripts/scrapping/*.ts` are run with `pnpm exec tsx`.
- **Feature module layout** (`src/commands/<feature>/`):
  - `<feature>.command.ts`: default export `{ data: SlashCommandBuilder…toJSON(), execute }`. Sub-commands are `enabled` / `disabled` / `list` / `update`.
  - `services/<feature>.service.ts`: router that picks the sub-command service (`*-enabled.service.ts`, etc.), each implementing `ICommand`.
  - `events/<feature>-command.event.ts`: implements `IEvent.startCronJobs(client)`; the cron job reads DB rows, fetches new items, sends embeds to the stored `channelId`, and records already-sent items in a `Treaty*` table to avoid duplicates.
  - `enums/`, `utils/`, `interfaces/`, `types/` as needed.
- **Adding a slash command**: create the module, add it to the `Commands` array in [src/commands/index.ts](src/commands/index.ts), add its cron startup case in `BotCommandEvent.setCollection` if it has scheduled work, then run `pnpm run deploy` (dev does this automatically) so Discord registers it.
- **Crons**: `MISSION_CRON` and `AD_TRACKER_CRON` come from env (six-field cron with seconds, `cron` package); each `Daily` row stores its own crontab. Daily crons are only loaded at startup.
- **Ad tracker**:
  - Providers in [src/commands/ad-tracker/events/providers/](src/commands/ad-tracker/events/providers/) implement `ITrackerProvider.getAds(adTracker)` using `puppeteer-extra` with Stealth + Adblocker ([src/common/clients/puppeteer.client.ts](src/common/clients/puppeteer.client.ts)); browser config (incl. `CHROME_BIN`) is in `PuppeteerUtils`.
  - Adding a site requires touching: the Prisma `AdTrackerType` enum (+ migration), `AdTrackerTypeEnum`, `ad-tracker-type.utils.ts` (choice labels), `check-url-ad-tracker.util.ts`, and the `getAds` / `getUrl` switches in `ad-tracker-command.event.ts`.
  - `MOTEUR_IMMO` is configured through a Discord modal where the user pastes a JSON local-storage query (validated by `CheckMotorImmoLocalStorageQuery`, must contain `searchType: "classic"`); it is stored in `AdTrackerLocalStorage` (one row per tracker). It has no provider in the cron `getAds` switch yet.
- **Logging**: use `Logger` from [src/common/utils/logger.utils.ts](src/common/utils/logger.utils.ts) (`new Logger('CONTEXT')`, one timestamped line per event), not `console`. Cron runs, every notification sent and every slash command are logged. Prisma only logs `warn`/`error` when `NODE_ENV=production` (every query in dev).
- **Data access**: Prisma 7 with the `prisma-client` generator (CJS) and the `@prisma/adapter-pg` driver adapter; the DB URL lives in [prisma.config.ts](prisma.config.ts), not in the schema. Import models/types from `@common/prisma/generated/client`, never `@prisma/client`. Shared `prismaClient` in [src/common/clients/prisma.client.ts](src/common/clients/prisma.client.ts). Ad tracker code is moving to repositories in [src/common/repositories/](src/common/repositories/); older services still call `prismaClient` directly.
- **[scripts/scrapping/](scripts/scrapping/)**: standalone Puppeteer experiments per site, excluded from `tsconfig`; used to prototype selectors before porting them into a provider.

## Conventions

- Prettier: tabs (width 4), single quotes, print width 120, no trailing commas.
- JSDoc blocks in this project use the `@description` tag.
- Commits follow Conventional Commits with a scope, e.g. `feat(ad-tracker): …`, `refactor(logging): …`.
