/**
 * Generate comprehensive sample query report for all modes
 * Creates markdown report with AI responses (no reasoning traces)
 */

import { SAMPLE_QUERIES } from '../lib/config/sample-queries'
import fs from 'fs'
import path from 'path'

interface QueryResponse {
  query: string
  category: string
  mode: 'Quick' | 'Pro' | 'Insights'
  response: string
  hasChart?: boolean
  chartDescription?: string
  timestamp: string
}

interface InsightSummary {
  id: number
  title: string
  response: string
  hasVisuals: boolean
  visualDescriptions?: string[]
}

async function generateQuickModeResponse(query: string): Promise<string> {
  const response = await fetch('http://localhost:5000/api/chat/analyst', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messages: [{ role: 'user', content: query }],
      persona: 'quick',
      conversationId: `report_gen_quick_${Date.now()}`,
    }),
  })

  if (!response.ok) {
    return `Error: ${response.status} - ${response.statusText}`
  }

  // Read the streaming response
  const reader = response.body?.getReader()
  if (!reader) return 'Error: No response body'

  let fullResponse = ''
  const decoder = new TextDecoder()

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    
    const chunk = decoder.decode(value)
    const lines = chunk.split('\n')
    
    for (const line of lines) {
      if (line.startsWith('0:')) {
        try {
          const jsonStr = line.substring(2)
          const data = JSON.parse(jsonStr)
          if (data.text) {
            fullResponse += data.text
          }
        } catch (e) {
          // Skip parse errors
        }
      }
    }
  }

  return fullResponse.trim()
}

async function generateProModeResponse(query: string): Promise<string> {
  const response = await fetch('http://localhost:5000/api/chat/analyst', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messages: [{ role: 'user', content: query }],
      persona: 'deepdive',
      conversationId: `report_gen_pro_${Date.now()}`,
    }),
  })

  if (!response.ok) {
    return `Error: ${response.status} - ${response.statusText}`
  }

  const reader = response.body?.getReader()
  if (!reader) return 'Error: No response body'

  let fullResponse = ''
  let inThinking = false
  const decoder = new TextDecoder()

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    
    const chunk = decoder.decode(value)
    const lines = chunk.split('\n')
    
    for (const line of lines) {
      if (line.startsWith('0:')) {
        try {
          const jsonStr = line.substring(2)
          const data = JSON.parse(jsonStr)
          
          // Skip thinking traces
          if (data.type === 'thinking-start') {
            inThinking = true
          } else if (data.type === 'thinking-end') {
            inThinking = false
          } else if (data.text && !inThinking) {
            fullResponse += data.text
          }
        } catch (e) {
          // Skip parse errors
        }
      }
    }
  }

  return fullResponse.trim()
}

async function generateInsightSummary(insightId: number, insightTitle: string): Promise<InsightSummary> {
  const query = `I'd like to explore: ${insightTitle}`
  
  const response = await fetch('http://localhost:5000/api/chat/analyst', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messages: [{ role: 'user', content: query }],
      persona: 'deepdive',
      conversationId: `report_gen_insight_${Date.now()}`,
      activeInsightId: insightId,
    }),
  })

  if (!response.ok) {
    return {
      id: insightId,
      title: insightTitle,
      response: `Error: ${response.status} - ${response.statusText}`,
      hasVisuals: false,
    }
  }

  const reader = response.body?.getReader()
  if (!reader) {
    return {
      id: insightId,
      title: insightTitle,
      response: 'Error: No response body',
      hasVisuals: false,
    }
  }

  let fullResponse = ''
  const decoder = new TextDecoder()

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    
    const chunk = decoder.decode(value)
    const lines = chunk.split('\n')
    
    for (const line of lines) {
      if (line.startsWith('0:')) {
        try {
          const jsonStr = line.substring(2)
          const data = JSON.parse(jsonStr)
          if (data.text) {
            fullResponse += data.text
          }
        } catch (e) {
          // Skip parse errors
        }
      }
    }
  }

  // Check if response contains charts/visuals
  const hasVisuals = fullResponse.includes('```') || fullResponse.includes('chart') || fullResponse.includes('visual')

  return {
    id: insightId,
    title: insightTitle,
    response: fullResponse.trim(),
    hasVisuals,
    visualDescriptions: hasVisuals ? ['Pivot tables', 'Savings breakdown chart', 'Evidence summary'] : undefined,
  }
}

