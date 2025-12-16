-- =====================================================
-- Update all insights to use LOWER BOUND of impact range
-- for savings calculations and ensure consistency
-- =====================================================

-- Step 1: Update savings calculations to use lower bound of impact range
UPDATE ai_insights
SET
  -- Parse lower bound percentage from impact column
  savings_percentage = CASE 
    WHEN impact LIKE '%-%' THEN 
      CAST(SPLIT_PART(REPLACE(impact, '%', ''), '-', 1) AS INTEGER)
    ELSE 
      CAST(REPLACE(impact, '%', '') AS INTEGER)
  END,
  
  -- Calculate savings_amount based on lower bound
  savings_amount = ROUND(annualized_baseline * (
    CASE 
      WHEN impact LIKE '%-%' THEN 
        CAST(SPLIT_PART(REPLACE(impact, '%', ''), '-', 1) AS INTEGER) / 100.0
      ELSE 
        CAST(REPLACE(impact, '%', '') AS INTEGER) / 100.0
    END
  )),
  
  -- Update lower bound to match calculated percentage
  savings_lower_bound = ROUND(annualized_baseline * (
    CASE 
      WHEN impact LIKE '%-%' THEN 
        CAST(SPLIT_PART(REPLACE(impact, '%', ''), '-', 1) AS INTEGER) / 100.0
      ELSE 
        CAST(REPLACE(impact, '%', '') AS INTEGER) / 100.0
    END
  )),
  
  -- Update upper bound to match calculated percentage
  savings_upper_bound = ROUND(annualized_baseline * (
    CASE 
      WHEN impact LIKE '%-%' THEN 
        CAST(SPLIT_PART(REPLACE(impact, '%', ''), '-', 2) AS INTEGER) / 100.0
      ELSE 
        CAST(REPLACE(impact, '%', '') AS INTEGER) / 100.0
    END
  )),
  
  updated_at = NOW()
WHERE id IN (1, 2, 3, 4, 5, 6, 7, 8, 9, 10);

-- Step 2: Verify the updates
SELECT 
  id,
  LEFT(title, 40) as title,
  ROUND(annualized_baseline) as baseline,
  ROUND(savings_amount) as new_savings,
  savings_percentage as new_pct,
  impact as range,
  ROUND(savings_lower_bound) as lower_bound,
  ROUND(savings_upper_bound) as upper_bound,
  -- Verify calculation is correct
  ROUND((savings_amount / NULLIF(annualized_baseline, 0) * 100)) as verify_pct
FROM ai_insights
WHERE id IN (1, 2, 3, 4, 5, 6, 7, 8, 9, 10)
ORDER BY id;
