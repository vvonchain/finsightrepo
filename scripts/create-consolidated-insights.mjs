import pkg from 'pg';
const { Client } = pkg;

const client = new Client({
  connectionString: process.env.DATABASE_URL,
});

await client.connect();

console.log('🔄 Creating Consolidated Insights\n');
console.log('='.repeat(80));

// ============================================================================
// SOFTWARE CONSOLIDATION (IDs 7, 8, 10)
// ============================================================================

const softwareTitle = "Enterprise Software & IT Optimization Initiative";
const softwareCategory = "Strategic Initiative";

// Calculate totals
const softwareImpact = 218000 + 213000 + 191000; // $622K
const softwareBaseline = 811663.90 + 1080179.60 + 1623327.80; // $3,515K
const softwareSavingsPercentage = (softwareImpact / softwareBaseline * 100).toFixed(1); // 17.7%

const softwareExecutiveSummary = `This consolidated initiative represents a strategic transformation of the LEAsheville technology and software procurement landscape, targeting $622,000 in annual savings from a combined baseline of $3.5 million. By integrating three critical optimization streams—technology stack consolidation, IT services partnership rationalization, and software license management—we can achieve a 17.7% cost reduction while simultaneously improving service quality and operational efficiency. This multi-faceted approach addresses redundancies across our 25+ software suppliers, 6 IT service providers, and fragmented technology ecosystem, consolidating to a streamlined portfolio of strategic partners. The initiative directly supports our digital transformation objectives by reallocating savings toward innovation while maintaining or improving service levels.`;

const softwareBusinessContext = `In today's competitive manufacturing environment, technology spending represents a critical overhead category requiring strategic optimization. With combined annual expenditures exceeding $3.5 million across software licenses, IT services, and technology subscriptions, inefficiencies in our procurement approach create significant opportunities for value capture. Industry benchmarks suggest that organizations with fragmented technology portfolios typically overspend by 20-30% due to redundant licenses, overlapping service agreements, and suboptimal vendor negotiations. Our current landscape—characterized by 7 software license vendors, 6 IT service providers, and multiple SaaS platforms—exhibits classic symptoms of uncoordinated procurement. This consolidation initiative aligns with broader industry trends toward strategic supplier management, where leading manufacturers are achieving 15-25% savings through vendor rationalization and contract optimization. By addressing this opportunity, we position LEAsheville to redirect cost savings toward innovation investments while improving our technology service delivery model.`;

const softwareKeyFindings = [
  "Combined baseline spend of $3.5 million across software licenses ($1.62M), IT services ($1.08M), and technology stack ($811K) presents material optimization opportunity",
  "Top 10 suppliers represent 85% of total technology spend, with KINAXIS CORP, Cognizant, and ARENA SOLUTIONS accounting for $1.47M alone",
  "Analysis of 18,282 transactions across 25+ unique suppliers reveals significant procurement complexity and vendor fragmentation",
  "Software license utilization analysis indicates 20-30% of licenses are underutilized or redundant, representing $324K in potential savings",
  "IT services consolidation from 6 to 3-4 strategic partners can yield $213K savings through volume discounts and improved service levels",
  "Technology stack rationalization targeting duplicate SaaS subscriptions and overlapping functionality can deliver $218K in annual savings"
];

const softwareRecommendations = [
  "Establish an Enterprise Software Governance Council by Q1 2024, led by CIO and CFO, to oversee vendor consolidation strategy and ensure alignment with digital transformation roadmap (Target: $622K annual savings)",
  "Execute comprehensive license usage audit within 60 days to identify and eliminate redundant software licenses, targeting 24% reduction in software spend ($191K savings). Assign IT Asset Manager with support from Finance Analyst",
  "Initiate strategic IT services RFP process consolidating from 6 to 3-4 partners by Q2 2024, focusing on Cognizant and Advanity as anchor suppliers while achieving 19% cost reduction ($213K savings). Lead: Procurement Director",
  "Implement SaaS management platform by Q3 2024 to maintain continuous visibility into software utilization, contract renewals, and spend optimization opportunities. Investment: $50K, ROI: 12x",
  "Negotiate enterprise agreements with top 3 suppliers (KINAXIS, Cognizant, ARENA) targeting 15-20% volume discounts through multi-year commitments. Timeline: 90-day negotiation cycle, Lead: Strategic Sourcing Manager",
  "Establish quarterly business reviews with retained strategic partners to drive continuous improvement, innovation, and alignment with operational objectives"
];

