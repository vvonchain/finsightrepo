import { NextRequest, NextResponse } from 'next/server'
import { Database } from '@/lib/database'
import { verifyEvidenceChecksum } from '@/lib/utils/evidence-file-manager'
import fs from 'fs/promises'
import path from 'path'
import { parse } from 'csv-parse/sync'
import Papa from 'papaparse'

/**
 * Enable verbose logging for debugging (disable in production)
 * Set NODE_ENV=production to disable detailed logs
 */
const ENABLE_VERBOSE_LOGGING = process.env.NODE_ENV !== 'production'

/**
 * Embedding and technical columns to filter from CSV exports
 * These columns are for internal use only and should not be exposed to users
 */
const EMBEDDING_COLUMNS = [
  'supplier_embedding',
  'supplier_embedding_768',
  'commodity_embedding',
  'commodity_embedding_768',
  'combined_text_embedding',
  'combined_text_embedding_768',
  'search_text',
  'supplier_e',
  'commodit',
  'combined_search_text',
  'combined_text_embe',
  'embedding',
  'vector',
  'search_vector',
  'tsv',
  'tsvector'
]

/**
 * Filter out embedding and technical columns from data
 */
function filterEmbeddingColumns(data: any[]): any[] {
  if (!data || data.length === 0) return data
  
  return data.map(row => {
    const cleaned: any = {}
    Object.keys(row).forEach(key => {
      // Check if column name matches any embedding column (case-insensitive partial match)
      const isEmbeddingColumn = EMBEDDING_COLUMNS.some(
        embCol => key.toLowerCase().includes(embCol.toLowerCase())
      )
      
      if (!isEmbeddingColumn) {
        cleaned[key] = row[key]
      }
    })
    return cleaned
  })
}

/**
 * Identify the spend/amount column name by scanning multiple rows
 * ROBUST: Scans first 10 rows to handle edge cases (headers, totals, empty rows)
 */
function getSpendColumnName(data: any[]): string | null {
  if (!data || data.length === 0) return null
  
  const spendColumns = [
    'reporting_total',
    'baan_reporting_total',
    'total_spend',
    'spend_amount',
    'total_amount',
    'amount',
    'coupa_amount',
    'invoice_total',
    'spend'
  ]
  
  // Scan first 10 rows to find a row with valid numeric data
  const sampleSize = Math.min(10, data.length)
  
  for (let i = 0; i < sampleSize; i++) {
    const row = data[i]
    if (!row) continue
    
    // Find the first matching column with numeric value
    for (const col of spendColumns) {
      const matchingKey = Object.keys(row).find(
        key => key.toLowerCase() === col.toLowerCase()
      )
      if (matchingKey) {
        const value = parseFloat(row[matchingKey])
        if (!isNaN(value) && value !== null) {
          if (ENABLE_VERBOSE_LOGGING) {
            console.log(`[Approved Evidence] Found spend column '${matchingKey}' in row ${i} with value ${value}`)
          }
          return matchingKey
        }
      }
    }
    
    // Fallback: find any column with 'total' or 'amount' in the name with numeric value
    const fallbackKey = Object.keys(row).find(key => {
      const keyLower = key.toLowerCase()
      if (keyLower.includes('total') || keyLower.includes('amount')) {
        const value = parseFloat(row[key])
        if (!isNaN(value) && value !== null) {
          if (ENABLE_VERBOSE_LOGGING) {
            console.log(`[Approved Evidence] Found fallback spend column '${key}' in row ${i} with value ${value}`)
          }
          return true
        }
      }
      return false
    })
    
    if (fallbackKey) return fallbackKey
  }
  
  console.warn('[Approved Evidence] No valid spend column found after scanning rows')
  return null
}

/**
 * Sort data by spend amount (descending - highest first)
 * ROBUST: Uses improved getSpendColumnName that scans multiple rows
 */
