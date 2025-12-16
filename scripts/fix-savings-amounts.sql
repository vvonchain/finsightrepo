-- Fix all insights where savings_amount doesn't match calculated annual savings
-- Show current mismatches
SELECT 
  id,
  title,
  annualized_baseline as baseline,
  savings_percentage as rate,
  savings_amount as stored_savings,
  (annualized_baseline * savings_percentage / 100) as calculated_savings,
  ABS(savings_amount - (annualized_baseline * savings_percentage / 100)) as variance,
  CASE 
    WHEN (annualized_baseline * savings_percentage / 100) > 0 
    THEN ABS((savings_amount - (annualized_baseline * savings_percentage / 100)) / (annualized_baseline * savings_percentage / 100) * 100)
    ELSE 0
  END as variance_percent
FROM ai_insights
WHERE annualized_baseline IS NOT NULL 
  AND savings_percentage IS NOT NULL
  AND annualized_baseline > 0
  AND ABS((savings_amount - (annualized_baseline * savings_percentage / 100)) / NULLIF(annualized_baseline * savings_percentage / 100, 0) * 100) > 2
ORDER BY variance_percent DESC;

-- Update all insights to match calculated values
UPDATE ai_insights
SET savings_amount = (annualized_baseline * savings_percentage / 100)
WHERE annualized_baseline IS NOT NULL 
  AND savings_percentage IS NOT NULL
  AND annualized_baseline > 0;

-- Verify the update
SELECT 
  COUNT(*) as total_insights,
  COUNT(*) FILTER (
    WHERE ABS((savings_amount - (annualized_baseline * savings_percentage / 100)) / NULLIF(annualized_baseline * savings_percentage / 100, 0) * 100) > 2
  ) as still_mismatched
FROM ai_insights
WHERE annualized_baseline IS NOT NULL 
  AND savings_percentage IS NOT NULL
  AND annualized_baseline > 0;
