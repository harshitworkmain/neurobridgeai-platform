#!/usr/bin/env bash
# Puts Neurobridge on one Ubuntu server, and updates it when run again. Steps for AWS: deploy/aws/README.md
#
#   bash deploy/aws/setup.sh neurobridge-demo.duckdns.org
#
# It remembers the address, so later runs need none. update.sh fetches new code first and then runs this.
# Caddy serves the website with HTTPS and passes /api to the Node server. Node and the speech service listen on this machine only.
# NO_SPEECH=1 leaves the speech service out.
set -euo pipefail

SITE=${1:-$(cat /etc/neurobridge-site 2> /dev/null || true)}
APP=$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)
WEB=/var/www/neurobridge NODE=/opt/neurobridge-node SPEECH_HOME="$(dirname "$APP")/neurobridge-speech"
ME=$(id -un)
say() { printf '\n== %s\n' "$*"; }
stop() { printf '\nStopped: %s\n' "$*" >&2; exit 1; }

[[ $SITE =~ ^[a-z0-9-]+(\.[a-z0-9-]+)+$ ]] || stop 'give the address of the site in small letters, without https://, for example: bash deploy/aws/setup.sh neurobridge-demo.duckdns.org'
[[ $ME != root ]] || stop 'run this as the normal user (ubuntu), without sudo in front'
[[ $APP != *' '* ]] || stop "the folder's path has a space in it: $APP"
cd "$APP"

# Another website on this machine must not lose its settings
if [[ -f /etc/caddy/Caddyfile ]] && ! grep -qE 'setup\.sh fills in the address|The Caddyfile is an easy way to configure' /etc/caddy/Caddyfile; then
    stop 'Caddy already serves another website here. Use a server of its own for Neurobridge'
fi
if sudo ss -Hltnp '( sport = :80 or sport = :443 )' | grep -vq '"caddy"'; then
    stop 'another web server already uses port 80 or 443 here. Use a server of its own for Neurobridge'
fi

say 'Checking .env'
[[ -f .env ]] || stop '.env is missing. Step 7 of deploy/aws/README.md copies it here'
sed -i 's/\r$//' .env
chmod 600 .env
for name in DATABASE_URL SUPABASE_URL SUPABASE_PUBLISHABLE_KEY SUPABASE_SECRET_KEY; do
    grep -qE "^$name=.+" .env || stop "$name is empty in .env"
done
# These would send people's records to a test database, or put the owner's keys on a web server
for name in LOCAL_DATABASE BACKUP_KEY RESEARCH_KEY; do
    ! grep -qE "^$name=.+" .env || stop "$name must not be in .env on this server. Remove that line"
done

say 'Memory: a 3 GB swap file, because the smallest servers have 2 GB'
if ! swapon --show=NAME --noheadings | grep -q .; then
    sudo fallocate -l 3G /swapfile
    sudo chmod 600 /swapfile
    sudo mkswap /swapfile > /dev/null
    sudo swapon /swapfile
    grep -q '^/swapfile ' /etc/fstab || echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab > /dev/null
fi

say 'System packages'
sudo apt-get update -qq
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq caddy curl xz-utils python3-venv > /dev/null

say 'Node 24'
if ! "$NODE/bin/node" --version 2> /dev/null | grep -q '^v24\.'; then
    from=https://nodejs.org/dist/latest-v24.x work=$(mktemp -d)
    curl -fsSL "$from/SHASUMS256.txt" -o "$work/sums"
    file=$(grep -oE "node-v24[0-9.]+-linux-$(uname -m | sed 's/x86_64/x64/;s/aarch64/arm64/')\.tar\.xz" "$work/sums")
    curl -fsSL "$from/$file" -o "$work/$file"
    (cd "$work" && grep " $file\$" sums | sha256sum --check --quiet)
    sudo rm -rf "$NODE"
    sudo mkdir -p "$NODE"
    sudo tar -xJf "$work/$file" -C "$NODE" --strip-components=1
    rm -rf "$work"
fi
export PATH="$NODE/bin:$PATH"
node --version

say 'Packages, camera trackers and the website'
npm ci --no-audit --no-fund
npm run pose:files
VITE_API_URL="https://$SITE" npm run build
! grep -rqF "$(sed -n 's/^SUPABASE_SECRET_KEY=//p' .env)" dist || stop 'the secret key got into the website. Nothing was published'

say 'Database'
npm run db:migrate

speech=''
if [[ -z ${NO_SPEECH:-} && -f ml/speech_service/gru.safetensors ]]; then
    say 'Speech service (about 1.5 GB to download the first time)'
    SPEECH_HOME="$SPEECH_HOME" python3 ml/speech_service/start.py --setup
    speech=yes
fi

say 'Services'
service() { # name, what it is, command, more lines
    sudo tee "/etc/systemd/system/$1.service" > /dev/null << UNIT
[Unit]
Description=$2
After=network-online.target
Wants=network-online.target

[Service]
User=$ME
WorkingDirectory=$APP
ExecStart=$3
$4
Restart=always
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=read-only

[Install]
WantedBy=multi-user.target
UNIT
}
service neurobridge 'Neurobridge server' "$NODE/bin/node server/index.js" "Environment=NODE_ENV=production PORT=3001${speech:+ SPEECH_MODEL_URL=http://127.0.0.1:8000}"
units=(neurobridge)
if [[ $speech ]]; then
    service neurobridge-speech 'Neurobridge speech service' "/usr/bin/python3 ml/speech_service/start.py" "Environment=SPEECH_HOME=$SPEECH_HOME PYTHONDONTWRITEBYTECODE=1"
    units+=(neurobridge-speech)
else
    sudo systemctl disable --now neurobridge-speech 2> /dev/null || true
fi

# The new files come first and the old ones stay a while, so a page that is open during an update still finds its parts
sudo mkdir -p "$WEB"
sudo cp -r dist/. "$WEB/"
sudo find "$WEB/assets" -type f -mtime +30 -delete
sudo chmod -R a+rX "$WEB"
sed "s/SITE_ADDRESS/$SITE/" deploy/aws/Caddyfile | sudo tee /etc/caddy/Caddyfile > /dev/null
sudo caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile > /dev/null 2>&1 || stop 'the Caddyfile is not valid'

echo "$SITE" | sudo tee /etc/neurobridge-site > /dev/null

sudo systemctl daemon-reload
sudo systemctl enable --quiet "${units[@]}" caddy
sudo systemctl restart "${units[@]}"
sudo systemctl reload-or-restart caddy

say 'Checking'
for _ in $(seq 30); do
    curl -fsS http://127.0.0.1:3001/api/v2/health 2> /dev/null && break
    sleep 2
done || true
curl -fsS http://127.0.0.1:3001/api/v2/health > /dev/null || stop 'the server does not answer. Look at: sudo journalctl -u neurobridge -n 50'
sudo journalctl -u neurobridge -n 20 --no-pager -o cat | grep -a 'Models ready' | tail -1 || true
for _ in $(seq 30); do
    curl -fsS "https://$SITE/api/v2/health" > /dev/null 2>&1 && { printf '\nReady: https://%s\n' "$SITE"; exit 0; }
    sleep 3
done
stop "the server runs, but https://$SITE does not answer yet. Check that the name points to this machine and that ports 80 and 443 are open, then look at: sudo journalctl -u caddy -n 50"
