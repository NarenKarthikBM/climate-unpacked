#!/usr/bin/env bash
# Puts the site live at https://climate-unpacked.narenwebworks.in
# Needs the AWS CLI, signed in to the account that holds the Amplify app.
# Usage: ./deploy.sh
set -euo pipefail
cd "$(dirname "$0")"

export AWS_PAGER=""
REGION=ap-south-1
APP_NAME=climate-unpacked
BRANCH=main
SITE=https://climate-unpacked.narenwebworks.in

# Only these files and folders are uploaded. Add new ones here.
FILES=(index.html scene.js story.js map.jpg parts.jpg favicon.svg apple-touch-icon.png vertical-profile)

amplify() { aws amplify "$@" --region "$REGION" --output text; }

APP_ID=$(amplify list-apps --query "apps[?name=='$APP_NAME'].appId")
if [[ ! "$APP_ID" =~ ^d[a-z0-9]+$ ]]; then
  echo "Expected one Amplify app named $APP_NAME in $REGION, found: ${APP_ID:-none}" >&2
  exit 1
fi

TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
zip -q -r -X "$TMP/site.zip" "${FILES[@]}"

read -r JOB_ID UPLOAD_URL < <(amplify create-deployment --app-id "$APP_ID" --branch-name "$BRANCH" --query '[jobId,zipUploadUrl]')
curl -fsS -H 'Content-Type: application/zip' --upload-file "$TMP/site.zip" "$UPLOAD_URL"
amplify start-deployment --app-id "$APP_ID" --branch-name "$BRANCH" --job-id "$JOB_ID" >/dev/null
echo "Deployment $JOB_ID started"

STATUS=PENDING
for _ in {1..60}; do
  STATUS=$(amplify get-job --app-id "$APP_ID" --branch-name "$BRANCH" --job-id "$JOB_ID" --query job.summary.status)
  case "$STATUS" in
    SUCCEED) echo "Live at $SITE"; exit 0 ;;
    FAILED|CANCELLED) break ;;
  esac
  sleep 3
done
echo "Deployment $JOB_ID did not finish: $STATUS" >&2
exit 1
