/**
 * Generate Comprehensive 50-Query Analysis Report
 * Captures SQL code, evidence data, and generates markdown report
 */

import fs from 'fs'

const TEST_QUERIES = [
  { id: 1, category: 'HFM Entity', query: 'What is our total spend for LEAsheville?', persona: 'quick' },
  { id: 2, category: 'HFM Entity', query: 'Show me spending trends for LEAsheville over the past 2 years', persona: 'pro' },
  { id: 3, category: 'HFM Entity', query: 'Compare spending between LEAsheville and other entities', persona: 'quick' },
  { id: 4, category: 'HFM Entity', query: 'What are the top cost centers in LEAsheville?', persona: 'quick' },
  { id: 5, category: 'HFM Entity', query: 'Break down LEAsheville spending by HFM cost group', persona: 'pro' },
  { id: 6, category: 'HFM Entity', query: 'Show LEAsheville spending by commodity category', persona: 'quick' },
  { id: 7, category: 'HFM Entity', query: 'Which suppliers does LEAsheville use most?', persona: 'quick' },
  { id: 8, category: 'HFM Entity', query: 'What is the monthly spending pattern for LEAsheville in 2024?', persona: 'pro' },
  { id: 9, category: 'HFM Entity', query: 'What is LEAsheville spending on Manufacturing Overhead?', persona: 'quick' },
  { id: 10, category: 'HFM Entity', query: 'Analyze Q1 2024 spending for LEAsheville compared to Q1 2023', persona: 'pro' },
  { id: 11, category: 'HFM Cost Group', query: 'What is our total Manufacturing Overhead spending?', persona: 'quick' },
  { id: 12, category: 'HFM Cost Group', query: 'Compare Manufacturing Overhead spending between 2023 and 2024', persona: 'pro' },
  { id: 13, category: 'HFM Cost Group', query: 'Show Service Overhead spending by entity', persona: 'quick' },
  { id: 14, category: 'HFM Cost Group', query: 'What percentage of our total spend is Manufacturing Overhead vs Service Overhead?', persona: 'quick' },
  { id: 15, category: 'HFM Cost Group', query: 'Show monthly Manufacturing Overhead trends for 2024', persona: 'pro' },
  { id: 16, category: 'HFM Cost Group', query: 'Which accounts contribute most to Manufacturing Overhead spending?', persona: 'quick' },
  { id: 17, category: 'HFM Cost Group', query: 'Analyze R&D spending by supplier', persona: 'pro' },
  { id: 18, category: 'HFM Cost Group', query: 'What is the quarterly breakdown of Manufacturing Overhead for 2024?', persona: 'quick' },
  { id: 19, category: 'FIM Account', query: 'Show spending for Professional Services account', persona: 'quick' },
  { id: 20, category: 'FIM Account', query: 'What are our top 5 accounts by spend?', persona: 'quick' },
  { id: 21, category: 'FIM Account', query: 'Compare Professional Services spending 2023 vs 2024', persona: 'pro' },
  { id: 22, category: 'FIM Account', query: 'Show me all accounts under Manufacturing Overhead cost group', persona: 'quick' },
  { id: 23, category: 'FIM Account', query: 'Which account has the highest growth rate in 2024?', persona: 'pro' },
  { id: 24, category: 'FIM Account', query: 'Break down Professional Services by supplier', persona: 'quick' },
  { id: 25, category: 'Cost Center', query: 'What are our top cost centers by spend?', persona: 'quick' },
  { id: 26, category: 'Cost Center', query: 'Show spending for cost center 1000', persona: 'quick' },
  { id: 27, category: 'Cost Center', query: 'Compare cost center spending across entities', persona: 'pro' },
  { id: 28, category: 'Cost Center', query: 'Which cost centers have the most suppliers?', persona: 'quick' },
  { id: 29, category: 'GL Code', query: 'Show spending by GL account code', persona: 'quick' },
  { id: 30, category: 'GL Code', query: 'What is the top GL code by spend in 2024?', persona: 'quick' },
  { id: 31, category: 'GL Code', query: 'Analyze GL code 61200 spending over time', persona: 'pro' },
  { id: 32, category: 'Commodity', query: 'What are our top commodities by spend?', persona: 'quick' },
  { id: 33, category: 'Commodity', query: 'Show Professional Services commodity spending', persona: 'quick' },
  { id: 34, category: 'Commodity', query: 'Compare commodity spending 2023 vs 2024', persona: 'pro' },
  { id: 35, category: 'Commodity', query: 'Which commodities have the most suppliers?', persona: 'quick' },
  { id: 36, category: 'Commodity', query: 'Show monthly trends for IT Services commodity', persona: 'pro' },
  { id: 37, category: 'Supplier', query: 'Who are our top 10 suppliers?', persona: 'quick' },
  { id: 38, category: 'Supplier', query: 'Show spending with Accenture', persona: 'quick' },
  { id: 39, category: 'Supplier', query: 'Analyze supplier diversity by commodity', persona: 'pro' },
  { id: 40, category: 'Supplier', query: 'Which suppliers serve multiple entities?', persona: 'quick' },
  { id: 41, category: 'Supplier', query: 'Show supplier consolidation opportunities', persona: 'pro' },
  { id: 42, category: 'Supplier', query: 'Compare top suppliers 2023 vs 2024', persona: 'pro' },
  { id: 43, category: 'Temporal', query: 'Show year-over-year spending comparison', persona: 'quick' },
  { id: 44, category: 'Temporal', query: 'Analyze quarterly spending trends for 2024', persona: 'pro' },
  { id: 45, category: 'Temporal', query: 'What was our spending growth rate in Q2 2024?', persona: 'quick' },
  { id: 46, category: 'Temporal', query: 'Show monthly spending trends for the past year', persona: 'pro' },
  { id: 47, category: 'Insights', query: 'Tell me about Insight #1', persona: 'quick' },
  { id: 48, category: 'Insights', query: 'Show me the evidence for Professional Services Rationalization', persona: 'pro' },
  { id: 49, category: 'Insights', query: 'What savings opportunities do we have?', persona: 'quick' },
  { id: 50, category: 'Insights', query: 'Analyze the validation for Insight #1', persona: 'pro' },
]

