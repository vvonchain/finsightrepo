/**
 * Comprehensive 50-Query Test Suite
 * Tests all queries in Pro mode + Insight mode for relevant queries
 * Captures: SQL code, AI responses, evidence data
 * Outputs: Single comprehensive markdown file
 */

import { authenticateForTests, authenticatedFetch, type AuthSession } from './test-auth-helper'
import * as fs from 'fs'
import * as path from 'path'

interface TestQuery {
  id: number
  category: string
  query: string
  persona: 'Pro' | 'Deep Dive'
  testInsightMode: boolean
}

const TEST_QUERIES: TestQuery[] = [
  // === HFM Entity Queries (10) ===
  { id: 1, category: 'HFM Entity', query: 'What is our total spend for LEAsheville?', persona: 'Pro', testInsightMode: false },
  { id: 2, category: 'HFM Entity', query: 'Show me spending trends for LEAsheville over the past 2 years', persona: 'Pro', testInsightMode: false },
  { id: 3, category: 'HFM Entity', query: 'Compare spending between LEAsheville and other entities', persona: 'Pro', testInsightMode: false },
  { id: 4, category: 'HFM Entity', query: 'What are the top cost centers in LEAsheville?', persona: 'Pro', testInsightMode: false },
  { id: 5, category: 'HFM Entity', query: 'Break down LEAsheville spending by HFM cost group', persona: 'Pro', testInsightMode: false },
  { id: 6, category: 'HFM Entity', query: 'Show LEAsheville spending by commodity category', persona: 'Pro', testInsightMode: false },
  { id: 7, category: 'HFM Entity', query: 'Which suppliers does LEAsheville use most?', persona: 'Pro', testInsightMode: false },
  { id: 8, category: 'HFM Entity', query: 'What is the monthly spending pattern for LEAsheville in 2024?', persona: 'Pro', testInsightMode: false },
  { id: 9, category: 'HFM Entity', query: 'What is LEAsheville spending on Manufacturing Overhead?', persona: 'Pro', testInsightMode: false },
  { id: 10, category: 'HFM Entity', query: 'Analyze Q1 2024 spending for LEAsheville compared to Q1 2023', persona: 'Pro', testInsightMode: false },

  // === HFM Cost Group Queries (8) ===
  { id: 11, category: 'HFM Cost Group', query: 'What is our total Manufacturing Overhead spending?', persona: 'Pro', testInsightMode: false },
  { id: 12, category: 'HFM Cost Group', query: 'Compare Manufacturing Overhead spending between 2023 and 2024', persona: 'Pro', testInsightMode: false },
  { id: 13, category: 'HFM Cost Group', query: 'Show Service Overhead spending by entity', persona: 'Pro', testInsightMode: false },
  { id: 14, category: 'HFM Cost Group', query: 'What percentage of our total spend is Manufacturing Overhead vs Service Overhead?', persona: 'Pro', testInsightMode: false },
  { id: 15, category: 'HFM Cost Group', query: 'Show monthly Manufacturing Overhead trends for 2024', persona: 'Pro', testInsightMode: false },
  { id: 16, category: 'HFM Cost Group', query: 'Which accounts contribute most to Manufacturing Overhead spending?', persona: 'Pro', testInsightMode: false },
  { id: 17, category: 'HFM Cost Group', query: 'Analyze R&D spending by supplier', persona: 'Pro', testInsightMode: false },
  { id: 18, category: 'HFM Cost Group', query: 'What is the quarterly breakdown of Manufacturing Overhead for 2024?', persona: 'Pro', testInsightMode: false },

  // === HFM Account Queries (6) ===
  { id: 19, category: 'HFM Account', query: 'Show spending for Professional Services account', persona: 'Pro', testInsightMode: false },
  { id: 20, category: 'HFM Account', query: 'What are our top 5 accounts by spend?', persona: 'Pro', testInsightMode: false },
  { id: 21, category: 'HFM Account', query: 'Compare Professional Services spending 2023 vs 2024', persona: 'Pro', testInsightMode: false },
  { id: 22, category: 'HFM Account', query: 'Show me all accounts under Manufacturing Overhead cost group', persona: 'Pro', testInsightMode: false },
  { id: 23, category: 'HFM Account', query: 'Which account has the highest growth rate in 2024?', persona: 'Pro', testInsightMode: false },
  { id: 24, category: 'HFM Account', query: 'Break down Professional Services by supplier', persona: 'Pro', testInsightMode: false },

  // === Cost Center Queries (4) ===
  { id: 25, category: 'Cost Center', query: 'What are our top cost centers by spend?', persona: 'Pro', testInsightMode: false },
  { id: 26, category: 'Cost Center', query: 'Show spending for cost center 1000', persona: 'Pro', testInsightMode: false },
  { id: 27, category: 'Cost Center', query: 'Compare cost center spending across entities', persona: 'Pro', testInsightMode: false },
  { id: 28, category: 'Cost Center', query: 'Which cost centers have the most suppliers?', persona: 'Pro', testInsightMode: false },

  // === GL Code Queries (3) ===
  { id: 29, category: 'GL Code', query: 'Show spending by GL account code', persona: 'Pro', testInsightMode: false },
  { id: 30, category: 'GL Code', query: 'What is the top GL code by spend in 2024?', persona: 'Pro', testInsightMode: false },
  { id: 31, category: 'GL Code', query: 'Analyze GL code 61200 spending over time', persona: 'Pro', testInsightMode: false },

  // === Commodity Queries (5) ===
  { id: 32, category: 'Commodity', query: 'What are our top commodities by spend?', persona: 'Pro', testInsightMode: false },
  { id: 33, category: 'Commodity', query: 'Show Professional Services commodity spending', persona: 'Pro', testInsightMode: false },
  { id: 34, category: 'Commodity', query: 'Compare commodity spending 2023 vs 2024', persona: 'Pro', testInsightMode: false },
  { id: 35, category: 'Commodity', query: 'Which commodities have the most suppliers?', persona: 'Pro', testInsightMode: false },
  { id: 36, category: 'Commodity', query: 'Show monthly trends for IT Services commodity', persona: 'Pro', testInsightMode: false },

  // === Supplier Queries (6) ===
  { id: 37, category: 'Supplier', query: 'Who are our top 10 suppliers?', persona: 'Pro', testInsightMode: false },
  { id: 38, category: 'Supplier', query: 'Show spending with Accenture', persona: 'Pro', testInsightMode: false },
  { id: 39, category: 'Supplier', query: 'Analyze supplier diversity by commodity', persona: 'Pro', testInsightMode: false },
  { id: 40, category: 'Supplier', query: 'Which suppliers serve multiple entities?', persona: 'Pro', testInsightMode: false },
  { id: 41, category: 'Supplier', query: 'Show supplier consolidation opportunities', persona: 'Pro', testInsightMode: false },
  { id: 42, category: 'Supplier', query: 'Compare top suppliers 2023 vs 2024', persona: 'Pro', testInsightMode: false },

  // === Temporal/Trend Queries (4) ===
  { id: 43, category: 'Temporal Trends', query: 'Show year-over-year spending comparison', persona: 'Pro', testInsightMode: false },
  { id: 44, category: 'Temporal Trends', query: 'Analyze quarterly spending trends for 2024', persona: 'Pro', testInsightMode: false },
  { id: 45, category: 'Temporal Trends', query: 'What was our spending growth rate in Q2 2024?', persona: 'Pro', testInsightMode: false },
  { id: 46, category: 'Temporal Trends', query: 'Show monthly spending trends for the past year', persona: 'Pro', testInsightMode: false },

  // === Insight-Related Queries (4) - Test in both Pro and Deep Dive modes ===
  { id: 47, category: 'Insights', query: 'Tell me about Insight #1', persona: 'Deep Dive', testInsightMode: true },
  { id: 48, category: 'Insights', query: 'Show me the evidence for Professional Services Rationalization', persona: 'Deep Dive', testInsightMode: true },
  { id: 49, category: 'Insights', query: 'What savings opportunities do we have?', persona: 'Deep Dive', testInsightMode: true },
  { id: 50, category: 'Insights', query: 'Analyze the validation for Insight #1', persona: 'Deep Dive', testInsightMode: true }
]

