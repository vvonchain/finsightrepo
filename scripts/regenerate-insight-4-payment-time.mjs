import pg from 'pg'

const { Pool } = pg

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: false
})

async function regenerateInsight4() {
  console.log('Regenerating Insight #4: Late Payment Cycle Optimization')
  console.log('='.repeat(60))
  
  // Fetch records with payment time > 90 days
  const query = `
    SELECT 
      baan_year as year,
      baan_quarter as quarter,
      baan_month as month,
      baan_supplier as supplier,
      baan_commodity as commodity,
      baan_description as description,
      baan_reporting_total as reporting_total,
      baan_invoice_created_date as invoice_date,
      coupa_finalization_date as payment_date,
      (coupa_finalization_date - baan_invoice_created_date) as payment_days,
      coupa_hfm_cost_group as category,
      'PROCUREMENT_TO_PAY' as source
    FROM procurement_to_pay
    WHERE baan_year IN (2023, 2024)
      AND baan_invoice_created_date IS NOT NULL
      AND coupa_finalization_date IS NOT NULL
      AND (coupa_finalization_date - baan_invoice_created_date) > 90
    ORDER BY (coupa_finalization_date - baan_invoice_created_date) DESC
  `
  
  const result = await pool.query(query)
  console.log(`Fetched ${result.rows.length} invoices with payment time > 90 days`)
  
  if (result.rows.length === 0) {
    console.log('No late payments found')
    await pool.end()
    return
  }
  
  // Calculate statistics
  const totalSpend = result.rows.reduce((sum, r) => sum + parseFloat(r.reporting_total || 0), 0)
  const avgPaymentDays = result.rows.reduce((sum, r) => sum + r.payment_days, 0) / result.rows.length
  const maxPaymentDays = Math.max(...result.rows.map(r => r.payment_days))
  
  console.log(`Total late payment spend: $${totalSpend.toLocaleString()}`)
  console.log(`Average payment time: ${avgPaymentDays.toFixed(1)} days`)
  console.log(`Maximum payment time: ${maxPaymentDays} days`)
  
  // Apply simple relevance scoring
  const scored = result.rows.map(r => {
    let score = 0
    
    // Temporal (in 2023-2024)
    if (r.year >= 2023 && r.year <= 2024) score += 20
    
    // Completeness
    if (r.supplier && r.commodity && r.invoice_date && r.payment_date) score += 10
    
    // Payment delay severity (more days = higher score)
    if (r.payment_days > 365) score += 30  // Over 1 year
    else if (r.payment_days > 180) score += 20  // Over 6 months
    else if (r.payment_days > 90) score += 10   // Over 3 months
    
    // Spend significance
    const amounts = result.rows.map(x => parseFloat(x.reporting_total || 0)).sort((a,b) => b-a)
    const p75 = amounts[Math.floor(amounts.length * 0.25)] || 0
    if (parseFloat(r.reporting_total || 0) >= p75) score += 20
    
    return { ...r, score }
  })
  
  // Filter by threshold (50)
  const filtered = scored.filter(r => r.score >= 50)
  const avgScore = scored.reduce((sum, r) => sum + r.score, 0) / scored.length
  
  console.log(`Scored: avg=${avgScore.toFixed(1)}, above threshold=${filtered.length}, below=${scored.length - filtered.length}`)
  
  if (filtered.length === 0) {
    console.log('No records passed relevance threshold')
    await pool.end()
    return
  }
  
  const baseline = filtered.reduce((sum, r) => sum + parseFloat(r.reporting_total || 0), 0)
  console.log(`Baseline from high-relevance records: $${baseline.toLocaleString()}`)
  
  // Remove score field
  const finalRecords = filtered.map(r => {
    const { score, ...record } = r
    return record
  })
  
  // Update database
  await pool.query(
    'UPDATE ai_insights SET evidence_data_json = $1, updated_at = NOW() WHERE id = 4',
    [JSON.stringify(finalRecords)]
  )
  
  console.log(`✅ Updated Insight #4 with ${finalRecords.length} late payment records`)
  
  // Show top 5 worst offenders
  console.log('\nTop 5 longest payment cycles:')
  const top5 = finalRecords.slice(0, 5)
  top5.forEach((r, i) => {
    console.log(`${i+1}. ${r.supplier}: ${r.payment_days} days, $${parseFloat(r.reporting_total).toLocaleString()}`)
  })
  
  await pool.end()
}

regenerateInsight4().catch(console.error)
