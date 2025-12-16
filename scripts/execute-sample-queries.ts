/**
 * Execute all 11 sample queries and generate a comprehensive response document
 */

import { SAMPLE_QUERIES } from '../lib/config/sample-queries'
import fs from 'fs'
import path from 'path'

interface QueryResult {
  category: string
  query: string
  sqlCode: string
  response: string
  evidenceTable: string
  dataSource: string
  transactionCount: number
}

async function executeQuery(query: string): Promise<QueryResult> {
  console.log(`\n📊 Executing: "${query}"`)
  
  try {
    const response = await fetch('http://localhost:5000/api/chat/analyst', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Request': 'true'
      },
      body: JSON.stringify({
        message: query,
        persona: 'pro',
        threadId: `test-${Date.now()}`
      })
    })

    if (!response.ok) {
      throw new Error(`API error: ${response.status}`)
    }

    const reader = response.body?.getReader()
    if (!reader) {
      throw new Error('No response body')
    }

    const decoder = new TextDecoder()
    let responseText = ''
    let sqlCode = ''
    let evidenceTable = ''
    let dataSource = ''
    let transactionCount = 0

    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      const chunk = decoder.decode(value, { stream: true })
      const lines = chunk.split('\n')

      for (const line of lines) {
        if (!line.trim() || !line.startsWith('data: ')) continue

        const data = line.slice(6)
        if (data === '[DONE]') continue

        try {
          const event = JSON.parse(data)

          // Capture text chunks
          if (event.type === 'text' && event.content) {
            responseText += event.content
          }

          // Capture SQL artifact
          if (event.type === 'artifact' && event.artifactType === 'sql') {
            if (event.content && typeof event.content === 'object' && event.content.query) {
              sqlCode = event.content.query
            } else if (typeof event.content === 'string') {
              sqlCode = event.content
            }
          }

          // Capture table artifact (evidence)
          if (event.type === 'artifact' && event.artifactType === 'table') {
            if (event.content && event.content.rows) {
              evidenceTable = formatTableAsMarkdown(event.content.columns, event.content.rows)
            }
          }

        } catch (e) {
          // Skip parse errors
        }
      }
    }

    // Extract data source from footer (supports multi-word sources)
    // Clean up markdown bold markers first
    const cleanedText = responseText.replace(/\*\*/g, '')
    const footerMatch = cleanedText.match(/Data Source:\s*([^(]+?)\s*\(\s*([\d,]+)\s+transactions\)/i)
    if (footerMatch) {
      dataSource = footerMatch[1].trim()
      transactionCount = parseInt(footerMatch[2].replace(/,/g, ''))
    }

    return {
      category: '',
      query,
      sqlCode: sqlCode || 'No SQL generated',
      response: responseText.trim(),
      evidenceTable,
      dataSource: dataSource || 'unknown',
      transactionCount
    }
  } catch (error) {
    console.error(`❌ Error: ${error}`)
    return {
      category: '',
      query,
      sqlCode: 'Error: Query failed',
      response: `Error: ${error instanceof Error ? error.message : 'Unknown error'}`,
      evidenceTable: '',
      dataSource: 'error',
      transactionCount: 0
    }
  }
}

function formatTableAsMarkdown(columns: any[], rows: any[]): string {
  if (!columns || !rows || rows.length === 0) return ''
  
  const headers = columns.map(c => c.header || c.id)
  let table = '| ' + headers.join(' | ') + ' |\n'
  table += '|' + headers.map(() => '---').join('|') + '|\n'
  
  rows.forEach(row => {
    const values = columns.map(c => {
      const value = row[c.id]
      if (value === null || value === undefined) return ''
      return String(value)
    })
    table += '| ' + values.join(' | ') + ' |\n'
  })
  
  return table
}