async function runQuery(q) {
  const startTime = Date.now()
  
  try {
    console.log(`[${q.id}/50] Testing: ${q.query.substring(0, 50)}...`)
    
    const response = await fetch('http://localhost:5000/api/chat/analyst', {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'X-Test-Mode': 'true'
      },
      body: JSON.stringify({
        message: q.query,
        mode: q.persona,
        conversationId: `report-${q.id}-${Date.now()}`
      })
    })

    const responseTime = Date.now() - startTime

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`)
    }

    const reader = response.body?.getReader()
    if (!reader) throw new Error('No response body')

    let fullResponse = ''
    let sqlCode = null
    let evidence = null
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
          } catch (e) {}
        } else if (line.startsWith('data: ')) {
          const data = line.slice(6)
          if (data === '[DONE]') continue
          
          try {
            const parsed = JSON.parse(data)
            if (parsed.type === 'text' && parsed.content) {
              fullResponse += parsed.content
            } else if (parsed.type === 'final' && parsed.answer) {
              if (!fullResponse || fullResponse.length < 50) {
                fullResponse = parsed.answer
              }
            } else if (parsed.type === 'artifact' && parsed.artifact) {
              if (parsed.artifact.type === 'sql' || parsed.artifact.name?.includes('SQL')) {
                sqlCode = parsed.artifact.content || parsed.artifact.code || null
              }
            } else if (parsed.type === 'data' && parsed.data) {
              if (Array.isArray(parsed.data) && parsed.data.length > 0) {
                evidence = parsed.data.slice(0, 5)
              }
            }
          } catch (e) {}
        }
      }
    }

    const { quality, issues } = analyzeQuality(q, fullResponse)
    
    const extractedSql = sqlCode || extractSqlFromResponse(fullResponse)
    const extractedEvidence = evidence || extractEvidenceFromResponse(fullResponse)

    console.log(`  ✅ ${responseTime}ms | ${quality.toUpperCase()}`)

    return {
      id: q.id,
      category: q.category,
      query: q.query,
      persona: q.persona,
      responseTime,
      response: fullResponse,
      sqlCode: extractedSql,
      evidence: extractedEvidence,
      quality,
      issues,
      error: null
    }

  } catch (error) {
    const responseTime = Date.now() - startTime
    console.log(`  ❌ Error: ${error}`)
    return {
      id: q.id,
      category: q.category,
      query: q.query,
      persona: q.persona,
      responseTime,
      response: '',
      sqlCode: null,
      evidence: null,
      quality: 'poor',
      issues: [`Error: ${error}`],
      error: String(error)
    }
  }
}

function extractSqlFromResponse(response) {
  const sqlPatterns = [
    /```sql\n([\s\S]*?)```/gi,
    /SELECT[\s\S]*?FROM[\s\S]*?(?:WHERE|GROUP BY|ORDER BY|LIMIT|;|$)/gi,
  ]
  
  for (const pattern of sqlPatterns) {
    const match = response.match(pattern)
    if (match && match[0]) {
      let sql = match[0]
      if (sql.startsWith('```sql')) {
        sql = sql.replace(/```sql\n?/g, '').replace(/```/g, '')
      }
      return sql.trim().substring(0, 500)
    }
  }
  return null
}

