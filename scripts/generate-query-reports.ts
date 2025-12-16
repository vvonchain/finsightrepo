/**
 * Query Report Generator
 * Runs all 50 test queries in Pro mode and generates individual markdown report files
 * Each report includes: SQL code, Pro mode response, and first 5 records of evidence data
 * 
 * Usage: npx ts-node scripts/generate-query-reports.ts
 * 
 * AUTHENTICATION: Uses dev mode bypass (x-test-mode header)
 */

import * as fs from 'fs'
import * as path from 'path'
import { authenticateForTests, authenticatedFetch, type AuthSession } from './test-auth-helper'

interface TestQuery {
  id: number
  category: string
  query: string
  persona: 'quick' | 'pro'
  expectedContext: string[]
  criticalElements: string[]
}

interface QueryReport {
  queryId: number
  category: string
  query: string
  persona: string
  sqlCode: string | null
  proModeResponse: string
  evidenceData: any[] | null
  evidenceDescription: string
  executionTimeMs: number
  timestamp: string
  error: string | null
}

const TEST_QUERIES: TestQuery[] = [
  // === HFM Entity Queries (10) ===
  {
    id: 1,
    category: 'HFM Entity',
    query: 'What is our total spend for LEAsheville?',
    persona: 'pro',
    expectedContext: ['LEAsheville', 'total spend', 'amount'],
    criticalElements: ['entity name', 'spend figure', 'time period']
  },
  {
    id: 2,
    category: 'HFM Entity',
    query: 'Show me spending trends for LEAsheville over the past 2 years',
    persona: 'pro',
    expectedContext: ['LEAsheville', '2023', '2024', 'trends', 'year-over-year'],
    criticalElements: ['time series', 'growth rate', 'monthly/quarterly breakdown']
  },
  {
    id: 3,
    category: 'HFM Entity',
    query: 'Compare spending between LEAsheville and other entities',
    persona: 'pro',
    expectedContext: ['LEAsheville', 'comparison', 'entities'],
    criticalElements: ['multiple entities', 'comparison metrics', 'rankings']
  },
  {
    id: 4,
    category: 'HFM Entity',
    query: 'What are the top cost centers in LEAsheville?',
    persona: 'pro',
    expectedContext: ['LEAsheville', 'cost center', 'ranking'],
    criticalElements: ['cost center names', 'spend amounts', 'top N']
  },
  {
    id: 5,
    category: 'HFM Entity',
    query: 'Break down LEAsheville spending by HFM cost group',
    persona: 'pro',
    expectedContext: ['LEAsheville', 'cost group', 'breakdown', 'G&A', 'COGS'],
    criticalElements: ['cost group hierarchy', 'percentages', 'amounts']
  },
  {
    id: 6,
    category: 'HFM Entity',
    query: 'Show LEAsheville spending by commodity category',
    persona: 'pro',
    expectedContext: ['LEAsheville', 'commodity', 'category'],
    criticalElements: ['commodity names', 'spend by category', 'top commodities']
  },
  {
    id: 7,
    category: 'HFM Entity',
    query: 'Which suppliers does LEAsheville use most?',
    persona: 'pro',
    expectedContext: ['LEAsheville', 'supplier', 'top suppliers'],
    criticalElements: ['supplier names', 'spend amounts', 'transaction counts']
  },
  {
    id: 8,
    category: 'HFM Entity',
    query: 'What is the monthly spending pattern for LEAsheville in 2024?',
    persona: 'pro',
    expectedContext: ['LEAsheville', '2024', 'monthly', 'pattern'],
    criticalElements: ['12 months data', 'trends', 'seasonality']
  },
  {
    id: 9,
    category: 'HFM Entity',
    query: 'What is LEAsheville spending on Manufacturing Overhead?',
    persona: 'pro',
    expectedContext: ['LEAsheville', 'Manufacturing Overhead', 'spend'],
    criticalElements: ['entity name', 'cost group', 'spend amount']
  },
  {
    id: 10,
    category: 'HFM Entity',
    query: 'Analyze Q1 2024 spending for LEAsheville compared to Q1 2023',
    persona: 'pro',
    expectedContext: ['LEAsheville', 'Q1 2024', 'Q1 2023', 'comparison'],
    criticalElements: ['quarterly totals', 'YoY change', 'variance analysis']
  },

  // === HFM Cost Group Queries (8) ===
  {
    id: 11,
    category: 'HFM Cost Group',
    query: 'What is our total Manufacturing Overhead spending?',
    persona: 'pro',
    expectedContext: ['Manufacturing Overhead', 'total spend'],
    criticalElements: ['cost group total', 'time period', 'amount']
  },
  {
    id: 12,
    category: 'HFM Cost Group',
    query: 'Compare Manufacturing Overhead spending between 2023 and 2024',
    persona: 'pro',
    expectedContext: ['Manufacturing Overhead', '2023', '2024', 'comparison'],
    criticalElements: ['YoY growth', 'absolute change', 'percentage change']
  },
  {
    id: 13,
    category: 'HFM Cost Group',
    query: 'Show Service Overhead spending by entity',
    persona: 'pro',
    expectedContext: ['Service Overhead', 'entity', 'breakdown'],
    criticalElements: ['entity list', 'Service Overhead per entity', 'rankings']
  },
  {
    id: 14,
    category: 'HFM Cost Group',
    query: 'What percentage of our total spend is Manufacturing Overhead vs Service Overhead?',
    persona: 'pro',
    expectedContext: ['Manufacturing Overhead', 'Service Overhead', 'percentage', 'split'],
    criticalElements: ['Manufacturing %', 'Service %', 'total spend']
  },
  {
    id: 15,
    category: 'HFM Cost Group',
    query: 'Show monthly Manufacturing Overhead trends for 2024',
    persona: 'pro',
    expectedContext: ['Manufacturing Overhead', '2024', 'monthly', 'trends'],
    criticalElements: ['12 months', 'trend line', 'growth rate']
  },
  {
    id: 16,
    category: 'HFM Cost Group',
    query: 'Which accounts contribute most to Manufacturing Overhead spending?',
    persona: 'pro',
    expectedContext: ['Manufacturing Overhead', 'accounts', 'top contributors'],
    criticalElements: ['account names', 'spend amounts', 'percentages']
  },
  {
    id: 17,
    category: 'HFM Cost Group',
    query: 'Analyze R&D spending by supplier',
    persona: 'pro',
    expectedContext: ['R&D', 'supplier', 'analysis'],
    criticalElements: ['supplier names', 'R&D amounts', 'supplier concentration']
  },
  {
    id: 18,
    category: 'HFM Cost Group',
    query: 'What is the quarterly breakdown of Manufacturing Overhead for 2024?',
    persona: 'pro',
    expectedContext: ['Manufacturing Overhead', '2024', 'quarterly'],
    criticalElements: ['Q1-Q4 amounts', 'quarterly trends', 'total']
  },

  // === HFM Account Queries (6) ===
  {
    id: 19,
    category: 'HFM Account',
    query: 'Show spending for Professional Services account',
    persona: 'pro',
    expectedContext: ['Professional Services', 'account', 'spending'],
    criticalElements: ['account total', 'time period', 'suppliers']
  },
  {
    id: 20,
    category: 'HFM Account',
    query: 'What are our top 5 accounts by spend?',
    persona: 'pro',
    expectedContext: ['top 5', 'accounts', 'ranking'],
    criticalElements: ['5 account names', 'spend amounts', 'rankings']
  },
  {
    id: 21,
    category: 'HFM Account',
    query: 'Compare Professional Services spending 2023 vs 2024',
    persona: 'pro',
    expectedContext: ['Professional Services', '2023', '2024', 'comparison'],
    criticalElements: ['2023 total', '2024 total', 'YoY change']
  },
  {
    id: 22,
    category: 'HFM Account',
    query: 'Show me all accounts under Manufacturing Overhead cost group',
    persona: 'pro',
    expectedContext: ['accounts', 'Manufacturing Overhead', 'list'],
    criticalElements: ['account list', 'spend by account', 'hierarchy']
  },
  {
    id: 23,
    category: 'HFM Account',
    query: 'Which account has the highest growth rate in 2024?',
    persona: 'pro',
    expectedContext: ['account', 'growth rate', '2024'],
    criticalElements: ['account name', 'growth percentage', 'absolute growth']
  },
  {
    id: 24,
    category: 'HFM Account',
    query: 'Break down Professional Services by supplier',
    persona: 'pro',
    expectedContext: ['Professional Services', 'supplier', 'breakdown'],
    criticalElements: ['supplier names', 'amounts', 'percentages']
  },

  // === Cost Center Queries (4) ===
  {
    id: 25,
    category: 'Cost Center',
    query: 'What are our top cost centers by spend?',
    persona: 'pro',
    expectedContext: ['cost center', 'top', 'ranking'],
    criticalElements: ['cost center codes', 'spend amounts', 'rankings']
  },
  {
    id: 26,
    category: 'Cost Center',
    query: 'Show spending for cost center 1000',
    persona: 'pro',
    expectedContext: ['cost center', '1000', 'spending'],
    criticalElements: ['cost center total', 'breakdown', 'time period']
  },
  {
    id: 27,
    category: 'Cost Center',
    query: 'Compare cost center spending across entities',
    persona: 'pro',
    expectedContext: ['cost center', 'entities', 'comparison'],
    criticalElements: ['multiple entities', 'cost center breakdown', 'comparison']
  },
  {
    id: 28,
    category: 'Cost Center',
    query: 'Which cost centers have the most suppliers?',
    persona: 'pro',
    expectedContext: ['cost center', 'supplier count', 'diversity'],
    criticalElements: ['cost center names', 'supplier counts', 'rankings']
  },

  // === GL Code Queries (3) ===
  {
    id: 29,
    category: 'GL Code',
    query: 'Show spending by GL account code',
    persona: 'pro',
    expectedContext: ['GL code', 'spending', 'breakdown'],
    criticalElements: ['GL codes', 'amounts', 'descriptions']
  },
  {
    id: 30,
    category: 'GL Code',
    query: 'What is the top GL code by spend in 2024?',
    persona: 'pro',
    expectedContext: ['GL code', 'top', '2024'],
    criticalElements: ['GL code', 'amount', 'ranking']
  },
  {
    id: 31,
    category: 'GL Code',
    query: 'Analyze GL code 61200 spending over time',
    persona: 'pro',
    expectedContext: ['GL code', '61200', 'trends', 'time series'],
    criticalElements: ['GL code name', 'monthly data', 'trends']
  },

  // === Commodity Queries (5) ===
  {
    id: 32,
    category: 'Commodity',
    query: 'What are our top commodities by spend?',
    persona: 'pro',
    expectedContext: ['commodity', 'top', 'ranking'],
    criticalElements: ['commodity names', 'spend amounts', 'top N']
  },
  {
    id: 33,
    category: 'Commodity',
    query: 'Show Professional Services commodity spending',
    persona: 'pro',
    expectedContext: ['Professional Services', 'commodity', 'spending'],
    criticalElements: ['commodity total', 'suppliers', 'breakdown']
  },
  {
    id: 34,
    category: 'Commodity',
    query: 'Compare commodity spending 2023 vs 2024',
    persona: 'pro',
    expectedContext: ['commodity', '2023', '2024', 'comparison'],
    criticalElements: ['commodity list', 'YoY changes', 'growth rates']
  },
  {
    id: 35,
    category: 'Commodity',
    query: 'Which commodities have the most suppliers?',
    persona: 'pro',
    expectedContext: ['commodity', 'supplier diversity', 'count'],
    criticalElements: ['commodity names', 'supplier counts', 'fragmentation']
  },
  {
    id: 36,
    category: 'Commodity',
    query: 'Show monthly trends for IT Services commodity',
    persona: 'pro',
    expectedContext: ['IT Services', 'commodity', 'monthly', 'trends'],
    criticalElements: ['12 months', 'IT Services total', 'trend analysis']
  },

  // === Supplier Queries (6) ===
  {
    id: 37,
    category: 'Supplier',
    query: 'Who are our top 10 suppliers?',
    persona: 'pro',
    expectedContext: ['top 10', 'supplier', 'ranking'],
    criticalElements: ['10 supplier names', 'spend amounts', 'rankings']
  },
  {
    id: 38,
    category: 'Supplier',
    query: 'Show spending with Accenture',
    persona: 'pro',
    expectedContext: ['Accenture', 'supplier', 'spending'],
    criticalElements: ['Accenture total', 'time period', 'commodities']
  },
  {
    id: 39,
    category: 'Supplier',
    query: 'Analyze supplier diversity by commodity',
    persona: 'pro',
    expectedContext: ['supplier diversity', 'commodity', 'fragmentation'],
    criticalElements: ['commodity list', 'supplier counts', 'concentration metrics']
  },
  {
    id: 40,
    category: 'Supplier',
    query: 'Which suppliers serve multiple entities?',
    persona: 'pro',
    expectedContext: ['supplier', 'multiple entities', 'cross-entity'],
    criticalElements: ['supplier names', 'entity count', 'consolidation opportunity']
  },
  {
    id: 41,
    category: 'Supplier',
    query: 'Show supplier consolidation opportunities',
    persona: 'pro',
    expectedContext: ['consolidation', 'supplier', 'opportunity', 'savings'],
    criticalElements: ['fragmented commodities', 'supplier counts', 'savings potential']
  },
  {
    id: 42,
    category: 'Supplier',
    query: 'Compare top suppliers 2023 vs 2024',
    persona: 'pro',
    expectedContext: ['supplier', '2023', '2024', 'comparison', 'top suppliers'],
    criticalElements: ['supplier rankings', 'YoY changes', 'market share shifts']
  },

  // === Temporal/Trend Queries (4) ===
  {
    id: 43,
    category: 'Temporal Trends',
    query: 'Show year-over-year spending comparison',
    persona: 'pro',
    expectedContext: ['YoY', 'comparison', '2023', '2024'],
    criticalElements: ['2023 total', '2024 total', 'growth rate']
  },
  {
    id: 44,
    category: 'Temporal Trends',
    query: 'Analyze quarterly spending trends for 2024',
    persona: 'pro',
    expectedContext: ['quarterly', '2024', 'trends', 'Q1-Q4'],
    criticalElements: ['Q1-Q4 totals', 'QoQ growth', 'seasonality']
  },
  {
    id: 45,
    category: 'Temporal Trends',
    query: 'What was our spending growth rate in Q2 2024?',
    persona: 'pro',
    expectedContext: ['Q2 2024', 'growth rate', 'comparison'],
    criticalElements: ['Q2 2024 total', 'Q2 2023 comparison', 'growth %']
  },
  {
    id: 46,
    category: 'Temporal Trends',
    query: 'Show monthly spending trends for the past year',
    persona: 'pro',
    expectedContext: ['monthly', 'trends', '12 months', 'time series'],
    criticalElements: ['12 months data', 'trend line', 'MoM changes']
  },

  // === Insight-Related Queries (4) ===
  {
    id: 47,
    category: 'Insights',
    query: 'Tell me about Insight #1',
    persona: 'pro',
    expectedContext: ['Insight #1', 'Professional Services', 'savings'],
    criticalElements: ['insight title', 'savings amount', 'summary']
  },
  {
    id: 48,
    category: 'Insights',
    query: 'Show me the evidence for Professional Services Rationalization',
    persona: 'pro',
    expectedContext: ['Professional Services', 'evidence', 'transactions'],
    criticalElements: ['transaction count', 'baseline', 'savings calculation']
  },
  {
    id: 49,
    category: 'Insights',
    query: 'What savings opportunities do we have?',
    persona: 'pro',
    expectedContext: ['savings', 'opportunities', 'insights'],
    criticalElements: ['insight list', 'total savings', 'categories']
  },
  {
    id: 50,
    category: 'Insights',
    query: 'Analyze the validation for Insight #1',
    persona: 'pro',
    expectedContext: ['Insight #1', 'validation', 'evidence', 'business rules'],
    criticalElements: ['validation framework', 'confidence score', 'evidence quality']
  }
]

