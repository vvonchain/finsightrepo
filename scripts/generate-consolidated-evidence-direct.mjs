/**
 * Generate Evidence CSV Files for Consolidated Insights (Direct SQL)
 */

import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import pg from 'pg'
import Papa from 'papaparse'

const { Pool } = pg
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const pool = new Pool({
  connectionString: process.env.DATABASE_URL
})

const STAGING_DIR = path.join(__dirname, '..', 'evidence-staging')
const VALIDATION_TOLERANCE = 0.02

function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .substring(0, 50)
}

function normalizeFilterKeys(filters) {
  if (!filters) return {}
  
  const normalized = { ...filters }
  
  if (normalized.costGroups && !normalized.hfm_cost_groups) {
    normalized.hfm_cost_groups = normalized.costGroups
  }
  if (normalized.entities && !normalized.hfm_entities) {
    normalized.hfm_entities = normalized.entities
  }
  if (normalized.hfmCostGroups && !normalized.hfm_cost_groups) {
    normalized.hfm_cost_groups = normalized.hfmCostGroups
  }
  if (normalized.hfmEntities && !normalized.hfm_entities) {
    normalized.hfm_entities = normalized.hfmEntities
  }
  
  return normalized
}

function buildWhereClause(filters) {
  const conditions = []
  const params = []
  let paramCount = 1
  
  if (filters.years && filters.years.length > 0) {
    conditions.push(`coupa_fiscal_year_number = ANY($${paramCount})`)
    params.push(filters.years)
    paramCount++
  }
  
  if (filters.hfm_entities && filters.hfm_entities.length > 0) {
    conditions.push(`coupa_hfm_entity = ANY($${paramCount})`)
    params.push(filters.hfm_entities)
    paramCount++
  }
  
  if (filters.hfm_cost_groups && filters.hfm_cost_groups.length > 0) {
    conditions.push(`coupa_hfm_cost_group = ANY($${paramCount})`)
    params.push(filters.hfm_cost_groups)
    paramCount++
  }
  
  if (filters.commodities && filters.commodities.length > 0) {
    const commodityConditions = filters.commodities.map((_, i) => `baan_commodity ILIKE $${paramCount + i}`)
    conditions.push(`(${commodityConditions.join(' OR ')})`)
    filters.commodities.forEach(c => params.push(`%${c}%`))
    paramCount += filters.commodities.length
  }
  
  if (filters.suppliers && filters.suppliers.length > 0) {
    const supplierConditions = filters.suppliers.map((_, i) => `baan_supplier ILIKE $${paramCount + i}`)
    conditions.push(`(${supplierConditions.join(' OR ')})`)
    filters.suppliers.forEach(s => params.push(`%${s}%`))
    paramCount += filters.suppliers.length
  }
  
  return { whereClause: conditions.length > 0 ? conditions.join(' AND ') : '', params }
}

async function fetchTransactions(insightId, filterCriteria) {
  const normalized = normalizeFilterKeys(filterCriteria || {})
  
  if (!normalized.years) {
    normalized.years = [2024]
  }
  
  const filter = buildWhereClause(normalized)
  
  const query = `
    SELECT *
    FROM procurement_to_pay
    ${filter.whereClause ? `WHERE ${filter.whereClause}` : ''}
    ORDER BY coupa_fiscal_year_number DESC, coupa_fiscal_quarter_number DESC
  `
  
  console.log(`[Evidence] Fetching transactions for insight #${insightId}`)
  console.log(`[Evidence] Filter: ${filter.whereClause || 'none'}`)
  
  const result = await pool.query(query, filter.params)
  return result.rows
}

function calculateTotal(transactions) {
  return transactions.reduce((sum, tx) => {
    const amount = parseFloat(tx.baan_reporting_total || tx.coupa_amount || 0)
    return sum + (isNaN(amount) ? 0 : amount)
  }, 0)
}

function generateSupplierPivot(transactions, baseline) {
  if (!transactions || transactions.length === 0) return null
  
  const groups = new Map()
  
  transactions.forEach(tx => {
    const supplier = tx.baan_supplier || 'Unknown Supplier'
    const amount = parseFloat(tx.baan_reporting_total || tx.coupa_amount || 0)
    if (isNaN(amount) || amount === 0) return
    
    if (!groups.has(supplier)) {
      groups.set(supplier, { count: 0, total: 0 })
    }
    const group = groups.get(supplier)
    group.count++
    group.total += amount
  })
  
  const totalAmount = Array.from(groups.values()).reduce((sum, g) => sum + g.total, 0)
  
  const rows = Array.from(groups.entries())
    .map(([supplier, data]) => ({
      supplier,
      transactionCount: data.count,
      totalAmount: data.total,
      percentage: baseline > 0 ? (data.total / baseline) * 100 : 0
    }))
    .filter(row => row.totalAmount > 0)
    .sort((a, b) => b.totalAmount - a.totalAmount)
    .slice(0, 50)
  
  return { rows, total: totalAmount }
}