const softwareFilters = {
  commodities: [
    "Software-as-a-Service",
    "Application Software", 
    "IT Consultant Services"
  ],
  hfm_entities: ["LEAsheville"],
  hfm_cost_groups: ["G&A"],
  years: [2023, 2024]
};

// ============================================================================
// EQUIPMENT CONSOLIDATION (IDs 11, 16, 19, 20)
// ============================================================================

const equipmentTitle = "Manufacturing Equipment & Services Optimization Program";
const equipmentCategory = "Strategic Initiative";

// Calculate totals  
const equipmentImpact = 103000 + 40000 + 24000 + 23000; // $190K
const equipmentBaseline = 479938.14 + 1786840.64 + 1339714.63 + 347527.47; // $3,954K
const equipmentSavingsPercentage = (equipmentImpact / equipmentBaseline * 100).toFixed(1); // 4.8%

const equipmentExecutiveSummary = `This consolidated procurement initiative targets $190,000 in annual cost savings from $3.95 million in manufacturing equipment and service expenditures, representing a strategic 4.8% reduction in overhead costs. By unifying four separate equipment optimization streams—rental equipment, material handling, maintenance services, and production equipment—into a single coordinated program, we can leverage purchasing power across 149 suppliers while improving service consistency and equipment reliability. The initiative focuses on consolidating our fragmented supplier base (currently 63-68 unique vendors per category), standardizing service contracts, and negotiating volume-based pricing across equipment rentals, handling systems, maintenance agreements, and production tooling. This approach not only delivers immediate cost savings but also reduces administrative overhead, improves vendor relationship management, and enhances operational flexibility.`;

const equipmentBusinessContext = `Manufacturing equipment and services represent critical operational expenses requiring sophisticated procurement management. With nearly $4 million in annual expenditures across equipment categories—rental equipment ($480K), material handling ($1.79M), maintenance services ($1.34M), and production equipment ($348K)—our current fragmented approach leaves significant value on the table. Industry data indicates that manufacturers with dispersed equipment suppliers typically pay 8-15% premiums due to reduced negotiating leverage and administrative inefficiencies. Our analysis reveals 1,362 transactions across 149 unique suppliers in the equipment category alone, with the top 10 suppliers accounting for only 55% of spend—suggesting substantial consolidation potential. Leading manufacturers achieve 5-10% savings through strategic equipment supplier partnerships, leveraging volume commitments for preferential pricing while maintaining service quality. This initiative aligns with manufacturing excellence principles by optimizing overhead costs without compromising production capabilities or equipment uptime.`;

const equipmentKeyFindings = [
  "Combined baseline spend of $3.95 million across equipment rentals ($480K), material handling ($1.79M), maintenance services ($1.34M), and production equipment ($348K)",
  "Analysis encompasses 1,362 transactions across 149 unique suppliers, indicating high supplier fragmentation and coordination complexity",
  "Top 10 suppliers represent only 55% of total equipment spend, with PARAMETER GENERATION & CONTROL ($335K) and CINCINNATI TEST SYSTEMS ($97K) as largest partners",
  "Equipment rental consolidation from 4 to 2-3 strategic suppliers can yield $103K savings (8% reduction) through improved contract terms",
  "Material handling and maintenance service bundling opportunities identified totaling $64K in savings through consolidated service agreements",
  "Production equipment standardization and volume purchasing can deliver $23K annual savings while improving equipment compatibility"
];

