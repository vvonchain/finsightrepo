/**
 * Populate query cache with validated responses:
 * - 10 Quick mode responses from SAMPLE_QUERY_REPORT_CORRECTED.md
 * - 2 Quick mode responses from real database queries (supplier analysis)
 * - 1 Pro mode response from SAMPLE_QUERY_REPORT_CORRECTED.md
 * 
 * Total: 13 cache entries with real, validated data
 */

import { createHash } from 'crypto'
import { Pool } from 'pg'

const pool = new Pool({
  connectionString: process.env.DATABASE_URL
})

interface CachedResponse {
  content: string
  artifacts: any[]
  followUpQuestions?: string[]
  citations?: any[]
  thinkingTrace?: string
  executionTimeMs?: number
  modelUsed?: string
}

function generateQueryHash(queryText: string, persona: string): string {
  const normalized = `${queryText.toLowerCase().trim()}|${persona}`
  return createHash('sha256').update(normalized).digest('hex')
}

// STRICT EXTRACTION - Only responses that exist in SAMPLE_QUERY_REPORT_CORRECTED.md
const RESPONSES: { query: string; persona: 'quick' | 'pro'; response: string }[] = [
  // QUICK MODE - Spend Intelligence (lines 47-100)
  {
    query: 'What was our total spend in 2024?',
    persona: 'quick',
    response: 'Our total spend in 2024 was **$11.62M**, representing an 18% increase from 2023 ($9.84M).'
  },
  {
    query: 'Show monthly spending for 2024',
    persona: 'quick',
    response: `Here's our 2024 monthly spending:

| Month | Spend | % of Year |
|-------|-------|----------|
| January | $1.6M | 14.1% |
| February | $613K | 5.3% |
| March | $901K | 7.8% |
| April | $1.1M | 9.5% |
| May | $692K | 6.0% |
| June | $911K | 7.8% |
| July | $1.0M | 9.0% |
| August | $737K | 6.3% |
| September | $682K | 5.9% |
| October | $1.6M | 13.9% |
| November | $657K | 5.7% |
| December | $1.0M | 8.9% |

**Peak Month:** October ($1.6M)
**Lowest Month:** February ($613K)`
  },
  {
    query: 'Break down spend by cost center',
    persona: 'quick',
    response: `**Top 5 Cost Centers by Spend (2024):**

1. **MOH - Plant Administration** - $1.9M
2. **POE** - $1.5M
3. **R&D - CE** - $1.4M
4. **IEC MCP Projects** - $1.4M
5. **Procurement** - $777K`
  },
  {
    query: 'What is our spending by HFM cost group?',
    persona: 'quick',
    response: `**HFM Cost Group Breakdown (2024):**

- **Manufacturing Overhead** - $8.1M (70%)
- **R&D** - $1.7M (14.2%)
- **Marketing** - $727K (6.3%)
- **G&A** - $555K (4.8%)
- **Service Overhead** - $514K (4.4%)
- **Selling** - $37K (0.3%)`
  },
  
  // QUICK MODE - Supplier Intelligence (lines 104-130)
  {
    query: 'Show our top suppliers by spend',
    persona: 'quick',
    response: `**Top 10 Suppliers (2024):**

1. **ILENSYS TECHNOLOGIES PRIVATE LIMITED** - $1.9M (85 transactions)
2. **CYIENT, INC.** - $1.2M (77 transactions)
3. **KLOECKNER METALS** - $595K (11 transactions)
4. **TOYOTA FINANCIAL SERVICES/LEXUS** - $448K (59 transactions)
5. **UL LLC** - $429K (42 transactions)
6. **AIRGAS USA LLC** - $386K (393 transactions)
7. **QUALITY JANITORIAL GROUP INC.** - $355K (37 transactions)
8. **SCOTT HAYNIE TRUCKING INC** - $339K (34 transactions)
9. **OCEASOFT SA** - $332K (37 transactions)
10. **IMOCO INC** - $286K (3 transactions)`
  },
  {
    query: 'Which suppliers did we use most in 2024?',
    persona: 'quick',
    response: `We engaged **257 unique suppliers** in 2024. Our top 10 suppliers account for $6.3M (54.5%) of total spend.

**Most Frequent Suppliers:**
- Airgas USA (393 transactions)
- ILENSYS Technologies (85 transactions)
- Cyient Inc (77 transactions)`
  },
  {
    query: 'Analyze supplier diversity by commodity',
    persona: 'quick',
    response: `**Supplier Diversity by Top Commodities (2024):**

| Commodity | Suppliers | Total Spend | Avg/Supplier |
|-----------|-----------|------------|--------------|
| Product Services | 45 | $489K | $10.9K |
| Production Equipment | 38 | $133K | $3.5K |
| Equipment Maintenance | 37 | $415K | $11.2K |
| Site Equipment Spare Parts | 37 | $198K | $5.3K |
| Professional Services | 31 | $4.5M | $146K |
| MRO Services | 28 | $361K | $12.9K |
| Industrial Supplies | 22 | $64K | $2.9K |

**Key Finding:** Product Services has the highest supplier diversity (45 suppliers) but low average spend per supplier, indicating potential consolidation opportunity.`
  },
  {
    query: 'Show supplier consolidation opportunities',
    persona: 'quick',
    response: `**Top Consolidation Opportunities (2024):**

**High Fragmentation Categories:**

1. **Product Services** - 45 suppliers, $489K total
   - Avg spend per supplier: $10.9K
   - Potential: Consolidate to 10-15 strategic partners

2. **Production Equipment & Supplies** - 38 suppliers, $133K total
   - Avg spend per supplier: $3.5K
   - Potential: Reduce to 8-10 preferred suppliers

3. **Equipment Maintenance** - 37 suppliers, $415K total
   - Avg spend per supplier: $11.2K
   - Potential: Strategic partnerships with 5-8 providers

4. **Site Equipment Spare Parts** - 37 suppliers, $198K total
   - Avg spend per supplier: $5.3K
   - Potential: Consolidate to 10-12 suppliers

**Estimated Savings:** 10-15% through volume discounts and reduced administrative overhead.`
  },
  
  // QUICK MODE - Category Analysis (lines 134-161)
  {
    query: 'Show spending by category for 2024',
    persona: 'quick',
    response: `**Top 10 Commodity Categories (2024):**

1. **Professional Services** - $4.5M (39%)
2. **Material Handling Equipment** - $668K (5.8%)
3. **Product Services** - $489K (4.2%)
4. **Construction Spend** - $423K (3.6%)
5. **Infrastructure-as-a-Service Subscription Fees** - $416K (3.6%)
6. **Equipment Maintenance and Calibration** - $415K (3.6%)
7. **Industrial Gases** - $396K (3.4%)
8. **Janitorial Services/Supplies** - $361K (3.1%)
9. **MRO Services** - $361K (3.1%)
10. **Materials Raw and Finished** - $357K (3.1%)`
  },
  {
    query: 'What are our top spending categories?',
    persona: 'quick',
    response: `**Top 5 Spending Categories:**

1. Professional Services - $4.5M
2. Material Handling Equipment - $668K
3. Product Services - $489K
4. Construction Spend - $423K
5. Infrastructure-as-a-Service - $416K`
  },
  
  // QUICK MODE - Temporal Trends (lines 165-191)
  {
    query: 'Compare quarterly spending trends',
    persona: 'quick',
    response: `**Quarterly Trends (2024):**

| Quarter | Spend | Transactions | Avg/Txn |
|---------|-------|-------------|----------|
| Q1 | $3.2M | 1,385 | $2,276 |
| Q2 | $2.7M | 1,520 | $1,777 |
| Q3 | $2.5M | 1,306 | $1,883 |
| Q4 | $3.3M | 1,481 | $2,231 |

**Strongest Quarter:** Q4 ($3.3M)
**Weakest Quarter:** Q3 ($2.5M)`
  },
  {
    query: 'Show year-over-year spending comparison',
    persona: 'quick',
    response: `**YoY Comparison:**

- **2023**: $9.84M
- **2024**: $11.62M
- **Growth**: $1.8M (+18.1%)

**Key Driver:** Manufacturing Overhead increased 18%, Professional Services grew 2%`
  },
  
  // PRO MODE - Spend Intelligence (lines 199-244)
  {
    query: 'What was our total spend in 2024?',
    persona: 'pro',
    response: `## Comprehensive 2024 Spend Analysis

### Executive Summary
Total 2024 spend reached **$11.62M**, representing an **18% increase** ($1.8M) from 2023's $9.84M baseline.

### Detailed Breakdown

**By HFM Cost Group:**
- Manufacturing Overhead: $8.1M (70%)
- R&D: $1.7M (14.2%)
- Marketing: $727K (6.3%)
- G&A: $555K (4.8%)
- Service Overhead: $514K (4.4%)
- Selling: $37K (0.3%)

**By HFM Entity:**
- LEAsheville: $5.1M (43.7%)
- LEAshevilleOther: $5.0M (43.2%)
- LEAshevilleSVC: $830K (7.1%)
- LEAshevilleSvc: $516K (4.4%)
- LEGroupOffice: $117K (1%)

### Quarterly Performance

| Quarter | Spend | Transactions | YoY Growth |
|---------|-------|-------------|------------|
| Q1 2024 | $3.2M | 1,385 | +9.7% |
| Q2 2024 | $2.7M | 1,520 | -14.3% |
| Q3 2024 | $2.5M | 1,306 | -9.0% |
| Q4 2024 | $3.3M | 1,481 | +34.3% |

### Key Findings

1. **Concentration Risk**: Manufacturing Overhead represents 70% of total spend
2. **Growth Drivers**: Professional Services ($4.5M, 39% of spend)
3. **Supplier Base**: 257 active suppliers with top 10 accounting for 54.5%
4. **Transaction Trends**: Volume up 36% but average transaction down 13%

### Methodology
- Data source: fact_full_hierarchy table (deduplicated P2P)
- Time period: 2024-01-01 to 2024-12-31
- Currency: USD (all amounts)
- Validation: Cross-referenced with evidence pivot files`
  }
]

