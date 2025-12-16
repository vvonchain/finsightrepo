-- Savings Recalculation SQL Script
-- Purpose: Recalculate savings amounts based on new annualized baselines
-- 
-- METHODOLOGY:
-- For each insight with methodology_range (e.g., "5-10%"):
--   - savings_lower_bound = annualized_baseline × min_percentage  
--   - savings_upper_bound = annualized_baseline × max_percentage
--   - savings_amount = savings_lower_bound (conservative estimate)
--
-- For insights without methodology_range:
--   - Keep existing savings amounts (manually set or special cases)

BEGIN;

-- Create audit table
CREATE TEMP TABLE savings_audit (
  insight_id INT,
  title TEXT,
  new_baseline NUMERIC,
  old_savings_amount NUMERIC,
  old_lower_bound NUMERIC,
  old_upper_bound NUMERIC,
  new_savings_amount NUMERIC,
  new_lower_bound NUMERIC,
  new_upper_bound NUMERIC,
  methodology_range TEXT,
  calculation_notes TEXT
);

-- Display BEFORE state
SELECT '===== BEFORE: CURRENT SAVINGS VALUES =====' as status;
SELECT 
  id,
  LEFT(title, 45) as title,
  TO_CHAR(annualized_baseline, 'FM$999,999,999.99') as baseline,
  TO_CHAR(savings_amount, 'FM$999,999,999.99') as savings,
  TO_CHAR(savings_lower_bound, 'FM$999,999,999.99') as lower_bound,
  TO_CHAR(savings_upper_bound, 'FM$999,999,999.99') as upper_bound,
  methodology_range
FROM ai_insights
ORDER BY id;

-- INSIGHT 1: Professional Services Rationalization
-- methodology_range: "5-10%"
-- New baseline: $5,148,953.82
-- Lower (5%): $257,447.69, Upper (10%): $514,895.38
INSERT INTO savings_audit SELECT 
  1, title, annualized_baseline, savings_amount, savings_lower_bound, savings_upper_bound,
  ROUND(annualized_baseline * 0.05, 2), -- new savings (conservative lower bound)
  ROUND(annualized_baseline * 0.05, 2), -- new lower bound
  ROUND(annualized_baseline * 0.10, 2), -- new upper bound
  methodology_range, '5-10% range applied to new baseline'
FROM ai_insights WHERE id = 1;

UPDATE ai_insights SET
  savings_amount = ROUND(annualized_baseline * 0.05, 2),
  savings_lower_bound = ROUND(annualized_baseline * 0.05, 2),
  savings_upper_bound = ROUND(annualized_baseline * 0.10, 2)
WHERE id = 1;

-- INSIGHT 2: Enterprise Software & IT Optimization
-- No methodology_range specified
-- Proportional adjustment: Keep same percentage ratio
-- Old: $691,320.39 on $3,905,764.90 baseline = 17.7%
-- New: $1,952,882.45 × 0.177 = $345,660.18
INSERT INTO savings_audit SELECT
  2, title, annualized_baseline, savings_amount, savings_lower_bound, savings_upper_bound,
  ROUND(annualized_baseline * 0.177, 2), -- 17.7% maintained
  NULL, NULL, methodology_range,
  'Proportional adjustment: 17.7% of new baseline'
FROM ai_insights WHERE id = 2;

UPDATE ai_insights SET
  savings_amount = ROUND(annualized_baseline * 0.177, 2)
WHERE id = 2;

-- INSIGHT 3: Strategic Asset Management
-- No methodology_range specified
-- Proportional adjustment: Keep same percentage ratio
-- Old: $301,760.70 on $2,321,236.12 baseline = 13.0%
-- New: $2,089,293.07 × 0.13 = $271,608.10
INSERT INTO savings_audit SELECT
  3, title, annualized_baseline, savings_amount, savings_lower_bound, savings_upper_bound,
  ROUND(annualized_baseline * 0.13, 2),
  NULL, NULL, methodology_range,
  'Proportional adjustment: 13.0% of new baseline'
FROM ai_insights WHERE id = 3;

UPDATE ai_insights SET
  savings_amount = ROUND(annualized_baseline * 0.13, 2)
WHERE id = 3;

