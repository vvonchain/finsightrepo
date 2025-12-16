import * as fs from 'fs'

const DOMAIN = process.env.REPLIT_DEV_DOMAIN || 'localhost:5000'
const BASE_URL = `https://${DOMAIN}`

const sampleQueries = [
  { category: 'Cost Savings', query: 'What are the top cost savings opportunities?' },
  { category: 'Supplier', query: 'Show top 10 suppliers by spend in 2024' },
  { category: 'Commodity', query: 'Show Professional Services spending by year' },
  { category: 'Entity', query: 'LEAsheville spending by cost group' },
  { category: 'Cost Group', query: 'Compare Manufacturing Overhead spending by entity' },
  { category: 'Quarterly Trends', query: 'Show quarterly spending trends' }
]

const followUpQueries: Record<string, string> = {
  'What are the top cost savings opportunities?': 'break that down by supplier',
  'Show top 10 suppliers by spend in 2024': 'by commodity',
  'Show Professional Services spending by year': 'by supplier',
  'LEAsheville spending by cost group': 'show Manufacturing Overhead details',
  'Compare Manufacturing Overhead spending by entity': 'by quarter',
  'Show quarterly spending trends': 'by cost group'
}

interface QueryResult {
  category: string
  query: string
  response: string
  sql: string | null
  evidenceData: any[] | null
  followupQuestions: string[]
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
          } catch (e) {}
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

**Generated**: ${new Date().toISOString()}
**Total Queries Tested**: ${results.length}
**With Follow-Ups**: ${results.filter(r => r.followUpResult).length}
**Successful**: ${results.filter(r => !r.error).length}

---

## Summary

| # | Category | Query | Status | Time | SQL | Evidence | Follow-Up |
|---|----------|-------|--------|------|-----|----------|-----------|
`

  results.forEach((r, i) => {
    const status = r.error ? '❌' : '✅'
    const hasSQL = r.sql ? '✓' : '✗'
    const hasEvidence = r.evidenceData && r.evidenceData.length > 0 ? `✓(${r.evidenceData.length})` : '✗'
    const hasFollowUp = r.followUpResult ? (r.followUpResult.error ? '❌' : '✅') : '-'
    md += `| ${i + 1} | ${r.category} | ${r.query.substring(0, 35)}... | ${status} | ${Math.round(r.executionTime/1000)}s | ${hasSQL} | ${hasEvidence} | ${hasFollowUp} |\n`
  })

  md += `\n---\n\n## Detailed Results\n\n`

  results.forEach((r, i) => {
    md += `### ${i + 1}. ${r.query}

**Category**: ${r.category}
**Execution Time**: ${r.executionTime}ms
**Status**: ${r.error ? `❌ Error: ${r.error}` : '✅ Success'}

#### Response
${r.response.substring(0, 3000)}${r.response.length > 3000 ? '\n\n...[truncated]' : ''}

#### SQL Query
\`\`\`sql
${r.sql || 'No SQL captured'}
\`\`\`

#### Evidence Data (First 5 Rows)
\`\`\`json
${r.evidenceData ? JSON.stringify(r.evidenceData.slice(0, 5), null, 2) : 'No evidence data'}
\`\`\`

#### Suggested Follow-Up Questions
${r.followupQuestions.length > 0 ? r.followupQuestions.map((q, j) => `${j + 1}. ${q}`).join('\n') : 'None generated'}

`

    if (r.followUpResult) {
      md += `---

#### Follow-Up: "${r.followUpResult.query}"
**Execution Time**: ${r.followUpResult.executionTime}ms
**Status**: ${r.followUpResult.error ? `❌ Error: ${r.followUpResult.error}` : '✅ Success'}

##### Follow-Up Response
${r.followUpResult.response.substring(0, 2000)}${r.followUpResult.response.length > 2000 ? '\n\n...[truncated]' : ''}

##### Follow-Up SQL
\`\`\`sql
${r.followUpResult.sql || 'No SQL captured'}
\`\`\`

##### Follow-Up Evidence (First 5 Rows)
\`\`\`json
${r.followUpResult.evidenceData ? JSON.stringify(r.followUpResult.evidenceData.slice(0, 5), null, 2) : 'No evidence data'}
\`\`\`

`
    }

    md += `---

`
  })

  return md
}

async function main() {
  console.log('Starting quick sample query tests...')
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