function generateEntityPivot(transactions, baseline) {
  if (!transactions || transactions.length === 0) return null
  
  const groups = new Map()
  
  transactions.forEach(tx => {
    const entity = tx.coupa_hfm_entity || 'Unknown Entity'
    const amount = parseFloat(tx.baan_reporting_total || tx.coupa_amount || 0)
    if (isNaN(amount) || amount === 0) return
    
    if (!groups.has(entity)) {
      groups.set(entity, { count: 0, total: 0 })
    }
    const group = groups.get(entity)
    group.count++
    group.total += amount
  })
  
  if (groups.size === 0) return null
  
  const totalAmount = Array.from(groups.values()).reduce((sum, g) => sum + g.total, 0)
  
  const rows = Array.from(groups.entries())
    .map(([entity, data]) => ({
      entity,
      transactionCount: data.count,
      totalAmount: data.total,
      percentage: baseline > 0 ? (data.total / baseline) * 100 : 0
    }))
    .filter(row => row.totalAmount > 0)
    .sort((a, b) => b.totalAmount - a.totalAmount)
  
  return { rows, total: totalAmount }
}

function generateCostGroupPivot(transactions, baseline) {
  if (!transactions || transactions.length === 0) return null
  
  const groups = new Map()
  
  transactions.forEach(tx => {
    const costGroup = tx.coupa_hfm_cost_group || 'Unknown Cost Group'
    const amount = parseFloat(tx.baan_reporting_total || tx.coupa_amount || 0)
    if (isNaN(amount) || amount === 0) return
    
    if (!groups.has(costGroup)) {
      groups.set(costGroup, { count: 0, total: 0 })
    }
    const group = groups.get(costGroup)
    group.count++
    group.total += amount
  })
  
  if (groups.size === 0) return null
  
  const totalAmount = Array.from(groups.values()).reduce((sum, g) => sum + g.total, 0)
  
  const rows = Array.from(groups.entries())
    .map(([costGroup, data]) => ({
      costGroup,
      transactionCount: data.count,
      totalAmount: data.total,
      percentage: baseline > 0 ? (data.total / baseline) * 100 : 0
    }))
    .filter(row => row.totalAmount > 0)
    .sort((a, b) => b.totalAmount - a.totalAmount)
  
  return { rows, total: totalAmount }
}

