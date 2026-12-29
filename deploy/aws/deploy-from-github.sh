#!/usr/bin/env bash
# GitHub runs this after the tests pass: it brings the server INSTANCE to a commit. deploy-from-github.sh COMMIT
# A server that is stopped is started for the update and stopped again afterwards.
set -euo pipefail

export AWS_PAGER='' AWS_DEFAULT_OUTPUT=text
PAUSE=${PAUSE:-10}
state() { aws ec2 describe-instances --instance-ids "$INSTANCE" --query 'Reservations[].Instances[].State.Name'; }
fail() { echo "::error::$*"; exit 1; }

wake() {
    [[ $(state) != stopping ]] || aws ec2 wait instance-stopped --instance-ids "$INSTANCE"
    [[ $(state) != stopped ]] || aws ec2 start-instances --instance-ids "$INSTANCE" > /dev/null
    aws ec2 wait instance-running --instance-ids "$INSTANCE"
}

update() {
    local before id='' status=Pending
    before=$(state)
    wake
    for _ in $(seq 30); do # after a start it takes a minute or two until the server listens
        id=$(aws ssm send-command --document-name neurobridge-deploy --instance-ids "$INSTANCE" --timeout-seconds 600 --parameters "commit=$1" --query Command.CommandId 2> /dev/null) && break
        sleep "$PAUSE"
    done
    if [[ $id ]]; then
        while [[ $status =~ ^(Pending|InProgress|Delayed)$ ]]; do
            sleep "$PAUSE"
            status=$(aws ssm get-command-invocation --command-id "$id" --instance-id "$INSTANCE" --query Status 2> /dev/null) || status=Pending
        done
        aws ssm get-command-invocation --command-id "$id" --instance-id "$INSTANCE" --query StandardOutputContent
    fi
    if [[ $before == stop* ]]; then
        aws ec2 stop-instances --instance-ids "$INSTANCE" > /dev/null
        echo 'The server was stopped before, so it was stopped again.'
    fi
    [[ $id ]] || fail 'The server did not take the order. Run connect-github.sh again, or press "Re-run failed jobs".'
    [[ $status == Success ]] || fail "The update ended with: $status"
}

[[ ${1:-} =~ ^[0-9a-f]{40}$ ]] || fail 'Give the full number of a commit'
update "$1"
