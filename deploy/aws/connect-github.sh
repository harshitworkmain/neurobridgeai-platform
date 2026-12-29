#!/usr/bin/env bash
# Lets GitHub deploy to the server. Run it once in AWS CloudShell, in the region of the server, after the first setup by hand:
#
#   bash deploy/aws/connect-github.sh
#
# No key is stored anywhere and no port is opened. GitHub proves who it is with a token that lasts minutes (OpenID Connect), and the role it
# gets can do two things, and only to this one server: run the document below with a commit number, and start or stop the server around that.
# It also sets a warning by email when the account uses more than planned. Running this script again is safe.
set -euo pipefail

SERVER=${1:-neurobridge} # the Name of the instance
MOST_A_MONTH=20 # US dollars for the whole account. The warnings come at 60% and 100%
# GitHub's fixed numbers for the owner and the repository, so that somebody who takes over the name later gets nothing.
# Repositories made after 15 July 2026 use this form: https://docs.github.com/en/actions/reference/security/oidc
SUBJECT='repo:harshitworkmain@248162933/neurobridgeai-platform@1510382945:ref:refs/heads/main'
ISSUER=token.actions.githubusercontent.com
DOCUMENT=neurobridge-deploy GITHUB_ROLE=neurobridge-github SERVER_ROLE=neurobridge-server
export AWS_PAGER='' AWS_DEFAULT_OUTPUT=text
REGION=${AWS_REGION:-${AWS_DEFAULT_REGION:-ap-south-1}}
export AWS_DEFAULT_REGION=$REGION
stop() { printf '\nStopped: %s\n' "$*" >&2; exit 1; }

account=$(aws sts get-caller-identity --query Account)
instance=$(aws ec2 describe-instances --filters "Name=tag:Name,Values=$SERVER" 'Name=instance-state-name,Values=pending,running,stopping,stopped' --query 'Reservations[].Instances[].InstanceId')
[[ $instance =~ ^i-[0-9a-f]+$ ]] || stop "expected one server named $SERVER in $REGION, found: ${instance:-none}"

make_role() { # name, who may take it
    if aws iam get-role --role-name "$1" > /dev/null 2>&1; then aws iam update-assume-role-policy --role-name "$1" --policy-document "$2"
    else aws iam create-role --role-name "$1" --assume-role-policy-document "$2" > /dev/null; fi
}

# Switching itself off must never delete it
aws ec2 modify-instance-attribute --instance-id "$instance" --instance-initiated-shutdown-behavior stop

echo '1/5 The server may take orders from Systems Manager'
make_role "$SERVER_ROLE" '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Principal":{"Service":"ec2.amazonaws.com"},"Action":"sts:AssumeRole"}]}'
# AWS's AmazonSSMManagedInstanceCore without its right to read every stored parameter of the account
aws iam put-role-policy --role-name "$SERVER_ROLE" --policy-name systems-manager --policy-document '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Resource":"*","Action":[
    "ssm:DescribeAssociation","ssm:GetDeployablePatchSnapshotForInstance","ssm:GetDocument","ssm:DescribeDocument","ssm:GetManifest","ssm:ListAssociations","ssm:ListInstanceAssociations",
    "ssm:PutInventory","ssm:PutComplianceItems","ssm:PutConfigurePackageResult","ssm:UpdateAssociationStatus","ssm:UpdateInstanceAssociationStatus","ssm:UpdateInstanceInformation",
    "ssmmessages:CreateControlChannel","ssmmessages:CreateDataChannel","ssmmessages:OpenControlChannel","ssmmessages:OpenDataChannel",
    "ec2messages:AcknowledgeMessage","ec2messages:DeleteMessage","ec2messages:FailMessage","ec2messages:GetEndpoint","ec2messages:GetMessages","ec2messages:SendReply"]}]}'
if ! aws iam get-instance-profile --instance-profile-name "$SERVER_ROLE" > /dev/null 2>&1; then
    aws iam create-instance-profile --instance-profile-name "$SERVER_ROLE" > /dev/null
    aws iam add-role-to-instance-profile --instance-profile-name "$SERVER_ROLE" --role-name "$SERVER_ROLE"
fi
has=$(aws ec2 describe-iam-instance-profile-associations --filters "Name=instance-id,Values=$instance" 'Name=state,Values=associating,associated' --query 'IamInstanceProfileAssociations[].IamInstanceProfile.Arn')
if [[ -z $has || $has == None ]]; then
    for try in $(seq 10); do # a new profile takes some seconds to be known everywhere
        aws ec2 associate-iam-instance-profile --instance-id "$instance" --iam-instance-profile "Name=$SERVER_ROLE" > /dev/null 2>&1 && break
        [[ $try != 10 ]] || stop 'could not give the server its role. Wait a minute and run this again'
        sleep 6
    done
elif [[ $has != */$SERVER_ROLE ]]; then
    stop "the server already has another role: $has"
fi