function extractEvidenceFromResponse(response) {
  const lines = response.split('\n')
  const evidenceLines = []
  
  for (const line of lines) {
    if (line.startsWith('- ') && line.includes('**') && /\$[\d,.]+[MKBmkb]?|\d+%|\d+,\d+/.test(line)) {
      evidenceLines.push(line.substring(0, 200))
    }
  }
  
  if (evidenceLines.length >= 2) {
    return evidenceLines.slice(0, 5)
  }
  
  const tablePatterns = /\|[^|]+\|[^|]+\|[^\n]*\n\|[-:]+\|[-:]+\|[^\n]*\n((?:\|[^|]+\|[^|]+\|[^\n]*\n?)+)/g
  const match = response.match(tablePatterns)
  if (match && match[0]) {
    const rows = match[0].split('\n').filter(r => r.startsWith('|') && !r.includes('---'))
    if (rows.length > 2) {
      return rows.slice(0, 5).map(r => r.trim())
    }
  }
  
  return null
}

function analyzeQuality(q, response) {
  const issues = []
  
  if (!response || response.length < 50) {
    issues.push('Response too short or empty')
    return { quality: 'poor', issues }
  }
  
  if (/error|failed|unable to|cannot|couldn't find|no data/i.test(response)) {
    issues.push('Response contains error message or no data')
    return { quality: 'fair', issues }
  }
  
  const hasNumbers = /\$[\d,]+|\d+%|\d+\.\d+/.test(response)
  if (!hasNumbers) {
    issues.push('No quantitative data (dollar amounts, percentages)')
  }
  
  const hasTimePeriod = /2023|2024|2025|FY|Q[1-4]/i.test(response)
  if (!hasTimePeriod && (q.category.includes('Temporal') || q.query.includes('202'))) {
    issues.push('Missing time period context')
  }
  
  if (response.length > 100 && hasNumbers && issues.length === 0) {
    return { quality: 'excellent', issues: [] }
  }
  
  if (hasNumbers && issues.length <= 1) {
    return { quality: 'good', issues }
  }
  
  return { quality: 'fair', issues }
}

