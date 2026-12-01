#!/usr/bin/env bash
# Diagnóstico rápido do GVC Docker na VM (portas separadas: 80 público / 3000 interno)
set -euo pipefail

echo "=== Containers GVC ==="
docker ps --filter "name=gvc-" --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"

echo ""
echo "=== Consumo de Recursos ==="
docker stats --no-stream --format "table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.MemPerc}}" gvc-db gvc-api gvc-frontend 2>/dev/null || true

echo ""
echo "=== Teste de Rotas HTTP (Portas Separadas) ==="
printf "  %-34s -> HTTP %s (esperado 200)\n" "Porta 80   /api/health" "$(curl -s -o /dev/null -w '%{http_code}' 'http://127.0.0.1:80/api/health' || echo ERR)"
printf "  %-34s -> HTTP %s (esperado 200)\n" "Porta 80   /agendamento" "$(curl -s -o /dev/null -w '%{http_code}' 'http://127.0.0.1:80/agendamento' || echo ERR)"
printf "  %-34s -> HTTP %s (esperado 403)\n" "Porta 80   /gerenciamento" "$(curl -s -o /dev/null -w '%{http_code}' 'http://127.0.0.1:80/gerenciamento' || echo ERR)"
printf "  %-34s -> HTTP %s (esperado 200)\n" "Porta 3000 /gerenciamento" "$(curl -s -o /dev/null -w '%{http_code}' 'http://127.0.0.1:3000/gerenciamento' || echo ERR)"

echo ""
echo "=== Último Backup ==="
ls -lh "$(dirname "$0")/../backups/"gvc_*.sql.gz 2>/dev/null | tail -n 3 || echo "  (nenhum backup gerado ainda)"
