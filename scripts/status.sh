#!/usr/bin/env bash
# Diagnóstico rápido do GVC Docker na VM
set -euo pipefail

echo "=== Containers GVC ==="
docker ps --filter "name=gvc-" --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"

echo ""
echo "=== Consumo de Recursos ==="
docker stats --no-stream --format "table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.MemPerc}}" gvc-db gvc-api gvc-frontend 2>/dev/null || true

echo ""
echo "=== Teste de Rotas HTTP (localhost) ==="
for path in "/api/health" "/agendamento" "/gerenciamento"; do
  code=$(curl -s -o /dev/null -w "%{http_code}" "http://127.0.0.1${path}" || echo "ERR")
  printf "  %-20s -> HTTP %s\n" "$path" "$code"
done

echo ""
echo "=== Último Backup ==="
ls -lh "$(dirname "$0")/../backups/"gvc_*.sql.gz 2>/dev/null | tail -n 3 || echo "  (nenhum backup gerado ainda)"