function generateMarkdownReport(results) {
  const date = new Date().toISOString().split('T')[0]
  const excellent = results.filter(r => r.quality === 'excellent').length
  const good = results.filter(r => r.quality === 'good').length
  const fair = results.filter(r => r.quality === 'fair').length
  const poor = results.filter(r => r.quality === 'poor').length
  const avgTime = Math.round(results.reduce((sum, r) => sum + r.responseTime, 0) / results.length)

  let md = `# FinSight 50-Query Analysis Report

**Generated**: ${date}
**Total Queries**: 50

## Executive Summary

| Metric | Value |
|--------|-------|
| Success Rate | ${results.filter(r => !r.error).length}/50 (${Math.round(results.filter(r => !r.error).length / 50 * 100)}%) |
| Excellent Quality | ${excellent}/50 (${Math.round(excellent / 50 * 100)}%) |
| Good Quality | ${good}/50 (${Math.round(good / 50 * 100)}%) |
| Fair Quality | ${fair}/50 (${Math.round(fair / 50 * 100)}%) |
| Poor Quality | ${poor}/50 (${Math.round(poor / 50 * 100)}%) |
| Avg Response Time | ${avgTime}ms |

---

## All 50 Queries

`

  for (const r of results) {
    md += `### Query #${r.id}: "${r.query}"

**Category**: ${r.category} | **Mode**: ${r.persona} | **Time**: ${r.responseTime}ms | **Quality**: ${r.quality.toUpperCase()}

**Response Summary**:
${r.response ? r.response.substring(0, 500) + (r.response.length > 500 ? '...' : '') : 'No response'}

`

    if (r.sqlCode) {
      md += `**SQL Code**:
\`\`\`sql
${r.sqlCode}
\`\`\`

`
    } else {
      md += `**SQL Code**: Not captured (no artifact returned)

`
    }

    if (r.evidence && r.evidence.length > 0) {
      if (typeof r.evidence[0] === 'string') {
        md += `**Sample Evidence** (${r.evidence.length} items):
${r.evidence.slice(0, 5).join('\n')}

`
      } else {
        md += `**Sample Evidence** (${r.evidence.length} rows):
\`\`\`json
${JSON.stringify(r.evidence.slice(0, 3), null, 2)}
\`\`\`

`
      }
    } else {
      md += `**Sample Evidence**: Not captured

`
    }

    md += `**Issues**: ${r.issues.length > 0 ? r.issues.join('; ') : 'No issues'}

---

`
  }

  md += `## Issue Summary Table

| # | Query | Category | Quality | Issues |
|---|-------|----------|---------|--------|
`

  for (const r of results) {
    const issueText = r.issues.length > 0 ? r.issues.join('; ').substring(0, 100) : 'No issues'
    md += `| ${r.id} | ${r.query.substring(0, 40)}... | ${r.category} | ${r.quality.toUpperCase()} | ${issueText} |
`
  }

  md += `

---

*Report generated on ${date}*
`

  return md
}

async function main() {
  console.log('🚀 Starting 50-Query Analysis Report Generation\n')
  
  const results = []
  
  for (const q of TEST_QUERIES) {
    const result = await runQuery(q)
    results.push(result)
    await new Promise(r => setTimeout(r, 300))
  }
  
  console.log('\n📝 Generating markdown report...')
  const report = generateMarkdownReport(results)
  
  const filename = `docs/50_QUERY_ANALYSIS_REPORT_${new Date().toISOString().split('T')[0].replace(/-/g, '')}.md`
  fs.writeFileSync(filename, report)
  console.log(`\n✅ Report saved to: ${filename}`)
  
  const excellent = results.filter(r => r.quality === 'excellent').length
  const good = results.filter(r => r.quality === 'good').length
  const fair = results.filter(r => r.quality === 'fair').length
  const poor = results.filter(r => r.quality === 'poor').length
  
  console.log(`\n📊 Summary:`)
  console.log(`   Excellent: ${excellent}/50`)
  console.log(`   Good: ${good}/50`)
  console.log(`   Fair: ${fair}/50`)
  console.log(`   Poor: ${poor}/50`)
}

main().catch(console.error)