async function generateEvidenceForInsight(insightId) {
  console.log(`\n${'='.repeat(80)}`)
  console.log(`📊 Generating evidence for Insight #${insightId}`)
  console.log('='.repeat(80))
  
  const insightResult = await pool.query(
    `SELECT 
      id,
      title,
      annualized_baseline,
      savings_amount,
      evidence_filter_criteria
     FROM ai_insights 
     WHERE id = $1`,
    [insightId]
  )
  
  if (insightResult.rows.length === 0) {
    throw new Error(`Insight #${insightId} not found`)
  }
  
  const insight = insightResult.rows[0]
  const { title, annualized_baseline, evidence_filter_criteria } = insight
  
  console.log(`[Evidence] Insight: "${title}"`)
  console.log(`[Evidence] Baseline: $${annualized_baseline?.toLocaleString() || 'N/A'}`)
  
  const slugTitle = slugify(title)
  const outputDir = path.join(STAGING_DIR, `insight_${insightId}_${slugTitle}`)
  
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true })
  }
  
  const transactions = await fetchTransactions(insightId, evidence_filter_criteria)
  console.log(`[Evidence] Fetched ${transactions.length} transactions`)
  
  if (transactions.length === 0) {
    console.warn(`⚠️  No transactions found for insight #${insightId}`)
    return null
  }
  
  const evidenceTotal = calculateTotal(transactions)
  const variance = evidenceTotal - annualized_baseline
  const variancePercent = (variance / annualized_baseline) * 100
  const isValid = Math.abs(variance / annualized_baseline) <= VALIDATION_TOLERANCE
  
  console.log(`[Evidence] Evidence total: $${evidenceTotal.toLocaleString()}`)
  console.log(`[Evidence] Variance: $${variance.toLocaleString()} (${variancePercent.toFixed(2)}%)`)
  console.log(`[Evidence] Valid: ${isValid ? '✅' : '❌'}`)
  
  const evidenceFile = path.join(outputDir, 'evidence_transactions.csv')
  const csv = Papa.unparse(transactions)
  fs.writeFileSync(evidenceFile, csv, 'utf8')
  console.log(`[Evidence] Wrote ${transactions.length} transactions to evidence_transactions.csv`)
  
  const pivotFiles = []
  const hasHFMColumns = transactions.some(tx => tx.coupa_hfm_entity !== undefined)
  
  const supplierPivot = generateSupplierPivot(transactions, annualized_baseline)
  if (supplierPivot && supplierPivot.rows.length > 0) {
    const file = path.join(outputDir, 'pivot_supplier.csv')
    fs.writeFileSync(file, Papa.unparse(supplierPivot.rows), 'utf8')
    pivotFiles.push('pivot_supplier.csv')
    console.log(`[Evidence] Generated pivot_supplier.csv (${supplierPivot.rows.length} rows)`)
  }
  
  if (hasHFMColumns) {
    const entityPivot = generateEntityPivot(transactions, annualized_baseline)
    if (entityPivot && entityPivot.rows.length > 0) {
      const file = path.join(outputDir, 'pivot_entity.csv')
      fs.writeFileSync(file, Papa.unparse(entityPivot.rows), 'utf8')
      pivotFiles.push('pivot_entity.csv')
      console.log(`[Evidence] Generated pivot_entity.csv (${entityPivot.rows.length} rows)`)
    }
    
    const costGroupPivot = generateCostGroupPivot(transactions, annualized_baseline)
    if (costGroupPivot && costGroupPivot.rows.length > 0) {
      const file = path.join(outputDir, 'pivot_cost_group.csv')
      fs.writeFileSync(file, Papa.unparse(costGroupPivot.rows), 'utf8')
      pivotFiles.push('pivot_cost_group.csv')
      console.log(`[Evidence] Generated pivot_cost_group.csv (${costGroupPivot.rows.length} rows)`)
    }
  }
  
  const validationReport = {
    insightId,
    insightTitle: title,
    annualizedBaseline: annualized_baseline,
    evidenceTotal,
    variance,
    variancePercent,
    isValid,
    recordCount: transactions.length,
    dataSource: 'procurement_to_pay',
    generatedAt: new Date().toISOString()
  }
  
  const reportFile = path.join(outputDir, 'validation_report.json')
  fs.writeFileSync(reportFile, JSON.stringify(validationReport, null, 2), 'utf8')
  console.log(`[Evidence] Wrote validation report`)
  
  return {
    insightId,
    insightTitle: title,
    outputDir,
    evidenceFile,
    pivotFiles,
    validationReport
  }
}

async function main() {
  console.log('🚀 FinSight Evidence Generation for Consolidated Insights')
  console.log('='.repeat(80))
  
  const insightIds = [6, 15, 16, 17]
  const results = []
  
  try {
    for (const insightId of insightIds) {
      try {
        const result = await generateEvidenceForInsight(insightId)
        if (result) {
          results.push(result)
        }
      } catch (error) {
        console.error(`❌ Error generating evidence for insight #${insightId}:`, error.message)
        results.push({
          insightId,
          error: error.message,
          success: false
        })
      }
    }
    
    console.log('\n' + '='.repeat(80))
    console.log('✅ EVIDENCE GENERATION COMPLETE!')
    console.log('='.repeat(80))
    
    console.log(`\nGenerated evidence for ${results.length} insights:`)
    results.forEach(r => {
      if (r.validationReport) {
        const status = r.validationReport.isValid ? '✅' : '⚠️'
        console.log(`  ${status} #${r.insightId}: ${r.insightTitle}`)
        console.log(`     Variance: ${r.validationReport.variancePercent.toFixed(2)}% | Records: ${r.validationReport.recordCount}`)
      } else if (r.error) {
        console.log(`  ❌ #${r.insightId}: ${r.error}`)
      }
    })
    
    await pool.end()
  } catch (error) {
    console.error('\n❌ ERROR:', error.message)
    console.error(error.stack)
    await pool.end()
    process.exit(1)
  }
}

main()