const OUTPUT_DIR = 'query-reports'
const DELAY_BETWEEN_QUERIES = 2000 // 2 seconds between queries to avoid rate limiting

async function runQueryAndCapture(query: TestQuery, session: AuthSession): Promise<QueryReport> {
  const startTime = Date.now()
  
  try {
    console.log(`\n📊 Running Query #${query.id}: ${query.query}`)
    
    const response = await authenticatedFetch('http://localhost:5000/api/chat/analyst', session, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: query.query,
        mode: 'pro', // Always use Pro mode for comprehensive reports
        conversationId: `report-${query.id}-${Date.now()}`
      })
    })

    const executionTimeMs = Date.now() - startTime

    if (!response.ok) {
      const errorBody = await response.text()
      throw new Error(`HTTP ${response.status}: ${response.statusText}\n${errorBody}`)
    }

    const reader = response.body?.getReader()
    if (!reader) {
      throw new Error('No response body')
    }

    let fullResponse = ''
    let sqlCode: string | null = null
    let evidenceData: any[] | null = null
    const decoder = new TextDecoder()

    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      
      const chunk = decoder.decode(value, { stream: true })
      const lines = chunk.split('\n')
      
      for (const line of lines) {
        if (line.startsWith('0:')) {
          try {
            const content = line.slice(2)
            const parsed = JSON.parse(content)
            if (typeof parsed === 'string') {
              fullResponse += parsed
            }
          } catch (e) {
            // Skip invalid JSON
          }
        } else if (line.startsWith('data: ')) {
          const data = line.slice(6)
          if (data === '[DONE]') continue
          
          try {
            const parsed = JSON.parse(data)
            
            // Capture text content
            if (parsed.type === 'text' && parsed.content) {
              fullResponse += parsed.content
            } else if (parsed.type === 'final' && parsed.answer) {
              if (!fullResponse || fullResponse.length < 50) {
                fullResponse = parsed.answer
              }
            }
            
            // Capture SQL artifact
            if (parsed.type === 'artifact' && parsed.artifactType === 'sql') {
              sqlCode = parsed.content?.query || null
            }
            
            // Capture table/evidence data artifact
            if (parsed.type === 'artifact' && parsed.artifactType === 'table') {
              evidenceData = parsed.content?.data || parsed.content?.rows || null
            }
            
            // Capture data events (alternative source for evidence)
            if (parsed.type === 'data' && parsed.content) {
              if (!evidenceData && Array.isArray(parsed.content)) {
                evidenceData = parsed.content
              }
            }
          } catch (e) {
            // Skip invalid JSON
          }
        }
      }
    }

    // Generate evidence description
    let evidenceDescription = 'No evidence data captured'
    if (evidenceData && evidenceData.length > 0) {
      const recordCount = evidenceData.length
      const first5 = evidenceData.slice(0, 5)
      const columns = Object.keys(first5[0] || {})
      evidenceDescription = `${recordCount} records returned with columns: ${columns.join(', ')}`
    }

    return {
      queryId: query.id,
      category: query.category,
      query: query.query,
      persona: 'pro',
      sqlCode,
      proModeResponse: fullResponse,
      evidenceData: evidenceData?.slice(0, 5) || null, // First 5 records only
      evidenceDescription,
      executionTimeMs,
      timestamp: new Date().toISOString(),
      error: null
    }

  } catch (error) {
    const executionTimeMs = Date.now() - startTime
    return {
      queryId: query.id,
      category: query.category,
      query: query.query,
      persona: 'pro',
      sqlCode: null,
      proModeResponse: '',
      evidenceData: null,
      evidenceDescription: 'Error occurred',
      executionTimeMs,
      timestamp: new Date().toISOString(),
      error: error instanceof Error ? error.message : String(error)
    }
  }
}