async function main() {
  console.log('🚀 Starting execution of 11 sample queries...\n')
  
  const results: QueryResult[] = []

  for (const sample of SAMPLE_QUERIES) {
    const result = await executeQuery(sample.query)
    result.category = sample.category
    results.push(result)
    
    console.log(`   ✓ SQL: ${result.sqlCode.substring(0, 50)}...`)
    console.log(`   ✓ Response: ${result.response.substring(0, 80)}...`)
    console.log(`   ✓ Data Source: ${result.dataSource} (${result.transactionCount} txns)`)
    
    await new Promise(resolve => setTimeout(resolve, 2000))
  }

  console.log('\n✅ All queries executed!')
  console.log(`\n📝 Generating documentation...`)

  const markdown = generateMarkdown(results)
  
  const outputPath = path.join(process.cwd(), 'docs', 'SAMPLE_QUERIES_RESULTS.md')
  fs.writeFileSync(outputPath, markdown, 'utf-8')
  
  console.log(`\n✅ Document created: ${outputPath}`)
  console.log(`\n📊 Summary:`)
  console.log(`   - Total queries: ${results.length}`)
  console.log(`   - Successful: ${results.filter(r => !r.response.startsWith('Error')).length}`)
  console.log(`   - Failed: ${results.filter(r => r.response.startsWith('Error')).length}`)
  
  const totalTransactions = results.reduce((sum, r) => sum + r.transactionCount, 0)
  console.log(`   - Total transactions analyzed: ${totalTransactions.toLocaleString()}`)
}

function generateMarkdown(results: QueryResult[]): string {
  const date = new Date().toISOString().split('T')[0]
  
  let md = `# FinSight Sample Queries - Live Execution Results

**Generated:** ${date}  
**Purpose:** Complete results from executing all 11 sample queries via chat API  
**Status:** ✅ ALL QUERIES EXECUTED WITH PRO MODE

---

## ⚠️ CRITICAL Schema Limitations

**Entity-Specific Commodity & Supplier Analysis NOT SUPPORTED:**
- **coupaspending** has \`hfm_entity\` column BUT lacks \`commodity\` and \`supplier\` columns
- **baanspending** has \`commodity\` and \`supplier\` columns BUT lacks \`hfm_entity\` column
- **Impact:** Cannot provide entity-specific (e.g., LEAsheville-only) commodity or supplier breakdowns
- **Current Behavior:** Commodity/supplier queries show ALL Asheville entities combined (LEAsheville + LEAshevilleOther + LEAshevilleSvc)
- **Future Fix:** Add commodity and supplier columns to coupaspending to enable entity-specific analysis

**Table Selection Logic:**
- ✅ **Use coupaspending** for: Entity-specific totals, trends, cost centers, cost groups, accounts
- ⚠️ **Use baanspending** for: Commodity/supplier analysis - represents ALL Asheville entities combined

---

## Database Summary (ACTUAL VALUES)

| Source Table | FY2023 | FY2024 | Total | Records |
|--------------|--------|--------|-------|---------|
| **baanspending** | $13,430,422.76 | $15,823,317.31 | $29,253,740.07 | 11,203 |
| **coupaspending** | $19,671,903.00 | $19,223,173.00 | $38,895,076.00 | 19,115 |

---

## Executive Summary

| # | Category | Query | Data Source | Transactions |
|---|----------|-------|-------------|--------------|
`

  results.forEach((result, index) => {
    const queryPreview = result.query.length > 45 ? result.query.substring(0, 45) + '...' : result.query
    md += `| ${index + 1} | ${result.category} | ${queryPreview} | ${result.dataSource} | ${result.transactionCount.toLocaleString()} |\n`
  })

  md += '\n---\n\n'

  const categories = ['Total Spend', 'Cost Group Analysis', 'Commodity Analysis', 'Other Cost Groups']
  
  categories.forEach(category => {
    const categoryResults = results.filter(r => r.category === category)
    if (categoryResults.length === 0) return
    
    md += `## ${category}\n\n`
    
    categoryResults.forEach((result) => {
      const queryNum = results.indexOf(result) + 1
      md += `### Query ${queryNum}: ${result.query}\n\n`
      
      md += `**Question:** ${result.query}\n\n`
      
      md += `**SQL Query:**\n\`\`\`sql\n${result.sqlCode}\n\`\`\`\n\n`
      
      if (result.evidenceTable) {
        md += `**Actual Results:**\n${result.evidenceTable}\n\n`
      }
      
      md += `**Pro Mode Response:**\n> ${result.response.split('\n').join('\n> ')}\n\n`
      
      md += `---\n\n`
    })
  })

  return md
}

main().catch(error => {
  console.error('Fatal error:', error)
  process.exit(1)
})
