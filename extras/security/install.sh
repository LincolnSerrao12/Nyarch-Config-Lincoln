#!/usr/bin/env bash
# Firewall, antivirus and malicious-site blocking. Run with: sudo bash install.sh
set -euo pipefail

LAN=${LAN:-192.168.1.0/24}   # your home network

pacman -Syu --needed ufw clamav

# Firewall: block incoming, allow outgoing, let GSConnect work on the home network
ufw default deny incoming
ufw default allow outgoing
ufw allow from "$LAN" to any port 1714:1764 proto tcp
ufw allow from "$LAN" to any port 1714:1764 proto udp
systemctl enable --now ufw
ufw enable

# Antivirus: download definitions once, no background service
freshclam || echo "Definition download failed; run 'sudo freshclam' later."

# DNS: Quad9 refuses to resolve known malware and phishing domains
mkdir -p /etc/systemd/resolved.conf.d
cat > /etc/systemd/resolved.conf.d/quad9.conf <<'EOF'
[Resolve]
DNS=9.9.9.9#dns.quad9.net 149.112.112.112#dns.quad9.net
DNSOverTLS=opportunistic
Domains=~.
LLMNR=no
EOF
systemctl restart systemd-resolved

ufw status verbose
echo "Done."
