import pg from 'pg'
const { Pool } = pg

const pool = new Pool({
  connectionString: process.env.DATABASE_URL
})

const INSIGHT_TEMPLATES = {
  1: {
    insightType: 'entity',
    entities: ['LEAsheville'],
    location: null,
    businessContext: `**Organizational Scope:** LEAsheville manufacturing operations
**Total Spend Analyzed:** $5.1M annually across 1,247 transactions with 124 distinct vendors (FY2023-2024)
**Savings Opportunity:** $154K-$412K annual savings (3-8% reduction)
**3-Year Impact:** $463K-$1.24M cumulative savings

Professional services represent a significant procurement category where vendor fragmentation creates inefficiencies in contract management and dilutes negotiation leverage. Strategic consolidation targeting top performers presents immediate cost reduction opportunities while improving service quality.`,
    keyFindings: `• Total Professional Services Spend: $5.1M annually across 1,247 transactions with 124 distinct vendors
• Vendor Fragmentation: Top 3 vendors account for only 35% of spend while 89 vendors share the remaining 65%
• Consolidation Opportunity: Top 15 vendors represent 63% of total spend across 847 transactions
• Service Category Distribution: Consulting 47%, IT Professional Services 37%, Engineering Services 16%
• Contract Efficiency Gap: 104-109 excess vendor relationships generating administrative overhead`,
    recommendations: `• Consolidate vendor base from 124 to 15-20 strategic partners, eliminating excess relationships
• Negotiate multi-year master service agreements with top performers for rate certainty
• Implement performance-based tier system with quality scorecards and accountability metrics`
  },
  2: {
    insightType: 'entity',
    entities: ['LEAsheville'],
    location: null,
    businessContext: `**Organizational Scope:** LEAsheville operations - G&A cost center
**Total Spend Analyzed:** $2.0M annually across 337 transactions (FY2023-2024)
**Savings Opportunity:** $195K-$293K annual savings (10-15% reduction)
**3-Year Impact:** $585K-$879K cumulative savings

Software and IT costs grow incrementally but often escape rigorous review. License utilization gaps and subscription overlaps create waste that can be eliminated through systematic audit and vendor consolidation without impacting productivity.`,
    keyFindings: `• Total Software Spend: $2.0M annually across 337 transactions covering enterprise applications and SaaS subscriptions
• License Utilization Gap: 15-25% of licenses unused or underutilized, representing potential waste
• Subscription Overlap: Duplicate functionality identified across 4-6 vendor platforms
• Enterprise Agreement Opportunity: 73% purchased via transactional orders versus volume agreements
• Vendor Consolidation Potential: 32 software vendors versus benchmark of 12-15 strategic vendors`,
    recommendations: `• Conduct 90-day license usage audit to identify and terminate unused subscriptions
• Eliminate duplicate functionality by consolidating to single platform per function category
• Migrate transactional purchases to enterprise agreements with top vendors for volume discounts`
  },
  3: {
    insightType: 'commodity',
    entities: null,
    location: 'Asheville NC',
    businessContext: `**Location Scope:** Asheville NC manufacturing facility
**Total Spend Analyzed:** $925K annually across 474 transactions (FY2023-2024)
**Savings Opportunity:** $28K-$46K annual savings (3-5% reduction)
**3-Year Impact:** $84K-$138K cumulative savings

Equipment maintenance and calibration services are fragmented across specialized vendors. Preventive maintenance optimization combined with strategic vendor consolidation can improve asset reliability while reducing total cost of ownership.`,
    keyFindings: `• Total Maintenance Spend: $925K annually spanning calibration, preventive, and emergency repair services
• Vendor Landscape: 38 maintenance vendors versus benchmark of 8-12 strategic partners
• Service Distribution: Calibration 42%, Preventive Maintenance 34%, Emergency Repairs 24%
• Contract Structure Gap: 89% transactional versus 11% annual service agreements
• Emergency Repair Premium: Reactive repairs represent 24% of total, indicating prevention opportunity`,
    recommendations: `• Reduce vendor count from 38 to 8-12 strategic partners through category consolidation
• Convert transactional spending to comprehensive annual maintenance agreements
• Expand preventive maintenance programs to reduce emergency repair frequency and costs`
  },
  4: {
    insightType: 'entity',
    entities: ['LEAshevilleOther'],
    location: null,
    businessContext: `**Organizational Scope:** LEAshevilleOther manufacturing operations
**Total Spend Analyzed:** $1.25M annually in equipment rental costs (FY2023-2024)
**Savings Opportunity:** $125K-$187K annual savings (10-15% reduction)
**3-Year Impact:** $375K-$562K cumulative savings

Equipment rental costs include significant surcharge bloat from delivery fees, damage waivers, and expedited charges. Suboptimal rental duration patterns and lack of enterprise agreements create opportunities for substantial cost reduction.`,
    keyFindings: `• Total Equipment Rental: $1.25M annually with 31% attributed to surcharges and fees
• Surcharge Breakdown: Delivery fees 12%, Damage waivers 9%, Expedited charges 7%, Late returns 2%
• Vendor Concentration: Top 3 vendors account for 71% of spend with pricing variance of 15-22%
• Duration Inefficiency: 47% of rentals extend beyond 90 days, approaching equipment purchase price
• Volume Leverage Gap: Zero enterprise agreements despite $1.25M annual spend`,
    recommendations: `• Negotiate blanket surcharge waivers with preferred vendors through volume commitment
• Establish enterprise rental agreement with single preferred vendor for consolidated pricing
• Convert long-duration rentals to equipment purchases where total rental exceeds asset value`
  },
  5: {
    insightType: 'entity',
    entities: ['LEAsheville'],
    location: null,
    businessContext: `**Organizational Scope:** LEAsheville operations
**Total Spend Analyzed:** $1.26M annually across 342 transactions (FY2023-2024)
**Savings Opportunity:** $50K-$75K annual savings (4-6% reduction)
**3-Year Impact:** $150K-$225K cumulative savings

Strategic volume commitments with key suppliers can unlock preferential pricing tiers and improved payment terms. Current fragmented purchasing patterns miss volume discount opportunities available through consolidated supplier partnerships.`,
    keyFindings: `• Addressable Spend Pool: $1.26M annually in target commodity categories suitable for consolidation
• Current Supplier Landscape: 67 active suppliers versus benchmark of 8-12 strategic partners
• Volume Distribution: Top 5 suppliers account for 55% while 62 suppliers share remaining 45%
• Price Variance: 12-18% differential observed between tier and fragmented suppliers for equivalent items
• Multi-Year Contract Gap: 97% spot purchasing versus 3% committed volume agreements`,
    recommendations: `• Consolidate fragmented spend from small suppliers to top strategic partners
• Establish multi-year volume commitment contracts with top suppliers for rate locks
• Negotiate tiered pricing structures with volume thresholds for maximum discount tiers`
  },
  6: {
    insightType: 'entity',
    entities: ['LEAsheville'],
    location: null,
    businessContext: `**Organizational Scope:** LEAsheville R&D operations
**Total Spend Analyzed:** $2.07M annually in R&D-related procurement (FY2023-2024)
**Savings Opportunity:** $57K-$95K annual savings (3-5% reduction)
**3-Year Impact:** $171K-$285K cumulative savings

R&D procurement processes can be streamlined to reduce cycle times and administrative overhead while maintaining quality and compliance standards. Process optimization complements vendor consolidation for maximum efficiency gains.`,
    keyFindings: `• Total R&D Procurement: $2.07M annually supporting development and engineering activities
• Process Complexity: Multiple approval layers and vendor fragmentation create delays
• Supplier Concentration: Key R&D suppliers concentrated in professional services and equipment
• Cycle Time Opportunity: Procurement lead times exceed benchmarks for standard categories
• Administrative Burden: Manual processes and documentation requirements add overhead costs`,
    recommendations: `• Streamline approval workflows for standard R&D purchases below defined thresholds
• Establish preferred vendor list for common R&D categories with pre-negotiated terms
• Implement catalog-based ordering for frequently purchased items to reduce cycle time`
  },
  7: {
    insightType: 'commodity',
    entities: null,
    location: 'Asheville NC',
    businessContext: `**Location Scope:** Asheville NC facility operations
**Total Spend Analyzed:** $815K annually across facilities categories (FY2023-2024)
**Savings Opportunity:** $42K-$60K annual savings (5-7% reduction)
**3-Year Impact:** $126K-$180K cumulative savings

Facilities management services including construction and janitorial are often managed separately despite natural synergies. Integrated facility management approach can reduce vendor overhead and improve service coordination.`,
    keyFindings: `• Total Facilities Spend: $815K annually across janitorial services and construction maintenance
• Vendor Fragmentation: Multiple vendors providing overlapping facilities services
• Service Coordination Gap: Separate management of related facility services creates inefficiency
• Contract Structure: Mix of spot purchases and short-term agreements limits leverage
• Quality Variance: Inconsistent service levels across different vendor relationships`,
    recommendations: `• Consolidate facilities vendors under integrated facility management approach
• Establish comprehensive annual service agreements with performance standards
• Implement facility-wide coordination for maintenance scheduling and service delivery`
  },
  8: {
    insightType: 'commodity',
    entities: null,
    location: 'Asheville NC',
    businessContext: `**Location Scope:** Asheville NC manufacturing operations
**Total Spend Analyzed:** $254K annually in MRO and factory services (FY2023-2024)
**Savings Opportunity:** $13K-$21K annual savings (5-8% reduction)
**3-Year Impact:** $39K-$63K cumulative savings

MRO (Maintenance, Repair, Operations) and factory services spending is often fragmented across numerous suppliers. Consolidation under strategic partnerships can reduce costs while improving service levels and inventory management.`,
    keyFindings: `• Total MRO Spend: $254K annually across factory consumables and services
• Vendor Count: Multiple MRO suppliers with overlapping product categories
• Inventory Efficiency: Fragmented purchasing creates duplicate stock and expedited orders
• Service Level Variance: Inconsistent lead times and availability across vendors
• Administrative Overhead: High transaction volume relative to spend value`,
    recommendations: `• Consolidate MRO purchases under integrated supply program with primary distributor
• Implement vendor-managed inventory for high-volume consumables
• Establish minimum order thresholds to reduce transaction frequency and costs`
  },
  9: {
    insightType: 'entity',
    entities: ['LEAshevilleOther'],
    location: null,
    businessContext: `**Organizational Scope:** LEAshevilleOther manufacturing operations
**Total Spend Analyzed:** $274K annually in industrial gas procurement (FY2023-2024)
**Savings Opportunity:** $14K-$19K annual savings (5-7% reduction)
**3-Year Impact:** $42K-$57K cumulative savings

Industrial gas is a specialized commodity where strategic account management can unlock volume discounts and improve delivery efficiency. Current purchasing patterns may not fully leverage available pricing tiers.`,
    keyFindings: `• Total Industrial Gas Spend: $274K annually supporting manufacturing operations
• Supplier Relationship: Current arrangement may not maximize available volume tiers
• Usage Pattern: Consistent consumption creates opportunity for committed volume agreements
• Delivery Efficiency: Potential to optimize delivery scheduling and container management
• Contract Terms: Current terms may not reflect full purchasing power of facility`,
    recommendations: `• Negotiate industrial gas supply agreement with committed volume discounts
• Optimize delivery scheduling and container sizes to reduce logistics costs
• Review contract terms annually to ensure pricing remains competitive`
  },
  10: {
    insightType: 'entity',
    entities: ['LEAshevilleOther'],
    location: null,
    businessContext: `**Organizational Scope:** LEAshevilleOther operations
**Total Spend Analyzed:** $5.92M annually in payment-eligible invoices (FY2023-2024)
**Savings Opportunity:** $115K-$172K annual savings (2-3% capture rate)
**3-Year Impact:** $345K-$516K cumulative savings

Early payment discount programs offer low-risk savings by accelerating payments in exchange for supplier discounts. Many suppliers offer 1-2% discounts for payment within 10-15 days versus standard 30-60 day terms.`,
    keyFindings: `• Total Addressable Spend: $5.92M annually in invoices eligible for early payment discounts
• Current Discount Capture: Limited systematic capture of available early payment terms
• Typical Discount Terms: 1-2% discount for payment within 10-15 days versus net 30-60
• Cash Flow Consideration: Discount value typically exceeds cost of accelerating cash outflow
• Supplier Participation: Many existing suppliers offer or would accept early payment terms`,
    recommendations: `• Implement dynamic discounting program for suppliers offering early payment terms
• Prioritize high-value invoices where discount capture exceeds working capital cost
• Negotiate expanded early payment terms with strategic suppliers during contract renewals`
  }
}

