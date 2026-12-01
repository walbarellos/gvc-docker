#!/usr/bin/env bash
# ==============================================================================
# Deploy automatizado do GVC Docker na VM dedicada (ex: 10.24.18.20)
# Uso:
#   ./scripts/deploy-remoto.sh [usuario@ip]
# Exemplo:
#   ./scripts/deploy-remoto.sh srvgvc@10.24.18.20
# ==============================================================================
set -euo pipefail

TARGET="${1:-srvgvc@10.24.18.20}"
REMOTE_DIR="/home/${TARGET%@*}/gvc-docker"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
REMOTE_IP="${TARGET#*@}"

echo "============================================================"
echo " Deploy GVC Docker -> $TARGET ($REMOTE_DIR)"
echo "============================================================"

# 1. Verifica conectividade SSH
echo "[1/6] Testando conexão SSH com $TARGET..."
ssh -o ConnectTimeout=8 -o BatchMode=yes "$TARGET" "echo 'SSH OK: '$(hostname)" || {
  echo "ERRO: Não foi possível conectar por chave SSH em $TARGET."
  echo "Antes, copie sua chave com:"
  echo "  ssh-copy-id -i ~/.ssh/id_ed25519.pub $TARGET"
  exit 1
}

# 2. Garante Docker, Compose e qemu-guest-agent na VM
echo "[2/6] Verificando Docker e qemu-guest-agent na VM..."
ssh "$TARGET" 'bash -s' <<'EOF'
set -e
if ! command -v docker >/dev/null 2>&1; then
  echo "Instalando Docker..."
  curl -fsSL https://get.docker.com | sudo sh
  sudo usermod -aG docker "$USER"
fi
if ! dpkg -s qemu-guest-agent >/dev/null 2>&1; then
  echo "Instalando qemu-guest-agent..."
  sudo apt-get update -qq && sudo apt-get install -y -qq qemu-guest-agent
  sudo systemctl enable --now qemu-guest-agent
fi
mkdir -p "$HOME/gvc-docker"
EOF

# 3. Sincroniza arquivos do projeto (sem .env, node_modules, dist, .git)
echo "[3/6] Sincronizando arquivos para $TARGET:$REMOTE_DIR..."
rsync -az --delete \
  --exclude '.git/' \
  --exclude '.env' \
  --exclude 'node_modules/' \
  --exclude 'frontend/node_modules/' \
  --exclude 'frontend/dist/' \
  --exclude 'backend/node_modules/' \
  --exclude 'backend/dist/' \
  --exclude 'backups/' \
  --exclude 'database/' \
  "$PROJECT_DIR/" "$TARGET:$REMOTE_DIR/"

# 4. Gera .env seguro automaticamente se ainda não existir na VM
echo "[4/6] Garantindo .env de produção na VM..."
ssh "$TARGET" "REMOTE_DIR='$REMOTE_DIR' REMOTE_IP='$REMOTE_IP' bash -s" <<'EOF'
set -e
cd "$REMOTE_DIR"
if [ ! -f .env ]; then
  DB_PASS=$(openssl rand -hex 18)
  JWT_SEC=$(openssl rand -hex 32)
  cat > .env <<ENVFILE
DB_NAME=gvc
DB_USER=gvc_admin
DB_PASSWORD=${DB_PASS}

JWT_SECRET=${JWT_SEC}
JWT_EXPIRES_IN=8h

API_PORT=3001
FRONTEND_PORT=3000
CORS_ORIGIN=http://${REMOTE_IP},http://${REMOTE_IP}:3000
NODE_ENV=production

BRASIL_API_URL=https://brasilapi.com.br/api/cpf/v1
SENTRY_DSN=

# E-mail (Zimbra FEM) — preencher quando credenciais SMTP estiverem liberadas
SMTP_HOST=mail.ac.gov.br
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=
SMTP_SECURE=false
SMTP_SENDER_NAME="Sistema GVC - Gestão de Visitantes Culturais"
ENVFILE
  chmod 600 .env
  echo ".env gerado com senhas fortes em $REMOTE_DIR/.env"
else
  echo ".env existente mantido."
fi
EOF

# 5. Build, subida da stack de produção e push do schema Prisma
echo "[5/6] Subindo containers (docker-compose.prod.yml) e aplicando schema Prisma..."
ssh "$TARGET" "REMOTE_DIR='$REMOTE_DIR' bash -s" <<'EOF'
set -e
cd "$REMOTE_DIR"
chmod +x backup/pg_backup.sh scripts/status.sh 2>/dev/null || true

docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build

echo "Aguardando API ficar saudável..."
for i in $(seq 1 30); do
  if docker exec gvc-api curl -sf http://localhost:3001/health >/dev/null 2>&1; then
    break
  fi
  sleep 2
done

echo "Aplicando schema Prisma no PostgreSQL..."
docker exec gvc-api npx prisma db push --accept-data-loss=false || docker exec gvc-api npx prisma db push

# Configura cron diário às 02:00 se ainda não estiver configurado
CRON_LINE="0 2 * * * $REMOTE_DIR/backup/pg_backup.sh >> $REMOTE_DIR/backup/backup.log 2>&1"
(crontab -l 2>/dev/null | grep -v 'pg_backup.sh'; echo "$CRON_LINE") | crontab -
echo "Cron de backup diário (02:00) configurado."
EOF

# 6. Validação final
echo "[6/6] Validando saúde da stack na VM..."
ssh "$TARGET" "$REMOTE_DIR/scripts/status.sh"

echo "============================================================"
echo " Deploy finalizado!"
echo "   Agendamento Público: http://${REMOTE_IP}/agendamento"
echo "   Gerenciamento (LAN): http://${REMOTE_IP}/gerenciamento"
echo "============================================================"
