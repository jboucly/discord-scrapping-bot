# Deployment

The bot runs on any Linux `amd64` host with Docker Engine and the Compose plugin: a small VM or server with
2 vCPU, 2 GB of RAM and about 10 GB of disk is enough. It only needs outbound access (Discord, the mission APIs and
the scraped sites); no port has to be opened.

The stack is [`docker-compose.prod.yml`](../docker-compose.prod.yml):

| Service    | Role                                                                                                   |
| ---------- | ------------------------------------------------------------------------------------------------------ |
| `postgres` | PostgreSQL 18, data in the named volume `postgres-data`, no published port                             |
| `migrate`  | Applies the Prisma migrations (`pnpm db:deploy`) then exits                                            |
| `bot`      | Starts once `migrate` succeeded; `shm_size: 1gb` for Chromium, `restart: unless-stopped`, rotated logs |

The image `ghcr.io/jboucly/discord-scrapping-bot` is published for every release with the tags `X.Y.Z`, `X.Y`, `X`
and `latest`. The compose file pins the major tag (`:2`): updates are pulled by hand, within the same major version.

## 1. Prepare the folder

```bash
mkdir -p /opt/discord-bot && cd /opt/discord-bot
REPO=https://raw.githubusercontent.com/jboucly/discord-scrapping-bot/main
curl -fsSL "$REPO/docker-compose.prod.yml" -o compose.yaml
curl -fsSL "$REPO/.env.prd.example" -o .env.prd
chmod 600 .env.prd
```

Saving the file as `compose.yaml` lets every `docker compose` command run from the folder without `-f`.

## 2. Configure `.env.prd`

- `TOKEN`, `CLIENT_ID`, `GUILD_ID`: from the [Discord Developer Portal](https://discord.com/developers/applications);
- `POSTGRES_PASSWORD`: for instance `openssl rand -hex 24` (hexadecimal, so it needs no escaping in the URL), and
  the same value in `DATABASE_URL`;
- `TZ`: the timezone of the crons;
- `MISSION_CRON`, `AD_TRACKER_CRON`: six-field crons (with seconds). Each ad tracker run starts a Chromium per
  tracker, so avoid running it every minute.

`NODE_ENV=production` and `CHROME_BIN` are already set in the image.

## 3. Start

```bash
docker compose pull
docker compose up -d
docker compose ps -a        # postgres and bot "running", migrate "exited (0)"
docker compose logs -f bot  # "[BOT] Ready, logged in as …" then the cron start lines
```

Register the slash commands with Discord, once now and again whenever a release changes a command:

```bash
docker compose exec bot node dist/deploy-commands.js
```

## Update

```bash
docker compose pull && docker compose up -d   # migrate runs again, then the bot restarts
docker image prune -f                         # remove the previous image
```

For a new major version, change the image tags in `compose.yaml` after reading the release notes. When
`docker-compose.prod.yml` changes in the repository, download it again.

## Backups

[`scripts/backup-db.sh`](../scripts/backup-db.sh) writes a `pg_dump` of the database to `/opt/discord-bot/backups/`
and keeps the last 2 dumps (`COMPOSE_DIR`, `BACKUP_DIR` and `RETENTION_DAYS` can be overridden). Pair it with a
backup of the host (VM snapshots, file backup…) for a longer history. Daily run with cron:

```bash
curl -fsSL "$REPO/scripts/backup-db.sh" -o /usr/local/bin/backup-discord-bot-db.sh
chmod 700 /usr/local/bin/backup-discord-bot-db.sh
echo '30 3 * * * root /usr/local/bin/backup-discord-bot-db.sh >> /var/log/backup-discord-bot-db.log 2>&1' \
  > /etc/cron.d/discord-bot-db
```

Restore a dump (overwrites the current database):

```bash
docker compose stop bot
docker compose exec -T postgres sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists' \
  < backups/discord-bot-<date>.dump
docker compose start bot
```

## Logs

The bot writes one timestamped line per cron run, notification sent and slash command:

```bash
docker compose logs -f bot
docker compose logs bot | grep ERROR
```

The `/daily` crons are only loaded at startup: `docker compose restart bot` after changing one.