interface QueryResult {
  query: TestQuery
  persona: string
  response: string
  sqlCode: string | null
  evidenceCount: number
  evidenceSample: any[]
  responseTime: number
  error: string | null
  dataSource: string | null
}

async function executeQuery(query: TestQuery, session: AuthSession, persona: string): Promise<QueryResult> {
  const startTime = Date.now()
  
  try {
    console.log(`\n🧪 Testing Query #${query.id} [${persona}]: ${query.query}`)
    
    const response = await authenticatedFetch('http://localhost:5000/api/chat/analyst', session, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: query.query,
        persona: persona,
        conversationId: `test-${query.id}-${persona}-${Date.now()}`
      })
    })

    const responseTime = Date.now() - startTime

    if (!response.ok) {
      const errorBody = await response.text()
      return {
        query,
        persona,
        response: '',
        sqlCode: null,
        evidenceCount: 0,
        evidenceSample: [],
        responseTime,
        error: `HTTP ${response.status}: ${errorBody}`,
        dataSource: null
      }
    }

    // Parse streaming response
    const reader = response.body?.getReader()
    if (!reader) {
      throw new Error('No response body')
    }

    let aiResponse = ''
    let sqlCode: string | null = null
    let evidenceData: any[] = []
    let dataSource: string | null = null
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
              aiResponse += parsed
            }
          } catch (e) {
            // Skip invalid JSON
          }
        } else if (line.startsWith('data: ')) {
          const data = line.slice(6)
          if (data === '[DONE]') continue
          
          try {
            const parsed = JSON.parse(data)
            
            if (parsed.type === 'text' && parsed.content) {
              aiResponse += parsed.content
            } else if (parsed.type === 'final' && parsed.answer) {
              if (!aiResponse || aiResponse.length < 50) {
                aiResponse = parsed.answer
              }
            } else if (parsed.type === 'artifact' && parsed.artifactType === 'sql') {
              // Capture SQL code from SQL artifact
              if (parsed.content?.query) {
                sqlCode = parsed.content.query
              }
            } else if (parsed.type === 'data') {
              // Capture evidence data from retrievedData
              if (parsed.retrievedData && Array.isArray(parsed.retrievedData)) {
                evidenceData = parsed.retrievedData
              }
              // Capture data source
              if (parsed.dataSource) {
                dataSource = parsed.dataSource
              }
            }
          } catch (e) {
            // Skip invalid JSON
          }
        }
      }
    }

    return {
      query,
      persona,
      response: aiResponse || 'No response received',
      sqlCode,
      evidenceCount: evidenceData.length,
      evidenceSample: evidenceData.slice(0, 5), // First 5 rows only
      responseTime,
      error: null,
      dataSource
    }
  } catch (error: any) {
    return {
      query,
      persona,
      response: '',
      sqlCode: null,
      evidenceCount: 0,
      evidenceSample: [],
      responseTime: Date.now() - startTime,
      error: error.message,
      dataSource: null
    }
  }
}

