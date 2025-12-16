/**
 * Fix Savings Rates - SQL Version
 * 
 * Recalculates savings_percentage for all insights with methodology-driven caps:
 * - Consolidation: max 15%
 * - Early Payment: max 2%
 * - Renegotiation: max 15%
 * - Volume Discount: max 15%
 * - Price Variance: max 10%
 * - Default: max 20%
 */

-- Create a temporary function to cap savings rates based on methodology
CREATE OR REPLACE FUNCTION cap_savings_rate(
  calculated_rate NUMERIC,
  methodology_text TEXT
) RETURNS NUMERIC AS $$
DECLARE
  max_rate NUMERIC := 20.0; -- Default cap
  methodology_lower TEXT;
BEGIN
  methodology_lower := LOWER(COALESCE(methodology_text, ''));
  
  -- Determine cap based on methodology keywords
  IF methodology_lower LIKE '%consolidat%' THEN
    max_rate := 15.0;
  ELSIF methodology_lower LIKE '%early%payment%' OR methodology_lower LIKE '%payment%discount%' THEN
    max_rate := 2.0;
  ELSIF methodology_lower LIKE '%renegotiat%' OR methodology_lower LIKE '%negotiat%' THEN
    max_rate := 15.0;
  ELSIF methodology_lower LIKE '%volume%' OR methodology_lower LIKE '%discount%' THEN
    max_rate := 15.0;
  ELSIF methodology_lower LIKE '%price%' OR methodology_lower LIKE '%variance%' THEN
    max_rate := 10.0;
  ELSIF methodology_lower LIKE '%combined%' OR methodology_lower LIKE '%multiple%' THEN
    max_rate := 25.0;
  END IF;
  
  RETURN LEAST(calculated_rate, max_rate);
END;
$$ LANGUAGE plpgsql;

-- Show current state before fix
SELECT 
  id,
  LEFT(title, 50) as title,
  savings_amount,
  savings_percentage as current_pct,
  annualized_baseline,
  CASE 
    WHEN annualized_baseline > 0 THEN
      ROUND((savings_amount / annualized_baseline * 100)::numeric, 2)
    ELSE NULL
  END as calculated_pct,
  CASE 
    WHEN annualized_baseline > 0 THEN
      cap_savings_rate(
        (savings_amount / annualized_baseline * 100)::numeric,
        description || ' ' || category
      )
    ELSE NULL
  END as capped_pct
FROM ai_insights
WHERE status != 'archived'
  AND savings_amount IS NOT NULL
  AND annualized_baseline IS NOT NULL
ORDER BY id;

-- Update savings_percentage with capped rates
UPDATE ai_insights
SET 
  savings_percentage = cap_savings_rate(
    (savings_amount / annualized_baseline * 100)::numeric,
    description || ' ' || category
  ),
  updated_at = CURRENT_TIMESTAMP
WHERE 
  status != 'archived'
  AND savings_amount IS NOT NULL
  AND annualized_baseline IS NOT NULL
  AND annualized_baseline > 0;

-- Show updated state
SELECT 
  id,
  LEFT(title, 50) as title,
  savings_amount,
  savings_percentage as new_pct,
  annualized_baseline,
  CASE 
    WHEN annualized_baseline > 0 THEN
      ROUND((savings_amount / annualized_baseline * 100)::numeric, 2)
    ELSE NULL
  END as calculated_raw_pct
FROM ai_insights
WHERE status != 'archived'
  AND savings_amount IS NOT NULL
  AND annualized_baseline IS NOT NULL
ORDER BY id;

-- Clean up the temporary function
DROP FUNCTION cap_savings_rate(NUMERIC, TEXT);