-- INSIGHT 4: Equipment Rental & Surcharge Optimization
-- methodology_range: "10-30%"
-- New baseline: $1,249,042.68
-- Lower (10%): $124,904.27, Upper (30%): $374,712.80
INSERT INTO savings_audit SELECT
  4, title, annualized_baseline, savings_amount, savings_lower_bound, savings_upper_bound,
  ROUND(annualized_baseline * 0.10, 2),
  ROUND(annualized_baseline * 0.10, 2),
  ROUND(annualized_baseline * 0.30, 2),
  methodology_range, '10-30% range applied to new baseline'
FROM ai_insights WHERE id = 4;

UPDATE ai_insights SET
  savings_amount = ROUND(annualized_baseline * 0.10, 2),
  savings_lower_bound = ROUND(annualized_baseline * 0.10, 2),
  savings_upper_bound = ROUND(annualized_baseline * 0.30, 2)
WHERE id = 4;

-- INSIGHT 5: Strategic Supplier Volume Deal
-- methodology_range: "5-8%"
-- New baseline: $1,258,199.80
-- Lower (5%): $62,909.99, Upper (8%): $100,655.98
INSERT INTO savings_audit SELECT
  5, title, annualized_baseline, savings_amount, savings_lower_bound, savings_upper_bound,
  ROUND(annualized_baseline * 0.05, 2),
  ROUND(annualized_baseline * 0.05, 2),
  ROUND(annualized_baseline * 0.08, 2),
  methodology_range, '5-8% range applied to new baseline'
FROM ai_insights WHERE id = 5;

UPDATE ai_insights SET
  savings_amount = ROUND(annualized_baseline * 0.05, 2),
  savings_lower_bound = ROUND(annualized_baseline * 0.05, 2),
  savings_upper_bound = ROUND(annualized_baseline * 0.08, 2)
WHERE id = 5;

-- INSIGHT 6: R&D Process Streamlining
-- methodology_range: "3-12%"
-- New baseline: $2,428,659.00
-- Lower (3%): $72,859.77, Upper (12%): $291,439.08
INSERT INTO savings_audit SELECT
  6, title, annualized_baseline, savings_amount, savings_lower_bound, savings_upper_bound,
  ROUND(annualized_baseline * 0.03, 2),
  ROUND(annualized_baseline * 0.03, 2),
  ROUND(annualized_baseline * 0.12, 2),
  methodology_range, '3-12% range applied to new baseline'
FROM ai_insights WHERE id = 6;

UPDATE ai_insights SET
  savings_amount = ROUND(annualized_baseline * 0.03, 2),
  savings_lower_bound = ROUND(annualized_baseline * 0.03, 2),
  savings_upper_bound = ROUND(annualized_baseline * 0.12, 2)
WHERE id = 6;

-- INSIGHT 7: Integrated Facilities Management
-- No methodology_range specified
-- Baseline unchanged (2024 only), proportional savings
-- Old: $62,288.84 on $776,824.12 baseline = 8.0%
-- Keep same: 8.0%
INSERT INTO savings_audit SELECT
  7, title, annualized_baseline, savings_amount, savings_lower_bound, savings_upper_bound,
  ROUND(annualized_baseline * 0.08, 2),
  NULL, NULL, methodology_range,
  'Baseline unchanged, savings proportional at 8.0%'
FROM ai_insights WHERE id = 7;

UPDATE ai_insights SET
  savings_amount = ROUND(annualized_baseline * 0.08, 2)
WHERE id = 7;

-- INSIGHT 8: Integrated MRO & Factory Services
-- No methodology_range specified
-- Proportional adjustment: Keep same percentage ratio
-- Old: $50,203.98 on $507,405.60 baseline = 9.9%
-- New: $253,702.80 × 0.099 = $25,116.58
INSERT INTO savings_audit SELECT
  8, title, annualized_baseline, savings_amount, savings_lower_bound, savings_upper_bound,
  ROUND(annualized_baseline * 0.099, 2),
  NULL, NULL, methodology_range,
  'Proportional adjustment: 9.9% of new baseline'
FROM ai_insights WHERE id = 8;

UPDATE ai_insights SET
  savings_amount = ROUND(annualized_baseline * 0.099, 2)
WHERE id = 8;

