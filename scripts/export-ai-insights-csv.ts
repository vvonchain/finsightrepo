import { Database } from '../lib/database'
import * as fs from 'fs'
import * as path from 'path'

async function exportAiInsightsCSV() {
  console.log('Exporting ai_insights table to CSV...')
  
  try {
    const result = await Database.query(`
      SELECT * FROM ai_insights 
      WHERE id <= 10 
      ORDER BY id
    `)
    
    if (result.rows.length === 0) {
      console.log('No insights found')
      return
    }
    
    const columns = Object.keys(result.rows[0])
    console.log(`Found ${result.rows.length} insights with ${columns.length} columns`)
    
    const escapeCSV = (value: any): string => {
      if (value === null || value === undefined) return ''
      const str = typeof value === 'object' ? JSON.stringify(value) : String(value)
      if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
        return `"${str.replace(/"/g, '""')}"`
      }
      return str
    }
    
    const headerRow = columns.join(',')
    const dataRows = result.rows.map(row => 
      columns.map(col => escapeCSV(row[col])).join(',')
    )
    
    const csvContent = [headerRow, ...dataRows].join('\n')
    
    const outputDir = path.join(process.cwd(), 'exports')
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true })
    }
    
    const outputPath = path.join(outputDir, 'ai_insights_full.csv')
    fs.writeFileSync(outputPath, csvContent, 'utf8')
    
    console.log(`CSV exported to: ${outputPath}`)
    console.log(`Total rows: ${result.rows.length}`)
    console.log(`Total columns: ${columns.length}`)
    console.log('\nColumns:')
    columns.forEach((col, i) => console.log(`  ${i + 1}. ${col}`))
    
  } catch (error) {
    console.error('Error exporting CSV:', error)
  } finally {
    await Database.close()
  }
}

exportAiInsightsCSV()
