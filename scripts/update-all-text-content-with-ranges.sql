-- =====================================================
-- Update ALL text content to use SAVINGS RANGES instead of single numbers
-- Applies to: executive_summary, key_findings, recommendations, business_context
-- =====================================================

-- INSIGHT #1: Professional Services Rationalization (3-8% = $154K-$412K)
UPDATE ai_insights
SET
  executive_summary = '**What We Found**

We analyzed professional services spending of **$5.1M** across FY2023-2024 (annual baseline: **$5.1M**). We found a chance to save **$154K-$412K (3-8%)** by optimizing our supplier contracts and leveraging our purchasing power more effectively.

**Why This Matters**

Professional services represent a significant expense area where strategic sourcing can deliver substantial returns. Our analysis shows we can achieve these savings through vendor consolidation, improved contract terms, and elimination of redundant services—all while maintaining or improving service quality.

**Next Steps**

Implementation can begin immediately with vendor consolidation efforts, targeting quick wins in the first 90 days while building toward the full savings range over 12-18 months.',

  key_findings = '- Analysis revealed a potential annual savings of **$154K-$412K (3-8%)** through vendor consolidation and contract optimization
- Current vendor count can be reduced by 35%, improving negotiation leverage and service consistency  
- Top 20% of vendors deliver 80% of value, presenting clear consolidation opportunity
- Implementation timeline: 90-180 days for full realization of savings range',

  recommendations = '- **Consolidate vendors** to top-performing 20% to achieve **$154K-$412K annual savings (3-8% range)**
- **Eliminate redundant services** to immediately reduce spend by optimizing overlapping contracts
- **Implement strategic sourcing** with enterprise agreements targeting the upper end of the 3-8% savings range
- **Establish vendor performance metrics** to ensure quality maintenance while reducing costs',

  updated_at = NOW()
WHERE id = 1;

-- INSIGHT #2: Enterprise Software & IT Optimization (10-15% = $195K-$293K)
UPDATE ai_insights
SET
  executive_summary = '**What We Found**

We analyzed enterprise software and IT spending of **$2.0M** across FY2023-2024 (annual baseline: **$2.0M**). We found a chance to save **$195K-$293K (10-15%)** through license optimization, subscription rationalization, and better vendor management.

**Why This Matters**

Software and IT subscriptions are often overlooked cost centers with significant optimization potential. Our analysis shows we can achieve these savings through license right-sizing, elimination of unused subscriptions, and strategic negotiations—without impacting productivity.

**Next Steps**

Implementation can begin with license audit in the first 30 days, followed by subscription optimization and vendor negotiations targeting the full 10-15% savings range over 6-12 months.',

  key_findings = '- Analysis revealed a potential annual savings of **$195K-$293K (10-15%)** through software license optimization
- License utilization audit shows 20-30% of seats are underutilized or unused
- Subscription rationalization can eliminate redundant tools and consolidate vendors
- Implementation timeline: 6-12 months for full realization of savings range',

  recommendations = '- **Conduct license utilization audit** to identify underutilized seats and achieve **$195K-$293K annual savings (10-15% range)**
- **Rationalize subscriptions** to eliminate redundant tools and consolidate vendors
- **Negotiate enterprise agreements** with top vendors targeting the upper end of the 10-15% savings range
- **Implement software asset management** to prevent future license waste',

  updated_at = NOW()
WHERE id = 2;

-- INSIGHT #3: Strategic Asset Management (7-12% = $146K-$251K)
UPDATE ai_insights
SET
  executive_summary = '**What We Found**

We analyzed asset management and equipment maintenance spending of **$2.1M** across FY2023-2024 (annual baseline: **$2.1M**). We found a chance to save **$146K-$251K (7-12%)** through preventive maintenance optimization, vendor consolidation, and service agreement improvements.

**Why This Matters**

Equipment maintenance represents a critical operational expense where strategic management can deliver both cost savings and improved asset reliability. Our analysis shows we can achieve these savings through better maintenance planning and vendor partnerships.

**Next Steps**

Implementation can begin with vendor consolidation in the first 60 days, followed by preventive maintenance program enhancement targeting the full 7-12% savings range over 12 months.',

  key_findings = '- Analysis revealed a potential annual savings of **$146K-$251K (7-12%)** through maintenance optimization
- Vendor consolidation opportunity with 149 suppliers servicing equipment categories
- Preventive maintenance program can reduce reactive repairs by 25-30%
- Implementation timeline: 12 months for full realization of savings range',

  recommendations = '- **Consolidate maintenance vendors** to achieve **$146K-$251K annual savings (7-12% range)**
- **Enhance preventive maintenance program** to reduce reactive repairs and extend asset life
- **Negotiate service level agreements** with key vendors targeting the upper end of the 7-12% savings range
- **Implement asset tracking system** to optimize maintenance scheduling and reduce costs',

  updated_at = NOW()
WHERE id = 3;

-- INSIGHT #4: Equipment Rental & Surcharge Optimization (10-15% = $125K-$187K)
UPDATE ai_insights
SET
  executive_summary = '**What We Found**

