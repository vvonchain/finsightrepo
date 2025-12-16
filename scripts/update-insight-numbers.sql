-- Update all baseline and savings numbers in insights
-- This ensures consistent, bolded formatting across all sections

-- Helper function to format currency
CREATE OR REPLACE FUNCTION format_currency(amount NUMERIC) RETURNS TEXT AS $$
BEGIN
  RETURN '**$' || ROUND(amount / 1000000.0, 1) || 'M**';
END;
$$ LANGUAGE plpgsql;

-- Helper function to format percentage
CREATE OR REPLACE FUNCTION format_percentage(savings NUMERIC, baseline NUMERIC) RETURNS TEXT AS $$
BEGIN
  IF baseline > 0 THEN
    RETURN '**' || ROUND((savings / baseline) * 100, 1) || '%**';
  ELSE
    RETURN '**0%**';
  END IF;
END;
$$ LANGUAGE plpgsql;

-- Update Insight #1: Professional Services Rationalization
-- Baseline: $5.15M, Savings: $281K
UPDATE ai_insights SET
  executive_summary = REGEXP_REPLACE(
    REGEXP_REPLACE(
      REGEXP_REPLACE(
        executive_summary,
        '\$[\d,\.]+M?\s*(baseline|annually|annual spend)',
        '**$5.1M** \1',
        'gi'
      ),
      '\$[\d,\.]+K?\s*(savings|in savings)',
      '**$281K** \1',
      'gi'
    ),
    '\d+\.?\d*%\s*(reduction|savings)',
    '**5.5%** \1',
    'gi'
  ),
  business_context = REGEXP_REPLACE(
    REGEXP_REPLACE(
      REGEXP_REPLACE(
        business_context,
        '\$[\d,\.]+M?\s*(baseline|annually|annual spend)',
        '**$5.1M** \1',
        'gi'
      ),
      '\$[\d,\.]+K?\s*(savings|in savings)',
      '**$281K** \1',
      'gi'
    ),
    '\d+\.?\d*%\s*(reduction|savings)',
    '**5.5%** \1',
    'gi'
  )
WHERE id = 1;

-- Update Insight #2: Enterprise Software & IT Optimization
-- Baseline: $1.95M, Savings: $194K
UPDATE ai_insights SET
  executive_summary = REGEXP_REPLACE(
    REGEXP_REPLACE(
      REGEXP_REPLACE(
        executive_summary,
        '\$[\d,\.]+M?\s*(baseline|annually|annual spend)',
        '**$2.0M** \1',
        'gi'
      ),
      '\$[\d,\.]+K?\s*(savings|in savings)',
        '**$194K** \1',
        'gi'
      ),
      '\d+\.?\d*%\s*(reduction|savings)',
      '**9.9%** \1',
      'gi'
    ),
    business_context = REGEXP_REPLACE(
      REGEXP_REPLACE(
        REGEXP_REPLACE(
          business_context,
          '\$[\d,\.]+M?\s*(baseline|annually|annual spend)',
          '**$2.0M** \1',
          'gi'
        ),
        '\$[\d,\.]+K?\s*(savings|in savings)',
          '**$194K** \1',
          'gi'
        ),
        '\d+\.?\d*%\s*(reduction|savings)',
        '**9.9%** \1',
        'gi'
      )
WHERE id = 2;

-- Update Insight #3: Strategic Asset Management
-- Baseline: $2.09M, Savings: $153K
UPDATE ai_insights SET
  executive_summary = REGEXP_REPLACE(
    REGEXP_REPLACE(
      REGEXP_REPLACE(
        executive_summary,
        '\$[\d,\.]+M?\s*(baseline|annually|annual spend)',
        '**$2.1M** \1',
        'gi'
      ),
      '\$[\d,\.]+K?\s*(savings|in savings)',
        '**$153K** \1',
        'gi'
      ),
      '\d+\.?\d*%\s*(reduction|savings)',
      '**7.3%** \1',
      'gi'
    ),
    business_context = REGEXP_REPLACE(
      REGEXP_REPLACE(
        REGEXP_REPLACE(
          business_context,
          '\$[\d,\.]+M?\s*(baseline|annually|annual spend)',
          '**$2.1M** \1',
          'gi'
        ),
        '\$[\d,\.]+K?\s*(savings|in savings)',
          '**$153K** \1',
          'gi'
        ),
        '\d+\.?\d*%\s*(reduction|savings)',
        '**7.3%** \1',
        'gi'
      )
WHERE id = 3;

-- Display summary of updates
SELECT 
  id,
  title,
  annualized_baseline,
  savings_amount,
  ROUND((savings_amount / NULLIF(annualized_baseline, 0)) * 100, 1) as savings_percent,
  'Updated' as status
FROM ai_insights
WHERE id IN (1, 2, 3)
ORDER BY id;
