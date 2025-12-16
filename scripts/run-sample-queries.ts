import { SAMPLE_QUERIES } from '../lib/config/sample-queries'
import * as fs from 'fs'

interface QueryResult {
  query: string
  category: string
  response: string
  dataPreview?: any[]
  thinkingSteps?: string[]
  error?: string
}

async function runQuery(query: string): Promise<{ text: string; data?: any[]; thinking?: string[] }> {
  const baseUrl = process.env.REPLIT_DEV_DOMAIN 
    ? `https://${process.env.REPLIT_DEV_DOMAIN}` 
    : 'http://localhost:5000'
  
  const response = await fetch(`${baseUrl}/api/chat`, {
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
    throw new Error(`HTTP ${response.status}: ${response.statusText}`)
  }

  const reader = response.body?.getReader()
  if (!reader) throw new Error('No response body')

  const decoder = new TextDecoder()
  let fullResponse = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    fullResponse += decoder.decode(value, { stream: true })
  }

  let textContent = ''
  let dataPreview: any[] = []
  let thinkingSteps: string[] = []

  const lines = fullResponse.split('\n')
  for (const line of lines) {
    if (line.startsWith('data: ')) {
      try {
        const json = JSON.parse(line.slice(6))
        
        if (json.type === 'text' && json.content) {
          textContent += json.content
        }
        
        if (json.type === 'data' && json.preview) {
          dataPreview = json.preview
        }
        
        if (json.type === 'thinking' && json.phase) {
          thinkingSteps.push(`${json.phase}: ${json.content}`)
        }
      } catch (e) {
      }
    }
  }

  return { 
    text: textContent || 'No response received', 
    data: dataPreview,
    thinking: thinkingSteps
  }
}

async function main() {
  console.log('Running all sample queries...\n')
  console.log('Note: Each query takes 10-30 seconds for AI processing.\n')
  
  const results: QueryResult[] = []
  
  for (let i = 0; i < SAMPLE_QUERIES.length; i++) {
    const sample = SAMPLE_QUERIES[i]
    console.log(`[${i + 1}/${SAMPLE_QUERIES.length}] Running: "${sample.query}" (${sample.category})`)
    
    try {
      const result = await runQuery(sample.query)
      results.push({
        query: sample.query,
        category: sample.category,
        response: result.text,
        dataPreview: result.data,
        thinkingSteps: result.thinking
      })
      console.log(`  ✓ Success (${result.text.length} chars, ${result.data?.length || 0} data rows)\n`)
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error)
      results.push({
        query: sample.query,
        category: sample.category,
        response: '',
        error: errorMsg
      })
      console.log(`  ✗ Error: ${errorMsg}\n`)
    }
    
    await new Promise(resolve => setTimeout(resolve, 2000))
  }

  let markdown = `# Sample Query Responses

**Generated:** ${new Date().toISOString()}

This document contains the AI responses for all ${SAMPLE_QUERIES.length} sample queries displayed on the FinSight chat page. All queries are executed in **Pro mode** for detailed analytical responses.

---

`

  for (let i = 0; i < results.length; i++) {
    const result = results[i]
    markdown += `## ${i + 1}. ${result.category}

**Query:** \`${result.query}\`

`
    if (result.error) {
      markdown += `**Error:** ${result.error}

`
    } else {
      if (result.dataPreview && result.dataPreview.length > 0) {
        markdown += `### Data Retrieved

\`\`\`json
${JSON.stringify(result.dataPreview, null, 2)}
\`\`\`

`
      }
      
      markdown += `### AI Response

${result.response}

`
    }
    markdown += `---

`
  }

  markdown += `## Summary

| # | Category | Query | Status |
|---|----------|-------|--------|
`
  results.forEach((r, i) => {
    const status = r.error ? `Error` : `✓ ${r.response.length} chars`
    markdown += `| ${i + 1} | ${r.category} | ${r.query} | ${status} |\n`
  })

  const successCount = results.filter(r => !r.error).length
  markdown += `

**Total:** ${successCount}/${results.length} queries successful
`

  fs.writeFileSync('docs/SAMPLE_QUERY_RESPONSES.md', markdown)
  console.log('\n✓ Results saved to docs/SAMPLE_QUERY_RESPONSES.md')
}

main().catch(console.error)