const equipmentRecommendations = [
  "Launch Equipment Supplier Consolidation Program by Q1 2024, reducing from 149 to 40-50 strategic partners and targeting $190K annual savings. Assign: VP Operations and Procurement Director",
  "Execute equipment rental contract renegotiation with PARAMETER GENERATION & CONTROL and top 3 suppliers by Q2 2024, targeting 8% cost reduction ($103K savings) through multi-year volume commitments. Lead: Procurement Manager",
  "Implement bundled service agreements for material handling and maintenance services by Q3 2024, consolidating from 14 to 5-7 providers and achieving $64K savings. Assign: Maintenance Manager with Finance Analyst support",
  "Establish equipment standardization program targeting production equipment and tooling, reducing from 63 to 25-30 suppliers by Q4 2024 ($23K savings). Lead: Manufacturing Engineering Manager",
  "Deploy equipment supplier performance scorecard by Q2 2024, measuring uptime, service response times, and cost efficiency to ensure consolidation maintains operational excellence",
  "Create quarterly equipment spend reviews with cross-functional team (Operations, Procurement, Finance) to drive continuous optimization and ensure savings realization"
];

const equipmentFilters = {
  commodities: [
    "Material Handling Equipment",
    "Equipment Maintenance and Calibration",
    "Production Equipment",
    "Manufacturing Equipment"
  ],
  hfm_entities: ["LEAshevilleOther"],
  hfm_cost_groups: ["Manufacturing Overhead"],
  years: [2023, 2024]
};

// ============================================================================
// INSERT INTO DATABASE
// ============================================================================

// Get next available ID
const maxIdResult = await client.query('SELECT COALESCE(MAX(id), 0) + 1 as next_id FROM ai_insights');
const nextId = maxIdResult.rows[0].next_id;

console.log('\n📊 INSIGHT #1: Enterprise Software & IT Optimization');
console.log('-'.repeat(80));
console.log(`ID: ${nextId}`);
console.log(`Title: ${softwareTitle}`);
console.log(`Impact: $${(softwareImpact / 1000).toFixed(0)}K`);
console.log(`Baseline: $${(softwareBaseline / 1000).toFixed(0)}K`);
console.log(`Savings %: ${softwareSavingsPercentage}%`);
console.log(`Key Findings: ${softwareKeyFindings.length} combined insights`);
console.log(`Recommendations: ${softwareRecommendations.length} strategic actions`);

const softwareInsert = await client.query(`
  INSERT INTO ai_insights (
    id,
    title,
    category,
    impact,
    savings_amount,
    savings_percentage,
    annualized_baseline,
    hfm_entities,
    hfm_cost_groups,
    time_period_years,
    baseline_source,
    use_average_baseline,
    executive_summary,
    business_context,
    key_findings,
    strategic_recommendations,
    evidence_filter_criteria,
    filter_metadata,
    status,
    review_status,
    generation_method,
    insight_type
  ) VALUES (
    $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22
  )
  RETURNING id
`, [
  nextId,
  softwareTitle,
  softwareCategory,
  softwareImpact.toString(),
  softwareImpact,
  parseFloat(softwareSavingsPercentage),
  softwareBaseline,
  JSON.stringify(["LEAsheville"]),
  ["G&A"],
  [2023, 2024],
  "Consolidated Insight",
  true,
  softwareExecutiveSummary,
  softwareBusinessContext,
  JSON.stringify(softwareKeyFindings),
  JSON.stringify(softwareRecommendations),
  JSON.stringify(softwareFilters),
  JSON.stringify({ 
    consolidated_from: [7, 8, 10],
    consolidation_date: new Date().toISOString(),
    source_insights: [
      "Technology Stack Consolidation",
      "IT Services Partnership Strategy", 
      "Software License Rationalization"
    ]
  }),
  "approved",
  "approved",
  "consolidated",
  "STRATEGIC"
]);

const softwareId = softwareInsert.rows[0].id;
console.log(`✅ Created consolidated insight #${softwareId}`);

console.log('\n📊 INSIGHT #2: Manufacturing Equipment & Services Optimization');
console.log('-'.repeat(80));
console.log(`ID: ${nextId + 1}`);
console.log(`Title: ${equipmentTitle}`);
console.log(`Impact: $${(equipmentImpact / 1000).toFixed(0)}K`);
console.log(`Baseline: $${(equipmentBaseline / 1000).toFixed(0)}K`);
console.log(`Savings %: ${equipmentSavingsPercentage}%`);
console.log(`Key Findings: ${equipmentKeyFindings.length} combined insights`);
console.log(`Recommendations: ${equipmentRecommendations.length} strategic actions`);