function sortBySpendDescending(data: any[]): any[] {
  if (!data || data.length === 0) return data
  
  const spendColumn = getSpendColumnName(data)
  if (!spendColumn) {
    console.warn('[Approved Evidence] No spend column found, returning unsorted data')
    return data
  }
  
  if (ENABLE_VERBOSE_LOGGING) {
    console.log(`[Approved Evidence] Sorting by ${spendColumn} (descending)`)
  }
  
  return [...data].sort((a, b) => {
    const aVal = parseFloat(a[spendColumn]) || 0
    const bVal = parseFloat(b[spendColumn]) || 0
    return bVal - aVal // Descending order (highest first)
  })
}

/**
 * GET /api/evidence/approved/:insightId
 * Load approved evidence files from immutable approved directory
 * Supports CSV download with ?download=csv query parameter
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ insightId: string }> }
) {
  try {
    const { insightId: insightIdParam } = await params
    const insightId = parseInt(insightIdParam, 10)
    
    if (isNaN(insightId)) {
      return NextResponse.json(
        { error: 'Invalid insight ID' },
        { status: 400 }
      )
    }

    // Check for CSV download request
    const searchParams = request.nextUrl.searchParams
    const downloadFormat = searchParams.get('download')
    const isCSVDownload = downloadFormat === 'csv'

    // Check approval status
    const approvalResult = await Database.query(
      'SELECT * FROM evidence_approvals WHERE insight_id = $1',
      [insightId]
    )

    if (approvalResult.rows.length === 0) {
      return NextResponse.json({
        approved: false,
        status: 'pending',
        message: 'Evidence not yet approved'
      })
    }

    const approval = approvalResult.rows[0]
    
    if (approval.status !== 'approved') {
      return NextResponse.json({
        approved: false,
        status: approval.status,
        message: approval.status === 'rejected' 
          ? 'Evidence has been rejected'
          : 'Evidence pending approval',
        notes: approval.notes
      })
    }

    // Use immutable approved file path if available
    let evidenceDir: string
    let checksumValid = true
    
    if (approval.approved_file_path) {
      // Serve from immutable approved directory
      evidenceDir = path.join(process.cwd(), approval.approved_file_path)
      
      // Verify checksum if available
      if (approval.file_checksum) {
        checksumValid = await verifyEvidenceChecksum(
          approval.approved_file_path,
          approval.file_checksum
        )
        
        if (!checksumValid) {
          console.error(`[Approved Evidence] CRITICAL: Checksum mismatch for insight ${insightId}!`)
          console.error(`  This indicates data tampering or corruption.`)
        }
      }
    } else {
      // Fallback to staging directory for legacy approvals
      // Get insight title to construct directory name
      const insightResult = await Database.query(
        'SELECT id, title FROM ai_insights WHERE id = $1',
        [insightId]
      )

      if (insightResult.rows.length === 0) {
        return NextResponse.json(
          { error: 'Insight not found' },
          { status: 404 }
        )
      }

      const insight = insightResult.rows[0]
      const slugTitle = insight.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .substring(0, 50)
      
      evidenceDir = path.join(
        process.cwd(),
        'evidence-staging',
        `insight_${insightId}_${slugTitle}`
      )
      
      console.warn(`[Approved Evidence] Using legacy staging directory for insight ${insightId}`)
    }

    // Check if directory exists
    try {
      await fs.access(evidenceDir)
    } catch {
      return NextResponse.json({
        approved: true,
        status: 'approved',
        error: 'Evidence files not found',
        expectedPath: evidenceDir,
        isImmutable: !!approval.approved_file_path
      }, { status: 404 })
    }

    // Read validation report
    let validationReport = null
    try {
      const reportPath = path.join(evidenceDir, 'validation_report.json')
      const reportContent = await fs.readFile(reportPath, 'utf-8')
      validationReport = JSON.parse(reportContent)
    } catch (error) {
      console.warn('[Approved Evidence] Could not read validation report:', error)
    }

    // Read ALL CSV files from directory (both raw transactions and pivot files)
    const pivots: Record<string, any[]> = {}
    let rawTransactions: any[] = []
    let allPivotFiles: string[] = []
    let transactionsFileName = ''
    
    try {
      const dirFiles = await fs.readdir(evidenceDir)
      if (ENABLE_VERBOSE_LOGGING) {
        console.log(`[Approved Evidence] ===== DIRECTORY SCAN START (Insight ${insightId}) =====`)
        console.log(`[Approved Evidence] Directory path: ${evidenceDir}`)
        console.log(`[Approved Evidence] Total files found in directory: ${dirFiles.length}`)
        console.log(`[Approved Evidence] All files:`, dirFiles)
      }
      
      // Get only CSV files that are pivots
      allPivotFiles = dirFiles.filter(file => 
        file.endsWith('.csv') && 
        (file.startsWith('pivot_') || file.includes('_pivot_'))
      )
      
      if (ENABLE_VERBOSE_LOGGING) {
        console.log(`[Approved Evidence] Pivot files after filtering: ${allPivotFiles.length}`)
        console.log(`[Approved Evidence] Pivot files:`, allPivotFiles)
      }
      
      // Check for any CSV file containing "evidence_transactions" (handles prefixed filenames)
      // SPECIAL CASE: Insight #10 (Early Payment Discount Capture) uses payment_terms_aggregated.csv
      let transactionsFile = dirFiles.find(file => 
        file.endsWith('.csv') && file.includes('evidence_transactions')
      )
      
      // Special handling for insight-specific evidence files (insights 10-15)
      const INSIGHT_EVIDENCE_FILE_MAP: Record<number, string[]> = {
        10: ['payment_terms_aggregated.csv'],
        11: ['11_transaction_band_analysis.csv', '11_pivot_commodity.csv'],
        12: ['12_quarterly_by_category.csv', '12_quarterly_pattern_analysis.csv'],
        13: ['13_cross_entity_comparison.csv'],
        14: ['14_cost_center_concentration.csv'],
        15: ['15_supplier_concentration.csv']
      }
      
      if (!transactionsFile) {
        const specialFiles = INSIGHT_EVIDENCE_FILE_MAP[insightId]
        if (specialFiles) {
          // Find the first matching file
          transactionsFile = dirFiles.find(file => specialFiles.includes(file))
          if (ENABLE_VERBOSE_LOGGING && transactionsFile) {
            console.log(`[Approved Evidence] Insight #${insightId} SPECIAL CASE: Using ${transactionsFile} as evidence transactions`)
          }
        }
      }
      
      // Final fallback: use any CSV that's not a pivot file
      if (!transactionsFile) {
        const nonPivotFiles = dirFiles.filter(file => 
          file.endsWith('.csv') && 
          !file.includes('pivot_') && 
          !file.includes('_pivot_') &&
          !file.includes('_pivot.')
        )
        if (nonPivotFiles.length > 0) {
          transactionsFile = nonPivotFiles[0]
          if (ENABLE_VERBOSE_LOGGING) {
            console.log(`[Approved Evidence] Insight #${insightId} FALLBACK: Using first non-pivot file ${transactionsFile}`)
          }
        }
      }
      
      if (transactionsFile) {
        transactionsFileName = transactionsFile
        try {
          const transactionsPath = path.join(evidenceDir, transactionsFile)
          const transactionsContent = await fs.readFile(transactionsPath, 'utf-8')
          let transactions = parse(transactionsContent, {
            columns: true,
            skip_empty_lines: true,
            cast: true,
            cast_date: false
          })
          
          // Filter out embedding and technical columns
          transactions = filterEmbeddingColumns(transactions)
          if (ENABLE_VERBOSE_LOGGING) {
            console.log(`[Approved Evidence] Filtered embedding columns from transactions`)
          }
          
          // Sort by spend amount (descending - highest first)
          rawTransactions = sortBySpendDescending(transactions)
          if (ENABLE_VERBOSE_LOGGING) {
            console.log(`[Approved Evidence] Loaded and sorted ${rawTransactions.length} raw transactions from ${transactionsFile}`)
          }
          
          // CRITICAL FIX: Handle CSV download request with filtered data
          if (isCSVDownload) {
            // Convert filtered transactions to CSV
            const csv = Papa.unparse(rawTransactions)
            
            // Generate filename
            const insightResult = await Database.query(
              'SELECT title FROM ai_insights WHERE id = $1',
              [insightId]
            )
            const insightTitle = insightResult.rows.length > 0 ? insightResult.rows[0].title : 'insight'
            const titleSlug = insightTitle
              .substring(0, 50)
              .replace(/[^a-z0-9\s-]/gi, '')
              .replace(/\s+/g, '-')
              .toLowerCase()
              .replace(/-+$/, '')
            
            const filename = `Insight-${insightId}-${titleSlug}-approved-evidence.csv`
            
            if (ENABLE_VERBOSE_LOGGING) {
              console.log(`[Approved Evidence] CSV download: ${filename}, ${rawTransactions.length} records, ALL embedding columns filtered`)
            }
            
            // Return CSV as download with filtered data
            return new NextResponse(csv, {
              headers: {
                'Content-Type': 'text/csv',
                'Content-Disposition': `attachment; filename="${filename}"`,
                'Cache-Control': 'private, max-age=3600',
                'X-Filtered-Embeddings': 'true',
                'X-Record-Count': rawTransactions.length.toString()
              }
            })
          }
        } catch (error) {
          console.warn(`[Approved Evidence] Could not read ${transactionsFile}:`, error)
        }
      }
    } catch (error) {
      console.error('[Approved Evidence] CRITICAL: Could not read directory:', error)
      console.error('[Approved Evidence] Error details:', {
        message: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
        evidenceDir
      })
    }
    
    // Load all pivot CSV files
    if (ENABLE_VERBOSE_LOGGING) {
      console.log(`[Approved Evidence] ===== PIVOT PROCESSING START =====`)
      console.log(`[Approved Evidence] Starting to process ${allPivotFiles.length} pivot files`)
    }
    
    for (const pivotFile of allPivotFiles) {
      if (ENABLE_VERBOSE_LOGGING) {
        console.log(`[Approved Evidence] Processing pivot file: ${pivotFile}`)
      }
      
      try {
        const pivotPath = path.join(evidenceDir, pivotFile)
        const pivotContent = await fs.readFile(pivotPath, 'utf-8')
        if (ENABLE_VERBOSE_LOGGING) {
          console.log(`[Approved Evidence] Read ${pivotContent.length} bytes from ${pivotFile}`)
        }
        
        // Use Papa Parse for pivot files (handles numeric column headers like "2023", "2024")
        const parseResult = Papa.parse(pivotContent, {
          header: true,
          skipEmptyLines: true,
          dynamicTyping: true
        })
        
        if (ENABLE_VERBOSE_LOGGING) {
          console.log(`[Approved Evidence] Papa Parse result for ${pivotFile}:`, {
            rowsParsed: parseResult.data.length,
            errors: parseResult.errors.length > 0 ? parseResult.errors : 'none',
            meta: parseResult.meta
          })
        }
        
        if (parseResult.errors.length > 0) {
          console.warn(`[Approved Evidence] Papa Parse warnings/errors for ${pivotFile}:`, parseResult.errors)
        }
        
        let pivotData = parseResult.data
        const originalLength = pivotData.length
        
        if (pivotData.length === 0) {
          console.warn(`[Approved Evidence] WARNING: Parsed data is EMPTY for ${pivotFile}`)
          if (ENABLE_VERBOSE_LOGGING) {
            console.warn(`[Approved Evidence] File content preview (first 500 chars):`, pivotContent.substring(0, 500))
          }
        }
        
        // Filter out embedding and technical columns from pivot data
        pivotData = filterEmbeddingColumns(pivotData)
        if (ENABLE_VERBOSE_LOGGING) {
          console.log(`[Approved Evidence] After filterEmbeddingColumns: ${pivotData.length} rows (was ${originalLength})`)
        }
        
        // Sort pivot data by spend amount (descending - highest first)
        pivotData = sortBySpendDescending(pivotData)
        if (ENABLE_VERBOSE_LOGGING) {
          console.log(`[Approved Evidence] After sortBySpendDescending: ${pivotData.length} rows`)
        }
        
        // Extract pivot type from filename
        // Handle both formats: "pivot_supplier.csv" and "1_insight_name_pivot_supplier.csv"
        let pivotType: string
        if (pivotFile.startsWith('pivot_')) {
          pivotType = pivotFile.replace('pivot_', '').replace('.csv', '')
        } else {
          // Extract from pattern like "4_..._pivot_quarterly.csv"
          const match = pivotFile.match(/_pivot_([^.]+)\.csv$/)
          pivotType = match ? match[1] : pivotFile.replace('.csv', '')
        }
        
        // Calculate sum row for numeric columns
        if (pivotData.length > 0) {
          const sumRow: any = {}
          const firstRow = pivotData[0]
          
          // Identify first column as label column
          const columns = Object.keys(firstRow)
          const labelColumn = columns[0]
          sumRow[labelColumn] = 'TOTAL'
          
          // Sum all numeric columns
          for (const col of columns.slice(1)) {
            const numericValues = pivotData
              .map(row => {
                const val = row[col]
                return typeof val === 'number' ? val : parseFloat(val)
              })
              .filter(val => !isNaN(val))
            
            sumRow[col] = numericValues.reduce((sum, val) => sum + val, 0)
          }
          
          // Add sum row to pivot data
          pivotData.push(sumRow)
        }
        
        pivots[pivotType] = pivotData
        if (ENABLE_VERBOSE_LOGGING) {
          console.log(`[Approved Evidence] ✓ Successfully loaded pivot: ${pivotType} (${pivotData.length} rows)`)
        }
      } catch (error) {
        console.error(`[Approved Evidence] ✗ FAILED to process pivot file: ${pivotFile}`)
        console.error(`[Approved Evidence] Error details:`, {
          fileName: pivotFile,
          message: error instanceof Error ? error.message : String(error),
          stack: error instanceof Error ? error.stack : undefined,
          errorType: error instanceof Error ? error.constructor.name : typeof error
        })
      }
    }
    
    if (ENABLE_VERBOSE_LOGGING) {
      console.log(`[Approved Evidence] ===== PIVOT PROCESSING COMPLETE =====`)
      console.log(`[Approved Evidence] Total pivots loaded: ${Object.keys(pivots).length}`)
      if (Object.keys(pivots).length > 0) {
        console.log(`[Approved Evidence] Pivot types:`, Object.keys(pivots))
      }
    }

    return NextResponse.json({
      approved: true,
      status: 'approved',
      insightId,
      approval: {
        approvedBy: approval.approved_by,
        approvedByUserId: approval.approved_by_user_id,
        approvedAt: approval.approved_at,
        notes: approval.notes,
        validation: {
          baseline: approval.validation_baseline,
          evidenceTotal: approval.validation_evidence_total,
          variancePct: approval.validation_variance_pct
        }
      },
      immutableStorage: {
        enabled: !!approval.approved_file_path,
        path: approval.approved_file_path || null,
        checksum: approval.file_checksum || null,
        checksumValid: checksumValid,
        integrityWarning: !checksumValid 
          ? 'CRITICAL: Evidence data integrity compromised - checksum mismatch detected!'
          : null
      },
      evidence: {
        // Return both raw transactions and pivots
        rawTransactions,
        rawTransactionCount: rawTransactions.length,
        pivots,
        pivotFiles: allPivotFiles,
        validationReport
      }
    })

  } catch (error) {
    console.error('[Approved Evidence] Error:', error)
    return NextResponse.json(
      { error: 'Failed to load approved evidence' },
      { status: 500 }
    )
  }
}