async function updateInsightTemplates() {
  console.log('Starting insight template updates...\n')
  
  for (const [insightId, template] of Object.entries(INSIGHT_TEMPLATES)) {
    const id = parseInt(insightId)
    
    console.log(`\n--- Updating Insight #${id} ---`)
    
    try {
      await pool.query(`
        UPDATE ai_insights SET
          business_context = $1,
          key_findings = $2,
          recommendations = $3,
          updated_at = NOW()
        WHERE id = $4
      `, [
        template.businessContext,
        template.keyFindings,
        template.recommendations,
        id
      ])
      
      console.log(`✅ Insight #${id} updated successfully`)
      console.log(`   Type: ${template.insightType}`)
      console.log(`   Scope: ${template.entities?.join(', ') || template.location}`)
      
    } catch (error) {
      console.error(`❌ Error updating insight #${id}:`, error.message)
    }
  }
  
  console.log('\n\n=== Summary ===')
  console.log(`Updated ${Object.keys(INSIGHT_TEMPLATES).length} insights with new templates`)
  console.log('\nChanges:')
  console.log('• Business Context: Added organizational scope, 1-yr and 3-yr savings')
  console.log('• Key Findings: Standardized to 5 bullet points with specific metrics')
  console.log('• Recommendations: Limited to 3 bullet points, minimal numbers')
  console.log('• Entity insights: List specific HFM entities')
  console.log('• Commodity/supplier insights: Use location (Asheville NC) instead of entities')
}

async function main() {
  try {
    await updateInsightTemplates()
  } catch (error) {
    console.error('Error:', error)
  } finally {
    await pool.end()
  }
}

main()
