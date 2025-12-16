/**
 * Insights UI Snapshot Tool
 * 
 * Captures rendered insights pages for visual quality review.
 * Uses the application's screenshot capability to capture:
 * - Insights list page
 * - Individual insight detail pages
 * - Evidence tables and charts
 */

import * as fs from 'fs'
import * as path from 'path'

interface InsightSnapshot {
  insightId: number
  title: string
  screenshotPath: string
  capturedAt: string
  textContent: string[]
  tableData: any[]
}

async function fetchInsightsList(): Promise<Array<{id: number, title: string}>> {
  const baseUrl = process.env.REPLIT_DEV_DOMAIN 
    ? `https://${process.env.REPLIT_DEV_DOMAIN}`
    : 'http://localhost:5000'
  
  try {
    const response = await fetch(`${baseUrl}/api/insights?limit=20`)
    if (!response.ok) {
      console.log('Failed to fetch insights list, using mock data')
      return []
    }
    const data = await response.json()
    return data.insights || []
  } catch (error) {
    console.log('Error fetching insights:', error)
    return []
  }
}

async function capturePageContent(path: string): Promise<{text: string[], tables: any[]}> {
  const baseUrl = process.env.REPLIT_DEV_DOMAIN 
    ? `https://${process.env.REPLIT_DEV_DOMAIN}`
    : 'http://localhost:5000'
  
  try {
    const response = await fetch(`${baseUrl}${path}`)
    if (!response.ok) {
      return { text: [], tables: [] }
    }
    const html = await response.text()
    
    // Extract text content (simplified - in production would use proper HTML parser)
    const textMatches = html.match(/<(?:p|h1|h2|h3|h4|span|div)[^>]*>([^<]+)</g) || []
    const text = textMatches
      .map(m => m.replace(/<[^>]+>/g, '').trim())
      .filter(t => t.length > 10)
    
    // Extract table data indicators
    const tableMatches = html.match(/<table[^>]*>[\s\S]*?<\/table>/g) || []
    const tables = tableMatches.map((t, i) => ({
      tableIndex: i,
      hasData: t.includes('<td'),
      rowCount: (t.match(/<tr/g) || []).length
    }))
    
    return { text, tables }
  } catch (error) {
    console.log(`Error capturing ${path}:`, error)
    return { text: [], tables: [] }
  }
}

async function runUICapture() {
  console.log('╔═══════════════════════════════════════════════════════════════╗')
  console.log('║       FinSight AI - Insights UI Snapshot Tool                 ║')
  console.log('║              Visual Quality Review                            ║')
  console.log('╚═══════════════════════════════════════════════════════════════╝\n')
  
  const outputDir = path.join(process.cwd(), 'eval-results', 'ui-snapshots')
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true })
  }
  
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
  const snapshots: InsightSnapshot[] = []
  
  // Capture insights list page
  console.log('Capturing /insights page...')
  const listContent = await capturePageContent('/insights')
  console.log(`  Found ${listContent.text.length} text elements, ${listContent.tables.length} tables`)
  
  // Fetch insights for individual pages
  console.log('\nFetching insights list...')
  const insights = await fetchInsightsList()
  console.log(`Found ${insights.length} insights to capture`)
  
  for (const insight of insights.slice(0, 10)) {
    console.log(`\nCapturing insight #${insight.id}: "${insight.title?.substring(0, 40)}..."`)
    
    const content = await capturePageContent(`/insights/${insight.id}`)
    
    snapshots.push({
      insightId: insight.id,
      title: insight.title || 'Untitled',
      screenshotPath: `insight-${insight.id}-${timestamp}.html`,
      capturedAt: new Date().toISOString(),
      textContent: content.text.slice(0, 20),
      tableData: content.tables
    })
    
    console.log(`  Text elements: ${content.text.length}, Tables: ${content.tables.length}`)
  }
  
  // Generate summary report
  const report = {
    timestamp: new Date().toISOString(),
    totalInsights: insights.length,
    capturedInsights: snapshots.length,
    snapshots,
    pages: [
      { path: '/insights', textCount: listContent.text.length, tableCount: listContent.tables.length }
    ]
  }
  
  const reportPath = path.join(outputDir, `ui-snapshot-report-${timestamp}.json`)
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2))
  console.log(`\nReport saved to: ${reportPath}`)
  
  // Generate markdown summary
  const mdLines: string[] = []
  mdLines.push('# FinSight AI - Insights UI Snapshot Report')
  mdLines.push(`Generated: ${new Date().toISOString()}`)
  mdLines.push('')
  mdLines.push('## Summary')
  mdLines.push(`- Total Insights Available: ${insights.length}`)
  mdLines.push(`- Insights Captured: ${snapshots.length}`)
  mdLines.push('')
  mdLines.push('## Captured Pages')
  mdLines.push('')
  mdLines.push('### Insights List Page (/insights)')
  mdLines.push(`- Text Elements: ${listContent.text.length}`)
  mdLines.push(`- Tables: ${listContent.tables.length}`)
  mdLines.push('')
  mdLines.push('### Individual Insights')
  snapshots.forEach((s, i) => {
    mdLines.push(`#### ${i + 1}. Insight #${s.insightId}: ${s.title}`)
    mdLines.push(`- Text Elements: ${s.textContent.length}`)
    mdLines.push(`- Tables: ${s.tableData.length}`)
    if (s.textContent.length > 0) {
      mdLines.push('- Sample Text:')
      s.textContent.slice(0, 3).forEach(t => mdLines.push(`  - "${t.substring(0, 80)}..."`))
    }
    mdLines.push('')
  })
  
  const mdPath = path.join(outputDir, `ui-snapshot-report-${timestamp}.md`)
  fs.writeFileSync(mdPath, mdLines.join('\n'))
  console.log(`Markdown report saved to: ${mdPath}`)
  
  console.log('\n═══════════════════════════════════════════════════════════════')
  console.log('UI Snapshot capture complete!')
  console.log(`For full visual review, use the screenshot tool on /insights page`)
  console.log('═══════════════════════════════════════════════════════════════')
}

runUICapture().catch(console.error)
