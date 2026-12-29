#!/usr/bin/env bash
# Brings the server to a commit of main and sets it up again. GitHub calls this after the tests pass. By hand, for the newest commit:
#
#   bash ~/neurobridge/deploy/aws/update.sh
#
# If the new version does not come up, the one before it is put back. Changes to the database are not undone.
set -euo pipefail

LOG=$HOME/neurobridge-update.log

# All in functions, because this file itself changes while it runs
headings() { grep -aE '^(== |Stopped:|Ready:|The database was not changed)' "$LOG" || true; }
set_up() { bash deploy/aws/setup.sh > "$LOG" 2>&1; }

main() {
    cd "$(dirname "${BASH_SOURCE[0]}")/../.."
    exec 9> "$HOME/.neurobridge-update.lock"
    flock -w 900 9 || { echo 'Another update is still running.'; exit 1; }

    local before wanted
    before=$(git rev-parse HEAD)
    git fetch --quiet --depth 50 origin main
    wanted=$(git rev-parse --verify --quiet "${1:-FETCH_HEAD}^{commit}") || wanted=''
    if [[ -z $wanted ]] || ! git merge-base --is-ancestor "$wanted" FETCH_HEAD; then
        echo 'This is not one of the last 50 commits of main. Nothing was changed.'
        exit 1
    fi

    echo "From ${before:0:7} to ${wanted:0:7}"
    # Models, .env and other files that git does not know stay as they are
    git reset --quiet --hard "$wanted"
    if set_up; then
        headings
        exit 0
    fi
    headings
    echo "The new version did not start. Putting ${before:0:7} back. The messages are in $LOG.failed on the server."
    cp "$LOG" "$LOG.failed"
    git reset --quiet --hard "$before"
    if set_up; then echo "${before:0:7} runs again."; else echo 'The old version did not start either. Please look at the server.'; fi
    exit 1
}

main "$@"
exit
