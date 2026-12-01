#!/usr/bin/env bash
# ==============================================================================
# Provisionamento automatizado de VM Ubuntu 24.04 (Cloud-Init) no Proxmox VE
# Ambiente: Host srvfem (10.24.18.10) | Storage: local-lvm | Bridge: vmbr0
#
# IMPORTANTE:
#   - Por padrão cria o VMID 106 (NÃO mexe na VM 105 existente).
#   - Aborta automaticamente se o VMID já existir.
#   - Já sobe com IP fixo, usuário, chave SSH, onboot=1 e qemu-guest-agent.
#
# Como usar (no Shell do Proxmox VE em https://10.24.18.10:8006):
#   VMID=106 VM_NAME=GVC-Prod VM_IP=10.24.18.21/24 bash proxmox-criar-vm-gvc.sh
# ==============================================================================
set -euo pipefail

VMID="${VMID:-106}"
VM_NAME="${VM_NAME:-GVC-Prod}"
VM_IP="${VM_IP:-10.24.18.21/24}"
VM_GW="${VM_GW:-10.24.18.1}"
VM_DNS="${VM_DNS:-10.1.2.9}"
VM_USER="${VM_USER:-srvgvc}"
VM_PASS="${VM_PASS:-}"
SSH_PUBKEY="${SSH_PUBKEY:-ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAICoiG3d38FLEvdj6RLRQ/yPM9Zn0LQF2y01Ye4wuJmBk willianalbarello@gmail.com}"

STORAGE="${STORAGE:-local-lvm}"
BRIDGE="${BRIDGE:-vmbr0}"
CORES="${CORES:-6}"
RAM_MB="${RAM_MB:-6144}"
DISK_SIZE="${DISK_SIZE:-250G}"

IMG_URL="https://cloud-images.ubuntu.com/noble/current/noble-server-cloudimg-amd64.img"
IMG_FILE="/var/lib/vz/template/iso/ubuntu-24.04-cloudimg-amd64.img"

if qm status "$VMID" >/dev/null 2>&1; then
  echo "ERRO: VMID $VMID já existe no Proxmox! Escolha outro VMID (ex: VMID=107)." >&2
  exit 1
fi

echo "============================================================"
echo " Criando VM $VMID ($VM_NAME)"
echo "   IP: $VM_IP | GW: $VM_GW | DNS: $VM_DNS"
echo "   Hardware: ${CORES} cores [host] | ${RAM_MB} MiB RAM | ${DISK_SIZE} (${STORAGE})"
echo "   Usuário: ${VM_USER} (com chave SSH configurada)"
echo "============================================================"

# 1. Baixa imagem oficial Ubuntu 24.04 Cloud-Init (se ainda não existir)
if [ ! -f "$IMG_FILE" ]; then
  echo "[1/5] Baixando Ubuntu 24.04 Cloud Image..."
  wget -q --show-progress -O "$IMG_FILE" "$IMG_URL"
else
  echo "[1/5] Imagem Cloud-Init já existe em $IMG_FILE"
fi

# 2. Cria a VM com padrões modernos (q35, VirtIO SCSI, CPU host, onboot=1)
echo "[2/5] Criando estrutura da VM $VMID..."
qm create "$VMID" \
  --name "$VM_NAME" \
  --memory "$RAM_MB" \
  --cores "$CORES" \
  --cpu host \
  --machine q35 \
  --scsihw virtio-scsi-single \
  --net0 "virtio,bridge=${BRIDGE},firewall=1" \
  --ostype l26 \
  --agent enabled=1 \
  --onboot 1

# 3. Importa disco e redimensiona para 250G
echo "[3/5] Importando e redimensionando disco para $DISK_SIZE..."
qm importdisk "$VMID" "$IMG_FILE" "$STORAGE" >/dev/null
qm set "$VMID" --scsi0 "${STORAGE}:vm-${VMID}-disk-0,discard=on,iothread=1"
qm disk resize "$VMID" scsi0 "$DISK_SIZE"
qm set "$VMID" --boot order=scsi0

# 4. Configura Cloud-Init (usuário, chave SSH, IP fixo, DNS)
echo "[4/5] Configurando Cloud-Init..."
qm set "$VMID" --ide2 "${STORAGE}:cloudinit"
qm set "$VMID" --ciuser "$VM_USER"
if [ -n "$VM_PASS" ]; then
  qm set "$VMID" --cipassword "$VM_PASS"
fi

KEY_TMP="$(mktemp)"
echo "$SSH_PUBKEY" > "$KEY_TMP"
qm set "$VMID" --sshkeys "$KEY_TMP"
rm -f "$KEY_TMP"

qm set "$VMID" --ipconfig0 "ip=${VM_IP},gw=${VM_GW}"
qm set "$VMID" --nameserver "$VM_DNS"
qm set "$VMID" --serial0 socket --vga serial0

# 5. Inicia a VM
echo "[5/5] Iniciando VM $VMID..."
qm start "$VMID"

echo "============================================================"
echo " VM $VMID ($VM_NAME) criada e iniciada!"
echo " Aguarde ~30s para o Cloud-Init finalizar e rode no seu PC:"
echo "   ./scripts/deploy-remoto.sh ${VM_USER}@${VM_IP%%/*}"
echo "============================================================"
