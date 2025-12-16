/**
 * Regenerate Evidence Files Script
 * 
 * Purpose:
 * - Generate evidence_transactions.csv with highly relevant transactions used for baseline calculation
 * - Generate pivot tables FROM the filtered transactions (not from full dataset)
 * - Rename all CSV files with insight ID and name for easy tracking
 * 
 * Usage: tsx scripts/regenerate-evidence-files.ts
 */

import { Database } from '../lib/database'
import { DataSourceRouter } from '../lib/services/data-source-router'
import fs from 'fs/promises'
import path from 'path'

interface InsightData {
  id: number
  title: string
  evidence_filter_criteria: any
  annualized_baseline: number
}

/**
 * Slugify insight title for folder/file names
 */
function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .substring(0, 50) // Limit length
}

/**
 * Convert array of objects to CSV string
 */
function arrayToCSV(data: any[]): string {
  if (data.length === 0) return ''
  
  const headers = Object.keys(data[0])
  const csvRows = [headers.join(',')]
  
  for (const row of data) {
    const values = headers.map(header => {
      const val = row[header]
      const escaped = ('' + (val ?? '')).replace(/"/g, '""')
      return `"${escaped}"`
    })
    csvRows.push(values.join(','))
  }
  
  return csvRows.join('\n')
}

/**
 * Generate pivot table by dimension
 */
function generatePivot(transactions: any[], dimension: 'supplier' | 'cost_group' | 'entity'): any[] {
  const pivotMap = new Map<string, number>()
  
  for (const txn of transactions) {
    let key: string
    if (dimension === 'supplier') {
      key = txn.supplier_name || txn.supplier || 'Unknown'
    } else if (dimension === 'cost_group') {
      key = txn.hfm_cost_group || txn.cost_group || 'Unknown'
    } else {
      key = txn.hfm_entity || txn.entity || 'Unknown'
    }
    
    const amount = parseFloat(txn.reporting_total || txn.total_spend || txn.baan_reporting_total || 0)
    pivotMap.set(key, (pivotMap.get(key) || 0) + amount)
  }
  
  const pivot = Array.from(pivotMap.entries()).map(([key, total]) => ({
    [dimension]: key,
    total_spend: total
  }))
  
  // Sort by spend descending
  pivot.sort((a, b) => b.total_spend - a.total_spend)
  
  return pivot
}

/**
 * Get filtered transactions for an insight
 */
async function getFilteredTransactions(criteria: any): Promise<any[]> {
  const router = new DataSourceRouter()
  
  try {
    // Build filter criteria
    const filterCriteria: any = {}
    
    if (criteria.commodities && criteria.commodities.length > 0) {
      filterCriteria.commodities = criteria.commodities
    }
    if (criteria.suppliers && criteria.suppliers.length > 0) {
      filterCriteria.suppliers = criteria.suppliers
    }
    if (criteria.hfmEntities && criteria.hfmEntities.length > 0) {
      filterCriteria.hfmEntities = criteria.hfmEntities
    }
    if (criteria.costGroups && criteria.costGroups.length > 0) {
      filterCriteria.costGroups = criteria.costGroups
    }
    if (criteria.years && criteria.years.length > 0) {
      filterCriteria.years = criteria.years
    }
    
    // Get optimal data source
    const selection = await router.selectDataSource(filterCriteria)
    
    console.log(`  Using ${selection.table} (${selection.recordCount} records, $${selection.totalSpend.toFixed(2)})`)
    
    // Build SQL query to get transactions
    let query = `SELECT * FROM ${selection.table} WHERE 1=1`
    const params: any[] = []
    let paramIndex = 1
    
    if (criteria.commodities && criteria.commodities.length > 0) {
      const commodityColumn = selection.table === 'procurement_to_pay' ? 'baan_commodity' : 'commodity'
      query += ` AND ${commodityColumn} = ANY($${paramIndex}::text[])`
      params.push(criteria.commodities)
      paramIndex++
    }
    
    if (criteria.suppliers && criteria.suppliers.length > 0) {
      const supplierColumn = selection.table === 'procurement_to_pay' ? 'baan_supplier_name' : 
                             selection.table === 'coupaspending' ? 'supplier' : 'supplier_name'
      query += ` AND ${supplierColumn} = ANY($${paramIndex}::text[])`
      params.push(criteria.suppliers)
      paramIndex++
    }
    
    if (criteria.hfmEntities && criteria.hfmEntities.length > 0) {
      query += ` AND hfm_entity = ANY($${paramIndex}::text[])`
      params.push(criteria.hfmEntities)
      paramIndex++
    }
    
    if (criteria.costGroups && criteria.costGroups.length > 0) {
      query += ` AND hfm_cost_group = ANY($${paramIndex}::text[])`
      params.push(criteria.costGroups)
      paramIndex++
    }
    
    if (criteria.years && criteria.years.length > 0) {
      query += ` AND EXTRACT(YEAR FROM transaction_date) = ANY($${paramIndex}::int[])`
      params.push(criteria.years)
      paramIndex++
    }
    
    query += ' ORDER BY transaction_date DESC'
    
    const result = await Database.query(query, params)
    return result.rows
    
  } catch (error) {
    console.error('Error getting filtered transactions:', error)
    return []
  }
}

/**
 * Regenerate evidence files for a single insight
 */
async function regenerateInsightEvidence(insight: InsightData): Promise<void> {
  const slugTitle = slugify(insight.title)
  const folderName = `insight_${insight.id}_${slugTitle}`
  const evidenceDir = path.join(process.cwd(), 'evidence-staging', folderName)
  
  console.log(`\n[Insight #${insight.id}] ${insight.title}`)
  console.log(`  Folder: ${folderName}`)
  
  // Parse filter criteria
  let criteria: any = {}
  try {
    if (typeof insight.evidence_filter_criteria === 'string') {
      criteria = JSON.parse(insight.evidence_filter_criteria)
    } else {
      criteria = insight.evidence_filter_criteria || {}
    }
  } catch (e) {
    console.log('  ⚠️  No valid filter criteria, using empty filters')
  }
  
  console.log(`  Filter criteria:`, JSON.stringify(criteria, null, 2))
  
  // Create directory if it doesn't exist
  await fs.mkdir(evidenceDir, { recursive: true })
  
  // Get filtered transactions
  const transactions = await getFilteredTransactions(criteria)
  console.log(`  Retrieved ${transactions.length} filtered transactions`)
  
  if (transactions.length === 0) {
    console.log(`  ⚠️  No transactions found for this insight`)
    return
  }
  
  // Save evidence_transactions.csv
  const transactionsCSV = arrayToCSV(transactions)
  const transactionsFile = path.join(evidenceDir, `${insight.id}_${slugTitle}_evidence_transactions.csv`)
  await fs.writeFile(transactionsFile, transactionsCSV)
  console.log(`  ✓ Saved evidence transactions (${transactions.length} rows)`)
  
  // Generate pivot tables FROM the filtered transactions
  const pivotDimensions: Array<'supplier' | 'cost_group' | 'entity'> = []
  
  // Determine which pivots to generate based on filter criteria
  if (criteria.suppliers && criteria.suppliers.length > 0 || !criteria.hfmEntities) {
    pivotDimensions.push('supplier')
  }
  if (criteria.costGroups && criteria.costGroups.length > 0 || !criteria.hfmEntities) {
    pivotDimensions.push('cost_group')
  }
  if (criteria.hfmEntities && criteria.hfmEntities.length > 0) {
    pivotDimensions.push('entity')
  }
  
  // Always include supplier pivot if no other dimensions specified
  if (pivotDimensions.length === 0) {
    pivotDimensions.push('supplier')
  }
  
  for (const dimension of pivotDimensions) {
    const pivot = generatePivot(transactions, dimension)
    if (pivot.length > 0) {
      const pivotCSV = arrayToCSV(pivot)
      const pivotFile = path.join(evidenceDir, `${insight.id}_${slugTitle}_pivot_${dimension}.csv`)
      await fs.writeFile(pivotFile, pivotCSV)
      console.log(`  ✓ Saved pivot_${dimension} (${pivot.length} rows)`)
    }
  }
  
  // Calculate actual total from filtered transactions
  const actualTotal = transactions.reduce((sum, txn) => {
    const amount = parseFloat(txn.reporting_total || txn.total_spend || txn.baan_reporting_total || 0)
    return sum + amount
  }, 0)
  
  // Create validation report
  const validation = {
    insight_id: insight.id,
    insight_title: insight.title,
    expected_baseline: insight.annualized_baseline,
    actual_total: actualTotal,
    variance: actualTotal - insight.annualized_baseline,
    variance_percentage: insight.annualized_baseline > 0 
      ? ((actualTotal - insight.annualized_baseline) / insight.annualized_baseline) * 100 
      : 0,
    transaction_count: transactions.length,
    filter_criteria: criteria,
    generated_at: new Date().toISOString()
  }
  
  const validationFile = path.join(evidenceDir, `${insight.id}_${slugTitle}_validation_report.json`)
  await fs.writeFile(validationFile, JSON.stringify(validation, null, 2))
  console.log(`  ✓ Saved validation report`)
  console.log(`    Expected baseline: $${insight.annualized_baseline.toLocaleString()}`)
  console.log(`    Actual total: $${actualTotal.toLocaleString()}`)
  console.log(`    Variance: ${validation.variance_percentage.toFixed(2)}%`)
  
  // Clean up old files (without insight ID prefix)
  const oldFiles = [
    'evidence_transactions.csv',
    'pivot_supplier.csv',
    'pivot_cost_group.csv',
    'pivot_entity.csv',
    'validation_report.json'
  ]
  
  for (const oldFile of oldFiles) {
    const oldPath = path.join(evidenceDir, oldFile)
    try {
      await fs.unlink(oldPath)
      console.log(`  🗑️  Removed old file: ${oldFile}`)
    } catch (e) {
      // File doesn't exist, ignore
    }
  }
}

/**
 * Main execution
 */
async function main() {
  try {
    console.log('='.repeat(80))
    console.log('REGENERATING EVIDENCE FILES FOR ALL INSIGHTS')
    console.log('='.repeat(80))
    
    // Get all insights
    const result = await Database.query(`
      SELECT id, title, evidence_filter_criteria, annualized_baseline
      FROM ai_insights
      ORDER BY id
    `)
    
    console.log(`\nFound ${result.rows.length} insights to process\n`)
    
    for (const insight of result.rows) {
      await regenerateInsightEvidence(insight)
    }
    
    console.log('\n' + '='.repeat(80))
    console.log('✅ REGENERATION COMPLETE')
    console.log('='.repeat(80))
    
  } catch (error) {
    console.error('Error:', error)
    process.exit(1)
  } finally {
    await Database.close()
  }
}

main()