echo '2/5 The one thing GitHub may start'
content=$(cat << 'JSON'
{"schemaVersion":"2.2","description":"Brings Neurobridge to a commit of main",
 "parameters":{"commit":{"type":"String","description":"The full number of the commit","allowedPattern":"^[0-9a-f]{40}$"}},
 "mainSteps":[{"action":"aws:runShellScript","name":"update","inputs":{"timeoutSeconds":"1800","runCommand":["sudo -iu ubuntu bash neurobridge/deploy/aws/update.sh {{ commit }}"]}}]}
JSON
)
if aws ssm describe-document --name "$DOCUMENT" > /dev/null 2>&1; then
    if [[ $(aws ssm get-document --name "$DOCUMENT" --query Content | tr -d '[:space:]') != "$(tr -d '[:space:]' <<< "$content")" ]]; then
        version=$(aws ssm update-document --name "$DOCUMENT" --document-version '$LATEST' --content "$content" --query DocumentDescription.DocumentVersion)
        aws ssm update-document-default-version --name "$DOCUMENT" --document-version "$version" > /dev/null
    fi
else
    aws ssm create-document --name "$DOCUMENT" --document-type Command --content "$content" > /dev/null
fi

echo '3/5 GitHub, only for the main branch of this repository'
provider="arn:aws:iam::$account:oidc-provider/$ISSUER"
aws iam get-open-id-connect-provider --open-id-connect-provider-arn "$provider" > /dev/null 2>&1 ||
    aws iam create-open-id-connect-provider --url "https://$ISSUER" --client-id-list sts.amazonaws.com > /dev/null
make_role "$GITHUB_ROLE" "{\"Version\":\"2012-10-17\",\"Statement\":[{\"Effect\":\"Allow\",\"Principal\":{\"Federated\":\"$provider\"},\"Action\":\"sts:AssumeRoleWithWebIdentity\",
    \"Condition\":{\"StringEquals\":{\"$ISSUER:aud\":\"sts.amazonaws.com\",\"$ISSUER:sub\":\"$SUBJECT\"}}}]}"
aws iam put-role-policy --role-name "$GITHUB_ROLE" --policy-name deploy --policy-document "{\"Version\":\"2012-10-17\",\"Statement\":[
    {\"Effect\":\"Allow\",\"Action\":\"ssm:SendCommand\",\"Resource\":[\"arn:aws:ssm:$REGION:$account:document/$DOCUMENT\",\"arn:aws:ec2:$REGION:$account:instance/$instance\"]},
    {\"Effect\":\"Allow\",\"Action\":[\"ec2:StartInstances\",\"ec2:StopInstances\"],\"Resource\":\"arn:aws:ec2:$REGION:$account:instance/$instance\"},
    {\"Effect\":\"Allow\",\"Action\":[\"ssm:GetCommandInvocation\",\"ec2:DescribeInstances\"],\"Resource\":\"*\"}]}"

echo '4/5 A warning when the account uses more than planned'
if ! aws budgets describe-budget --account-id "$account" --budget-name neurobridge-credits > /dev/null 2>&1; then
    email=${EMAIL:-}
    [[ $email || ! -t 0 ]] || read -rp 'Your email address for the warning (Enter: no warning): ' email
    if [[ $email =~ ^[^[:space:]\"\\]+@[^[:space:]\"\\]+$ ]]; then
        who="[{\"SubscriptionType\":\"EMAIL\",\"Address\":\"$email\"}]"
        # Without IncludeCredit false the sum would always be zero, because credits pay for everything
        aws budgets create-budget --account-id "$account" \
            --budget "{\"BudgetName\":\"neurobridge-credits\",\"BudgetType\":\"COST\",\"TimeUnit\":\"MONTHLY\",\"BudgetLimit\":{\"Amount\":\"$MOST_A_MONTH\",\"Unit\":\"USD\"},\"CostTypes\":{\"IncludeCredit\":false,\"IncludeRefund\":false}}" \
            --notifications-with-subscribers "[{\"Notification\":{\"NotificationType\":\"ACTUAL\",\"ComparisonOperator\":\"GREATER_THAN\",\"Threshold\":60},\"Subscribers\":$who},{\"Notification\":{\"NotificationType\":\"ACTUAL\",\"ComparisonOperator\":\"GREATER_THAN\",\"Threshold\":100},\"Subscribers\":$who}]" > /dev/null
    else echo 'No warning was set.'; fi
fi

echo '5/5 Waiting for the server to report to Systems Manager (up to 3 minutes)'
online=''
for _ in $(seq "${WAIT_TRIES:-18}"); do
    [[ $(aws ssm describe-instance-information --filters "Key=InstanceIds,Values=$instance" --query 'InstanceInformationList[].PingStatus') == Online ]] && { online=yes; break; }
    sleep 10
done
[[ $online ]] || printf '\nThe server has not reported yet. If it is stopped, start it and run this script again. If it is on, run this on the server, then this script again:\n  sudo snap restart amazon-ssm-agent\n'

cat << END

Add these three as repository variables, at
https://github.com/harshitworkmain/neurobridgeai-platform/settings/variables/actions

  AWS_DEPLOY_ROLE   arn:aws:iam::$account:role/$GITHUB_ROLE
  AWS_INSTANCE      $instance
  AWS_REGION        $REGION
END
