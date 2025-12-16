-- Baseline Recalculation SQL Script
-- Purpose: Fix all insight baselines to use 2-year averages instead of 2-year totals
--
-- ANALYSIS FROM CSV FILES:
-- Current baselines are storing 2-year totals (2023 + 2024)
-- Correct baselines should be 2-year averages: (2023 + 2024) / 2
--
-- This will divide all current baselines by 2 to get the correct annual average

BEGIN;

-- Create audit table to track changes
CREATE TEMP TABLE baseline_audit AS
SELECT 
  id,
  title,
  annualized_baseline as old_baseline,
  annualized_baseline / 2.0 as new_baseline,
  (annualized_baseline - (annualized_baseline / 2.0)) as difference
FROM ai_insights
WHERE annualized_baseline IS NOT NULL;

-- Display audit information
SELECT 
  '===== BASELINE RECALCULATION AUDIT =====' as message;

SELECT 
  id,
  LEFT(title, 40) as title,
  TO_CHAR(old_baseline, 'FM$999,999,999.99') as old_baseline,
  TO_CHAR(new_baseline, 'FM$999,999,999.99') as new_baseline,
  TO_CHAR(difference, 'FM$999,999,999.99') as difference,
  ROUND((difference / old_baseline * 100)::numeric, 1) || '%' as change_percent
FROM baseline_audit
ORDER BY id;

-- SPECIAL CASES:
-- Insight 3: Already uses 2-year average, so we'll keep it as-is
-- Insight 7: Uses 2024 total only (single year), so we'll keep it as-is

-- Update all insights EXCEPT 3 and 7 (divide by 2 to get average)
UPDATE ai_insights
SET annualized_baseline = annualized_baseline / 2.0
WHERE id NOT IN (3, 7) 
  AND annualized_baseline IS NOT NULL;

-- Display summary
SELECT 
  '===== UPDATE COMPLETE =====' as message;

SELECT 
  COUNT(*) as total_updated,
  SUM(old_baseline) as total_old_baseline,
  SUM(new_baseline) as total_new_baseline,
  SUM(difference) as total_reduction
FROM baseline_audit
WHERE id NOT IN (3, 7);

COMMIT;

-- Verify results
SELECT 
  '===== VERIFICATION: NEW BASELINE VALUES =====' as message;

SELECT 
  id,
  LEFT(title, 50) as title,
  TO_CHAR(annualized_baseline, 'FM$999,999,999.99') as annualized_baseline
FROM ai_insights
ORDER BY id;
