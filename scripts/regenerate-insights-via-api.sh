#!/bin/bash

# Variance-Fixed Insights Evidence Regeneration Script
# Calls the API endpoint for each insight and collects results

echo "========================================="
echo "VARIANCE-FIXED INSIGHTS REGENERATION"
echo "========================================="
echo ""

# Array of insight IDs to regenerate
INSIGHTS=(6 15 16 17)

# Results array (stored as JSON strings)
declare -a RESULTS

# Base URL (using localhost since we're on the server)
BASE_URL="http://localhost:5000/api/evidence/generate-staged"

echo "Processing ${#INSIGHTS[@]} insights..."
echo ""

# Process each insight
for INSIGHT_ID in "${INSIGHTS[@]}"; do
  echo "========================================="
  echo "Processing Insight #${INSIGHT_ID}"
  echo "========================================="
  
  # Call API endpoint
  RESPONSE=$(curl -s "${BASE_URL}?insightId=${INSIGHT_ID}")
  
  # Check if request was successful
  if echo "$RESPONSE" | jq -e '.success' > /dev/null 2>&1; then
    echo "✓ Successfully generated evidence for insight #${INSIGHT_ID}"
    
    # Extract key metrics
    TITLE=$(echo "$RESPONSE" | jq -r '.result.validation.insightTitle')
    BASELINE=$(echo "$RESPONSE" | jq -r '.result.validation.annualizedBaseline')
    EVIDENCE=$(echo "$RESPONSE" | jq -r '.result.validation.evidenceTotal')
    VARIANCE_PCT=$(echo "$RESPONSE" | jq -r '.result.validation.variancePercent')
    RECORDS=$(echo "$RESPONSE" | jq -r '.result.validation.recordCount')
    IS_VALID=$(echo "$RESPONSE" | jq -r '.result.validation.isValid')
    
    echo "  Title: $TITLE"
    echo "  Baseline: \$$BASELINE"
    echo "  Evidence: \$$EVIDENCE"
    echo "  Variance: ${VARIANCE_PCT}%"
    echo "  Records: $RECORDS"
    echo "  Valid (<5%): $IS_VALID"
    
    # Store result
    RESULTS+=("$RESPONSE")
  else
    echo "✗ Failed to generate evidence for insight #${INSIGHT_ID}"
    ERROR=$(echo "$RESPONSE" | jq -r '.error // "Unknown error"')
    echo "  Error: $ERROR"
  fi
  
  echo ""
done

echo "========================================="
echo "REGENERATION COMPLETE"
echo "========================================="
echo ""
echo "Summary:"
echo "  Total insights processed: ${#INSIGHTS[@]}"
echo "  Results collected: ${#RESULTS[@]}"
echo ""

# Create detailed summary report
SUMMARY_FILE="evidence-staging/VARIANCE_FIXED_REGENERATION_SUMMARY.md"

cat > "$SUMMARY_FILE" << 'EOF'
# Variance-Fixed Insights Evidence Regeneration Summary

**Generated:** $(date -Iseconds)

## Summary Table

| ID | Title | Baseline | Evidence | Variance | Records | Status |
|---|---|---|---|---|---|---|
EOF

# Add each result to the summary
for i in "${!RESULTS[@]}"; do
  RESULT="${RESULTS[$i]}"
  
  ID=$(echo "$RESULT" | jq -r '.result.insightId')
  TITLE=$(echo "$RESULT" | jq -r '.result.validation.insightTitle')
  BASELINE=$(echo "$RESULT" | jq -r '.result.validation.annualizedBaseline')
  EVIDENCE=$(echo "$RESULT" | jq -r '.result.validation.evidenceTotal')
  VARIANCE=$(echo "$RESULT" | jq -r '.result.validation.variance')
  VARIANCE_PCT=$(echo "$RESULT" | jq -r '.result.validation.variancePercent')
  RECORDS=$(echo "$RESULT" | jq -r '.result.validation.recordCount')
  IS_VALID=$(echo "$RESULT" | jq -r '.result.validation.isValid')
  OUTPUT_DIR=$(echo "$RESULT" | jq -r '.result.outputDir')
  
  # Format numbers
  BASELINE_K=$(echo "scale=1; $BASELINE / 1000" | bc)
  EVIDENCE_K=$(echo "scale=1; $EVIDENCE / 1000" | bc)
  
  # Status icon
  if [ "$IS_VALID" = "true" ]; then
    STATUS="✅ PASS"
  else
    STATUS="❌ FAIL"
  fi
  
  # Append to summary file
  echo "| $ID | $TITLE | \$${BASELINE_K}K | \$${EVIDENCE_K}K | ${VARIANCE_PCT}% | $RECORDS | $STATUS |" >> "$SUMMARY_FILE"
done

# Add detailed section
cat >> "$SUMMARY_FILE" << 'EOF'

---

## Detailed Results

EOF

for i in "${!RESULTS[@]}"; do
  RESULT="${RESULTS[$i]}"
  
  ID=$(echo "$RESULT" | jq -r '.result.insightId')
  TITLE=$(echo "$RESULT" | jq -r '.result.validation.insightTitle')
  BASELINE=$(echo "$RESULT" | jq -r '.result.validation.annualizedBaseline')
  EVIDENCE=$(echo "$RESULT" | jq -r '.result.validation.evidenceTotal')
  VARIANCE=$(echo "$RESULT" | jq -r '.result.validation.variance')
  VARIANCE_PCT=$(echo "$RESULT" | jq -r '.result.validation.variancePercent')
  RECORDS=$(echo "$RESULT" | jq -r '.result.validation.recordCount')
  IS_VALID=$(echo "$RESULT" | jq -r '.result.validation.isValid')
  OUTPUT_DIR=$(echo "$RESULT" | jq -r '.result.outputDir')
  EVIDENCE_FILE=$(echo "$RESULT" | jq -r '.result.evidenceFile')
  PIVOT_FILES=$(echo "$RESULT" | jq -r '.result.pivotFiles[]')
  
  # Status icon
  if [ "$IS_VALID" = "true" ]; then
    STATUS_ICON="✅"
  else
    STATUS_ICON="❌"
  fi
  
  cat >> "$SUMMARY_FILE" << EOF

### ${STATUS_ICON} Insight #${ID}: ${TITLE}

- **Baseline Total:** \$$(printf "%'.2f" $BASELINE)
- **Evidence Total:** \$$(printf "%'.2f" $EVIDENCE)
- **Variance:** \$$(printf "%'.2f" $VARIANCE) (${VARIANCE_PCT}%)
- **Transaction Records:** $(printf "%'d" $RECORDS)
- **Status:** ${IS_VALID} (variance ${VARIANCE_PCT}%)

**Files Created:**

- \`${EVIDENCE_FILE}\`
EOF

  # Add pivot files
  echo "$PIVOT_FILES" | while read -r FILE; do
    echo "- \`$FILE\`" >> "$SUMMARY_FILE"
  done
  
  echo "" >> "$SUMMARY_FILE"
done

cat >> "$SUMMARY_FILE" << 'EOF'

---

## Validation Criteria

- ✅ **PASS**: Variance between evidence and baseline is <5%
- ❌ **FAIL**: Variance ≥5% or generation failed

**Expected Variances (from previous analysis):**

- Insight #6: ~-0.52%
- Insight #15: ~-1.82%
- Insight #16: ~-4.43%
- Insight #17: ~+2.29%

EOF

echo "✓ Summary report written to: $SUMMARY_FILE"
echo ""
echo "Done!"
