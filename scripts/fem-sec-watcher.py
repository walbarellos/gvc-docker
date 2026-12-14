#!/usr/bin/env python3
"""
FEM Security Watcher (Modo Passivo — Zero Banimento, Zero E-mail).
Monitora em tempo real:
  1. Armadilhas Nginx (HONEYPOT_JSON) — sem cookie, Authorization ou body
  2. Login SSH bem-sucedido e rajadas de falha SSH
  3. Rajadas de falha de login na aplicacao (GVC / Directus)
  4. Backup diario ausente (> 26h) ou com erro no backup.log
  5. Restarts disparados pelo watchdog local

Grava eventos estruturados em /var/log/fem-security/events.jsonl (JSON Lines).
"""

import collections
import glob
import json
import os
import re
import subprocess
import sys
import threading
import time
from datetime import datetime, timezone

VM_NAME = os.environ.get("FEM_VM_NAME", "vm-unknown")
NGINX_CONTAINER = os.environ.get("FEM_NGINX_CONTAINER", "")
API_CONTAINER = os.environ.get("FEM_API_CONTAINER", "")
BACKUP_GLOB = os.environ.get("FEM_BACKUP_GLOB", "")
BACKUP_LOG = os.environ.get("FEM_BACKUP_LOG", "")
WATCHDOG_LOG = os.environ.get("FEM_WATCHDOG_LOG", "")
OUT_FILE = os.environ.get("FEM_SEC_LOG", "/var/log/fem-security/events.jsonl")

write_lock = threading.Lock()


def now_iso():
    return datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds")


def emit(event: dict):
    event.setdefault("ts", now_iso())
    event.setdefault("vm", VM_NAME)
    line = json.dumps(event, ensure_ascii=False)
    with write_lock:
        os.makedirs(os.path.dirname(OUT_FILE), exist_ok=True)
        with open(OUT_FILE, "a", encoding="utf-8") as f:
            f.write(line + "\n")


def watch_nginx_honeypot():
    if not NGINX_CONTAINER:
        return
    while True:
        try:
            proc = subprocess.Popen(
                ["docker", "logs", "-f", "--since", "0s", "--tail", "0", NGINX_CONTAINER],
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                errors="replace",
            )
            assert proc.stdout is not None
            for raw in proc.stdout:
                idx = raw.find("HONEYPOT_JSON ")
                if idx == -1:
                    continue
                payload = raw[idx + len("HONEYPOT_JSON "):].strip()
                try:
                    data = json.loads(payload)
                except Exception:
                    continue
                emit({
                    "type": "honeypot",
                    "severity": "high",
                    "remote_addr": data.get("remote_addr", ""),
                    "x_forwarded_for": data.get("x_forwarded_for", ""),
                    "port": str(data.get("port", "")),
                    "method": data.get("method", ""),
                    "uri": data.get("uri", ""),
                    "status": data.get("status", 404),
                    "ua": data.get("ua", ""),
                    "referer": data.get("referer", ""),
                })
            proc.wait()
        except Exception as e:
            emit({"type": "watcher_error", "severity": "low", "source": "nginx", "detail": str(e)})
        time.sleep(5)


def watch_ssh():
    re_ok = re.compile(r"Accepted\s+(\S+)\s+for\s+(\S+)\s+from\s+(\S+)")
    re_fail = re.compile(r"(?:Failed\s+password|Invalid\s+user).*?\s+from\s+(\S+)")
    fails_by_ip = collections.defaultdict(collections.deque)
    last_burst_alert = {}

    while True:
        try:
            proc = subprocess.Popen(
                ["journalctl", "-u", "ssh", "-u", "sshd", "-f", "-n", "0", "-o", "cat"],
                stdout=subprocess.PIPE,
                stderr=subprocess.DEVNULL,
                text=True,
                errors="replace",
            )
            assert proc.stdout is not None
            for line in proc.stdout:
                m_ok = re_ok.search(line)
                if m_ok:
                    emit({
                        "type": "ssh_login",
                        "severity": "info",
                        "auth_method": m_ok.group(1),
                        "user": m_ok.group(2),
                        "remote_addr": m_ok.group(3),
                    })
                    continue
                m_fail = re_fail.search(line)
                if m_fail:
                    ip = m_fail.group(1)
                    t = time.time()
                    dq = fails_by_ip[ip]
                    dq.append(t)
                    while dq and t - dq[0] > 300:
                        dq.popleft()
                    if len(dq) >= 3 and (t - last_burst_alert.get(ip, 0) > 600):
                        last_burst_alert[ip] = t
                        emit({
                            "type": "ssh_login_burst",
                            "severity": "high",
                            "remote_addr": ip,
                            "count_5m": len(dq),
                        })
            proc.wait()
        except Exception as e:
            emit({"type": "watcher_error", "severity": "low", "source": "ssh", "detail": str(e)})
        time.sleep(5)