function formatEvidenceTable(data: any[]): string {
  if (!data || data.length === 0) return '*No evidence data available*'
  
  const columns = Object.keys(data[0])
  
  // Create markdown table header
  let table = '| ' + columns.join(' | ') + ' |\n'
  table += '| ' + columns.map(() => '---').join(' | ') + ' |\n'
  
  // Add data rows (first 5)
  for (const row of data.slice(0, 5)) {
    const values = columns.map(col => {
      const val = row[col]
      if (val === null || val === undefined) return '-'
      if (typeof val === 'number') {
        // Format numbers with commas and 2 decimal places for currency
        if (Math.abs(val) >= 1000) {
          return val.toLocaleString('en-US', { maximumFractionDigits: 2 })
        }
        return val.toString()
      }
      // Truncate long strings
      const str = String(val)
      return str.length > 50 ? str.substring(0, 47) + '...' : str
    })
    table += '| ' + values.join(' | ') + ' |\n'
  }
  
  return table
}

function generateMarkdownReport(report: QueryReport): string {
  const statusEmoji = report.error ? '❌' : '✅'
  
  let markdown = `# Query Report #${report.queryId}

**Generated:** ${report.timestamp}  
**Status:** ${statusEmoji} ${report.error ? 'Error' : 'Success'}  
**Execution Time:** ${report.executionTimeMs}ms

---

## Query Information

| Field | Value |
|-------|-------|
| **Query ID** | ${report.queryId} |
| **Category** | ${report.category} |
| **Persona** | ${report.persona} |

### User Question
> ${report.query}

---

## SQL Code

${report.sqlCode ? '```sql\n' + report.sqlCode + '\n```' : '*No SQL code captured*'}

---

## Pro Mode Response

${report.proModeResponse || '*No response captured*'}

---

## Evidence Data

**Summary:** ${report.evidenceDescription}

### First 5 Records

${formatEvidenceTable(report.evidenceData || [])}

---

${report.error ? `## Error Details\n\n\`\`\`\n${report.error}\n\`\`\`\n\n---\n` : ''}

*Report generated by FinSight Query Report Generator*
`

  return markdown
}

function generateIndexMarkdown(reports: QueryReport[]): string {
  const successful = reports.filter(r => !r.error).length
  const failed = reports.filter(r => r.error).length
  
  const byCategory = reports.reduce((acc, r) => {
    if (!acc[r.category]) acc[r.category] = []
    acc[r.category].push(r)
    return acc
  }, {} as Record<string, QueryReport[]>)

  let markdown = `# FinSight Query Reports Index

**Generated:** ${new Date().toISOString()}  
**Total Queries:** ${reports.length}  
**Successful:** ${successful} ✅  
**Failed:** ${failed} ❌

---

## Summary Statistics

| Metric | Value |
|--------|-------|
| Total Queries | ${reports.length} |
| Successful | ${successful} |
| Failed | ${failed} |
| Success Rate | ${((successful / reports.length) * 100).toFixed(1)}% |
| Avg Execution Time | ${Math.round(reports.reduce((sum, r) => sum + r.executionTimeMs, 0) / reports.length)}ms |

---

## Queries by Category

`

  for (const [category, categoryReports] of Object.entries(byCategory)) {
    markdown += `### ${category}\n\n`
    markdown += `| # | Query | Status | Time | SQL | Evidence |\n`
    markdown += `|---|-------|--------|------|-----|----------|\n`
    
    for (const report of categoryReports) {
      const status = report.error ? '❌' : '✅'
      const hasSql = report.sqlCode ? '✓' : '-'
      const hasEvidence = report.evidenceData && report.evidenceData.length > 0 ? `${report.evidenceData.length} rows` : '-'
      const queryShort = report.query.length > 50 ? report.query.substring(0, 47) + '...' : report.query
      
      markdown += `| [${report.queryId}](./query-${String(report.queryId).padStart(2, '0')}.md) | ${queryShort} | ${status} | ${report.executionTimeMs}ms | ${hasSql} | ${hasEvidence} |\n`
    }
    
    markdown += '\n'
  }

  markdown += `---

## All Reports

| # | Category | Query | Status | SQL | Evidence | Time |
|---|----------|-------|--------|-----|----------|------|
`

  for (const report of reports.sort((a, b) => a.queryId - b.queryId)) {
    const status = report.error ? '❌' : '✅'
    const hasSql = report.sqlCode ? '✓' : '-'
    const hasEvidence = report.evidenceData && report.evidenceData.length > 0 ? `${report.evidenceData.length}` : '-'
    const queryShort = report.query.length > 40 ? report.query.substring(0, 37) + '...' : report.query
    
    markdown += `| [${report.queryId}](./query-${String(report.queryId).padStart(2, '0')}.md) | ${report.category} | ${queryShort} | ${status} | ${hasSql} | ${hasEvidence} | ${report.executionTimeMs}ms |\n`
  }

  markdown += `
---

*Index generated by FinSight Query Report Generator*
`

  return markdown
}

