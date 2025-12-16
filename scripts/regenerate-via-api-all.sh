#!/bin/bash

# Regenerate executive summaries for all insights via API
echo "=========================================="
echo "Executive Summary Regeneration via API"
echo "=========================================="
echo ""

HOST="http://localhost:5000"

INSIGHT_IDS=(1 2 3 4 5 6 7 8 9 10)

SUCCESS_COUNT=0
FAIL_COUNT=0

for id in "${INSIGHT_IDS[@]}"; do
  echo "[$( date +%T)] Processing Insight #$id..."
  
  RESPONSE=$(curl -s -w "\nHTTP_STATUS:%{http_code}" \
    -X POST \
    -H "Content-Type: application/json" \
    "$HOST/api/insights/$id/regenerate-summary")
  
  HTTP_STATUS=$(echo "$RESPONSE" | grep "HTTP_STATUS" | cut -d: -f2)
  BODY=$(echo "$RESPONSE" | sed '/HTTP_STATUS/d')
  
  if [ "$HTTP_STATUS" = "200" ]; then
    echo "✅ Success for Insight #$id"
    echo "   Response: $BODY"
    ((SUCCESS_COUNT++))
  else
    echo "❌ Failed for Insight #$id (HTTP $HTTP_STATUS)"
    echo "   Response: $BODY"
    ((FAIL_COUNT++))
  fi
  
  echo ""
  sleep 2  # Rate limiting
done

echo "=========================================="
echo "SUMMARY"
echo "=========================================="
echo "Total: ${#INSIGHT_IDS[@]}"
echo "Success: $SUCCESS_COUNT"
echo "Failed: $FAIL_COUNT"
echo ""
