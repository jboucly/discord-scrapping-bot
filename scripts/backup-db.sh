#!/bin/bash
# Daily PostgreSQL dump of the production stack, run by cron on the host (see docs/deployment.md).
# Only the last dumps are kept locally: pair it with a backup of the host for a longer history.
set -euo pipefail

COMPOSE_DIR="${COMPOSE_DIR:-/opt/discord-bot}"
BACKUP_DIR="${BACKUP_DIR:-$COMPOSE_DIR/backups}"
# Number of daily dumps kept (today included)
RETENTION_DAYS="${RETENTION_DAYS:-2}"
FILE="$BACKUP_DIR/discord-bot-$(date +%F).dump"

mkdir -p "$BACKUP_DIR"
cd "$COMPOSE_DIR"

# Custom format (-Fc): compressed, restored with pg_restore. Written to a temp file so a failed dump never
# replaces a good one
docker compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' > "$FILE.tmp"
mv "$FILE.tmp" "$FILE"

# -mtime +N matches files at least N+1 days old, hence the -1 to keep exactly RETENTION_DAYS dumps
find "$BACKUP_DIR" -name 'discord-bot-*.dump' -mtime +"$((RETENTION_DAYS - 1))" -delete

echo "$(date "+%F %T") dump OK: $FILE ($(du -h "$FILE" | cut -f1))"