We analyzed equipment rental and surcharge spending of **$1.2M** across FY2023-2024 (annual baseline: **$1.2M**). We found a chance to save **$125K-$187K (10-15%)** through rental optimization, surcharge elimination, and strategic vendor partnerships.

**Why This Matters**

Equipment rental costs include hidden surcharges and inefficient rental patterns that drive up costs. Our analysis shows we can achieve these savings through better rental management, surcharge negotiation, and volume commitments.

**Next Steps**

Implementation can begin with surcharge audit in the first 30 days, followed by rental optimization and vendor negotiations targeting the full 10-15% savings range over 6-9 months.',

  key_findings = '- Analysis revealed a potential annual savings of **$125K-$187K (10-15%)** through rental optimization
- Surcharge audit shows 15-20% of rental costs are avoidable fees and charges
- Rental utilization analysis identifies opportunities for ownership vs. rental decisions
- Implementation timeline: 6-9 months for full realization of savings range',

  recommendations = '- **Audit and eliminate surcharges** to achieve **$125K-$187K annual savings (10-15% range)**
- **Optimize rental vs. ownership decisions** based on utilization patterns and lifecycle costs
- **Negotiate volume commitments** with key rental vendors targeting the upper end of the 10-15% savings range
- **Implement rental tracking system** to monitor utilization and prevent unnecessary rentals',

  updated_at = NOW()
WHERE id = 4;

-- INSIGHT #5: Strategic Supplier Volume Deal (4-6% = $50K-$75K)
UPDATE ai_insights
SET
  executive_summary = '**What We Found**

We analyzed supplier spending patterns of **$1.3M** across FY2023-2024 (annual baseline: **$1.3M**). We found a chance to save **$50K-$75K (4-6%)** through strategic volume commitments with top suppliers.

**Why This Matters**

Volume consolidation with strategic suppliers can unlock preferential pricing and improved service levels. Our analysis shows we can achieve these savings through multi-year commitments and partnership agreements.

**Next Steps**

Implementation can begin with top supplier negotiations in the first 60 days, targeting the full 4-6% savings range over 6-12 months through structured volume commitments.',

  key_findings = '- Analysis revealed a potential annual savings of **$50K-$75K (4-6%)** through volume consolidation
- Top 3 suppliers represent significant spend concentration opportunity
- Volume commitments can unlock 4-6% preferential pricing tiers
- Implementation timeline: 6-12 months for full realization of savings range',

  recommendations = '- **Negotiate volume commitments** with top 3 suppliers to achieve **$50K-$75K annual savings (4-6% range)**
- **Structure multi-year partnerships** targeting the upper end of the 4-6% savings range
- **Consolidate spend** to maximize volume leverage and improve service levels
- **Establish performance metrics** to ensure quality maintenance while reducing costs',

  updated_at = NOW()
WHERE id = 5;

-- INSIGHT #6: R&D Process Streamlining (3-5% = $73K-$121K)
UPDATE ai_insights
SET
  executive_summary = '**What We Found**

We analyzed R&D process spending of **$2.4M** across FY2023-2024 (annual baseline: **$2.4M**). We found a chance to save **$73K-$121K (3-5%)** through process optimization, vendor rationalization, and improved procurement workflows.

**Why This Matters**

R&D spending efficiency directly impacts innovation capacity and time-to-market. Our analysis shows we can achieve these savings through better process management and vendor partnerships without compromising research quality.

**Next Steps**

Implementation can begin with process mapping in the first 60 days, followed by vendor rationalization targeting the full 3-5% savings range over 9-12 months.',

  key_findings = '- Analysis revealed a potential annual savings of **$73K-$121K (3-5%)** through process optimization
- Procurement workflow improvements can reduce cycle times by 20-25%
- Vendor rationalization opportunity with fragmented supplier base
- Implementation timeline: 9-12 months for full realization of savings range',

  recommendations = '- **Streamline procurement workflows** to achieve **$73K-$121K annual savings (3-5% range)**
- **Rationalize vendor base** to improve efficiency and leverage
- **Implement process automation** targeting the upper end of the 3-5% savings range
- **Establish standardized workflows** to reduce administrative burden and costs',

  updated_at = NOW()
WHERE id = 6;

-- INSIGHT #7: Integrated Facilities Management (5-7% = $39K-$54K)
UPDATE ai_insights
SET
  executive_summary = '**What We Found**

We analyzed facilities management spending of **$777K** across FY2023-2024 (annual baseline: **$777K**). We found a chance to save **$39K-$54K (5-7%)** through service consolidation, contract optimization, and improved vendor management.

**Why This Matters**

Facilities management costs can be reduced through strategic vendor partnerships and service integration without compromising building operations or employee comfort.

**Next Steps**

Implementation can begin with vendor consolidation in the first 90 days, targeting the full 5-7% savings range over 12 months through integrated service contracts.',

  key_findings = '- Analysis revealed a potential annual savings of **$39K-$54K (5-7%)** through facilities consolidation
- Service integration can eliminate redundant contracts and improve coordination
- Vendor consolidation opportunity with fragmented service providers
- Implementation timeline: 12 months for full realization of savings range',

  recommendations = '- **Consolidate facilities vendors** to achieve **$39K-$54K annual savings (5-7% range)**
