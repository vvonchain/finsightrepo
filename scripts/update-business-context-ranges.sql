-- =====================================================
-- Update business_context to use savings RANGES
-- =====================================================

-- INSIGHT #1: Professional Services ($154K-$412K, 3-8%)
UPDATE ai_insights
SET business_context = '- The company currently spends **$5.1M** annually on professional services, with a fragmented vendor landscape leading to inefficiencies.
- Consolidating to top-performing vendors could save **$154K-$412K annually (3-8%)** while improving service quality and vendor accountability.
- Strategic vendor management and contract optimization present immediate opportunities for overhead reduction without compromising service delivery.
- Implementation focuses on vendor rationalization, contract renegotiation, and performance-based partnerships to capture the full 3-8% savings range.',
  updated_at = NOW()
WHERE id = 1;

-- INSIGHT #2: Enterprise Software ($195K-$293K, 10-15%)
UPDATE ai_insights
SET business_context = '- The company spends **$2.0M** annually on enterprise software and IT subscriptions, with significant license optimization opportunities.
- License utilization analysis and subscription rationalization could save **$195K-$293K annually (10-15%)** through right-sizing and vendor consolidation.
- Software asset management improvements present immediate cost reduction opportunities without impacting productivity or functionality.
- Implementation focuses on license audits, subscription optimization, and strategic vendor negotiations to capture the full 10-15% savings range.',
  updated_at = NOW()
WHERE id = 2;

-- INSIGHT #3: Asset Management ($146K-$251K, 7-12%)
UPDATE ai_insights
SET business_context = '- The company spends **$2.1M** annually on equipment maintenance and asset management services across diverse manufacturing operations.
- Preventive maintenance optimization and vendor consolidation could save **$146K-$251K annually (7-12%)** while improving asset reliability.
- Strategic maintenance partnerships and service integration present significant cost reduction opportunities without compromising equipment uptime.
- Implementation focuses on vendor rationalization, preventive maintenance enhancement, and service level agreement optimization to capture the full 7-12% savings range.',
  updated_at = NOW()
WHERE id = 3;

-- INSIGHT #4: Equipment Rental ($125K-$187K, 10-15%)
UPDATE ai_insights
SET business_context = '- The LEAsheville facility is experiencing significant manufacturing overhead costs, with equipment rental representing **$1.2M** annually.
- Rental optimization and surcharge elimination could save **$125K-$187K annually (10-15%)** through better vendor management and utilization planning.
- Strategic rental partnerships and ownership analysis present immediate opportunities for overhead reduction.
- Implementation focuses on surcharge audits, rental vs. ownership decisions, and volume commitments to capture the full 10-15% savings range.',
  updated_at = NOW()
WHERE id = 4;

-- INSIGHT #5: Supplier Volume ($50K-$75K, 4-6%)
UPDATE ai_insights
SET business_context = '- The company seeks to optimize supplier relationships through strategic volume commitments, with **$1.3M** in addressable annual spend.
- Multi-year partnerships and volume consolidation could save **$50K-$75K annually (4-6%)** through preferential pricing tiers.
- Strategic sourcing and supplier partnership development present cost reduction opportunities while enhancing service levels.
- Implementation focuses on volume negotiations, multi-year commitments, and partnership agreements to capture the full 4-6% savings range.',
  updated_at = NOW()
WHERE id = 5;

-- INSIGHT #6: R&D Process ($73K-$121K, 3-5%)
UPDATE ai_insights
SET business_context = '- The company spends **$2.4M** annually on R&D processes, with workflow inefficiencies and vendor fragmentation driving up costs.
- Process optimization and vendor rationalization could save **$73K-$121K annually (3-5%)** without compromising research quality or timelines.
- Procurement workflow improvements and vendor consolidation present efficiency opportunities.
- Implementation focuses on process mapping, workflow automation, and vendor rationalization to capture the full 3-5% savings range.',
  updated_at = NOW()
WHERE id = 6;

-- INSIGHT #7: Facilities Management ($39K-$54K, 5-7%)
UPDATE ai_insights
SET business_context = '- The company spends **$777K** annually on facilities management services, with fragmented vendor base and redundant contracts.
- Service consolidation and contract optimization could save **$39K-$54K annually (5-7%)** through integrated vendor partnerships.
- Facilities management integration presents cost reduction opportunities without compromising building operations or employee comfort.
- Implementation focuses on vendor consolidation, multi-service contracts, and performance tracking to capture the full 5-7% savings range.',
  updated_at = NOW()
WHERE id = 7;

-- INSIGHT #8: MRO Services ($18K-$28K, 7-11%)
UPDATE ai_insights
SET business_context = '- The company spends **$254K** annually on MRO and factory services, with fragmented supplier base driving inefficiencies.
- Supplier consolidation and inventory optimization could save **$18K-$28K annually (7-11%)** through strategic partnerships.
- MRO optimization presents cost reduction opportunities while improving parts availability and reducing stockouts.
- Implementation focuses on supplier consolidation, inventory optimization, and vendor-managed inventory to capture the full 7-11% savings range.',
  updated_at = NOW()
WHERE id = 8;

-- INSIGHT #9: Industrial Gas ($14K-$19K, 5-7%)
UPDATE ai_insights
SET business_context = '- The company spends **$274K** annually on industrial gases, with contract optimization and usage monitoring opportunities.
- Better contract management and usage optimization could save **$14K-$19K annually (5-7%)** through vendor consolidation.
- Industrial gas account management presents cost reduction opportunities without impacting production quality or safety.
- Implementation focuses on contract renegotiation, usage monitoring, and vendor consolidation to capture the full 5-7% savings range.',
  updated_at = NOW()
WHERE id = 9;

-- INSIGHT #10: Early Payment Discount ($293K-$439K, 2-3%)
UPDATE ai_insights
SET business_context = '- The company has **$14.6M** in annual payments eligible for early payment discounts, representing significant cash savings opportunity.
- Systematic discount capture could save **$293K-$439K annually (2-3%)** through automated payment process management.
- Early payment discount capture presents immediate cash savings requiring no operational changes beyond payment timing optimization.
- Implementation focuses on payment automation, cash flow optimization, and discount tracking to capture the full 2-3% savings range.',
  updated_at = NOW()
WHERE id = 10;

-- Verify updates
SELECT 
  id,
  LEFT(title, 30) as title,
  CASE 
    WHEN business_context LIKE '%$%-%$%' THEN '✓ Range'
    WHEN business_context IS NOT NULL THEN '✗ Single'
    ELSE 'NULL'
  END as status
FROM ai_insights
ORDER BY id;
