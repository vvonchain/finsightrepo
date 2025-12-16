#!/usr/bin/env ts-node

/**
 * Pre-generate Deep Dives for All Approved Insights
 * 
 * This script generates and caches deep dive content for all approved insights
 * to improve performance when users view insights.
 * 
 * Usage: npx ts-node scripts/pregenerate-deep-dives.ts
 */

import { Database } from '@/lib/database'
import { ComprehensiveDeepDiveGenerator } from '@/lib/services/deep-dive-comprehensive-generator'
import { ValidationPivotExecutor } from '@/lib/services/validation-pivot-executor'

interface Insight {
  id: number
  title: string
  review_status: string
  deep_dive_generated_at: string | null
}

async function main() {
  console.log('[PreGenerateDeepDives] Starting deep dive pre-generation process...\n')

  try {
    // Fetch all approved insights that need deep dive generation
    const result = await Database.query(
      `SELECT id, title, review_status, deep_dive_generated_at
       FROM ai_insights
       WHERE review_status = 'approved'
       ORDER BY id ASC`
    )

    const insights = result.rows
    console.log(`[PreGenerateDeepDives] Found ${insights.length} approved insights\n`)

    if (insights.length === 0) {
      console.log('[PreGenerateDeepDives] No insights to process. Exiting.')
      process.exit(0)
    }

    let successCount = 0
    let errorCount = 0
    let skippedCount = 0

    // Process each insight
    for (let i = 0; i < insights.length; i++) {
      const insight = insights[i]
      console.log(`[${i + 1}/${insights.length}] Processing Insight #${insight.id}: ${insight.title}`)

      try {
        // Check if deep dive was generated recently (within 24 hours)
        if (insight.deep_dive_generated_at) {
          const generatedAt = new Date(insight.deep_dive_generated_at)
          const now = new Date()
          const hoursSinceGeneration = (now.getTime() - generatedAt.getTime()) / (1000 * 60 * 60)

          if (hoursSinceGeneration < 24) {
            console.log(`  ⏭️  Skipped (generated ${Math.round(hoursSinceGeneration)} hours ago)`)
            skippedCount++
            continue
          }
        }

        // Generate deep dive and validation pivots in parallel
        const [deepDive, validationPivots] = await Promise.all([
          ComprehensiveDeepDiveGenerator.generateDeepDive(insight.id),
          ValidationPivotExecutor.executeValidationPivots(insight.id)
        ])

        // Store in database
        await Database.query(
          `UPDATE ai_insights
           SET deep_dive_json = $1,
               validation_pivots_json = $2,
               deep_dive_generated_at = NOW()
           WHERE id = $3`,
          [JSON.stringify(deepDive), JSON.stringify(validationPivots), insight.id]
        )

        console.log(`  ✅ Successfully generated and cached deep dive`)
        successCount++

        // Add a small delay to avoid overwhelming the AI API
        await new Promise(resolve => setTimeout(resolve, 1000))
      } catch (error: any) {
        console.error(`  ❌ Error generating deep dive: ${error.message}`)
        errorCount++
        // Continue processing other insights
      }

      console.log('')
    }

    // Summary
    console.log('━'.repeat(60))
    console.log('[PreGenerateDeepDives] Generation Complete!')
    console.log(`  ✅ Success: ${successCount}`)
    console.log(`  ⏭️  Skipped: ${skippedCount}`)
    console.log(`  ❌ Errors: ${errorCount}`)
    console.log(`  📊 Total: ${insights.length}`)
    console.log('━'.repeat(60))

    process.exit(errorCount > 0 ? 1 : 0)
  } catch (error: any) {
    console.error('[PreGenerateDeepDives] Fatal error:', error)
    process.exit(1)
  }
}

// Run the script
main().catch(error => {
  console.error('[PreGenerateDeepDives] Unhandled error:', error)
  process.exit(1)
})
