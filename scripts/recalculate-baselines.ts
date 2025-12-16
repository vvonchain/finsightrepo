/**
 * Baseline Recalculation Script
 * 
 * Purpose: Fix all insight baselines to use 2-year averages instead of 2-year totals
 * 
 * This script:
 * 1. Loads yearly pivot CSV files for each insight
 * 2. Uses BaselineCalculator.calculateAverageBaselineFrom2023And2024()
 * 3. Updates ai_insights table with correct annualized baselines
 * 4. Logs all changes for audit trail
 */

import fs from 'fs'
import path from 'path'
import Papa from 'papaparse'
import { Database } from '../lib/database'
import { BaselineCalculator } from '../lib/services/baseline-calculator'

interface BaselineUpdate {
  insightId: number
  title: string
  oldBaseline: number
  newBaseline: number
  method: string
  years: string[]
  details: string
}

async function recalculateAllBaselines() {
  console.log('=====================================')
  console.log('BASELINE RECALCULATION SCRIPT')
  console.log('=====================================\n')

  const updates: BaselineUpdate[] = []

  try {
    // Get all insights
    const insightsResult = await Database.query(`
      SELECT id, title, annualized_baseline
      FROM ai_insights
      ORDER BY id
    `)

    console.log(`Found ${insightsResult.rows.length} insights to process\n`)

    for (const insight of insightsResult.rows) {
      const { id, title, annualized_baseline: oldBaseline } = insight
      
      console.log(`\n[Insight #${id}] ${title}`)
      console.log(`Current baseline: $${oldBaseline?.toLocaleString() || 'NULL'}`)

      // Find yearly pivot CSV file
      const csvFiles = findYearlyPivotFile(id)
      
      if (csvFiles.length === 0) {
        console.warn(`⚠️  No yearly pivot file found for insight #${id}`)
        continue
      }

      const csvFile = csvFiles[0]
      console.log(`Found pivot file: ${csvFile}`)

      // Load and parse CSV
      const csvContent = fs.readFileSync(csvFile, 'utf8')
      const parsed = Papa.parse(csvContent, { header: true, skipEmptyLines: true })
      const yearlyData = parsed.data as any[]

      console.log(`Loaded ${yearlyData.length} rows from CSV`)

      // Calculate correct baseline using BaselineCalculator
      const calculation = BaselineCalculator.calculateAverageBaselineFrom2023And2024(yearlyData)
      
      console.log(`Calculation method: ${calculation.method}`)
      console.log(`Years used: ${calculation.years.join(', ')}`)
      console.log(`New baseline: $${calculation.baseline.toLocaleString()}`)
      console.log(`Details: ${calculation.details}`)

      // Update database
      if (calculation.baseline > 0) {
        await Database.query(`
          UPDATE ai_insights
          SET annualized_baseline = $1
          WHERE id = $2
        `, [calculation.baseline, id])

        const changePercent = oldBaseline ? ((calculation.baseline - oldBaseline) / oldBaseline * 100) : 0
        console.log(`✅ Updated database (${changePercent > 0 ? '+' : ''}${changePercent.toFixed(1)}% change)`)

        updates.push({
          insightId: id,
          title,
          oldBaseline: oldBaseline || 0,
          newBaseline: calculation.baseline,
          method: calculation.method,
          years: calculation.years,
          details: calculation.details
        })
      } else {
        console.warn(`⚠️  Skipped update - baseline is 0`)
      }
    }

    // Print summary
    console.log('\n\n=====================================')
    console.log('RECALCULATION SUMMARY')
    console.log('=====================================\n')

    console.log(`Total insights processed: ${insightsResult.rows.length}`)
    console.log(`Baselines updated: ${updates.length}\n`)

    if (updates.length > 0) {
      console.log('Detailed Changes:\n')
      console.log('ID | Title | Old Baseline | New Baseline | Change | Method')
      console.log('---|-------|--------------|--------------|--------|-------')
      
      for (const update of updates) {
        const change = update.newBaseline - update.oldBaseline
        const changePercent = update.oldBaseline ? (change / update.oldBaseline * 100) : 0
        const changeStr = change > 0 ? `+$${change.toLocaleString()}` : `-$${Math.abs(change).toLocaleString()}`
        
        console.log(
          `${update.insightId} | ` +
          `${update.title.substring(0, 30)}... | ` +
          `$${update.oldBaseline.toLocaleString()} | ` +
          `$${update.newBaseline.toLocaleString()} | ` +
          `${changeStr} (${changePercent.toFixed(1)}%) | ` +
          `${update.method}`
        )
      }

      // Save audit log
      const logFile = path.join('scripts', 'baseline-recalculation-log.json')
      fs.writeFileSync(logFile, JSON.stringify({
        timestamp: new Date().toISOString(),
        updates,
        summary: {
          totalProcessed: insightsResult.rows.length,
          totalUpdated: updates.length
        }
      }, null, 2), 'utf8')
      
      console.log(`\n📄 Audit log saved to: ${logFile}`)
    }

    console.log('\n✅ Baseline recalculation complete!')

  } catch (error) {
    console.error('\n❌ Error during recalculation:', error)
    throw error
  }
}

/**
 * Find yearly pivot CSV file for an insight
 */
function findYearlyPivotFile(insightId: number): string[] {
  const baseDir = 'evidence-approved'
  
  if (!fs.existsSync(baseDir)) {
    return []
  }

  const files: string[] = []

  // Look in all insight subdirectories
  const dirs = fs.readdirSync(baseDir)
  
  for (const dir of dirs) {
    if (dir.startsWith(`insight_${insightId}_`)) {
      const insightDir = path.join(baseDir, dir)
      const csvFiles = fs.readdirSync(insightDir).filter(f => f.includes('pivot_yearly.csv'))
      
      for (const csvFile of csvFiles) {
        files.push(path.join(insightDir, csvFile))
      }
    }
  }

  return files
}

// Run the script
recalculateAllBaselines()
  .then(() => {
    console.log('\n✅ Script completed successfully')
    process.exit(0)
  })
  .catch((error) => {
    console.error('\n❌ Script failed:', error)
    process.exit(1)
  })
