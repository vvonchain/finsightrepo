/**
 * Export AI Insights Table with All Data
 * Exports comprehensive CSV with all columns, evidence data, SQL queries, and metrics
 */

import pg from 'pg'
import fs from 'fs/promises'
import path from 'path'

const { Pool } = pg

async function exportAIInsights() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL
  })

  try {
    console.log('🔍 Fetching all AI insights with evidence data...\n')

    // Get all insights with evidence
    const query = `
      SELECT 
        i.*,
        -- Aggregate evidence files
        COALESCE(
          json_agg(
            json_build_object(
              'evidence_type', e.evidence_type,
              'file_path', e.file_path,
              'record_count', e.record_count,
              'total_spend', e.total_spend,
              'generated_at', e.generated_at
            )
            ORDER BY e.evidence_type
          ) FILTER (WHERE e.id IS NOT NULL),
          '[]'
        ) as evidence_files_detail
      FROM ai_insights i
      LEFT JOIN insight_evidence_files e ON i.id = e.insight_id
      GROUP BY i.id
      ORDER BY i.id
    `

    const result = await pool.query(query)
    
    console.log(`✅ Found ${result.rows.length} insights\n`)

    if (result.rows.length === 0) {
      console.log('⚠️  No insights found to export')
      return
    }

    // Get column names from first row
    const firstRow = result.rows[0]
    const allKeys = Object.keys(firstRow)
    
    // CSV Headers
    const headers = allKeys.map(key => {
      // Clean up header names for readability
      return key
        .replace(/_/g, ' ')
        .split(' ')
        .map(word => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ')
    })
    
    // Build CSV content
    const csvRows: string[] = []
    csvRows.push(allKeys.join(',')) // Use original column names as headers

    // Data rows
    for (const row of result.rows) {
      const csvRow = allKeys.map(key => {
        const value = row[key]
        
        // Handle different data types
        if (value === null || value === undefined) {
          return ''
        }
        
        // Convert arrays to semicolon-separated strings
        if (Array.isArray(value)) {
          return escapeCsvValue(value.join('; '))
        }
        
        // Convert objects/JSON to JSON strings
        if (typeof value === 'object') {
          return escapeCsvValue(JSON.stringify(value))
        }
        
        // Convert dates to ISO strings
        if (value instanceof Date) {
          return escapeCsvValue(value.toISOString())
        }
        
        // Everything else as string
        return escapeCsvValue(String(value))
      })
      
      csvRows.push(csvRow.join(','))
    }

    // Write to file
    const csvContent = csvRows.join('\n')
    const outputPath = path.join(process.cwd(), 'ai_insights_export.csv')
    
    await fs.writeFile(outputPath, csvContent, 'utf-8')
    
    // Calculate statistics
    const totalEvidenceFiles = result.rows.reduce((sum, row) => {
      const files = row.evidence_files_detail || []
      return sum + files.length
    }, 0)
    
    const totalEvidenceRecords = result.rows.reduce((sum, row) => {
      const files = row.evidence_files_detail || []
      return sum + files.reduce((s: number, f: any) => s + (f.record_count || 0), 0)
    }, 0)
    
    console.log(`📊 Export Statistics:`)
    console.log(`   - Total Insights: ${result.rows.length}`)
    console.log(`   - Total Columns: ${allKeys.length}`)
    console.log(`   - Total Evidence Files: ${totalEvidenceFiles}`)
    console.log(`   - Total Evidence Records: ${totalEvidenceRecords.toLocaleString()}`)
    console.log(`   - File Size: ${(csvContent.length / 1024).toFixed(2)} KB`)
    console.log(`\n✅ Export completed successfully!`)
    console.log(`📁 File saved to: ${outputPath}`)
    
    // Show column list
    console.log(`\n📋 Exported Columns (${allKeys.length}):\n`)
    allKeys.forEach((col, idx) => {
      console.log(`   ${(idx + 1).toString().padStart(3)}. ${col}`)
    })
    
  } catch (error) {
    console.error('❌ Export failed:', error)
    throw error
  } finally {
    await pool.end()
  }
}

function escapeCsvValue(value: any): string {
  if (value === null || value === undefined) {
    return ''
  }
  
  const stringValue = String(value)
  
  // If contains comma, newline, or quote, wrap in quotes and escape internal quotes
  if (stringValue.includes(',') || stringValue.includes('\n') || stringValue.includes('"') || stringValue.includes('\r')) {
    return '"' + stringValue.replace(/"/g, '""') + '"'
  }
  
  return stringValue
}

exportAIInsights()
  .then(() => process.exit(0))
  .catch(error => {
    console.error(error)
    process.exit(1)
  })
