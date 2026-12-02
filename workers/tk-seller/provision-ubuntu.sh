#!/usr/bin/env bash
# Run on a new, dedicated Ubuntu 24.04 guest as an administrator.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
apt-get -o Acquire::Retries=2 update
apt-get install -y --no-install-recommends ca-certificates curl xz-utils ffmpeg xserver-xorg lightdm lightdm-gtk-greeter openbox xterm dbus-x11 fonts-noto-cjk
id seller >/dev/null 2>&1 || useradd --create-home --shell /bin/bash seller
install -d /etc/lightdm/lightdm.conf.d
cat >/etc/lightdm/lightdm.conf.d/80-symphony.conf <<'EOF'
[Seat:*]
autologin-user=seller
autologin-user-timeout=0
user-session=openbox
EOF
if ! command -v node >/dev/null || [[ $(node -p 'process.versions.node.split(".")[0]') -lt 24 ]]; then
  work=$(mktemp -d)
  ( cd "$work"
    url=https://nodejs.org/dist/latest-v24.x
    curl -fsSLO "$url/SHASUMS256.txt"
    archive=$(awk '$2 ~ /^node-v[0-9.]+-linux-x64.tar.xz$/ {print $2}' SHASUMS256.txt)
    test -n "$archive"
    curl -fsSLO "$url/$archive"
    awk -v file="$archive" '$2==file' SHASUMS256.txt | sha256sum -c -
    tar xJf "$archive" --strip-components=1 -C /usr/local
  )
fi
cd /opt/tk-seller
npm ci --omit=dev --no-audit --no-fund
./node_modules/.bin/playwright install-deps chromium
sudo -H -u seller ./node_modules/.bin/playwright install chromium
install -d -m 700 -o seller -g seller /home/seller/symphony-data
systemctl set-default graphical.target
systemctl enable --now lightdm
