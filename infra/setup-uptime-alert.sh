#!/usr/bin/env bash
set -euo pipefail

# Creates an idempotent Cloud Monitoring HTTPS uptime check + email alert policy
# for `astrasai-backend/health`.
#
# Usage:
#   ALERT_EMAIL="ops@astrasai.in" \
#   PROJECT_ID="astras-ai-main" \
#   REGION="asia-south1" \
#   bash infra/setup-uptime-alert.sh

PROJECT_ID="${PROJECT_ID:-astras-ai-main}"
REGION="${REGION:-asia-south1}"
SERVICE_NAME="${SERVICE_NAME:-astrasai-backend}"
ALERT_EMAIL="${ALERT_EMAIL:-}"
CHECK_DISPLAY_NAME="${SERVICE_NAME} health uptime check"
POLICY_DISPLAY_NAME="${SERVICE_NAME} health down (>5m)"

if [[ -z "${ALERT_EMAIL}" ]]; then
  echo "ERROR: Set ALERT_EMAIL (e.g. ALERT_EMAIL=you@domain.com)." >&2
  exit 1
fi

echo "Resolving Cloud Run URL for ${SERVICE_NAME} in ${PROJECT_ID} (${REGION})..."
SERVICE_URL="$(gcloud run services describe "${SERVICE_NAME}" \
  --project="${PROJECT_ID}" \
  --region="${REGION}" \
  --format='value(status.url)')"

if [[ -z "${SERVICE_URL}" ]]; then
  echo "ERROR: Could not resolve Cloud Run URL." >&2
  exit 1
fi

HOST="${SERVICE_URL#https://}"
HOST="${HOST%%/*}"
echo "Target host: https://${HOST}/health"

ACCESS_TOKEN="$(gcloud auth print-access-token)"
API_BASE="https://monitoring.googleapis.com/v3/projects/${PROJECT_ID}"

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "${TMP_DIR}"' EXIT

# 1. Reuse or create email notification channel via Monitoring REST API
CHANNEL_NAME="$(curl -sfS \
  -H "Authorization: Bearer ${ACCESS_TOKEN}" \
  "${API_BASE}/notificationChannels" \
  | python3 -c "import json,sys; d=json.load(sys.stdin); print(next((c['name'] for c in d.get('notificationChannels',[]) if c.get('type')=='email' and c.get('labels',{}).get('email_address')=='${ALERT_EMAIL}'), ''))")"

if [[ -z "${CHANNEL_NAME}" ]]; then
  echo "Creating email notification channel for ${ALERT_EMAIL}..."
  cat > "${TMP_DIR}/channel.json" <<EOF
{
  "type": "email",
  "displayName": "Astras AI Ops Email",
  "labels": {
    "email_address": "${ALERT_EMAIL}"
  }
}
EOF
  CHANNEL_NAME="$(curl -sfS -X POST \
    -H "Authorization: Bearer ${ACCESS_TOKEN}" \
    -H "Content-Type: application/json" \
    --data-binary "@${TMP_DIR}/channel.json" \
    "${API_BASE}/notificationChannels" \
    | python3 -c "import json,sys; print(json.load(sys.stdin)['name'])")"
fi
echo "Notification channel: ${CHANNEL_NAME}"

# 2. Reuse or create HTTPS uptime check
CHECK_ID="$(curl -sfS \
  -H "Authorization: Bearer ${ACCESS_TOKEN}" \
  "${API_BASE}/uptimeCheckConfigs" \
  | python3 -c "import json,sys; d=json.load(sys.stdin); print(next((c['name'].split('/')[-1] for c in d.get('uptimeCheckConfigs',[]) if c.get('displayName')=='${CHECK_DISPLAY_NAME}'), ''))")"

if [[ -z "${CHECK_ID}" ]]; then
  cat > "${TMP_DIR}/uptime.json" <<EOF
{
  "displayName": "${CHECK_DISPLAY_NAME}",
  "monitoredResource": {
    "type": "uptime_url",
    "labels": {
      "project_id": "${PROJECT_ID}",
      "host": "${HOST}"
    }
  },
  "httpCheck": {
    "useSsl": true,
    "validateSsl": true,
    "path": "/health",
    "port": 443,
    "requestMethod": "GET",
    "acceptedResponseStatusCodes": [
      { "statusValue": 200 }
    ]
  },
  "contentMatchers": [
    {
      "content": "\"status\"\\s*:\\s*\"ok\"",
      "matcher": "MATCHES_REGEX"
    }
  ],
  "period": "300s",
  "timeout": "10s",
  "checkerType": "STATIC_IP_CHECKERS"
}
EOF
  CHECK_ID="$(curl -sfS -X POST \
    -H "Authorization: Bearer ${ACCESS_TOKEN}" \
    -H "Content-Type: application/json" \
    --data-binary "@${TMP_DIR}/uptime.json" \
    "${API_BASE}/uptimeCheckConfigs" \
    | python3 -c "import json,sys; print(json.load(sys.stdin)['name'].split('/')[-1])")"
  echo "Created uptime check: ${CHECK_ID}"
else
  echo "Reusing existing uptime check: ${CHECK_ID}"
fi

# 3. Reuse or create alert policy firing when >=2 regions fail for 5 minutes
EXISTING_POLICY="$(curl -sfS \
  -H "Authorization: Bearer ${ACCESS_TOKEN}" \
  "${API_BASE}/alertPolicies" \
  | python3 -c "import json,sys; d=json.load(sys.stdin); print(next((p['name'] for p in d.get('alertPolicies',[]) if p.get('displayName')=='${POLICY_DISPLAY_NAME}'), ''))")"

if [[ -z "${EXISTING_POLICY}" ]]; then
  cat > "${TMP_DIR}/policy.json" <<EOF
{
  "displayName": "${POLICY_DISPLAY_NAME}",
  "combiner": "OR",
  "notificationChannels": ["${CHANNEL_NAME}"],
  "conditions": [
    {
      "displayName": "Uptime check failed from multiple regions",
      "conditionThreshold": {
        "filter": "metric.type=\"monitoring.googleapis.com/uptime_check/check_passed\" AND resource.type=\"uptime_url\" AND metric.label.check_id=\"${CHECK_ID}\"",
        "comparison": "COMPARISON_GT",
        "thresholdValue": 1,
        "duration": "300s",
        "aggregations": [
          {
            "alignmentPeriod": "1200s",
            "perSeriesAligner": "ALIGN_NEXT_OLDER",
            "crossSeriesReducer": "REDUCE_COUNT_FALSE",
            "groupByFields": ["resource.label.host"]
          }
        ],
        "trigger": { "count": 1 }
      }
    }
  ],
  "alertStrategy": {
    "autoClose": "1800s"
  },
  "enabled": true
}
EOF
  curl -sfS -X POST \
    -H "Authorization: Bearer ${ACCESS_TOKEN}" \
    -H "Content-Type: application/json" \
    --data-binary "@${TMP_DIR}/policy.json" \
    "${API_BASE}/alertPolicies" > /dev/null
  echo "Created alert policy: ${POLICY_DISPLAY_NAME}"
else
  echo "Alert policy already exists: ${EXISTING_POLICY}"
fi

echo "Done! Verify in Cloud Console -> Monitoring -> Uptime checks."
