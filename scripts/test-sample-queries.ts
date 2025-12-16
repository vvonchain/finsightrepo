import * as fs from 'fs'

const DOMAIN = process.env.REPLIT_DEV_DOMAIN || 'localhost:5000'
const BASE_URL = `https://${DOMAIN}`

const sampleQueries = [
  { category: 'Cost Savings', query: 'What are the top cost savings opportunities?' },
  { category: 'Cost Savings', query: 'Show savings opportunities by commodity' },
  { category: 'Supplier', query: 'Show top 10 suppliers by spend in 2024' },
  { category: 'Supplier', query: 'Compare CYIENT spending FY2023 vs FY2024' },
  { category: 'Commodity', query: 'top commodities by spend' },
  { category: 'Commodity', query: 'Show Professional Services spending by year' },
  { category: 'Entity', query: 'LEAsheville spending by cost group' },
  { category: 'Cost Group', query: 'spending by cost group' },
  { category: 'Cost Group', query: 'Compare Manufacturing Overhead spending by entity' },
  { category: 'Cost Group', query: 'Show R&D cost group spending for each HFM entity in 2024' },
  { category: 'FIM Account', query: 'Top FIM accounts by spend for LEAsheville' },
  { category: 'Quarterly Trends', query: 'Show quarterly spending trends' }
]

const followUpQueries: Record<string, string> = {
  'What are the top cost savings opportunities?': 'break that down by supplier',
  'Show savings opportunities by commodity': 'what about IT Consultant Services specifically',
  'Show top 10 suppliers by spend in 2024': 'by commodity',
  'Compare CYIENT spending FY2023 vs FY2024': 'break that down by quarter',
  'top commodities by spend': 'by entity',
  'Show Professional Services spending by year': 'by supplier',
  'LEAsheville spending by cost group': 'show Manufacturing Overhead details',
  'spending by cost group': 'by entity',
  'Compare Manufacturing Overhead spending by entity': 'by quarter',
  'Show R&D cost group spending for each HFM entity in 2024': 'break that down by account',
  'Top FIM accounts by spend for LEAsheville': 'by year',
  'Show quarterly spending trends': 'by cost group'
}

interface QueryResult {
  category: string
  query: string
  response: string
  sql: string | null
  evidenceData: any[] | null
  followupQuestions: string[]
  artifacts: any[]
  executionTime: number
  error: string | null
  followUpResult?: {
    query: string
    response: string
    sql: string | null
    evidenceData: any[] | null
    executionTime: number
    error: string | null
  }
}