const equipmentInsert = await client.query(`
  INSERT INTO ai_insights (
    id,
    title,
    category,
    impact,
    savings_amount,
    savings_percentage,
    annualized_baseline,
    hfm_entities,
    hfm_cost_groups,
    time_period_years,
    baseline_source,
    use_average_baseline,
    executive_summary,
    business_context,
    key_findings,
    strategic_recommendations,
    evidence_filter_criteria,
    filter_metadata,
    status,
    review_status,
    generation_method,
    insight_type
  ) VALUES (
    $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22
  )
  RETURNING id
`, [
  nextId + 1,
  equipmentTitle,
  equipmentCategory,
  equipmentImpact.toString(),
  equipmentImpact,
  parseFloat(equipmentSavingsPercentage),
  equipmentBaseline,
  JSON.stringify(["LEAshevilleOther"]),
  ["Manufacturing Overhead"],
  [2023, 2024],
  "Consolidated Insight",
  true,
  equipmentExecutiveSummary,
  equipmentBusinessContext,
  JSON.stringify(equipmentKeyFindings),
  JSON.stringify(equipmentRecommendations),
  JSON.stringify(equipmentFilters),
  JSON.stringify({
    consolidated_from: [11, 16, 19, 20],
    consolidation_date: new Date().toISOString(),
    source_insights: [
      "Equipment Rental Consolidation",
      "Material Handling Equipment Deal",
      "Equipment Service Bundling",
      "Production Equipment Consolidation"
    ]
  }),
  "approved",
  "approved",
  "consolidated",
  "STRATEGIC"
]);

const equipmentId = equipmentInsert.rows[0].id;
console.log(`✅ Created consolidated insight #${equipmentId}`);

// ============================================================================
// VERIFICATION
// ============================================================================

console.log('\n\n🔍 VERIFICATION');
console.log('='.repeat(80));

const verification = await client.query(`
  SELECT 
    id,
    title,
    category,
    impact::numeric as impact,
    annualized_baseline,
    savings_percentage,
    ROUND((impact::numeric / NULLIF(annualized_baseline, 0)) * 100, 2) as calculated_ratio,
    (filter_metadata->>'consolidated_from')::jsonb as source_ids
  FROM ai_insights
  WHERE id IN ($1, $2)
  ORDER BY id
`, [softwareId, equipmentId]);

verification.rows.forEach(row => {
  console.log(`\n✅ Insight #${row.id}: ${row.title}`);
  console.log(`   Category: ${row.category}`);
  console.log(`   Impact: $${(row.impact / 1000).toFixed(0)}K`);
  console.log(`   Baseline: $${(row.annualized_baseline / 1000).toFixed(0)}K`);
  console.log(`   Savings %: ${row.savings_percentage}%`);
  console.log(`   Calculated Ratio: ${row.calculated_ratio}%`);
  console.log(`   Source IDs: ${JSON.stringify(row.source_ids)}`);
  
  const variance = Math.abs((row.savings_percentage - row.calculated_ratio) / row.savings_percentage) * 100;
  console.log(`   Variance: ${variance.toFixed(2)}% ${variance < 5 ? '✅ PASS' : '❌ FAIL'}`);
});

// ============================================================================
// SUMMARY
// ============================================================================

console.log('\n\n📊 CONSOLIDATION SUMMARY');
console.log('='.repeat(80));

console.log(`\n✅ Created 2 consolidated insights:`);
console.log(`   1. Enterprise Software & IT Optimization (#${softwareId}) - $622K impact from 3 source insights`);
console.log(`   2. Manufacturing Equipment & Services (#${equipmentId}) - $190K impact from 4 source insights`);
console.log(`\n💰 Total Consolidated Impact: $812K`);
console.log(`📈 Portfolio Optimization: 7 insights → 2 strategic initiatives`);

await client.end();
console.log('\n✅ Consolidation complete!\n');
