#!/usr/bin/env bash
# Points the site's DuckDNS name at this server when it starts, because without a paid fixed address it gets a new one each time.
# When the server stops, the name points nowhere (192.0.2.1 is reserved for examples), so it never leads to a stranger's machine.
# setup.sh installs it as the service neurobridge-name: name.sh up | down
set -euo pipefail

name=$(cut -d. -f1 /etc/neurobridge-site)
ip=''; [[ $1 != down ]] || ip=192.0.2.1 # empty: DuckDNS takes the address that the request comes from
for _ in 1 2 3 4 5 6 7 8 9 10; do
    # Through standard input, so that the token is not in the list of running programs
    answer=$(printf 'url = "https://www.duckdns.org/update?domains=%s&token=%s&ip=%s"\n' "$name" "$(cat /etc/neurobridge-duckdns)" "$ip" | curl -sS --max-time 10 -K -) || answer=''
    [[ $answer != OK ]] || exit 0
    [[ $1 != down ]] || exit 0 # do not hold up the shutdown
    sleep 5
done
echo "DuckDNS did not accept the new address for $name. Is the token right?" >&2
exit 1