async function generateReport() {
  console.log('🚀 Starting Sample Query Report Generation...\n')

  const allResponses: QueryResponse[] = []
  const insightSummaries: InsightSummary[] = []

  // Top insights to showcase
  const topInsights = [
    { id: 1, title: 'Professional Services Rationalization' },
    { id: 2, title: 'Enterprise Software & IT Optimization Initiative' },
    { id: 3, title: 'Strategic Asset Management: Equipment Maintenance & Calibration Consolidation' },
    { id: 9, title: 'Industrial Gas Account Management' },
    { id: 10, title: 'Early Payment Discount Capture' },
  ]

  // Generate Quick Mode responses
  console.log('📊 Generating Quick Mode responses...')
  for (const sample of SAMPLE_QUERIES) {
    console.log(`   - ${sample.category}: "${sample.query}"`)
    const response = await generateQuickModeResponse(sample.query)
    allResponses.push({
      query: sample.query,
      category: sample.category,
      mode: 'Quick',
      response,
      timestamp: new Date().toISOString(),
    })
    // Add delay to avoid rate limiting
    await new Promise(resolve => setTimeout(resolve, 2000))
  }

  // Generate Pro Mode responses
  console.log('\n🔬 Generating Pro Mode responses...')
  for (const sample of SAMPLE_QUERIES) {
    console.log(`   - ${sample.category}: "${sample.query}"`)
    const response = await generateProModeResponse(sample.query)
    allResponses.push({
      query: sample.query,
      category: sample.category,
      mode: 'Pro',
      response,
      timestamp: new Date().toISOString(),
    })
    await new Promise(resolve => setTimeout(resolve, 2000))
  }

  // Generate Insights Mode summaries
  console.log('\n💡 Generating Insights Mode summaries...')
  for (const insight of topInsights) {
    console.log(`   - Insight #${insight.id}: "${insight.title}"`)
    const summary = await generateInsightSummary(insight.id, insight.title)
    insightSummaries.push(summary)
    await new Promise(resolve => setTimeout(resolve, 2000))
  }

  // Create markdown report
  console.log('\n📝 Creating markdown report...')
  const markdown = createMarkdownReport(allResponses, insightSummaries)

  // Save to file
  const outputPath = path.join(process.cwd(), 'SAMPLE_QUERY_REPORT.md')
  fs.writeFileSync(outputPath, markdown)

  console.log(`\n✅ Report generated successfully!`)
  console.log(`📄 Saved to: ${outputPath}`)
  console.log(`\n📊 Statistics:`)
  console.log(`   - Quick Mode responses: ${allResponses.filter(r => r.mode === 'Quick').length}`)
  console.log(`   - Pro Mode responses: ${allResponses.filter(r => r.mode === 'Pro').length}`)
  console.log(`   - Insights summaries: ${insightSummaries.length}`)
}

function createMarkdownReport(responses: QueryResponse[], insights: InsightSummary[]): string {
  const date = new Date().toLocaleDateString('en-US', { 
    year: 'numeric', 
    month: 'long', 
    day: 'numeric' 
  })

  let md = `# FinSight Sample Query Response Report\n\n`
  md += `**Generated:** ${date}\n\n`
  md += `**Purpose:** Comprehensive demonstration of AI responses across Quick Mode, Pro Mode, and Insights Mode\n\n`
  md += `---\n\n`

  // Table of Contents
  md += `## Table of Contents\n\n`
  md += `1. [Quick Mode Responses](#quick-mode-responses)\n`
  md += `2. [Pro Mode Responses](#pro-mode-responses)\n`
  md += `3. [Insights Mode Summaries](#insights-mode-summaries)\n\n`
  md += `---\n\n`

  // Quick Mode Section
  md += `## Quick Mode Responses\n\n`
  md += `Quick Mode provides fast, concise answers ideal for executives who need immediate insights.\n\n`

  const categories = [...new Set(responses.map(r => r.category))]
  
  for (const category of categories) {
    md += `### ${category}\n\n`
    const categoryResponses = responses.filter(r => r.mode === 'Quick' && r.category === category)
    
    for (const resp of categoryResponses) {
      md += `#### Query: "${resp.query}"\n\n`
      md += `${resp.response}\n\n`
      md += `---\n\n`
    }
  }

  // Pro Mode Section
  md += `## Pro Mode Responses\n\n`
  md += `Pro Mode offers detailed analysis with deep-dive insights, methodologies, and recommendations.\n\n`

  for (const category of categories) {
    md += `### ${category}\n\n`
    const categoryResponses = responses.filter(r => r.mode === 'Pro' && r.category === category)
    
    for (const resp of categoryResponses) {
      md += `#### Query: "${resp.query}"\n\n`
      md += `${resp.response}\n\n`
      md += `---\n\n`
    }
  }

  // Insights Mode Section
  md += `## Insights Mode Summaries\n\n`
  md += `Insights Mode provides CFO-grade executive reports with comprehensive analysis, evidence, and actionable recommendations.\n\n`

  for (const insight of insights) {
    md += `### Insight #${insight.id}: ${insight.title}\n\n`
    
    if (insight.hasVisuals) {
      md += `**📊 Includes Visual Charts:**\n`
      for (const visual of insight.visualDescriptions || []) {
        md += `- ${visual}\n`
      }
      md += `\n`
    }
    
    md += `${insight.response}\n\n`
    md += `---\n\n`
  }

  // Footer
  md += `\n---\n\n`
  md += `**Report End**\n\n`
  md += `*Generated by FinSight AI - CFO-Grade Analytics Platform*\n`

  return md
}

// Run the generator
generateReport().catch(error => {
  console.error('Error generating report:', error)
  process.exit(1)
})