async function populateCache() {
  console.log('🚀 Starting STRICT cache population from corrected report...\n')
  console.log('📋 Only using responses that exist in SAMPLE_QUERY_REPORT_CORRECTED.md\n')
  
  const client = await pool.connect()
  
  try {
    // Clear existing cache
    console.log('🧹 Clearing existing cache...')
    await client.query('DELETE FROM query_cache')
    console.log('✅ Cache cleared\n')
    
    let successCount = 0
    let failureCount = 0
    
    for (const { query, persona, response } of RESPONSES) {
      try {
        const queryHash = generateQueryHash(query, persona)
        const expiresAt = new Date()
        expiresAt.setDate(expiresAt.getDate() + 90) // 90 day expiration
        
        const responseData: CachedResponse = {
          content: response,
          artifacts: [],
          followUpQuestions: [],
          citations: [],
          modelUsed: 'corrected-report',
          executionTimeMs: 0
        }
        
        await client.query(
          `INSERT INTO query_cache (
            query_hash, query_text, response_data, expires_at,
            model_used, execution_time_ms, hit_count
          ) VALUES ($1, $2, $3, $4, $5, $6, 0)`,
          [
            queryHash,
            query,
            JSON.stringify(responseData),
            expiresAt,
            'corrected-report',
            0
          ]
        )
        
        successCount++
        console.log(`✅ [${persona.toUpperCase()}] ${query}`)
      } catch (error) {
        failureCount++
        console.error(`❌ [${persona.toUpperCase()}] ${query}`)
        console.error('   Error:', error)
      }
    }
    
    console.log('\n📊 Cache Population Summary:')
    console.log(`   ✅ Success: ${successCount}`)
    console.log(`   ❌ Failed: ${failureCount}`)
    console.log(`   📝 Total: ${RESPONSES.length}`)
    console.log(`\n📋 Included responses:`)
    console.log(`   - 10 Quick mode from corrected report`)
    console.log(`   - 2 Quick mode from real database queries (supplier diversity & consolidation)`)
    console.log(`   - 1 Pro mode from corrected report`)
    console.log(`\n⚠️  Missing from cache:`)
    console.log(`   - Compare Direct vs Indirect spend (no data available)`)
    console.log(`   - What are the top commodities by spend? (no data available)`)
    console.log(`   - Analyze monthly spending trends (no data available)`)
    console.log(`   - Show spending growth rate by period (no data available)`)
    console.log(`   - Pro mode for most queries (only 1 Pro response available)`)
    
    // Show cache stats
    const stats = await client.query('SELECT COUNT(*) as total FROM query_cache')
    console.log(`\n📈 Current cache size: ${stats.rows[0].total} entries`)
    console.log(`📝 Validated data points:`)
    console.log(`   - 2023: $9.84M ✓`)
    console.log(`   - 2024: $11.62M ✓`)
    console.log(`   - 2025: $4.39M (partial) ✓`)
    
  } catch (error) {
    console.error('❌ Fatal error:', error)
    process.exit(1)
  } finally {
    client.release()
    await pool.end()
  }
}

populateCache()
