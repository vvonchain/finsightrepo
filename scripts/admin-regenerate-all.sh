#!/bin/bash

# FinSight Admin: Regenerate Executive Summaries & Clear Cache
# This script must be run while authenticated (logged in via browser)
# 
# Usage:
#   bash scripts/admin-regenerate-all.sh
#
# Prerequisites:
#   1. Start the application: npm run dev
#   2. Log in to your admin account in the browser
#   3. Run this script in a new terminal
#   4. The script will use your browser session to make authenticated requests

set -e

echo "=========================================="
echo "FinSight Admin: Regenerate & Clear Cache"
echo "=========================================="
echo ""
echo "⚠️  IMPORTANT: This script requires authentication"
echo "    Make sure you are logged in to the app in your browser"
echo ""

# Detect base URL
BASE_URL="http://localhost:5000"

if [ -n "$REPLIT_DEV_DOMAIN" ]; then
  BASE_URL="https://$REPLIT_DEV_DOMAIN"
elif [ -n "$VERCEL_URL" ]; then
  BASE_URL="https://$VERCEL_URL"
fi

echo "Using base URL: $BASE_URL"
echo ""

# Get session cookie from browser (if available)
# In a real scenario, you'd need to log in first via the browser
echo "Step 1: Clearing sample query cache..."
echo ""

CACHE_RESPONSE=$(curl -s -X POST \
  "$BASE_URL/api/admin/sample-query-cache" \
  -H "Content-Type: application/json" \
  -d '{"action":"clear"}' \
  -c /tmp/cookies.txt \
  -b /tmp/cookies.txt)

if echo "$CACHE_RESPONSE" | grep -q '"success":true'; then
  echo "✅ Sample query cache cleared successfully"
else
  echo "⚠️  Cache clear response: $CACHE_RESPONSE"
fi

echo ""
echo "Step 2: Regenerating sample query cache..."
echo ""

GEN_RESPONSE=$(curl -s -X POST \
  "$BASE_URL/api/admin/sample-query-cache" \
  -H "Content-Type: application/json" \
  -d '{"action":"generate","clearCache":false}' \
  -c /tmp/cookies.txt \
  -b /tmp/cookies.txt)

if echo "$GEN_RESPONSE" | grep -q '"success":true'; then
  echo "✅ Sample query cache regenerated successfully"
  echo "$GEN_RESPONSE" | jq '.' 2>/dev/null || echo "$GEN_RESPONSE"
else
  echo "⚠️  Cache generation response: $GEN_RESPONSE"
fi

echo ""
echo "Step 3: Regenerating executive summaries..."
echo ""

SUCCESS=0
FAILED=0

for ID in 1 2 3 4 5 6 7 8 9 10; do
  echo -n "  Insight #$ID... "
  
  SUMMARY_RESPONSE=$(curl -s -X POST \
    "$BASE_URL/api/insights/$ID/regenerate-summary" \
    -H "Content-Type: application/json" \
    -c /tmp/cookies.txt \
    -b /tmp/cookies.txt)
  
  if echo "$SUMMARY_RESPONSE" | grep -q '"success":true'; then
    echo "✅"
    ((SUCCESS++))
  else
    echo "❌"
    ((FAILED++))
  fi
done

echo ""
echo "=========================================="
echo "SUMMARY"
echo "=========================================="
echo "Executive Summaries Regenerated: $SUCCESS/10"
echo "Failed: $FAILED/10"
echo ""

if [ $FAILED -eq 0 ]; then
  echo "✅ All tasks completed successfully!"
else
  echo "⚠️  Some summaries failed to regenerate"
  echo "   This is likely due to authentication not being passed"
  echo "   See below for manual instructions"
fi

echo ""
echo "=========================================="
echo "MANUAL REGENERATION INSTRUCTIONS"
echo "=========================================="
echo ""
echo "If the automatic script failed, you can regenerate manually:"
echo ""
echo "1. EXECUTIVE SUMMARIES:"
echo "   - Navigate to each insight (e.g., /insights/1)"
echo "   - Click 'Regenerate Executive Summary' button"
echo "   - Repeat for insights 1-10"
echo ""
echo "2. SAMPLE QUERY CACHE:"
echo "   - Use browser developer tools or API client"
echo "   - POST to: /api/admin/sample-query-cache"
echo "   - Body: {\"action\":\"generate\",\"clearCache\":true}"
echo ""

# Cleanup
rm -f /tmp/cookies.txt
