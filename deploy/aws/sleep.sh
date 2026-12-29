#!/usr/bin/env bash
# Switches the server off when nobody uses it, because AWS charges for every hour that it runs. setup.sh lets it run every 5 minutes.
# The files stay. Shutting down must mean "stop" for the instance, which is what AWS does unless told otherwise.
# Settings in /etc/neurobridge-sleep: IDLE_MINUTES (0: never switch off) and MOST_HOURS, after which it goes off even if a page is still open.
set -euo pipefail

IDLE_MINUTES=60 MOST_HOURS=10 LAST_USE=${LAST_USE:-/run/neurobridge/last-use}
# shellcheck source=/dev/null
[[ ! -f ${SETTINGS:=/etc/neurobridge-sleep} ]] || . "$SETTINGS"

((IDLE_MINUTES > 0)) || exit 0
! pgrep -f '^bash [^ ]*deploy/aws/(setup|update)\.sh' > /dev/null || exit 0

now=$(date +%s)
up=${UP_SECONDS:-$(cut -d. -f1 /proc/uptime)}
used=$(stat -c %Y "$LAST_USE" 2> /dev/null || echo 0)
quiet=$((now - used < up ? now - used : up)) # nothing before the start counts

if ((up >= MOST_HOURS * 3600)); then why="on for $MOST_HOURS hours"
elif ((quiet >= IDLE_MINUTES * 60)) && [[ -z $(who) ]]; then why="not used for $IDLE_MINUTES minutes" # nor somebody signed in with SSH
else exit 0; fi
echo "Switching off: $why"
systemctl poweroff
