-- Baseline Recalculation SQL Script - EXACT VALUES
-- Purpose: Fix all insight baselines to use 2-year averages from CSV evidence files
--
-- ANALYSIS FROM CSV FILES:
-- Most insights: Current baseline = 2-year total → Should be 2-year average
-- Insight 3: Current baseline = 2024 only → Should be 2-year average  
-- Insight 7: Current baseline = 2024 only → Keep as-is (per user requirement)
--
-- CALCULATION METHODOLOGY:
-- Correct Baseline = (2023 Spend + 2024 Spend) / 2

BEGIN;

-- Create audit table
CREATE TEMP TABLE baseline_changes (
  insight_id INT,
  title TEXT,
  old_baseline NUMERIC,
  new_baseline NUMERIC,
  calculation_source TEXT
);

-- Get current values for audit
INSERT INTO baseline_changes
SELECT id, title, annualized_baseline, annualized_baseline, 'unchanged'
FROM ai_insights;

-- Display BEFORE state
SELECT '===== BEFORE: CURRENT BASELINE VALUES =====' as status;
SELECT 
  id,
  LEFT(title, 50) as title,
  TO_CHAR(annualized_baseline, 'FM$999,999,999.99') as current_baseline
FROM ai_insights
ORDER BY id;

-- UPDATE INSIGHT 1: Professional Services Rationalization
-- CSV: 2023=$5,051,860.88, 2024=$5,246,046.75, Total=$10,297,907.63
-- Current: $10,297,907.63 (2-year total)
-- Correct: ($5,051,860.88 + $5,246,046.75) / 2 = $5,148,953.82
UPDATE ai_insights SET annualized_baseline = 5148953.82 WHERE id = 1;
UPDATE baseline_changes SET new_baseline = 5148953.82, calculation_source = '(2023+2024)/2' WHERE insight_id = 1;

-- UPDATE INSIGHT 2: Enterprise Software & IT Optimization
-- CSV: 2023=$2,259,074.86, 2024=$1,646,690.04, Total=$3,905,764.90
-- Current: $3,905,764.90 (2-year total)
-- Correct: ($2,259,074.86 + $1,646,690.04) / 2 = $1,952,882.45
UPDATE ai_insights SET annualized_baseline = 1952882.45 WHERE id = 2;
UPDATE baseline_changes SET new_baseline = 1952882.45, calculation_source = '(2023+2024)/2' WHERE insight_id = 2;

-- UPDATE INSIGHT 3: Strategic Asset Management
-- CSV: 2023=$1,857,350.01, 2024=$2,321,236.12, Total=$4,178,586.13
-- Current: $2,321,236.12 (2024 only)
-- Correct: ($1,857,350.01 + $2,321,236.12) / 2 = $2,089,293.07
UPDATE ai_insights SET annualized_baseline = 2089293.07 WHERE id = 3;
UPDATE baseline_changes SET new_baseline = 2089293.07, calculation_source = '(2023+2024)/2' WHERE insight_id = 3;

-- UPDATE INSIGHT 4: Equipment Rental & Surcharge Optimization
-- CSV: 2023=$920,559.85, 2024=$1,577,525.51, Total=$2,498,085.36
-- Current: $2,498,085.36 (2-year total)
-- Correct: ($920,559.85 + $1,577,525.51) / 2 = $1,249,042.68
UPDATE ai_insights SET annualized_baseline = 1249042.68 WHERE id = 4;
UPDATE baseline_changes SET new_baseline = 1249042.68, calculation_source = '(2023+2024)/2' WHERE insight_id = 4;

-- UPDATE INSIGHT 5: Strategic Supplier Volume Deal
-- CSV: 2023=$1,288,486.30, 2024=$1,227,913.30, Total=$2,516,399.60
-- Current: $2,516,399.60 (2-year total)
-- Correct: ($1,288,486.30 + $1,227,913.30) / 2 = $1,258,199.80
UPDATE ai_insights SET annualized_baseline = 1258199.80 WHERE id = 5;
UPDATE baseline_changes SET new_baseline = 1258199.80, calculation_source = '(2023+2024)/2' WHERE insight_id = 5;

