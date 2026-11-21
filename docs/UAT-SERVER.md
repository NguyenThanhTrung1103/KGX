# Private LAN UAT Server Guide (`uat-lan` / `192.168.99.75`)

> **Security Note:** This document contains **zero passwords, zero private keys, and zero production credentials**. SSH authentication uses local key `~/.ssh/id_ed25519` via alias `uat-lan` in `~/.ssh/config`.

---

## 1. Server Connection & Specs

| Property | Value |
| --- | --- |
| **Environment** | Private LAN UAT Only (non-public) |
| **SSH Alias** | `uat-lan` (`ssh uat-lan`) |
| **Host / Port / User** | `192.168.99.75` · Port `22` · User `root` |
| **OS** | Linux `6.8.12-20-pve` (`x86_64`) |
| **Compute / Disk** | `2` vCPU · `4.0 GiB` RAM · `40 GB` root disk |
| **Container Runtime** | `Docker 29.4.3` · `Docker Compose v5.1.3` |

---

## 2. Existing Workloads on Host (DO NOT MODIFY OR STOP)

- `/opt/kdp3d` — `kdp3d_frontend` (port `3000`), `kdp3d_backend`, `kdp3d_mysql`, network `kdp3d_kdp-network`
- `/srv/exam-platform` — network `exam-platform_default`

---

## 3. KGX UAT Isolation & Execution (`kgx-uat`)

- **Approved UAT Directory:** `/opt/kgx-uat`
- **Compose Project:** `kgx-uat` (`docker compose -p kgx-uat -f docker/security-lab/docker-compose.yml ...`)
- **Isolated Network:** `kgx-uat_kgx-lab-net` (`internal: true`, zero internet egress, zero public host ports)

### Sync Clean Source & Run KGX UAT
```powershell
git archive --format=tar.gz -o "$env:TEMP\kgx-uat.tar.gz" HEAD
scp -o BatchMode=yes "$env:TEMP\kgx-uat.tar.gz" uat-lan:/tmp/kgx-uat.tar.gz
Remove-Item "$env:TEMP\kgx-uat.tar.gz" -Force
ssh -o BatchMode=yes uat-lan "rm -rf /opt/kgx-uat && mkdir -p /opt/kgx-uat && tar -xzf /tmp/kgx-uat.tar.gz -C /opt/kgx-uat && rm -f /tmp/kgx-uat.tar.gz && cd /opt/kgx-uat && docker compose -p kgx-uat -f docker/security-lab/docker-compose.yml build && docker compose -p kgx-uat -f docker/security-lab/docker-compose.yml up --abort-on-container-exit --exit-code-from security-runner"
```

### Cleanup Only KGX UAT Resources
```powershell
ssh -o BatchMode=yes uat-lan "cd /opt/kgx-uat && docker compose -p kgx-uat -f docker/security-lab/docker-compose.yml down"
```

> **Safety Rules:** Never run `docker system prune` or `docker volume prune`. Never modify host firewall, DNS, SSH daemon, or non-KGX containers/volumes. **Production remains `NO-GO`.**