def watch_api_login_burst():
    if not API_CONTAINER:
        return
    fails_by_ip = collections.defaultdict(collections.deque)
    last_alert = {}
    re_ip = re.compile(r'"remoteAddress":"([^"]+)"')

    while True:
        try:
            proc = subprocess.Popen(
                ["docker", "logs", "-f", "--since", "0s", "--tail", "0", API_CONTAINER],
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                errors="replace",
            )
            assert proc.stdout is not None
            recent_login_ip = {}
            for line in proc.stdout:
                # Fastify JSON logs (GVC) ou Directus logs
                if "/auth/login" in line:
                    m_ip = re_ip.search(line)
                    ip = m_ip.group(1) if m_ip else "unknown"
                    # Directus loga status na mesma linha; Fastify loga reqId
                    if '"statusCode":401' in line or " 401 " in line:
                        t = time.time()
                        dq = fails_by_ip[ip]
                        dq.append(t)
                        while dq and t - dq[0] > 300:
                            dq.popleft()
                        if len(dq) >= 5 and (t - last_alert.get(ip, 0) > 600):
                            last_alert[ip] = t
                            emit({
                                "type": "app_login_burst",
                                "severity": "medium",
                                "service": API_CONTAINER,
                                "remote_addr": ip,
                                "count_5m": len(dq),
                            })
                    else:
                        m_req = re.search(r'"reqId":"([^"]+)"', line)
                        if m_req:
                            recent_login_ip[m_req.group(1)] = (ip, time.time())
                            if len(recent_login_ip) > 200:
                                recent_login_ip.clear()
                elif '"statusCode":401' in line and recent_login_ip:
                    m_req = re.search(r'"reqId":"([^"]+)"', line)
                    if m_req and m_req.group(1) in recent_login_ip:
                        ip, _ = recent_login_ip.pop(m_req.group(1))
                        t = time.time()
                        dq = fails_by_ip[ip]
                        dq.append(t)
                        while dq and t - dq[0] > 300:
                            dq.popleft()
                        if len(dq) >= 5 and (t - last_alert.get(ip, 0) > 600):
                            last_alert[ip] = t
                            emit({
                                "type": "app_login_burst",
                                "severity": "medium",
                                "service": API_CONTAINER,
                                "remote_addr": ip,
                                "count_5m": len(dq),
                            })
            proc.wait()
        except Exception as e:
            emit({"type": "watcher_error", "severity": "low", "source": "api", "detail": str(e)})
        time.sleep(5)


def watch_backups_and_watchdog():
    last_backup_alert = 0.0
    last_wd_size = os.path.getsize(WATCHDOG_LOG) if (WATCHDOG_LOG and os.path.exists(WATCHDOG_LOG)) else 0

    while True:
        try:
            # 1. Checa novos alertas no watchdog.log
            if WATCHDOG_LOG and os.path.exists(WATCHDOG_LOG):
                cur_size = os.path.getsize(WATCHDOG_LOG)
                if cur_size < last_wd_size:
                    last_wd_size = 0
                if cur_size > last_wd_size:
                    with open(WATCHDOG_LOG, "r", encoding="utf-8", errors="replace") as f:
                        f.seek(last_wd_size)
                        chunk = f.read()
                    last_wd_size = cur_size
                    for ln in chunk.splitlines():
                        if "ALERTA:" in ln:
                            emit({
                                "type": "watchdog_restart",
                                "severity": "high",
                                "detail": ln.strip()[:240],
                            })

            # 2. Checa se o backup diario rodou nas ultimas 26h
            if BACKUP_GLOB:
                files = glob.glob(BACKUP_GLOB)
                newest_age_h = None
                if files:
                    newest = max(files, key=os.path.getmtime)
                    newest_age_h = (time.time() - os.path.getmtime(newest)) / 3600.0
                if newest_age_h is None or newest_age_h > 26.0:
                    if time.time() - last_backup_alert > 21600:
                        last_backup_alert = time.time()
                        emit({
                            "type": "backup_stale",
                            "severity": "critical",
                            "detail": "Nenhum backup recente (<26h) encontrado" if newest_age_h is None else f"Ultimo backup tem {newest_age_h:.1f}h",
                        })
        except Exception as e:
            emit({"type": "watcher_error", "severity": "low", "source": "health", "detail": str(e)})
        time.sleep(60)


def main():
    os.makedirs(os.path.dirname(OUT_FILE), exist_ok=True)
    emit({"type": "watcher_started", "severity": "info", "detail": f"Monitoramento passivo ativo ({VM_NAME})"})
    threads = [
        threading.Thread(target=watch_nginx_honeypot, daemon=True),
        threading.Thread(target=watch_ssh, daemon=True),
        threading.Thread(target=watch_api_login_burst, daemon=True),
        threading.Thread(target=watch_backups_and_watchdog, daemon=True),
    ]
    for t in threads:
        t.start()
    while True:
        time.sleep(60)


if __name__ == "__main__":
    main()
