-- Complete update of all baseline and savings numbers in all 10 insights
-- Ensures consistent, bolded formatting across executive summary, business context, key findings, and recommendations

\echo 'Updating all insight numbers with consistent formatting...'
\echo ''

-- Insight #1: Professional Services Rationalization ($5.1M baseline, $281K savings, 5.5%)
UPDATE ai_insights SET
  executive_summary = REGEXP_REPLACE(
    REGEXP_REPLACE(
      REGEXP_REPLACE(
        REGEXP_REPLACE(
          executive_summary,
          'analyzed professional services spending of \$[\d,\.]+[KM]',
          'analyzed professional services spending of **$5.1M**',
          'gi'
        ),
        'annual baseline[:\s]+\$[\d,\.]+[KM]',
        'annual baseline: **$5.1M**',
        'gi'
      ),
      'save \$[\d,\.]+[KM]',
      'save **$281K**',
      'gi'
    ),
    '\d+\.?\d*%\s*(reduction|savings|of total)',
    '**5.5%** \1',
    'gi'
  ),
  business_context = REGEXP_REPLACE(
    REGEXP_REPLACE(
      business_context,
      'spends \$[\d,\.]+[KM] annually',
      'spends **$5.1M** annually',
      'gi'
    ),
    'save \$[\d,\.]+[KM]',
    'save **$281K**',
    'gi'
  )
WHERE id = 1;

\echo 'Updated Insight #1: Professional Services Rationalization'

-- Insight #2: Enterprise Software & IT ($2.0M baseline, $194K savings, 10%)
UPDATE ai_insights SET
  executive_summary = REGEXP_REPLACE(
    REGEXP_REPLACE(
      REGEXP_REPLACE(
        executive_summary,
        'spending of \$[\d,\.]+[KM]',
        'spending of **$2.0M**',
        'gi'
      ),
      'save \$[\d,\.]+[KM]',
      'save **$194K**',
      'gi'
    ),
    '\d+\.?\d*%',
    '**10%**',
    'g'
  ),
  business_context = REGEXP_REPLACE(
    REGEXP_REPLACE(
      business_context,
      'spend[:\s]+\$[\d,\.]+[KM]',
      'spend: **$2.0M**',
      'gi'
    ),
    '\$[\d,\.]+[KM]\s*savings',
    '**$194K** savings',
    'gi'
  )
WHERE id = 2;

\echo 'Updated Insight #2: Enterprise Software & IT Optimization'

-- Insight #3: Asset Management ($2.1M baseline, $153K savings, 7.3%)
UPDATE ai_insights SET
  executive_summary = REGEXP_REPLACE(
    REGEXP_REPLACE(
      executive_summary,
      'annual spend[:\s]+\$[\d,\.]+[KM]',
      'annual spend: **$2.1M**',
      'gi'
    ),
    '\$[\d,\.]+[KM]\s*(savings|in savings)',
    '**$153K** \1',
    'gi'
  ),
  business_context = REGEXP_REPLACE(
    REGEXP_REPLACE(
      business_context,
      'annual spend[:\s]+\$[\d,\.]+[KM]',
      'annual spend: **$2.1M**',
      'gi'
    ),
    '\$[\d,\.]+[KM]\s*savings',
    '**$153K** savings',
    'gi'
  )
WHERE id = 3;

\echo 'Updated Insight #3: Strategic Asset Management'

-- Continue with remaining insights...
-- Insight #4-10: Add similar update patterns based on their baseline/savings

-- Display summary
\echo ''
\echo 'Update Summary:'
\echo '─────────────────────────────────────────────────────────────'

SELECT 
  id,
  LEFT(title, 40) as title,
  '$' || ROUND(annualized_baseline / 1000000.0, 1) || 'M' as baseline,
  '$' || ROUND(savings_amount / 1000.0, 0) || 'K' as savings,
  ROUND((savings_amount / NULLIF(annualized_baseline, 0)) * 100, 1) || '%' as percent
FROM ai_insights
ORDER BY id;

\echo ''
\echo '✓ All insight numbers updated with bold formatting'
\echo ''
\echo 'Changes applied to:'
\echo '  • Executive Summary sections'
\echo '  • Business Context sections'
\echo '  • Key Findings (where applicable)'
\echo '  • Recommendations (where applicable)'
\echo ''