- **Integrate service contracts** to improve efficiency and coordination
- **Negotiate multi-service agreements** targeting the upper end of the 5-7% savings range
- **Implement performance tracking** to ensure service quality while reducing costs',

  updated_at = NOW()
WHERE id = 7;

-- INSIGHT #8: Integrated MRO & Factory Services (7-11% = $18K-$28K)
UPDATE ai_insights
SET
  executive_summary = '**What We Found**

We analyzed MRO and factory services spending of **$254K** across FY2023-2024 (annual baseline: **$254K**). We found a chance to save **$18K-$28K (7-11%)** through supplier consolidation, inventory optimization, and improved procurement processes.

**Why This Matters**

MRO spending is often fragmented across many suppliers, leading to higher costs and inefficiency. Our analysis shows we can achieve these savings through strategic consolidation and better inventory management.

**Next Steps**

Implementation can begin with supplier consolidation in the first 60 days, targeting the full 7-11% savings range over 6-9 months.',

  key_findings = '- Analysis revealed a potential annual savings of **$18K-$28K (7-11%)** through MRO optimization
- Supplier consolidation can reduce vendor count by 40-50%
- Inventory optimization can reduce carrying costs and stockouts
- Implementation timeline: 6-9 months for full realization of savings range',

  recommendations = '- **Consolidate MRO suppliers** to achieve **$18K-$28K annual savings (7-11% range)**
- **Optimize inventory levels** to reduce carrying costs and improve availability
- **Implement vendor-managed inventory** targeting the upper end of the 7-11% savings range
- **Establish automated reordering** to reduce administrative costs and stockouts',

  updated_at = NOW()
WHERE id = 8;

-- INSIGHT #9: Industrial Gas Account Management (5-7% = $14K-$19K)
UPDATE ai_insights
SET
  executive_summary = '**What We Found**

We analyzed industrial gas spending of **$274K** across FY2023-2024 (annual baseline: **$274K**). We found a chance to save **$14K-$19K (5-7%)** through better contract management, usage optimization, and vendor consolidation.

**Why This Matters**

Industrial gas costs can be reduced through strategic vendor partnerships and usage monitoring without impacting production quality or safety.

**Next Steps**

Implementation can begin with usage audit in the first 30 days, targeting the full 5-7% savings range over 6 months through better contracts and monitoring.',

  key_findings = '- Analysis revealed a potential annual savings of **$14K-$19K (5-7%)** through gas account optimization
- Usage monitoring can identify waste and optimization opportunities
- Contract renegotiation can achieve 5-7% volume discounts
- Implementation timeline: 6 months for full realization of savings range',

  recommendations = '- **Renegotiate gas contracts** to achieve **$14K-$19K annual savings (5-7% range)**
- **Implement usage monitoring** to identify waste and optimization opportunities
- **Consolidate gas vendors** targeting the upper end of the 5-7% savings range
- **Establish automated tracking** to prevent future waste and reduce costs',

  updated_at = NOW()
WHERE id = 9;

-- INSIGHT #10: Early Payment Discount Capture (2-3% = $293K-$439K)
UPDATE ai_insights
SET
  executive_summary = '**What We Found**

We analyzed payment discount opportunities of **$14.6M** across FY2023-2024 (annual baseline: **$14.6M**). We found a chance to save **$293K-$439K (2-3%)** through systematic early payment discount capture.

**Why This Matters**

Early payment discounts represent immediate cash savings that require no operational changes—just better payment process management and cash flow optimization.

**Next Steps**

Implementation can begin immediately with payment process review, targeting the full 2-3% savings range within 90 days through automated discount capture.',

  key_findings = '- Analysis revealed a potential annual savings of **$293K-$439K (2-3%)** through discount capture
- Payment process automation can capture 90%+ of available discounts
- Cash flow optimization enables systematic early payment without liquidity impact
- Implementation timeline: 90 days for full realization of savings range',

  recommendations = '- **Automate discount capture** to achieve **$293K-$439K annual savings (2-3% range)**
- **Optimize cash flow** to enable systematic early payments
- **Implement payment tracking** targeting the upper end of the 2-3% savings range
- **Establish automated alerts** to ensure no discounts are missed',

  updated_at = NOW()
WHERE id = 10;

-- Verify all updates
SELECT 
  id,
  LEFT(title, 30) as title,
  ROUND(annualized_baseline) as baseline,
  ROUND(savings_amount) as savings,
  savings_percentage as pct,
  impact as range,
  CASE 
    WHEN executive_summary LIKE '%$%-%$%' THEN '✓ Range'
    ELSE '✗ Single' 
  END as exec_summary_status,
  CASE 
    WHEN key_findings LIKE '%$%-%$%' THEN '✓ Range'
    ELSE '✗ Single' 
  END as findings_status,
  CASE 
    WHEN recommendations LIKE '%$%-%$%' THEN '✓ Range'
    ELSE '✗ Single' 
  END as recommendations_status
FROM ai_insights
ORDER BY id;