async function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms))
}

async function main() {
  console.log('🚀 FinSight Query Report Generator')
  console.log('=' .repeat(50))
  console.log(`📋 Running ${TEST_QUERIES.length} queries in Pro mode`)
  console.log(`📁 Output directory: ${OUTPUT_DIR}`)
  console.log('')

  // Ensure output directory exists
  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true })
    console.log(`📂 Created output directory: ${OUTPUT_DIR}`)
  }

  // Authenticate
  const session = await authenticateForTests()
  console.log(`🔐 Authenticated as: ${session.email}`)
  console.log('')

  const reports: QueryReport[] = []
  
  for (let i = 0; i < TEST_QUERIES.length; i++) {
    const query = TEST_QUERIES[i]
    
    console.log(`\n[${i + 1}/${TEST_QUERIES.length}] Processing Query #${query.id}...`)
    
    const report = await runQueryAndCapture(query, session)
    reports.push(report)
    
    // Write individual report file
    const filename = `query-${String(query.id).padStart(2, '0')}.md`
    const filepath = path.join(OUTPUT_DIR, filename)
    const markdown = generateMarkdownReport(report)
    fs.writeFileSync(filepath, markdown)
    
    const status = report.error ? '❌ Error' : '✅ Success'
    const sqlStatus = report.sqlCode ? '✓ SQL' : '✗ SQL'
    const evidenceStatus = report.evidenceData ? `✓ ${report.evidenceData.length} rows` : '✗ Evidence'
    
    console.log(`   ${status} | ${sqlStatus} | ${evidenceStatus} | ${report.executionTimeMs}ms`)
    console.log(`   📄 Written: ${filename}`)
    
    // Delay between queries
    if (i < TEST_QUERIES.length - 1) {
      await sleep(DELAY_BETWEEN_QUERIES)
    }
  }

  // Generate index file
  const indexFilepath = path.join(OUTPUT_DIR, 'index.md')
  const indexMarkdown = generateIndexMarkdown(reports)
  fs.writeFileSync(indexFilepath, indexMarkdown)
  console.log(`\n📋 Index written: index.md`)

  // Generate JSON summary
  const jsonFilepath = path.join(OUTPUT_DIR, 'reports-summary.json')
  const jsonSummary = {
    generatedAt: new Date().toISOString(),
    totalQueries: reports.length,
    successful: reports.filter(r => !r.error).length,
    failed: reports.filter(r => r.error).length,
    reports: reports.map(r => ({
      queryId: r.queryId,
      category: r.category,
      query: r.query,
      hasSql: !!r.sqlCode,
      hasEvidence: !!(r.evidenceData && r.evidenceData.length > 0),
      evidenceRowCount: r.evidenceData?.length || 0,
      executionTimeMs: r.executionTimeMs,
      error: r.error
    }))
  }
  fs.writeFileSync(jsonFilepath, JSON.stringify(jsonSummary, null, 2))
  console.log(`📊 Summary written: reports-summary.json`)

  // Final summary
  console.log('\n' + '=' .repeat(50))
  console.log('📊 GENERATION COMPLETE')
  console.log('=' .repeat(50))
  console.log(`✅ Successful: ${reports.filter(r => !r.error).length}`)
  console.log(`❌ Failed: ${reports.filter(r => r.error).length}`)
  console.log(`📁 Reports saved to: ${OUTPUT_DIR}/`)
  console.log(`📋 Total files: ${reports.length + 2} (${reports.length} reports + index + summary)`)
  
  const avgTime = Math.round(reports.reduce((sum, r) => sum + r.executionTimeMs, 0) / reports.length)
  console.log(`⏱️  Average execution time: ${avgTime}ms`)
  
  const withSql = reports.filter(r => r.sqlCode).length
  const withEvidence = reports.filter(r => r.evidenceData && r.evidenceData.length > 0).length
  console.log(`📊 With SQL code: ${withSql}/${reports.length}`)
  console.log(`📊 With evidence data: ${withEvidence}/${reports.length}`)
}

main().catch(console.error)
