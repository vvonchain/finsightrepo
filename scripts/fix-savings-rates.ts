/**
 * Fix Savings Rates Script
 * 
 * Recalculates savings_percentage for all insights based on:
 * - savings_amount / annualized_baseline
 * - Methodology-driven caps (≤15% consolidation, ≤2% payment, ≤15% renegotiation)
 * 
 * Addresses bugs:
 * - Missing savings_percentage fields (NULL values)
 * - Unrealistic rates (e.g., 60% for early payment discount)
 * - Mismatched calculations
 */

import { Database } from '../lib/database'
import { SavingsPotentialCalculator } from '../lib/utils/savings-potential-calculator'

interface InsightRecord {
  id: number
  title: string
  savings_amount: number | null
  savings_percentage: number | null
  annualized_baseline: number | null
  category: string | null
  description: string | null
}

async function fixSavingsRates() {
  try {
    console.log('='.repeat(80))
    console.log('FIXING SAVINGS RATES FOR ALL INSIGHTS')
    console.log('='.repeat(80))

    // Fetch all insights with their current values
    const result = await Database.query<InsightRecord>(`
      SELECT 
        id,
        title,
        savings_amount,
        savings_percentage,
        annualized_baseline,
        category,
        description
      FROM ai_insights
      WHERE status != 'archived'
      ORDER BY id
    `)

    const insights = result.rows
    console.log(`\n📊 Found ${insights.length} active insights to process\n`)

    let fixed = 0
    let skipped = 0
    let errors = 0

    for (const insight of insights) {
      console.log(`\n[${'='.repeat(70)}]`)
      console.log(`Insight #${insight.id}: ${insight.title}`)
      console.log(`[${'='.repeat(70)}]`)

      // Skip if missing critical data
      if (!insight.savings_amount || !insight.annualized_baseline) {
        console.log(`⚠️  SKIP: Missing savings_amount or annualized_baseline`)
        console.log(`   - savings_amount: ${insight.savings_amount || 'NULL'}`)
        console.log(`   - annualized_baseline: ${insight.annualized_baseline || 'NULL'}`)
        skipped++
        continue
      }

      const savingsAmount = Number(insight.savings_amount)
      const baseline = Number(insight.annualized_baseline)

      // Detect methodology from category or description
      let methodology = insight.category || ''
      if (insight.description) {
        const desc = insight.description.toLowerCase()
        if (desc.includes('consolidat')) methodology = 'consolidation'
        else if (desc.includes('early payment') || desc.includes('payment discount')) methodology = 'early_payment'
        else if (desc.includes('renegotiat') || desc.includes('negotiat')) methodology = 'contract_renegotiation'
        else if (desc.includes('volume')) methodology = 'volume_discount'
      }

      console.log(`📋 Current Data:`)
      console.log(`   - Savings Amount: $${savingsAmount.toLocaleString()}`)
      console.log(`   - Baseline: $${baseline.toLocaleString()}`)
      console.log(`   - Current Savings %: ${insight.savings_percentage || 'NULL'}%`)
      console.log(`   - Detected Methodology: ${methodology || 'none'}`)

      // Calculate and cap the rate
      const validation = SavingsPotentialCalculator.validateSavingsRate(
        savingsAmount,
        baseline,
        methodology
      )

      console.log(`\n🔢 Calculation:`)
      console.log(`   - Original Rate: ${validation.originalRate.toFixed(2)}% ($${savingsAmount.toLocaleString()} ÷ $${baseline.toLocaleString()})`)
      console.log(`   - Normalized Rate: ${validation.normalizedRate.toFixed(2)}%`)
      
      if (validation.wasAdjusted) {
        console.log(`   - ⚠️  CAPPED from ${validation.originalRate.toFixed(2)}% to ${validation.normalizedRate.toFixed(2)}% (methodology limit)`)
      } else {
        console.log(`   - ✅ Within methodology limits`)
      }

      // Determine if update is needed
      const currentRate = insight.savings_percentage ? Number(insight.savings_percentage) : null
      const needsUpdate = 
        currentRate === null || 
        Math.abs(currentRate - validation.normalizedRate) > 0.01

      if (needsUpdate) {
        console.log(`\n🔧 UPDATE NEEDED:`)
        console.log(`   - Old: ${currentRate || 'NULL'}%`)
        console.log(`   - New: ${validation.normalizedRate.toFixed(2)}%`)

        try {
          await Database.query(`
            UPDATE ai_insights
            SET 
              savings_percentage = $1,
              updated_at = CURRENT_TIMESTAMP
            WHERE id = $2
          `, [validation.normalizedRate, insight.id])

          console.log(`   - ✅ Updated successfully`)
          fixed++
        } catch (err) {
          console.error(`   - ❌ Update failed:`, err)
          errors++
        }
      } else {
        console.log(`\n✅ No update needed (current value is correct)`)
        skipped++
      }
    }

    console.log(`\n${'='.repeat(80)}`)
    console.log(`SUMMARY`)
    console.log(`${'='.repeat(80)}`)
    console.log(`✅ Fixed: ${fixed}`)
    console.log(`⏭️  Skipped: ${skipped}`)
    console.log(`❌ Errors: ${errors}`)
    console.log(`📊 Total: ${insights.length}`)
    console.log(`${'='.repeat(80)}\n`)

  } catch (error) {
    console.error('❌ Fatal error:', error)
    throw error
  }
}

// Run the script
fixSavingsRates()
  .then(() => {
    console.log('✅ Script completed successfully')
    process.exit(0)
  })
  .catch((error) => {
    console.error('❌ Script failed:', error)
    process.exit(1)
  })