async function runQuery(category: string, query: string): Promise<QueryResult> {
  const startTime = Date.now()
  const result: QueryResult = {
    category,
    query,
    response: '',
    sql: null,
    evidenceData: null,
    followupQuestions: [],
    artifacts: [],
    executionTime: 0,
    error: null
  }

  try {
    const response = await fetch(`${BASE_URL}/api/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Request': 'true'
      },
      body: JSON.stringify({
        message: query,
        persona: 'pro'
      })
    })

    if (!response.ok) {
      result.error = `HTTP ${response.status}: ${response.statusText}`
      return result
    }

    const reader = response.body?.getReader()
    if (!reader) {
      result.error = 'No response body'
      return result
    }

    const decoder = new TextDecoder()
    let buffer = ''

    while (true) {
      const { done, value } = await reader.read()
      if (done) break

      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n')
      buffer = lines.pop() || ''

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const data = JSON.parse(line.slice(6))
            
            if (data.type === 'text') {
              result.response += data.content || ''
            } else if (data.type === 'artifact') {
              result.artifacts.push(data)
              if (data.artifactType === 'sql') {
                result.sql = data.content?.query || null
              }
              if (data.artifactType === 'table') {
                result.evidenceData = data.content?.rows || data.content?.data || null
              }
            } else if (data.type === 'suggested_questions') {
              result.followupQuestions = data.questions?.map((q: any) => q.question || q) || []
            } else if (data.type === 'final') {
              if (data.answer && !result.response) {
                result.response = data.answer
              }
            }
          } catch (e) {
            // Skip malformed JSON
          }
        }
      }
    }

    result.executionTime = Date.now() - startTime
  } catch (error: any) {
    result.error = error.message
    result.executionTime = Date.now() - startTime
  }

  return result
}

function generateMarkdown(results: QueryResult[]): string {
  let md = `# FinSight Sample Query Test Results

**Date**: ${new Date().toISOString()}
**Total Queries**: ${results.length}
**Successful**: ${results.filter(r => !r.error).length}
**Failed**: ${results.filter(r => r.error).length}

---

## Summary Table

| # | Category | Query | Status | Execution Time | SQL | Evidence | Followups |
|---|----------|-------|--------|----------------|-----|----------|-----------|
`

  results.forEach((r, i) => {
    const status = r.error ? '❌ Error' : '✅ OK'
    const hasSQL = r.sql ? '✓' : '✗'
    const hasEvidence = r.evidenceData && r.evidenceData.length > 0 ? `✓ (${r.evidenceData.length})` : '✗'
    const followupCount = r.followupQuestions.length
    md += `| ${i + 1} | ${r.category} | ${r.query.substring(0, 40)}... | ${status} | ${r.executionTime}ms | ${hasSQL} | ${hasEvidence} | ${followupCount} |\n`
  })

  md += `\n---\n\n## Detailed Results\n\n`

  results.forEach((r, i) => {
    md += `### Query ${i + 1}: ${r.query}

**Category**: ${r.category}
**Execution Time**: ${r.executionTime}ms
**Status**: ${r.error ? `❌ Error: ${r.error}` : '✅ Success'}

#### Response
\`\`\`
${r.response.substring(0, 2000)}${r.response.length > 2000 ? '\n...[truncated]' : ''}
\`\`\`

#### SQL Query
\`\`\`sql
${r.sql || 'No SQL captured'}
\`\`\`

#### Evidence Data (first 5 rows)
\`\`\`json
${r.evidenceData ? JSON.stringify(r.evidenceData.slice(0, 5), null, 2) : 'No evidence data'}
\`\`\`

#### Suggested Followup Questions
${r.followupQuestions.length > 0 ? r.followupQuestions.map((q, j) => `${j + 1}. ${q}`).join('\n') : 'No followup questions'}

${r.followUpResult ? `
#### Follow-Up Query: "${r.followUpResult.query}"
**Execution Time**: ${r.followUpResult.executionTime}ms
**Status**: ${r.followUpResult.error ? `❌ Error: ${r.followUpResult.error}` : '✅ Success'}

##### Follow-Up Response
\`\`\`
${r.followUpResult.response.substring(0, 1500)}${r.followUpResult.response.length > 1500 ? '\n...[truncated]' : ''}
\`\`\`

##### Follow-Up SQL
\`\`\`sql
${r.followUpResult.sql || 'No SQL captured'}
\`\`\`

##### Follow-Up Evidence Data (first 5 rows)
\`\`\`json
${r.followUpResult.evidenceData ? JSON.stringify(r.followUpResult.evidenceData.slice(0, 5), null, 2) : 'No evidence data'}
\`\`\`
` : ''}

#### Analysis
- **SQL Quality**: ${r.sql ? '✅ Captured' : '⚠️ Missing SQL'}
- **Evidence Data**: ${r.evidenceData && r.evidenceData.length > 0 ? `✅ ${r.evidenceData.length} rows` : '⚠️ Missing evidence'}
- **Followup Questions**: ${r.followupQuestions.length > 0 ? `✅ ${r.followupQuestions.length} questions` : '⚠️ No followups'}
- **Response Quality**: ${r.response.length > 100 ? '✅ Substantive' : '⚠️ Short response'}
- **Follow-Up Test**: ${r.followUpResult ? (r.followUpResult.error ? '❌ Failed' : '✅ Passed') : 'N/A'}

---

`
  })

  md += `## Issues & Fixes List

### Critical Issues
`
  
  const issues: string[] = []
  
  results.forEach((r, i) => {
    if (r.error) {
      issues.push(`- Query ${i + 1} ("${r.query}"): Error - ${r.error}`)
    }
    if (!r.sql) {
      issues.push(`- Query ${i + 1} ("${r.query}"): No SQL query captured`)
    }
    if (!r.evidenceData || r.evidenceData.length === 0) {
      issues.push(`- Query ${i + 1} ("${r.query}"): No evidence data returned`)
    }
    if (r.followupQuestions.length === 0) {
      issues.push(`- Query ${i + 1} ("${r.query}"): No followup questions generated`)
    }
  })

  if (issues.length === 0) {
    md += `None identified.\n`
  } else {
    md += issues.join('\n') + '\n'
  }

  md += `\n### Recommendations for Fixes\n`
  md += `(To be populated after analysis)\n`

  return md
}

async function main() {
  console.log('Starting sample query tests with follow-ups...')
  console.log(`Base URL: ${BASE_URL}`)
  console.log(`Testing ${sampleQueries.length} queries + follow-ups\n`)

  const results: QueryResult[] = []

  for (let i = 0; i < sampleQueries.length; i++) {
    const { category, query } = sampleQueries[i]
    console.log(`[${i + 1}/${sampleQueries.length}] Testing: ${query}`)
    
    const result = await runQuery(category, query)
    
    if (result.error) {
      console.log(`  ❌ Error: ${result.error}`)
    } else {
      console.log(`  ✅ Success (${result.executionTime}ms)`)
    }

    const followUp = followUpQueries[query]
    if (followUp && !result.error) {
      console.log(`  ↳ Follow-up: ${followUp}`)
      await new Promise(resolve => setTimeout(resolve, 1500))
      
      const followUpStartTime = Date.now()
      try {
        const fResponse = await fetch(`${BASE_URL}/api/chat`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Internal-Request': 'true'
          },
          body: JSON.stringify({
            message: followUp,
            persona: 'pro'
          })
        })

        if (fResponse.ok) {
          const reader = fResponse.body?.getReader()
          if (reader) {
            const decoder = new TextDecoder()
            let buffer = ''
            let fResult = { response: '', sql: null as string | null, evidenceData: null as any[] | null }

            while (true) {
              const { done, value } = await reader.read()
              if (done) break
              buffer += decoder.decode(value, { stream: true })
              const lines = buffer.split('\n')
              buffer = lines.pop() || ''

              for (const line of lines) {
                if (line.startsWith('data: ')) {
                  try {
                    const data = JSON.parse(line.slice(6))
                    if (data.type === 'text') fResult.response += data.content || ''
                    if (data.artifactType === 'sql') fResult.sql = data.content?.query || null
                    if (data.artifactType === 'table') fResult.evidenceData = data.content?.rows || data.content?.data || null
                  } catch {}
                }
              }
            }

            result.followUpResult = {
              query: followUp,
              response: fResult.response,
              sql: fResult.sql,
              evidenceData: fResult.evidenceData,
              executionTime: Date.now() - followUpStartTime,
              error: null
            }
            console.log(`    ✅ Follow-up success (${result.followUpResult.executionTime}ms)`)
          }
        } else {
          result.followUpResult = {
            query: followUp,
            response: '',
            sql: null,
            evidenceData: null,
            executionTime: Date.now() - followUpStartTime,
            error: `HTTP ${fResponse.status}`
          }
          console.log(`    ❌ Follow-up error: ${result.followUpResult.error}`)
        }
      } catch (err: any) {
        result.followUpResult = {
          query: followUp,
          response: '',
          sql: null,
          evidenceData: null,
          executionTime: Date.now() - followUpStartTime,
          error: err.message
        }
        console.log(`    ❌ Follow-up error: ${err.message}`)
      }
    }

    results.push(result)
    await new Promise(resolve => setTimeout(resolve, 1000))
  }

  const markdown = generateMarkdown(results)
  fs.writeFileSync('docs/sample-query-test-results.md', markdown)
  console.log('\n✅ Results saved to docs/sample-query-test-results.md')
}

main().catch(console.error)
