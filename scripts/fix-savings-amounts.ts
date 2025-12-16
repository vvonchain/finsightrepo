import { Database } from '../lib/database'

async function fixSavingsAmounts() {
  console.log('🔧 Fixing savings_amount values to match calculated annual savings...\n')
  
  try {
    // Get all insights with their baseline and percentage
    const result = await Database.query(`
      SELECT 
        id,
        title,
        annualized_baseline,
        savings_percentage,
        savings_amount,
        (annualized_baseline * savings_percentage / 100) as calculated_savings,
        ABS(savings_amount - (annualized_baseline * savings_percentage / 100)) as variance,
        CASE 
          WHEN (annualized_baseline * savings_percentage / 100) > 0 
          THEN ABS((savings_amount - (annualized_baseline * savings_percentage / 100)) / (annualized_baseline * savings_percentage / 100) * 100)
          ELSE 0
        END as variance_percent
      FROM ai_insights
      WHERE annualized_baseline IS NOT NULL 
        AND savings_percentage IS NOT NULL
        AND annualized_baseline > 0
      ORDER BY id
    `)
    
    console.log(`Found ${result.rows.length} insights to check\n`)
    
    let updatedCount = 0
    let skippedCount = 0
    
    for (const row of result.rows) {
      const variancePercent = parseFloat(row.variance_percent)
      const calculatedSavings = parseFloat(row.calculated_savings)
      const currentSavings = parseFloat(row.savings_amount)
      
      // Update if variance is > 2%
      if (variancePercent > 2) {
        console.log(`📝 Insight #${row.id}: ${row.title}`)
        console.log(`   Current: $${Math.round(currentSavings).toLocaleString()}`)
        console.log(`   Calculated: $${Math.round(calculatedSavings).toLocaleString()}`)
        console.log(`   Variance: ${variancePercent.toFixed(1)}%`)
        
        await Database.query(`
          UPDATE ai_insights
          SET savings_amount = $1
          WHERE id = $2
        `, [calculatedSavings, row.id])
        
        console.log(`   ✅ Updated to calculated value\n`)
        updatedCount++
      } else {
        skippedCount++
      }
    }
    
    console.log('\n📊 Summary:')
    console.log(`   ✅ Updated: ${updatedCount} insights`)
    console.log(`   ⏭️  Skipped: ${skippedCount} insights (variance < 2%)`)
    console.log(`   📋 Total checked: ${result.rows.length} insights\n`)
    
    console.log('✅ Done! All savings amounts now match calculated annual savings.')
    
  } catch (error) {
    console.error('❌ Error fixing savings amounts:', error)
    throw error
  }
}

fixSavingsAmounts()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