function generateMarkdownReport(results: QueryResult[]): string {
  const timestamp = new Date().toISOString()
  
  let markdown = `# 50-Query Comprehensive Test Results\n\n`
  markdown += `**Generated:** ${timestamp}\n`
  markdown += `**Total Queries:** ${TEST_QUERIES.length}\n`
  markdown += `**Pro Mode Tests:** ${results.filter(r => r.persona === 'Pro').length}\n`
  markdown += `**Deep Dive Tests:** ${results.filter(r => r.persona === 'Deep Dive').length}\n\n`
  
  markdown += `---\n\n`
  
  // Group by category
  const categories = [...new Set(TEST_QUERIES.map(q => q.category))]
  
  for (const category of categories) {
    markdown += `## ${category}\n\n`
    
    const categoryResults = results.filter(r => r.query.category === category)
    
    for (const result of categoryResults) {
      markdown += `### Query #${result.query.id}: ${result.query.query}\n\n`
      markdown += `**Persona:** ${result.persona}  \n`
      markdown += `**Response Time:** ${result.responseTime}ms  \n`
      markdown += `**Evidence Count:** ${result.evidenceCount} rows  \n`
      
      if (result.dataSource) {
        markdown += `**Data Source:** ${result.dataSource}  \n`
      }
      
      markdown += `\n`
      
      if (result.error) {
        markdown += `#### ❌ Error\n\`\`\`\n${result.error}\n\`\`\`\n\n`
      } else {
        // AI Response
        markdown += `#### AI Response\n\n${result.response}\n\n`
        
        // SQL Code
        if (result.sqlCode) {
          markdown += `#### SQL Query\n\n\`\`\`sql\n${result.sqlCode}\n\`\`\`\n\n`
        } else {
          markdown += `#### SQL Query\n\n*No SQL code captured*\n\n`
        }
        
        // Evidence Sample
        if (result.evidenceSample.length > 0) {
          markdown += `#### Evidence Data (First 5 Rows)\n\n`
          markdown += `\`\`\`json\n${JSON.stringify(result.evidenceSample, null, 2)}\n\`\`\`\n\n`
        } else if (result.evidenceCount === 0) {
          markdown += `#### Evidence Data\n\n*No evidence data returned*\n\n`
        }
      }
      
      markdown += `---\n\n`
    }
  }
  
  return markdown
}

async function main() {
  console.log('🚀 Starting Comprehensive 50-Query Test Suite...\n')
  
  // Authenticate
  const session = await authenticateForTests()
  console.log('✅ Authentication successful\n')
  
  const allResults: QueryResult[] = []
  
  // Run all queries
  for (const query of TEST_QUERIES) {
    // Always test in specified persona (Pro or Deep Dive)
    const proResult = await executeQuery(query, session, query.persona)
    allResults.push(proResult)
    
    // Small delay to avoid overwhelming the server
    await new Promise(resolve => setTimeout(resolve, 500))
  }
  
  console.log('\n✅ All tests completed!\n')
  
  // Generate markdown report
  const markdown = generateMarkdownReport(allResults)
  
  // Write to file
  const outputPath = path.join(process.cwd(), 'test-results-50queries-comprehensive.md')
  fs.writeFileSync(outputPath, markdown, 'utf-8')
  
  console.log(`📝 Report saved to: ${outputPath}`)
  console.log(`📊 Total results: ${allResults.length}`)
  console.log(`✅ Successful: ${allResults.filter(r => !r.error).length}`)
  console.log(`❌ Errors: ${allResults.filter(r => r.error).length}`)
  
  // Summary statistics
  const avgResponseTime = allResults.reduce((sum, r) => sum + r.responseTime, 0) / allResults.length
  const withSQL = allResults.filter(r => r.sqlCode).length
  const withEvidence = allResults.filter(r => r.evidenceCount > 0).length
  
  console.log(`\n📈 Statistics:`)
  console.log(`   Average Response Time: ${avgResponseTime.toFixed(0)}ms`)
  console.log(`   Queries with SQL: ${withSQL}/${allResults.length}`)
  console.log(`   Queries with Evidence: ${withEvidence}/${allResults.length}`)
}

main().catch(console.error)