-- INSIGHT 9: Industrial Gas Account Management
-- methodology_range: "5-10%"  
-- New baseline: $273,524.99
-- Lower (5%): $13,676.25, Upper (10%): $27,352.50
-- BUT: Current lower/upper bounds are $1,355.75 / $1,743.11 which seem wrong (too low)
-- Recalculate properly with 5-10% range
INSERT INTO savings_audit SELECT
  9, title, annualized_baseline, savings_amount, savings_lower_bound, savings_upper_bound,
  ROUND(annualized_baseline * 0.05, 2),
  ROUND(annualized_baseline * 0.05, 2),
  ROUND(annualized_baseline * 0.10, 2),
  methodology_range, '5-10% range applied to new baseline (fixed incorrect bounds)'
FROM ai_insights WHERE id = 9;

UPDATE ai_insights SET
  savings_amount = ROUND(annualized_baseline * 0.05, 2),
  savings_lower_bound = ROUND(annualized_baseline * 0.05, 2),
  savings_upper_bound = ROUND(annualized_baseline * 0.10, 2)
WHERE id = 9;

-- INSIGHT 10: Early Payment Discount Capture
-- methodology_range: "2-3%"
-- New baseline: $14,626,870.04
-- Lower (2%): $292,537.40, Upper (3%): $438,806.10
INSERT INTO savings_audit SELECT
  10, title, annualized_baseline, savings_amount, savings_lower_bound, savings_upper_bound,
  ROUND(annualized_baseline * 0.02, 2),
  ROUND(annualized_baseline * 0.02, 2),
  ROUND(annualized_baseline * 0.03, 2),
  methodology_range, '2-3% range applied to new baseline'
FROM ai_insights WHERE id = 10;

UPDATE ai_insights SET
  savings_amount = ROUND(annualized_baseline * 0.02, 2),
  savings_lower_bound = ROUND(annualized_baseline * 0.02, 2),
  savings_upper_bound = ROUND(annualized_baseline * 0.03, 2)
WHERE id = 10;

-- Display AFTER state
SELECT '===== AFTER: NEW SAVINGS VALUES =====' as status;
SELECT 
  id,
  LEFT(title, 45) as title,
  TO_CHAR(annualized_baseline, 'FM$999,999,999.99') as baseline,
  TO_CHAR(savings_amount, 'FM$999,999,999.99') as savings,
  TO_CHAR(savings_lower_bound, 'FM$999,999,999.99') as lower_bound,
  TO_CHAR(savings_upper_bound, 'FM$999,999,999.99') as upper_bound,
  methodology_range
FROM ai_insights
ORDER BY id;

-- Display detailed change summary
SELECT '===== SAVINGS CHANGE SUMMARY =====' as status;
SELECT 
  insight_id as id,
  LEFT(title, 30) as title,
  TO_CHAR(new_baseline, 'FM$999,999,999.99') as baseline,
  TO_CHAR(old_savings_amount, 'FM$999,999,999.99') as old_savings,
  TO_CHAR(new_savings_amount, 'FM$999,999,999.99') as new_savings,
  TO_CHAR(old_savings_amount - new_savings_amount, 'FM$999,999,999.99') as reduction,
  CASE 
    WHEN old_savings_amount > 0 THEN 
      ROUND(((old_savings_amount - new_savings_amount) / old_savings_amount * 100)::numeric, 1) || '%'
    ELSE 'N/A'
  END as reduction_percent,
  methodology_range,
  calculation_notes
FROM savings_audit
ORDER BY insight_id;

-- Display aggregate statistics
SELECT '===== AGGREGATE STATISTICS =====' as status;
SELECT 
  COUNT(*) as total_insights,
  TO_CHAR(SUM(new_baseline), 'FM$999,999,999.99') as total_baseline,
  TO_CHAR(SUM(old_savings_amount), 'FM$999,999,999.99') as total_old_savings,
  TO_CHAR(SUM(new_savings_amount), 'FM$999,999,999.99') as total_new_savings,
  TO_CHAR(SUM(old_savings_amount - new_savings_amount), 'FM$999,999,999.99') as total_reduction,
  ROUND((SUM(old_savings_amount - new_savings_amount) / SUM(old_savings_amount) * 100)::numeric, 1) || '%' as reduction_percent
FROM savings_audit;

COMMIT;

SELECT '===== SAVINGS RECALCULATION COMPLETE =====' as status;
