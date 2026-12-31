#!/usr/bin/env bash
# Rashtrix media server installer — run ON the Oracle Cloud VM (Ubuntu 22.04/24.04), as a user with
# sudo. Idempotent: safe to re-run. It installs MediaMTX + cloudflared, installs them as services,
# and leaves you two manual steps (the Cloudflare login and the publish password) that only you can do.
#
#   curl -fsSL https://ingest.rashtrix.live/... NO — copy this repo's server/ folder to the VM, then:
#   cd server && chmod +x setup.sh && ./setup.sh
#
# What it does NOT do: create the VM (you do that in the Oracle console) or open the VM's ports
# (you do that in the Oracle security list + this script opens the OS firewall). See MEDIA-SERVER.md.

set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
MMTX_DIR=/opt/mediamtx
MMTX_VER="${MMTX_VER:-latest}"
TUNNEL_NAME="${TUNNEL_NAME:-rashtrix-ingest}"
HLS_HOST="${HLS_HOST:-ingest.rashtrix.live}"

say() { printf '\n\033[1;36m==> %s\033[0m\n' "$*"; }
warn() { printf '\033[1;33m!! %s\033[0m\n' "$*"; }

[ "$(id -u)" -eq 0 ] && { warn "Run as a normal user with sudo, not as root."; exit 1; }

# ---- 0. architecture (Oracle Always Free Ampere = arm64; AMD micro = amd64) ----
case "$(uname -m)" in
  aarch64|arm64) ARCH=arm64 ;;
  x86_64|amd64)  ARCH=amd64 ;;
  *) warn "Unsupported arch $(uname -m)"; exit 1 ;;
esac
say "Architecture: $ARCH"

# ---- 1. packages ----
say "Installing base packages (ffmpeg for fan-out, jq, curl)"
sudo apt-get update -y
sudo apt-get install -y ffmpeg jq curl ca-certificates

# ---- 2. MediaMTX ----
say "Installing MediaMTX ($MMTX_VER) to $MMTX_DIR"
sudo mkdir -p "$MMTX_DIR"
if [ "$MMTX_VER" = "latest" ]; then
  MMTX_VER="$(curl -fsSL https://api.github.com/repos/bluenviron/mediamtx/releases/latest | jq -r .tag_name)"
fi
TARBALL="mediamtx_${MMTX_VER}_linux_${ARCH}.tar.gz"
TMP="$(mktemp -d)"
curl -fsSL "https://github.com/bluenviron/mediamtx/releases/download/${MMTX_VER}/${TARBALL}" -o "$TMP/$TARBALL"
sudo tar -xzf "$TMP/$TARBALL" -C "$MMTX_DIR" mediamtx
rm -rf "$TMP"

# config: keep an existing edited one, otherwise lay down ours
if [ -f "$MMTX_DIR/mediamtx.yml" ]; then
  warn "Keeping existing $MMTX_DIR/mediamtx.yml (not overwriting your edits)"
else
  sudo cp "$HERE/mediamtx.yml" "$MMTX_DIR/mediamtx.yml"
fi
sudo chmod 600 "$MMTX_DIR/mediamtx.yml"

say "Installing the mediamtx service"
sudo cp "$HERE/mediamtx.service" /etc/systemd/system/mediamtx.service
sudo systemctl daemon-reload
sudo systemctl enable --now mediamtx
sleep 2
sudo systemctl --no-pager --full status mediamtx | head -5 || true

# ---- 3. OS firewall (Oracle images ship with iptables rules; open ingest ports) ----
say "Opening OS firewall for ingest (RTMP 1935/tcp, SRT 8890/udp)"
if command -v ufw >/dev/null && sudo ufw status | grep -q active; then
  sudo ufw allow 1935/tcp || true
  sudo ufw allow 8890/udp || true
else
  sudo iptables  -I INPUT -p tcp --dport 1935 -j ACCEPT || true
  sudo iptables  -I INPUT -p udp --dport 8890 -j ACCEPT || true
  command -v netfilter-persistent >/dev/null && sudo netfilter-persistent save || \
    (sudo apt-get install -y iptables-persistent && sudo netfilter-persistent save) || \
    warn "Could not persist iptables — re-add the rules after reboot, or use the Oracle security list only."
fi
warn "You MUST also open these ports in the Oracle Cloud security list (see MEDIA-SERVER.md §3)."

# ---- 4. cloudflared ----
say "Installing cloudflared"
if ! command -v cloudflared >/dev/null; then
  TMP_CF="$(mktemp)"
  curl -fsSL "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-linux-${ARCH}" -o "$TMP_CF"
  sudo install -m 0755 "$TMP_CF" /usr/local/bin/cloudflared
  rm -f "$TMP_CF"
fi
cloudflared --version || true

cat <<EOF

MediaMTX is installed and running. Two steps only you can do remain:

1) CLOUDFLARE TUNNEL (links $HLS_HOST to this box; opens a browser to your Cloudflare login):
     cloudflared tunnel login
     cloudflared tunnel create $TUNNEL_NAME
     sudo mkdir -p /etc/cloudflared
     sudo cp "$HERE/cloudflared-config.yml" /etc/cloudflared/config.yml
     # put the tunnel's UUID into that file where it says <TUNNEL_UUID>, then:
     cloudflared tunnel route dns $TUNNEL_NAME $HLS_HOST
     sudo cloudflared service install
     sudo systemctl enable --now cloudflared

2) PUBLISH PASSWORD: edit $MMTX_DIR/mediamtx.yml, change CHANGE_ME_publish_password, then
     sudo systemctl restart mediamtx

Full walkthrough, OBS settings, and what to paste into Rashtrix: rashtrix/MEDIA-SERVER.md
EOF
