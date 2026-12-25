#!/usr/bin/env bash
# Daily automated backup for A.P. Enterprises (supports both PostgreSQL Compose & SQLite modes)
set -euo pipefail

BACKUP_DIR="/opt/ap-backups"
APP_DIR="/opt/ap-enterprises"
TS="$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "$BACKUP_DIR"

if docker ps --format '{{.Names}}' | grep -q '^ap-postgres$'; then
  OUT="$BACKUP_DIR/pg_${TS}.sql.gz"
  docker exec ap-postgres pg_dump -U ap_app -d ap_enterprises --no-owner --no-privileges | gzip -9 > "$OUT"
  echo "[$(date -Is)] PostgreSQL backup saved: $OUT ($(du -h "$OUT" | cut -f1))"
fi

if [ -f "$APP_DIR/data/ap-enterprises.db" ]; then
  OUT="$BACKUP_DIR/sqlite_${TS}.db"
  sqlite3 "$APP_DIR/data/ap-enterprises.db" ".backup '$OUT'"
  gzip -9 "$OUT"
  echo "[$(date -Is)] SQLite backup saved: ${OUT}.gz ($(du -h "${OUT}.gz" | cut -f1))"
fi

# Also back up Docker named volume `ap_data` used by docker-compose.oracle.yml / docker-compose.yml
for VOL in ap-enterprises_ap_data "$(basename "$APP_DIR")_ap_data"; do
  if docker volume inspect "$VOL" >/dev/null 2>&1; then
    docker run --rm -v "${VOL}:/data:ro" -v "$BACKUP_DIR:/backup" alpine \
      sh -c "if [ -f /data/ap-enterprises.db ]; then cp /data/ap-enterprises.db /backup/vol_sqlite_${TS}.db && gzip -9 /backup/vol_sqlite_${TS}.db && echo 'SQLite volume backup saved'; fi" || true
    break
  fi
done

# Retain last 14 days
find "$BACKUP_DIR" -name '*.gz' -mtime +14 -delete