-- UPDATE INSIGHT 6: R&D Process Streamlining
-- CSV: 2023=$2,732,982.00, 2024=$2,124,336.00, Total=$4,857,318.00
-- Current: $4,857,318.00 (2-year total)
-- Correct: ($2,732,982.00 + $2,124,336.00) / 2 = $2,428,659.00
UPDATE ai_insights SET annualized_baseline = 2428659.00 WHERE id = 6;
UPDATE baseline_changes SET new_baseline = 2428659.00, calculation_source = '(2023+2024)/2' WHERE insight_id = 6;

-- INSIGHT 7: Integrated Facilities Management - NO CHANGE
-- CSV: 2023=$388,682.39, 2024=$776,824.12
-- Current: $776,824.12 (2024 only - CORRECT per user requirement)
-- Keep as-is: $776,824.12
UPDATE baseline_changes SET calculation_source = '2024 only (unchanged)' WHERE insight_id = 7;

-- UPDATE INSIGHT 8: Integrated MRO & Factory Services
-- CSV: 2023=$121,221.15, 2024=$386,184.45, Total=$507,405.60
-- Current: $507,405.60 (2-year total)
-- Correct: ($121,221.15 + $386,184.45) / 2 = $253,702.80
UPDATE ai_insights SET annualized_baseline = 253702.80 WHERE id = 8;
UPDATE baseline_changes SET new_baseline = 253702.80, calculation_source = '(2023+2024)/2' WHERE insight_id = 8;

-- UPDATE INSIGHT 9: Industrial Gas Account Management
-- CSV: 2023=$234,826.16, 2024=$312,223.82, Total=$547,049.98
-- Current: $547,049.98 (2-year total)
-- Correct: ($234,826.16 + $312,223.82) / 2 = $273,524.99
UPDATE ai_insights SET annualized_baseline = 273524.99 WHERE id = 9;
UPDATE baseline_changes SET new_baseline = 273524.99, calculation_source = '(2023+2024)/2' WHERE insight_id = 9;

-- UPDATE INSIGHT 10: Early Payment Discount Capture
-- CSV: 2023=$13,430,422.76, 2024=$15,823,317.31, Total=$29,253,740.07
-- Current: $29,253,740.07 (2-year total)
-- Correct: ($13,430,422.76 + $15,823,317.31) / 2 = $14,626,870.04
UPDATE ai_insights SET annualized_baseline = 14626870.04 WHERE id = 10;
UPDATE baseline_changes SET new_baseline = 14626870.04, calculation_source = '(2023+2024)/2' WHERE insight_id = 10;

-- Display AFTER state
SELECT '===== AFTER: NEW BASELINE VALUES =====' as status;
SELECT 
  id,
  LEFT(title, 50) as title,
  TO_CHAR(annualized_baseline, 'FM$999,999,999.99') as new_baseline
FROM ai_insights
ORDER BY id;

-- Display detailed change summary
SELECT '===== CHANGE SUMMARY =====' as status;
SELECT 
  insight_id as id,
  LEFT(title, 35) as title,
  TO_CHAR(old_baseline, 'FM$999,999,999.99') as old_baseline,
  TO_CHAR(new_baseline, 'FM$999,999,999.99') as new_baseline,
  TO_CHAR(old_baseline - new_baseline, 'FM$999,999,999.99') as reduction,
  CASE 
    WHEN old_baseline > 0 THEN ROUND(((old_baseline - new_baseline) / old_baseline * 100)::numeric, 1) || '%'
    ELSE 'N/A'
  END as reduction_percent,
  calculation_source
FROM baseline_changes
ORDER BY insight_id;

-- Display aggregate statistics
SELECT '===== AGGREGATE STATISTICS =====' as status;
SELECT 
  COUNT(*) as total_insights,
  COUNT(*) FILTER (WHERE old_baseline <> new_baseline) as insights_updated,
  TO_CHAR(SUM(old_baseline), 'FM$999,999,999.99') as total_old_baseline,
  TO_CHAR(SUM(new_baseline), 'FM$999,999,999.99') as total_new_baseline,
  TO_CHAR(SUM(old_baseline - new_baseline), 'FM$999,999,999.99') as total_reduction,
  ROUND((SUM(old_baseline - new_baseline) / SUM(old_baseline) * 100)::numeric, 1) || '%' as total_reduction_percent
FROM baseline_changes;

COMMIT;

SELECT '===== BASELINE RECALCULATION COMPLETE =====' as status;
