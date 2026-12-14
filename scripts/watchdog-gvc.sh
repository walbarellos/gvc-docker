#!/usr/bin/env bash
# Watchdog leve do GVC — verifica containers e HTTP (portas 80 e 3000) a cada 5 min
set -u

LOG="/home/srvportal/gvc-docker/logs/watchdog.log"
mkdir -p "$(dirname "$LOG")"
ts() { date "+%Y-%m-%d %H:%M:%S"; }

# 1. Reinicia qualquer container gvc-* parado ou unhealthy
for name in gvc-db gvc-api gvc-frontend; do
  state=$(docker inspect -f "{{.State.Status}}:{{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}}" "$name" 2>/dev/null || echo "missing:none")
  if [[ "$state" != running:healthy && "$state" != running:none && "$state" != running:starting ]]; then
    echo "[$(ts)] ALERTA: $name em estado ($state). Reiniciando..." >> "$LOG"
    docker restart "$name" >> "$LOG" 2>&1 || true
  fi
done

# 2. Checa HTTP 200 na API publica (:80/api/health) e no painel interno (:3000/gerenciamento)
check_http() {
  local c1 c2
  c1=$(curl -s -o /dev/null -w "%{http_code}" --max-time 8 http://127.0.0.1/api/health || echo "000")
  c2=$(curl -s -o /dev/null -w "%{http_code}" --max-time 8 http://10.24.18.20:3000/gerenciamento || echo "000")
  [[ "$c1" == "200" && "$c2" == "200" ]]
}

if ! check_http; then
  sleep 5
  if ! check_http; then
    echo "[$(ts)] ALERTA: Falha HTTP no GVC (:80 ou :3000). Reiniciando gvc-api e gvc-frontend..." >> "$LOG"
    docker restart gvc-api gvc-frontend >> "$LOG" 2>&1 || true
  fi
fi

# Mantem log enxuto (ultimas 500 linhas)
if [[ -f "$LOG" ]] && [[ $(wc -l < "$LOG") -gt 500 ]]; then
  tail -n 300 "$LOG" > "${LOG}.tmp" && mv "${LOG}.tmp" "$LOG"
fi
