#!/usr/bin/env python3
"""
FEM Security Watcher v3 (Modo Passivo — Zero Banimento, Zero E-mail).
Le configuracoes de /etc/fem-security/config.json (sem hardcode de IPs/iscas).
Monitora em tempo real:
  1. Armadilhas Nginx (HONEYPOT_JSON) — sem cookie, Authorization ou body
  2. Login SSH bem-sucedido:
     - IP na whitelist -> info (ssh_login)
     - Chave crossbackup autorizada (fingerprint exato) -> info (ssh_backup_sync)
     - Movimento lateral entre VMs com outra chave -> CRITICAL (ssh_lateral_movement)
     - Qualquer outro IP -> CRITICAL (ssh_login_unknown_ip)
  3. Rajadas de falha de login SSH e na aplicacao (GVC / Directus) + Honeytokens
  4. Integridade de arquivos criticos e containers (FIM SHA-256 a cada 5 min)
  5. Backup diario ausente (> 26h) e restarts disparados pelo watchdog local
"""

import collections
import glob
import hashlib
import json
import os
import re
import subprocess
import threading
import time
from datetime import datetime, timezone

CONFIG_PATH = os.environ.get("FEM_SEC_CONFIG", "/etc/fem-security/config.json")


def load_config():
    if os.path.exists(CONFIG_PATH):
        try:
            with open(CONFIG_PATH, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            pass
    return {}


CFG = load_config()

VM_NAME = CFG.get("vm_name") or os.environ.get("FEM_VM_NAME", "vm-unknown")
NGINX_CONTAINER = CFG.get("nginx_container") or os.environ.get("FEM_NGINX_CONTAINER", "")
API_CONTAINER = CFG.get("api_container") or os.environ.get("FEM_API_CONTAINER", "")
BACKUP_GLOB = CFG.get("backup_glob") or os.environ.get("FEM_BACKUP_GLOB", "")
WATCHDOG_LOG = CFG.get("watchdog_log") or os.environ.get("FEM_WATCHDOG_LOG", "")
OUT_FILE = CFG.get("sec_log") or os.environ.get("FEM_SEC_LOG", "/var/log/fem-security/events.jsonl")
FIM_FILES = CFG.get("fim_files") or [p.strip() for p in os.environ.get("FEM_FIM_FILES", "").split(",") if p.strip()]
FIM_STATE_FILE = CFG.get("fim_state") or os.environ.get("FEM_FIM_STATE", "/var/lib/fem-security/fim-baseline.json")
TRUSTED_SSH_IPS = set(CFG.get("trusted_ssh_ips") or ["127.0.0.1", "10.24.18.92", "10.24.18.80"])
PEER_VM_IPS = set(CFG.get("peer_vm_ips") or ["10.24.18.15", "10.24.18.20"])
TRUSTED_BACKUP_FPS = set(CFG.get("trusted_backup_fingerprints") or [])
HONEYTOKEN_USERS = [u.strip().lower() for u in (CFG.get("honeytoken_users") or ["admin.backup@fem.ac.gov.br", "suporte.ti@fem.ac.gov.br"]) if u.strip()]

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


def sha256_file(path: str) -> str:
    if not os.path.exists(path):
        return "MISSING"
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def sha256_cmd(cmd: list) -> str:
    p = subprocess.run(cmd, capture_output=True, text=True)
    return hashlib.sha256(p.stdout.strip().encode("utf-8")).hexdigest()


def collect_fim_snapshot() -> dict:
    snap = {}
    for p in FIM_FILES:
        snap[f"file:{p}"] = sha256_file(p)
    snap["cmd:crontab_srvportal"] = sha256_cmd(["crontab", "-u", "srvportal", "-l"])
    p_ps = subprocess.run(["docker", "ps", "--format", "{{.Names}}"], capture_output=True, text=True)
    names = sorted([x.strip() for x in p_ps.stdout.splitlines() if x.strip()])
    snap["docker:containers"] = ",".join(names)
    return snap


def watch_fim():
    os.makedirs(os.path.dirname(FIM_STATE_FILE), exist_ok=True)
    if os.path.exists(FIM_STATE_FILE):
        try:
            with open(FIM_STATE_FILE, "r", encoding="utf-8") as f:
                baseline = json.load(f)
        except Exception:
            baseline = collect_fim_snapshot()
            with open(FIM_STATE_FILE, "w", encoding="utf-8") as f:
                json.dump(baseline, f, indent=2)
    else:
        baseline = collect_fim_snapshot()
        with open(FIM_STATE_FILE, "w", encoding="utf-8") as f:
            json.dump(baseline, f, indent=2)
        emit({"type": "fim_baseline_created", "severity": "info", "detail": f"Baseline FIM criado ({len(baseline)} itens)"})

    while True:
        time.sleep(300)
        try:
            current = collect_fim_snapshot()
            diffs = []
            for k, new_val in current.items():
                old_val = baseline.get(k)
                if old_val != new_val:
                    diffs.append(f"{k} (antes={str(old_val)[:16]} -> agora={str(new_val)[:16]})")
            if diffs:
                emit({
                    "type": "integrity_change",
                    "severity": "critical",
                    "detail": "; ".join(diffs)[:350],
                })
                baseline = current
                with open(FIM_STATE_FILE, "w", encoding="utf-8") as f:
                    json.dump(baseline, f, indent=2)
        except Exception as e:
            emit({"type": "watcher_error", "severity": "low", "source": "fim", "detail": str(e)})


def watch_nginx_honeypot():
    if not NGINX_CONTAINER:
        return
    sid_ips = collections.defaultdict(set)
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
                rip = data.get("remote_addr", "")
                sid = data.get("sid", "")
                xff = data.get("xff", data.get("x_forwarded_for", ""))
                via = data.get("via", "")
                fwd = data.get("fwd", "")
                real_ip = data.get("real_ip", "")
                client_ip = data.get("client_ip", "")

                hints = []
                if any(v and v != rip for v in (xff, fwd, real_ip, client_ip)):
                    hints.append("proxy_leak_ip")
                elif via:
                    hints.append("proxy_via_only")

                sev = "high"
                if sid and rip:
                    sid_ips[sid].add(rip)
                    if len(sid_ips) > 5000:
                        sid_ips.clear()
                    if len(sid_ips[sid]) > 1:
                        hints.append(f"same_sid_multi_ip({','.join(sorted(sid_ips[sid]))})")
                        sev = "critical"

                emit({
                    "type": "honeypot",
                    "severity": sev,
                    "remote_addr": rip,
                    "sid": sid,
                    "x_forwarded_for": xff,
                    "via": via,
                    "fwd": fwd,
                    "real_ip": real_ip,
                    "client_ip": client_ip,
                    "lang": data.get("lang", ""),
                    "proxy_hint": ",".join(hints) if hints else "",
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
    re_ok = re.compile(r"Accepted\s+(\S+)\s+for\s+(\S+)\s+from\s+(\S+)(?:.*?(SHA256:\S+))?")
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
                    method, user, ip, fp = m_ok.group(1), m_ok.group(2), m_ok.group(3), m_ok.group(4) or ""
                    if ip in TRUSTED_SSH_IPS:
                        ev_type, sev = "ssh_login", "info"
                    elif ip in PEER_VM_IPS and fp and fp in TRUSTED_BACKUP_FPS:
                        ev_type, sev = "ssh_backup_sync", "info"
                    elif ip in PEER_VM_IPS:
                        ev_type, sev = "ssh_lateral_movement", "critical"
                    else:
                        ev_type, sev = "ssh_login_unknown_ip", "critical"
                    emit({
                        "type": ev_type,
                        "severity": sev,
                        "auth_method": method,
                        "user": user,
                        "remote_addr": ip,
                        "fingerprint": fp,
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
                low = line.lower()
                for ht in HONEYTOKEN_USERS:
                    if ht in low:
                        try:
                            j = json.loads(line)
                        except Exception:
                            j = {}
                        rip = j.get("remoteAddress") or (re_ip.search(line).group(1) if re_ip.search(line) else "unknown")
                        xff = j.get("xff", "")
                        via = j.get("via", "")
                        fwd = j.get("fwd", "")
                        hints = []
                        if any(v and v != rip for v in (xff, fwd)):
                            hints.append("proxy_leak_ip")
                        elif via:
                            hints.append("proxy_via_only")
                        emit({
                            "type": "honeytoken_login",
                            "severity": "critical",
                            "service": API_CONTAINER,
                            "remote_addr": rip,
                            "sid": j.get("sid", ""),
                            "ua": j.get("ua", ""),
                            "lang": j.get("lang", ""),
                            "x_forwarded_for": xff,
                            "via": via,
                            "fwd": fwd,
                            "referer": j.get("referer", ""),
                            "proxy_hint": ",".join(hints) if hints else "",
                            "detail": f"Tentativa de uso de conta isca: {ht}",
                        })
                        break

                if "/auth/login" in line:
                    m_ip = re_ip.search(line)
                    ip = m_ip.group(1) if m_ip else "unknown"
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

            if BACKUP_GLOB:
                files = [f for f in glob.glob(BACKUP_GLOB) if "latest" not in os.path.basename(f)]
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
    emit({"type": "watcher_started", "severity": "info", "detail": f"Monitoramento passivo v3 ativo ({VM_NAME})"})
    threads = [
        threading.Thread(target=watch_nginx_honeypot, daemon=True),
        threading.Thread(target=watch_ssh, daemon=True),
        threading.Thread(target=watch_api_login_burst, daemon=True),
        threading.Thread(target=watch_backups_and_watchdog, daemon=True),
        threading.Thread(target=watch_fim, daemon=True),
    ]
    for t in threads:
        t.start()
    while True:
        time.sleep(60)


if __name__ == "__main__":
    main()
