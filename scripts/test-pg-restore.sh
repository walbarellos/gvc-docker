#!/usr/bin/env bash
# Teste automatico de restore do ultimo dump .sql.gz em container Postgres descartavel (--rm).
# Uso: test-pg-restore.sh <vm_tag> <pg_container_prod> <backup_glob>
set -euo pipefail

VM_TAG="${1:?Informe vm_tag}"
PROD_PG="${2:?Informe container postgres de referencia}"
BACKUP_GLOB="${3:?Informe glob de backup}"
SEC_LOG="/var/log/fem-security/events.jsonl"
TEST_CONT="fem-restore-test-$$"

emit_event() {
  local ev_type="$1" sev="$2" detail="$3"
  local ts
  ts=$(date -Iseconds)
  python3 - "$SEC_LOG" "$ts" "$VM_TAG" "$ev_type" "$sev" "$detail" << 'PYEOF'
import json, sys
path, ts, vm, ev_type, sev, detail = sys.argv[1:7]
with open(path, "a", encoding="utf-8") as f:
    f.write(json.dumps({"ts": ts, "vm": vm, "type": ev_type, "severity": sev, "detail": detail}, ensure_ascii=False) + "\n")
PYEOF
}

cleanup() {
  docker rm -f "$TEST_CONT" >/dev/null 2>&1 || true
}
trap cleanup EXIT

# Encontra o dump mais recente
LATEST=$(ls -1t $BACKUP_GLOB 2>/dev/null | head -n 1 || true)
if [[ -z "$LATEST" || ! -f "$LATEST" ]]; then
  emit_event "backup_restore_failed" "critical" "Nenhum dump encontrado para $BACKUP_GLOB"
  exit 1
fi

PG_IMAGE=$(docker inspect -f '{{.Config.Image}}' "$PROD_PG" 2>/dev/null || echo "postgres:16-alpine")

# Sobe Postgres descartavel isolado (sem expor porta no host)
docker run -d --rm --name "$TEST_CONT" \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=restoretest \
  -e POSTGRES_DB=restore_check \
  "$PG_IMAGE" >/dev/null

# Aguarda Postgres ficar pronto (ate 30s)
for _ in $(seq 1 30); do
  if docker exec "$TEST_CONT" pg_isready -U postgres -d restore_check >/dev/null 2>&1; then
    break
  fi
  sleep 1
done

# Auto-detecta formato custom (PGDMP -> pg_restore) vs SQL plano (psql)
MAGIC=$(gunzip -c "$LATEST" 2>/dev/null | head -c 5 | tr -cd 'A-Z' || true)
if [[ "$MAGIC" == "PGDMP" ]]; then
  gunzip -c "$LATEST" | docker exec -i "$TEST_CONT" pg_restore --no-owner --no-acl -U postgres -d restore_check >/dev/null 2>&1 || true
else
  gunzip -c "$LATEST" | docker exec -i "$TEST_CONT" psql -U postgres -d restore_check >/dev/null 2>&1 || true
fi

TABLES=$(docker exec "$TEST_CONT" psql -U postgres -d restore_check -tAc "SELECT count(*) FROM information_schema.tables WHERE table_schema = 'public';" 2>/dev/null | tr -d '[:space:]' || echo "0")

if [[ "${TABLES:-0}" =~ ^[0-9]+$ ]] && [[ "$TABLES" -gt 0 ]]; then
  emit_event "backup_restore_ok" "info" "Restore validado: $(basename "$LATEST") ($TABLES tabelas restauradas em container descartavel)"
  echo "RESTORE_OK: $(basename "$LATEST") -> $TABLES tables"
else
  emit_event "backup_restore_failed" "critical" "Falha ao restaurar $(basename "$LATEST") (tabelas=${TABLES:-0})"
  echo "RESTORE_FAILED: $(basename "$LATEST")"
  exit 1
fi
