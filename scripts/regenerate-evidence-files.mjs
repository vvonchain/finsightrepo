/**
 * Regenerate Evidence Files Script
 * 
 * Purpose:
 * - Generate evidence_transactions.csv with highly relevant transactions used for baseline calculation
 * - Generate pivot tables FROM those filtered transactions (not from full dataset)
 * - Rename all CSV files with insight ID and title for easy tracking
 * 
 * Usage: node scripts/regenerate-evidence-files.mjs
 */

import pkg from 'pg';
const { Client } = pkg;
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const client = new Client({
  connectionString: process.env.DATABASE_URL,
});

await client.connect();

/**
 * Slugify insight title for folder/file names
 */
function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .substring(0, 50);
}

/**
 * Convert array of objects to CSV string
 */
function arrayToCSV(data) {
  if (data.length === 0) return '';
  
  const headers = Object.keys(data[0]);
  const csvRows = [headers.join(',')];
  
  for (const row of data) {
    const values = headers.map(header => {
      const val = row[header];
      const escaped = ('' + (val ?? '')).replace(/"/g, '""');
      return `"${escaped}"`;
    });
    csvRows.push(values.join(','));
  }
  
  return csvRows.join('\n');
}

/**
 * Normalize transaction from any table to unified format
 */
function normalizeTransaction(txn, sourceTable) {
  let supplier, commodity, amount, year;
  
  if (sourceTable === 'procurement_to_pay') {
    supplier = txn.baan_supplier;
    commodity = txn.baan_commodity;
    amount = parseFloat(txn.baan_reporting_total || 0);
    year = txn.baan_year;
  } else if (sourceTable === 'baanspending') {
    supplier = txn.supplier;
    commodity = txn.commodity;
    amount = parseFloat(txn.reporting_total || 0);
    year = txn.year;
  } else if (sourceTable === 'coupaspending') {
    supplier = txn.supplier;
    commodity = txn.commodity || txn.account || 'Unknown';
    amount = parseFloat(txn.amount || 0);
    year = txn.fiscal_year_number;
  }
  
  return {
    supplier: supplier || 'Unknown',
    commodity: commodity || 'Unknown',
    amount: amount || 0,
    year: year || new Date().getFullYear()
  };
}

/**
 * Generate yearly supplier pivot with commodity filtering
 * Shows only suppliers whose transactions contain the specified commodities
 * Output: Supplier, 2023, 2024, 2025, Total columns with Grand Total row
 */
function generateYearlySupplierPivot(transactions, criteria, sourceTable) {
  const normalized = transactions.map(txn => normalizeTransaction(txn, sourceTable));
  
  let filtered = normalized;
  if (criteria.commodities && criteria.commodities.length > 0) {
    filtered = normalized.filter(txn => 
      criteria.commodities.some(c => 
        txn.commodity && txn.commodity.toLowerCase().includes(c.toLowerCase())
      )
    );
  }
  
  if (filtered.length === 0) {
    console.log('    ⚠️  No transactions match commodity filters');
    return [];
  }
  
  console.log(`    Filtered to ${filtered.length} transactions matching commodities`);
  
  const yearsInData = [...new Set(filtered.map(txn => txn.year))].sort();
  const years = criteria.years && criteria.years.length > 0 
    ? criteria.years.sort()
    : (yearsInData.length > 0 ? yearsInData : [2023, 2024, 2025]);
  
  console.log(`    Years: ${years.join(', ')}`);
  
  const supplierYearMap = new Map();
  
  for (const txn of filtered) {
    const supplier = txn.supplier;
    
    if (!supplierYearMap.has(supplier)) {
      supplierYearMap.set(supplier, new Map());
    }
    
    const yearMap = supplierYearMap.get(supplier);
    yearMap.set(txn.year, (yearMap.get(txn.year) || 0) + txn.amount);
  }
  
  const pivotRows = [];
  const yearTotals = new Map();
  
  years.forEach(year => yearTotals.set(year, 0));
  
  for (const [supplier, yearMap] of supplierYearMap.entries()) {
    const row = { Supplier: supplier };
    let rowTotal = 0;
    
    for (const year of years) {
      const amount = yearMap.get(year) || 0;
      row[year.toString()] = amount;
      rowTotal += amount;
      yearTotals.set(year, yearTotals.get(year) + amount);
    }
    
    row['Total'] = rowTotal;
    pivotRows.push(row);
  }
  
  pivotRows.sort((a, b) => b.Total - a.Total);
  
  const grandTotalRow = { Supplier: 'Grand Total' };
  let overallTotal = 0;
  
  for (const year of years) {
    const yearTotal = yearTotals.get(year);
    grandTotalRow[year.toString()] = yearTotal;
    overallTotal += yearTotal;
  }
  
  grandTotalRow['Total'] = overallTotal;
  pivotRows.push(grandTotalRow);
  
  console.log(`    Generated pivot: ${pivotRows.length - 1} suppliers + grand total`);
  console.log(`    Grand Total: $${overallTotal.toLocaleString()}`);
  
  return pivotRows;
}

/**
 * Generate yearly cost group pivot
 * Shows cost groups with yearly breakdown
 * Output: Cost Group, 2023, 2024, 2025, Total columns with Grand Total row
 */
function generateYearlyCostGroupPivot(transactions, criteria, sourceTable) {
  // Normalize all transactions
  const normalized = transactions.map(txn => {
    let costGroup, amount, year;
    
    if (sourceTable === 'procurement_to_pay') {
      costGroup = txn.coupa_hfm_cost_group;
      amount = parseFloat(txn.baan_reporting_total || 0);
      year = txn.baan_year;
    } else if (sourceTable === 'baanspending') {
      costGroup = txn.hfm_cost_group || 'Unknown';
      amount = parseFloat(txn.reporting_total || 0);
      year = txn.year;
    } else if (sourceTable === 'coupaspending') {
      costGroup = txn.hfm_cost_group;
      amount = parseFloat(txn.amount || 0);
      year = txn.fiscal_year_number;
    }
    
    return {
      costGroup: costGroup || 'Unknown',
      amount: amount || 0,
      year: year || new Date().getFullYear()
    };
  });
  
  // Get unique years from data
  const yearsInData = [...new Set(normalized.map(txn => txn.year))].sort();
  const years = criteria.years && criteria.years.length > 0 
    ? criteria.years.sort()
    : (yearsInData.length > 0 ? yearsInData : [2023, 2024, 2025]);
  
  console.log(`    Years: ${years.join(', ')}`);
  
  // Aggregate by cost group + year
  const costGroupYearMap = new Map();
  
  for (const txn of normalized) {
    const costGroup = txn.costGroup;
    
    if (!costGroupYearMap.has(costGroup)) {
      costGroupYearMap.set(costGroup, new Map());
    }
    
    const yearMap = costGroupYearMap.get(costGroup);
    yearMap.set(txn.year, (yearMap.get(txn.year) || 0) + txn.amount);
  }
  
  // Convert to pivot format with yearly columns
  const pivotRows = [];
  const yearTotals = new Map();
  
  // Initialize year totals
  years.forEach(year => yearTotals.set(year, 0));
  
  for (const [costGroup, yearMap] of costGroupYearMap.entries()) {
    const row = { 'Cost Group': costGroup };
    let rowTotal = 0;
    
    for (const year of years) {
      const amount = yearMap.get(year) || 0;
      row[year.toString()] = amount;
      rowTotal += amount;
      yearTotals.set(year, yearTotals.get(year) + amount);
    }
    
    row['Total'] = rowTotal;
    pivotRows.push(row);
  }
  
  // Sort by Total descending
  pivotRows.sort((a, b) => b.Total - a.Total);
  
  // Add Grand Total row
  const grandTotalRow = { 'Cost Group': 'Grand Total' };
  let overallTotal = 0;
  
  for (const year of years) {
    const yearTotal = yearTotals.get(year);
    grandTotalRow[year.toString()] = yearTotal;
    overallTotal += yearTotal;
  }
  
  grandTotalRow['Total'] = overallTotal;
  pivotRows.push(grandTotalRow);
  
  console.log(`    Generated cost group pivot: ${pivotRows.length - 1} cost groups + grand total`);
  console.log(`    Grand Total: $${overallTotal.toLocaleString()}`);
  
  return pivotRows;
}

/**
 * Generate detailed Coupa pivot for P2P data
 * Shows coupa_account, coupa_cost_center, and year breakdown
 * Output: Coupa Account, Coupa Cost Center, 2023, 2024, Total columns with Grand Total row
 */
function generateCoupaDetailedPivot(transactions, criteria) {
  const detailedMap = new Map();
  
  for (const txn of transactions) {
    const coupaCostCenter = txn.coupa_cost_center || 'Unknown';
    const coupaAccount = txn.coupa_account || 'Unknown';
    const year = txn.baan_year || txn.coupa_fiscal_year_number || new Date().getFullYear();
    const amount = parseFloat(txn.baan_reporting_total || txn.coupa_amount || 0);
    
    const key = `${coupaAccount}|||${coupaCostCenter}`;
    
    if (!detailedMap.has(key)) {
      detailedMap.set(key, {
        coupaAccount,
        coupaCostCenter,
        yearTotals: new Map()
      });
    }
    
    const entry = detailedMap.get(key);
    entry.yearTotals.set(year, (entry.yearTotals.get(year) || 0) + amount);
  }
  
  const years = criteria.years && criteria.years.length > 0 
    ? criteria.years.sort()
    : [2023, 2024];
  
  const pivotRows = [];
  const yearTotals = new Map();
  years.forEach(year => yearTotals.set(year, 0));
  
  for (const [key, entry] of detailedMap.entries()) {
    const row = {
      'Coupa Account': entry.coupaAccount,
      'Coupa Cost Center': entry.coupaCostCenter
    };
    
    let rowTotal = 0;
    for (const year of years) {
      const amount = entry.yearTotals.get(year) || 0;
      row[year.toString()] = amount;
      rowTotal += amount;
      yearTotals.set(year, yearTotals.get(year) + amount);
    }
    
    row['Total'] = rowTotal;
    pivotRows.push(row);
  }
  
  pivotRows.sort((a, b) => b.Total - a.Total);
  
  const grandTotalRow = {
    'Coupa Account': 'Grand Total',
    'Coupa Cost Center': ''
  };
  
  let overallTotal = 0;
  for (const year of years) {
    const yearTotal = yearTotals.get(year);
    grandTotalRow[year.toString()] = yearTotal;
    overallTotal += yearTotal;
  }
  
  grandTotalRow['Total'] = overallTotal;
  pivotRows.push(grandTotalRow);
  
  console.log(`    Generated Coupa detailed pivot: ${pivotRows.length - 1} account/cost center combinations + grand total`);
  console.log(`    Grand Total: $${overallTotal.toLocaleString()}`);
  
  return pivotRows;
}

/**
 * Generate quarterly spend pivot for time-based analysis
 * Shows quarterly breakdown of spend
 */
function generateQuarterlyPivot(transactions, criteria, sourceTable) {
  const quarterlyMap = new Map();
  
  for (const txn of transactions) {
    let year, quarter, amount;
    
    if (sourceTable === 'procurement_to_pay') {
      const date = new Date(txn.coupa_fiscal_day || txn.baan_invoice_created_date);
      year = txn.baan_year || txn.coupa_fiscal_year_number;
      quarter = Math.ceil((date.getMonth() + 1) / 3);
      amount = parseFloat(txn.baan_reporting_total || txn.coupa_amount || 0);
    } else if (sourceTable === 'baanspending') {
      const date = new Date(txn.invoice_date);
      year = txn.year;
      quarter = Math.ceil((date.getMonth() + 1) / 3);
      amount = parseFloat(txn.reporting_total || 0);
    } else if (sourceTable === 'coupaspending') {
      year = txn.fiscal_year_number;
      quarter = txn.fiscal_quarter_number;
      amount = parseFloat(txn.amount || 0);
    }
    
    const key = `${year}-Q${quarter}`;
    quarterlyMap.set(key, (quarterlyMap.get(key) || 0) + amount);
  }
  
  const pivotRows = [];
  const sortedKeys = Array.from(quarterlyMap.keys()).sort();
  
  let grandTotal = 0;
  for (const key of sortedKeys) {
    const [year, quarter] = key.split('-');
    const amount = quarterlyMap.get(key);
    grandTotal += amount;
    
    pivotRows.push({
      'Year': year,
      'Quarter': quarter,
      'Total Spend': amount
    });
  }
  
  pivotRows.push({
    'Year': 'Grand Total',
    'Quarter': '',
    'Total Spend': grandTotal
  });
  
  console.log(`    Generated quarterly pivot: ${pivotRows.length - 1} quarters + grand total`);
  console.log(`    Grand Total: $${grandTotal.toLocaleString()}`);
  
  return pivotRows;
}

/**
 * Generate pivot table by dimension
 */
function generatePivot(transactions, dimension) {
  const pivotMap = new Map();
  
  for (const txn of transactions) {
    let key;
    if (dimension === 'supplier') {
      key = txn.supplier || txn.baan_supplier || txn.supplier_name || 'Unknown';
    } else if (dimension === 'cost_group') {
      key = txn.hfm_cost_group || txn.coupa_hfm_cost_group || txn.cost_group || 'Unknown';
    } else {
      key = txn.hfm_entity || txn.coupa_hfm_entity || txn.entity || 'Unknown';
    }
    
    const amount = parseFloat(txn.reporting_total || txn.baan_reporting_total || txn.total_spend || txn.amount || 0);
    pivotMap.set(key, (pivotMap.get(key) || 0) + amount);
  }
  
  const pivot = Array.from(pivotMap.entries()).map(([key, total]) => ({
    [dimension]: key,
    total_spend: total
  }));
  
  pivot.sort((a, b) => b.total_spend - a.total_spend);
  
  return pivot;
}

/**
 * Select optimal data source based on filter criteria
 */
async function selectDataSource(criteria) {
  const hasHFM = (criteria.hfmEntities && criteria.hfmEntities.length > 0) || 
                 (criteria.costGroups && criteria.costGroups.length > 0);
  const hasBaan = (criteria.commodities && criteria.commodities.length > 0) || 
                  (criteria.suppliers && criteria.suppliers.length > 0);
  
  if (hasHFM && hasBaan) {
    return 'procurement_to_pay';
  } else if (hasHFM && !hasBaan) {
    return 'coupaspending';
  } else {
    return 'baanspending';
  }
}

/**
 * Get column names for a specific table
 */
function getColumnNames(table) {
  const columns = {
    baanspending: {
      year: 'year',
      dateColumn: 'invoice_date',
      commodity: 'commodity',
      supplier: 'supplier',
      amount: 'reporting_total'
    },
    procurement_to_pay: {
      year: 'baan_year',
      dateColumn: 'baan_invoice_created_date',
      commodity: 'baan_commodity',
      supplier: 'baan_supplier',
      amount: 'baan_reporting_total'
    },
    coupaspending: {
      year: 'fiscal_year_number',
      dateColumn: 'finalization_date',
      supplier: 'supplier',
      amount: 'amount'
    }
  };
  
  return columns[table] || columns.baanspending;
}

/**
 * Get filtered transactions for an insight, trying multiple data sources if needed
 */
async function getFilteredTransactions(criteria) {
  const dataSources = ['procurement_to_pay', 'baanspending', 'coupaspending'];
  
  // Try primary data source first
  const primarySource = await selectDataSource(criteria);
  const primaryIndex = dataSources.indexOf(primarySource);
  if (primaryIndex !== -1) {
    dataSources.splice(primaryIndex, 1);
    dataSources.unshift(primarySource);
  }
  
  // Try each data source until we get results
  for (const table of dataSources) {
    try {
      const columns = getColumnNames(table);
      console.log(`  Trying ${table}...`);
      
      let query = `SELECT * FROM ${table} WHERE 1=1`;
      const params = [];
      let paramIndex = 1;
      
      if (criteria.commodities && criteria.commodities.length > 0 && columns.commodity) {
        query += ` AND ${columns.commodity} = ANY($${paramIndex}::text[])`;
        params.push(criteria.commodities);
        paramIndex++;
      }
      
      if (criteria.suppliers && criteria.suppliers.length > 0 && columns.supplier) {
        query += ` AND ${columns.supplier} = ANY($${paramIndex}::text[])`;
        params.push(criteria.suppliers);
        paramIndex++;
      }
      
      if (criteria.hfmEntities && criteria.hfmEntities.length > 0) {
        const hfmColumn = table === 'procurement_to_pay' ? 'coupa_hfm_entity' : 'hfm_entity';
        query += ` AND ${hfmColumn} = ANY($${paramIndex}::text[])`;
        params.push(criteria.hfmEntities);
        paramIndex++;
      }
      
      if (criteria.costGroups && criteria.costGroups.length > 0) {
        const costColumn = table === 'procurement_to_pay' ? 'coupa_hfm_cost_group' : 'hfm_cost_group';
        query += ` AND ${costColumn} = ANY($${paramIndex}::text[])`;
        params.push(criteria.costGroups);
        paramIndex++;
      }
      
      if (criteria.years && criteria.years.length > 0) {
        query += ` AND ${columns.year} = ANY($${paramIndex}::int[])`;
        params.push(criteria.years);
        paramIndex++;
      }
      
      query += ` ORDER BY ${columns.dateColumn} DESC LIMIT 50000`;
      
      const result = await client.query(query, params);
      
      if (result.rows.length > 0) {
        console.log(`  ✓ Found ${result.rows.length} transactions in ${table}`);
        return { transactions: result.rows, sourceTable: table };
      }
      
      console.log(`  ⚠️  0 rows in ${table}, trying next source...`);
      
    } catch (error) {
      console.error(`  Error querying ${table}:`, error.message);
      continue;
    }
  }
  
  console.log(`  ⚠️  No transactions found in any data source`);
  return { transactions: [], sourceTable: null };
}

/**
 * Regenerate evidence files for a single insight
 */
async function regenerateInsightEvidence(insight, noDataInsights) {
  const slugTitle = slugify(insight.title);
  const folderName = `insight_${insight.id}_${slugTitle}`;
  const evidenceDir = path.join(process.cwd(), 'evidence-staging', folderName);
  
  console.log(`\n[Insight #${insight.id}] ${insight.title}`);
  console.log(`  Folder: ${folderName}`);
  
  let criteria = {};
  try {
    if (typeof insight.evidence_filter_criteria === 'string') {
      criteria = JSON.parse(insight.evidence_filter_criteria);
    } else {
      criteria = insight.evidence_filter_criteria || {};
    }
  } catch (e) {
    console.log('  ⚠️  No valid filter criteria, using empty filters');
  }
  
  console.log(`  Filter criteria:`, JSON.stringify(criteria, null, 2));
  
  await fs.mkdir(evidenceDir, { recursive: true });
  
  const result = await getFilteredTransactions(criteria);
  const transactions = result.transactions;
  const sourceTable = result.sourceTable;
  
  console.log(`  Retrieved ${transactions.length} filtered transactions from ${sourceTable}`);
  
  // CRITICAL FIX: Don't exit early! Continue to rename old files even if no data
  if (transactions.length === 0) {
    console.log(`  ⚠️  No transactions found - will clean up old files`);
    noDataInsights.push({ id: insight.id, title: insight.title, criteria });
  }
  
  // Create new files (even if empty) or rename old ones
  if (transactions.length > 0) {
    const transactionsCSV = arrayToCSV(transactions);
    const transactionsFile = path.join(evidenceDir, `${insight.id}_${slugTitle}_evidence_transactions.csv`);
    await fs.writeFile(transactionsFile, transactionsCSV);
    console.log(`  ✓ Saved evidence transactions (${transactions.length} rows)`);
    
    // Always generate supplier pivot (default analysis)
    const supplierPivot = generateYearlySupplierPivot(transactions, criteria, sourceTable);
    
    if (supplierPivot.length > 0) {
      const pivotCSV = arrayToCSV(supplierPivot);
      const pivotFile = path.join(evidenceDir, `${insight.id}_${slugTitle}_pivot_supplier.csv`);
      await fs.writeFile(pivotFile, pivotCSV);
      console.log(`  ✓ Saved pivot_supplier with yearly breakdown (${supplierPivot.length} rows)`);
    }
    
    // ALSO generate cost group pivot when costGroups filter is present
    if (criteria.costGroups && criteria.costGroups.length > 0) {
      const costGroupPivot = generateYearlyCostGroupPivot(transactions, criteria, sourceTable);
      
      if (costGroupPivot.length > 0) {
        const pivotCSV = arrayToCSV(costGroupPivot);
        const pivotFile = path.join(evidenceDir, `${insight.id}_${slugTitle}_pivot_cost_group.csv`);
        await fs.writeFile(pivotFile, pivotCSV);
        console.log(`  ✓ Saved pivot_cost_group with yearly breakdown (${costGroupPivot.length} rows)`);
      }
    }
    
    // Generate Coupa detailed pivot for P2P data
    if (sourceTable === 'procurement_to_pay') {
      const coupaDetailedPivot = generateCoupaDetailedPivot(transactions, criteria);
      
      if (coupaDetailedPivot.length > 0) {
        const pivotCSV = arrayToCSV(coupaDetailedPivot);
        const pivotFile = path.join(evidenceDir, `${insight.id}_${slugTitle}_pivot_coupa_detailed.csv`);
        await fs.writeFile(pivotFile, pivotCSV);
        console.log(`  ✓ Saved pivot_coupa_detailed (Coupa Account, Cost Center, Year breakdown) (${coupaDetailedPivot.length} rows)`);
      }
    }
    
    // Generate quarterly pivot for Insight #4 (Rush Premium)
    if (insight.id === 4) {
      const quarterlyPivot = generateQuarterlyPivot(transactions, criteria, sourceTable);
      
      if (quarterlyPivot.length > 0) {
        const pivotCSV = arrayToCSV(quarterlyPivot);
        const pivotFile = path.join(evidenceDir, `${insight.id}_${slugTitle}_pivot_quarterly.csv`);
        await fs.writeFile(pivotFile, pivotCSV);
        console.log(`  ✓ Saved pivot_quarterly (quarterly spend breakdown) (${quarterlyPivot.length} rows)`);
      }
    }
    
    const actualTotal = transactions.reduce((sum, txn) => {
      const amount = parseFloat(txn.reporting_total || txn.baan_reporting_total || txn.total_spend || txn.amount || 0);
      return sum + amount;
    }, 0);
    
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
    };
    
    const validationFile = path.join(evidenceDir, `${insight.id}_${slugTitle}_validation_report.json`);
    await fs.writeFile(validationFile, JSON.stringify(validation, null, 2));
    console.log(`  ✓ Saved validation report`);
    console.log(`    Expected baseline: $${insight.annualized_baseline.toLocaleString()}`);
    console.log(`    Actual total: $${actualTotal.toLocaleString()}`);
    console.log(`    Variance: ${validation.variance_percentage.toFixed(2)}%`);
  }
  
  // ALWAYS remove old files to ensure consistent naming
  const oldFiles = [
    'evidence_transactions.csv',
    'pivot_supplier.csv',
    'pivot_cost_group.csv',
    'pivot_entity.csv',
    'pivot_coupa_detailed.csv',
    'pivot_quarterly.csv',
    'validation_report.json'
  ];
  
  for (const oldFile of oldFiles) {
    const oldPath = path.join(evidenceDir, oldFile);
    try {
      await fs.unlink(oldPath);
      console.log(`  🗑️  Removed old file: ${oldFile}`);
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
    console.log('='.repeat(80));
    console.log('REGENERATING EVIDENCE FILES FOR ALL INSIGHTS');
    console.log('='.repeat(80));
    
    const result = await client.query(`
      SELECT id, title, evidence_filter_criteria, annualized_baseline
      FROM ai_insights
      ORDER BY id
    `);
    
    console.log(`\nFound ${result.rows.length} insights to process\n`);
    
    const noDataInsights = [];
    
    for (const insight of result.rows) {
      await regenerateInsightEvidence(insight, noDataInsights);
    }
    
    console.log('\n' + '='.repeat(80));
    console.log('✅ REGENERATION COMPLETE');
    console.log('='.repeat(80));
    
    if (noDataInsights.length > 0) {
      console.log('\n⚠️  INSIGHTS WITH NO DATA FOUND:');
      console.log('='.repeat(80));
      for (const insight of noDataInsights) {
        console.log(`\n[Insight #${insight.id}] ${insight.title}`);
        console.log(`  Filter criteria: ${JSON.stringify(insight.criteria, null, 2)}`);
        console.log(`  ⚠️  Please investigate why no transactions match these filters`);
      }
      console.log('\n' + '='.repeat(80));
    } else {
      console.log('\n✅ All insights have evidence data');
    }
    
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  } finally {
    await client.end();
  }
}

main();
