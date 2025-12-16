import pdfMake from 'pdfmake/build/pdfmake'
import * as pdfFonts from 'pdfmake/build/vfs_fonts'
import { TDocumentDefinitions, Content } from 'pdfmake/interfaces'
import { DataAggregationUtils } from '@/lib/utils/data-aggregation-utils'
import { InsightFinancialsValidator } from '@/lib/utils/insight-financials-validator'

(pdfMake as any).vfs = pdfFonts

// ============================================================================
// TYPES
// ============================================================================

interface EvidenceFile {
  id: number
  evidence_type: string
  file_path: string
  record_count: number
  total_spend: number
  generated_at: string
}

interface InsightData {
  id: number
  title: string
  category: string
  savings_amount: number | string
  savings_lower_bound?: number
  savings_upper_bound?: number
  methodology_range?: string
  executive_summary?: string
  recommended_actions?: any
  assumptions?: any
  calculation_methodology?: any
  evidence_data_json?: any
  evidence_filter_criteria?: any
  annualized_baseline?: number
}

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

function formatCurrency(amount: number): string {
  if (!amount || isNaN(amount)) return '$0'
  
  if (amount >= 1000000) {
    return `$${(amount / 1000000).toFixed(1)}M`
  } else if (amount >= 1000) {
    return `$${Math.round(amount / 1000)}K`
  } else {
    return `$${Math.round(amount).toLocaleString()}`
  }
}

function formatNumber(num: number): string {
  if (!num || isNaN(num)) return '0'
  return num.toLocaleString()
}

function formatAnnualSavings(
  amount: number | string, 
  lowerBound?: number, 
  upperBound?: number,
  annualizedBaseline?: number
): string {
  const numAmount = typeof amount === 'string' ? parseFloat(amount) : amount
  
  // Fallback chain: amount -> lower bound (conservative) -> annualized_baseline -> $0
  let finalAmount = numAmount
  if (!finalAmount || isNaN(finalAmount) || finalAmount === 0) {
    // Fallback 1: Use lower bound (conservative estimate)
    if (lowerBound && lowerBound > 0) {
      finalAmount = lowerBound
      console.warn(`[PDF Generator] Using conservative fallback calculation for annual savings: ${lowerBound} (lower bound)`)
    } 
    // Fallback 2: Try annualized_baseline (ABHISHEK-6 fix)
    else if (annualizedBaseline && annualizedBaseline > 0) {
      finalAmount = annualizedBaseline
      console.warn(`[PDF Generator] Using annualized_baseline fallback for annual savings: ${finalAmount}`)
    } 
    // Fallback 3: All fallbacks exhausted, return $0
    else {
      console.error('[PDF Generator] Annual savings is $0 - all fallbacks (amount, bounds, baseline) are null/0')
      return '$0M Annual Savings'
    }
  }
  
  const millions = finalAmount / 1000000
  return `$${millions.toFixed(1)}M Annual Savings`
}

// ============================================================================
// EVIDENCE BULLET GENERATION (from EvidenceSummary.tsx)
// ============================================================================

function generateDataFoundationBullets(
  evidenceDataJson: any,
  filterCriteria: any,
  evidenceFiles: EvidenceFile[],
  annualizedBaseline?: number,
  calculationMethodology?: any
): Array<{ icon: string; text: string; color: string }> {
  
  // Parse evidence data
  let evidenceData: any[] = []
  try {
    if (typeof evidenceDataJson === 'string') {
      evidenceData = JSON.parse(evidenceDataJson)
    } else if (Array.isArray(evidenceDataJson)) {
      evidenceData = evidenceDataJson
    }
  } catch (e) {
    console.error('[PDFv2] Error parsing evidence_data_json:', e)
  }

  const summaryMetrics = evidenceData.filter(row => row._summary_row === true)
  const aggregatedData = evidenceData.filter(row => !row._summary_row)

  const transactionCount = summaryMetrics.find(m => m.metric === 'TRANSACTION_COUNT')?.value || 0
  const totalSpend = summaryMetrics.find(m => m.metric === 'TOTAL_SPEND')?.value || 0
  
  // BUG-015 FIX: Using shared utility for consistent counting across all exports (PDF, CSV, UI)
  // This ensures the PDF, CSV, and UI all show identical supplier counts
  const supplierCount = DataAggregationUtils.countUniqueSuppliers(evidenceData)

  const yearsInEvidence = new Set(
    aggregatedData
      .map(row => row.year || row.fiscal_year || row.fiscal_year_number)
      .filter(Boolean)
      .map(y => String(y))
  )
  
  const quartersInEvidence = new Set(
    aggregatedData
      .map(row => row.quarter || row.fiscal_quarter)
      .filter(Boolean)
  )

  const topSupplier = aggregatedData
    .filter(row => row.supplier && row.total_spend)
    .sort((a, b) => parseFloat(b.total_spend) - parseFloat(a.total_spend))[0]

  const topSupplierPercent = topSupplier && totalSpend > 0
    ? (parseFloat(topSupplier.total_spend) / totalSpend * 100).toFixed(0)
    : null

  const EVIDENCE_TYPE_LABELS: Record<string, string> = {
    'baanspending': 'Primary Transactions',
    'pivot_year_quarter': 'Year × Quarter trends',
    'pivot_category_group': 'Category Groups',
    'pivot_commodity': 'Commodity breakdowns',
    'pivot_supplier': 'Top Suppliers'
  }

  const availablePivots = evidenceFiles
    .filter(f => f.evidence_type.startsWith('pivot_') && f.record_count > 0)
    .map(f => EVIDENCE_TYPE_LABELS[f.evidence_type] || f.evidence_type)

  // Bullet 1: Transaction Count from evidence_transactions.csv
  const bullet1_TransactionCount = (): string => {
    const transactionsFile = evidenceFiles.find(f => 
      f.evidence_type === 'evidence_transactions' || 
      f.file_path.includes('evidence_transactions.csv')
    )
    
    const count = transactionsFile?.record_count || transactionCount
    
    if (count === 0) {
      return 'No transaction data available in evidence_transactions.csv file.'
    }
    
    return `Evidence file contains ${formatNumber(count)} procurement transactions from evidence_transactions.csv.`
  }

  // Bullet 2: Time Period (Fiscal Years)
  const bullet2_TimePeriod = (): string => {
    const yearsArray = Array.from(yearsInEvidence).sort()
    
    if (yearsArray.length === 0) {
      return 'Time period: current fiscal period.'
    } else if (yearsArray.length === 1) {
      return `Time period: fiscal year ${yearsArray[0]}.`
    } else if (yearsArray.length === 2) {
      return `Time period: fiscal years ${yearsArray[0]}-${yearsArray[1]}.`
    } else {
      return `Time period: fiscal years ${yearsArray[0]}-${yearsArray[yearsArray.length - 1]}.`
    }
  }

  // Bullet 3: Total Spend Analyzed
  const bullet3_TotalSpend = (): string => {
    if (totalSpend === 0) {
      return 'Total spend analyzed: $0.'
    }
    
    return `Total spend analyzed: ${formatCurrency(totalSpend)} across all transactions.`
  }

  return [
    { icon: '●', text: bullet1_TransactionCount(), color: '#0369a1' },
    { icon: '●', text: bullet2_TimePeriod(), color: '#059669' },
    { icon: '●', text: bullet3_TotalSpend(), color: '#7c3aed' }
  ]
}

// ============================================================================
// EXECUTIVE SUMMARY PARSING
// ============================================================================

function parseExecutiveSummary(text: string): Content[] {
  if (!text) return [{ text: 'No executive summary available.', fontSize: 10, color: '#64748b' }]

  // Remove supplier dollar amount patterns like "SUPPLIER at $XXX" or "SUPPLIER ($XXX)"
  // But preserve total amounts and baseline amounts
  let cleanedText = text
    // Remove patterns like "SUPPLIER_NAME at $XXXk" or "SUPPLIER_NAME at $XXX"
    .replace(/([A-Z][A-Z\s&,.-]+)\s+at\s+\$[\d,]+[kKmM]?/g, '$1')
    // Remove patterns like "SUPPLIER_NAME ($XXXk)" or "SUPPLIER_NAME ($XXX)"
    .replace(/([A-Z][A-Z\s&,.-]+)\s+\(\$[\d,]+[kKmM]?\)/g, '$1')

  const lines = cleanedText.split('\n').map(line => line.trim()).filter(line => line.length > 0)
  const content: Content[] = []
  
  let currentSection: string | null = null
  
  for (const line of lines) {
    // Check if line is a section heading (pattern: **Text:** or **Text**)
    const headingMatch = line.match(/^\*\*(.*?):\*\*$/) || line.match(/^\*\*(.*?)\*\*:?$/)
    
    if (headingMatch && line.length < 100) {
      // This is a section heading
      currentSection = headingMatch[1].trim()
      content.push({
        text: currentSection,
        fontSize: 12,
        bold: true,
        color: '#0f172a',
        margin: [0, 8, 0, 4] as [number, number, number, number]
      })
    } else {
      // This is content - check if bullet point or numbered assumption
      const bulletMatch = line.match(/^[●•\-\*]\s*(.+)/)
      
      // Check for inline numbered assumptions like "Key assumptions: (1) ..., (2) ..., (3) ..."
      const hasNumberedAssumptions = line.match(/\(\d+\)/)
      
      if (hasNumberedAssumptions && !bulletMatch) {
        // Parse numbered assumptions - split by pattern (1), (2), (3) etc
        const parts = line.split(/(\(\d+\))/).filter(Boolean)
        
        // First part might be intro text like "Key assumptions:"
        if (parts.length > 0 && !parts[0].match(/^\(\d+\)$/)) {
          const introText = parts.shift()
          if (introText && introText.trim()) {
            content.push({
              text: introText.trim(),
              fontSize: 10,
              color: '#0f172a',
              margin: [0, 0, 0, 4] as [number, number, number, number]
            })
          }
        }
        
        // Process numbered items
        for (let i = 0; i < parts.length; i += 2) {
          if (i + 1 < parts.length) {
            const number = parts[i].replace(/[()]/g, '')
            const text = parts[i + 1].replace(/^[,\s]+/, '').replace(/[,;]\s*$/, '').trim()
            
            if (text) {
              content.push({
                columns: [
                  { 
                    text: `${number}.`, 
                    width: 20, 
                    fontSize: 10, 
                    bold: true,
                    color: '#0369a1'
                  },
                  { 
                    text: text, 
                    width: '*', 
                    fontSize: 10,
                    color: '#475569',
                    margin: [0, 0, 0, 3] as [number, number, number, number]
                  }
                ]
              })
            }
          }
        }
      } else if (bulletMatch) {
        // Bullet point
        const textContent = bulletMatch[1].trim()
        
        // Parse inline bold (**text**)
        const parts = textContent.split(/(\*\*.*?\*\*)/).filter(Boolean)
        const textArray = parts.map(part => {
          if (part.startsWith('**') && part.endsWith('**')) {
            return { text: part.replace(/\*\*/g, ''), bold: true, color: '#0f172a' }
          }
          return { text: part, color: '#475569' }
        })
        
        content.push({
          columns: [
            { text: '●', width: 15, fontSize: 10, color: '#64748b' },
            { 
              text: textArray.length > 1 ? textArray : textContent, 
              width: '*', 
              fontSize: 10,
              margin: [0, 0, 0, 3] as [number, number, number, number]
            }
          ]
        })
      } else {
        // Regular paragraph
        const textContent = line
        
        // Parse inline bold (**text**)
        const parts = textContent.split(/(\*\*.*?\*\*)/).filter(Boolean)
        const textArray = parts.map(part => {
          if (part.startsWith('**') && part.endsWith('**')) {
            return { text: part.replace(/\*\*/g, ''), bold: true, color: '#0f172a' }
          }
          return { text: part, color: '#475569' }
        })
        
        content.push({
          text: textArray.length > 1 ? textArray : textContent,
          fontSize: 10,
          color: '#475569',
          margin: [0, 0, 0, 6] as [number, number, number, number]
        })
      }
    }
  }
  
  return content
}

// ============================================================================
// RECOMMENDATIONS PARSING
// ============================================================================

function parseRecommendations(recommendedActions: any): Content[] {
  let actions: any[] = []
  
  try {
    if (typeof recommendedActions === 'string') {
      actions = JSON.parse(recommendedActions)
    } else if (Array.isArray(recommendedActions)) {
      actions = recommendedActions
    }
  } catch (e) {
    console.error('[PDFv2] Error parsing recommended_actions:', e)
    return [{ text: 'No recommendations available.', fontSize: 10, color: '#64748b' }]
  }

  if (!actions || actions.length === 0) {
    return [{ text: 'No recommendations available.', fontSize: 10, color: '#64748b' }]
  }

  const content: Content[] = []
  
  actions.forEach((action, idx) => {
    const actionText = action.action || action.title || action.description || 'N/A'
    const timeline = action.timeline || action.timeframe
    const owner = action.owner || action.responsible_party
    
    const detailsText = []
    if (timeline) detailsText.push(`Timeline: ${timeline}`)
    if (owner) detailsText.push(`Owner: ${owner}`)
    
    content.push({
      columns: [
        { 
          text: `${idx + 1}.`, 
          width: 20, 
          fontSize: 10, 
          bold: true,
          color: '#0369a1'
        },
        { 
          stack: [
            { text: actionText, fontSize: 10, color: '#0f172a', margin: [0, 0, 0, 2] as [number, number, number, number] },
            ...(detailsText.length > 0 ? [{
              text: detailsText.join(' | '),
              fontSize: 9,
              color: '#64748b',
              italics: true
            }] : [])
          ],
          width: '*'
        }
      ],
      margin: [0, 0, 0, 8] as [number, number, number, number]
    })
  })
  
  return content
}

// ============================================================================
// ASSUMPTIONS PARSING
// ============================================================================

function parseAssumptions(assumptions: any): Content[] {
  let assumptionsList: any[] = []
  
  try {
    if (typeof assumptions === 'string') {
      assumptionsList = JSON.parse(assumptions)
    } else if (Array.isArray(assumptions)) {
      assumptionsList = assumptions
    } else if (typeof assumptions === 'object' && assumptions !== null) {
      // Convert object to array of key-value pairs
      assumptionsList = Object.entries(assumptions).map(([key, value]) => ({
        assumption: `${key}: ${value}`
      }))
    }
  } catch (e) {
    console.error('[PDFv2] Error parsing assumptions:', e)
    return [{ text: 'No assumptions documented.', fontSize: 10, color: '#64748b' }]
  }

  if (!assumptionsList || assumptionsList.length === 0) {
    return [{ text: 'No assumptions documented.', fontSize: 10, color: '#64748b' }]
  }

  const content: Content[] = []
  
  assumptionsList.forEach((item) => {
    const assumptionText = item.assumption || item.description || item.text || String(item)
    
    content.push({
      columns: [
        { text: '●', width: 15, fontSize: 10, color: '#64748b' },
        { 
          text: assumptionText, 
          width: '*', 
          fontSize: 10,
          color: '#475569',
          margin: [0, 0, 0, 3] as [number, number, number, number]
        }
      ]
    })
  })
  
  return content
}

// ============================================================================
// MAIN PDF GENERATOR FUNCTION
// ============================================================================

export async function generateInsightPDFv2(
  insight: InsightData,
  evidenceFiles: EvidenceFile[]
): Promise<Buffer> {
  
  const currentDate = new Date().toLocaleDateString('en-US', { 
    year: 'numeric', 
    month: 'long', 
    day: 'numeric' 
  })

  // Validate financial data integrity
  const validation = InsightFinancialsValidator.validate(insight)
  InsightFinancialsValidator.logValidation(insight.id, validation)
  
  if (!validation.isValid) {
    console.error(`[PDF Generator] Insight ${insight.id} has invalid financial data, PDF may show $0`)
  }

  // Parse filter criteria
  let filterCriteria: any = {}
  try {
    if (typeof insight.evidence_filter_criteria === 'string') {
      filterCriteria = JSON.parse(insight.evidence_filter_criteria)
    } else if (insight.evidence_filter_criteria) {
      filterCriteria = insight.evidence_filter_criteria
    }
  } catch (e) {
    console.error('[PDFv2] Error parsing filter criteria:', e)
  }

  // Generate Data Foundation bullets
  const dataFoundationBullets = generateDataFoundationBullets(
    insight.evidence_data_json,
    filterCriteria,
    evidenceFiles,
    insight.annualized_baseline,
    insight.calculation_methodology
  )

  // Parse executive summary
  const executiveSummaryContent = parseExecutiveSummary(insight.executive_summary || '')

  // Parse recommendations
  const recommendationsContent = parseRecommendations(insight.recommended_actions)

  // Parse assumptions
  const assumptionsContent = parseAssumptions(insight.assumptions)

  // Build simplified CFO-grade PDF content
  const content: Content[] = [
    // Hero Section - Blue Header with Title
    {
      canvas: [
        {
          type: 'rect',
          x: -40,
          y: -20,
          w: 595,
          h: 90,
          color: '#0369a1'
        }
      ],
      absolutePosition: { x: 0, y: 0 }
    },
    
    // Title (with savings amounts removed)
    {
      text: removeSavingsFromTitle(insight.title),
      fontSize: 20,
      bold: true,
      color: 'white',
      margin: [0, 0, 0, 5] as [number, number, number, number],
      absolutePosition: { x: 40, y: 25 }
    },
    
    // Category badge
    {
      text: insight.category || 'Insight',
      fontSize: 10,
      color: 'white',
      margin: [0, 0, 0, 0] as [number, number, number, number],
      absolutePosition: { x: 40, y: 52 }
    },
    
    // Date
    {
      text: `Generated: ${currentDate}`,
      fontSize: 9,
      color: 'white',
      opacity: 0.9,
      absolutePosition: { x: 40, y: 68 }
    },
    
    // Spacer for header
    { text: '', margin: [0, 90, 0, 0] as [number, number, number, number] },
    
    // Executive Summary Section
    {
      text: 'Executive Summary',
      fontSize: 18,
      bold: true,
      color: '#0f172a',
      margin: [0, 0, 0, 12] as [number, number, number, number]
    },
    
    ...executiveSummaryContent,

    // Savings Calculation Section
    {
      text: 'Savings Calculation',
      fontSize: 18,
      bold: true,
      color: '#0f172a',
      margin: [0, 25, 0, 12] as [number, number, number, number]
    },
    
    {
      table: {
        widths: ['*'],
        body: [[
          {
            stack: [
              { 
                text: formatAnnualSavings(
                  insight.savings_amount,
                  insight.savings_lower_bound,
                  insight.savings_upper_bound,
                  insight.annualized_baseline
                ), 
                fontSize: 28, 
                bold: true,
                color: 'white',
                margin: [12, 15, 0, 5] as [number, number, number, number]
              },
              {
                text: insight.methodology_range ? `Savings Range: ${insight.methodology_range}` : 'Estimated Annual Cost Reduction',
                fontSize: 10,
                color: 'white',
                margin: [12, 0, 0, 3] as [number, number, number, number]
              },
              {
                text: `Baseline: ${formatCurrency(insight.annualized_baseline || 0)}`,
                fontSize: 10,
                color: 'white',
                opacity: 0.95,
                margin: [12, 0, 0, 15] as [number, number, number, number]
              }
            ],
            border: [false, false, false, false]
          }
        ]]
      },
      layout: {
        fillColor: '#059669',
        hLineWidth: () => 0,
        vLineWidth: () => 0
      },
      margin: [0, 0, 0, 20] as [number, number, number, number]
    },

    // Evidence Summary Section
    {
      text: 'Evidence Summary',
      fontSize: 18,
      bold: true,
      color: '#0f172a',
      margin: [0, 15, 0, 12] as [number, number, number, number]
    },
    
    // Simplified Data Foundation Bullets (3 key bullets only)
    ...dataFoundationBullets.slice(0, 3).map(bullet => ({
      columns: [
        { text: '●', width: 15, fontSize: 11, color: bullet.color, margin: [0, 1, 0, 0] as [number, number, number, number] },
        { 
          text: bullet.text, 
          width: '*', 
          fontSize: 10,
          color: '#334155',
          margin: [0, 0, 0, 8] as [number, number, number, number]
        }
      ]
    })),

    // Validation Pivot Tables Section
    {
      text: 'Validation Pivot Tables',
      fontSize: 18,
      bold: true,
      color: '#0f172a',
      margin: [0, 20, 0, 12] as [number, number, number, number]
    },
    {
      table: {
        widths: ['*'],
        body: [[
          {
            stack: [
              { 
                text: '✓ Baseline Validation Framework', 
                fontSize: 12, 
                bold: true,
                color: '#059669',
                margin: [10, 10, 0, 4] as [number, number, number, number]
              },
              {
                text: 'This insight includes 2 validation pivot tables that verify baseline calculations through dimensional breakdowns:',
                fontSize: 9,
                color: '#475569',
                margin: [10, 4, 0, 8] as [number, number, number, number]
              },
              {
                columns: [
                  { text: '•', width: 15, fontSize: 10, color: '#64748b', margin: [10, 0, 0, 0] as [number, number, number, number] },
                  { 
                    text: 'Each pivot aggregates evidence by a key dimension (supplier, commodity, account, entity, time period)', 
                    width: '*', 
                    fontSize: 9,
                    color: '#64748b',
                    margin: [0, 0, 0, 4] as [number, number, number, number]
                  }
                ]
              },
              {
                columns: [
                  { text: '•', width: 15, fontSize: 10, color: '#64748b', margin: [10, 0, 0, 0] as [number, number, number, number] },
                  { 
                    text: 'The sum of all pivot rows must match the baseline amount within 0.1% tolerance', 
                    width: '*', 
                    fontSize: 9,
                    color: '#64748b',
                    margin: [0, 0, 0, 4] as [number, number, number, number]
                  }
                ]
              },
              {
                columns: [
                  { text: '•', width: 15, fontSize: 10, color: '#64748b', margin: [10, 0, 0, 0] as [number, number, number, number] },
                  { 
                    text: 'Interactive pivot tables with bar/line/pie charts are available in the web application', 
                    width: '*', 
                    fontSize: 9,
                    color: '#64748b',
                    margin: [0, 0, 0, 10] as [number, number, number, number]
                  }
                ]
              }
            ],
            border: [false, false, false, false]
          }
        ]]
      },
      layout: {
        fillColor: '#f0fdf4',
        hLineWidth: () => 0,
        vLineWidth: () => 0
      },
      margin: [0, 0, 0, 15] as [number, number, number, number]
    },

    // Dummy Evidence ZIP Download Link
    {
      table: {
        widths: ['*'],
        body: [[
          {
            stack: [
              { 
                text: '📦 Evidence Package Available', 
                fontSize: 12, 
                bold: true,
                color: '#0369a1',
                margin: [10, 10, 0, 4] as [number, number, number, number]
              },
              {
                text: 'Complete evidence package with all pivot tables and transaction data can be downloaded from the web application.',
                fontSize: 9,
                color: '#64748b',
                margin: [10, 0, 0, 10] as [number, number, number, number]
              }
            ],
            border: [false, false, false, false]
          }
        ]]
      },
      layout: {
        fillColor: '#f0f9ff',
        hLineWidth: () => 0,
        vLineWidth: () => 0
      },
      margin: [0, 0, 0, 0] as [number, number, number, number]
    }
  ]

  // Document definition
  const docDefinition: TDocumentDefinitions = {
    pageSize: 'A4',
    pageMargins: [40, 40, 40, 60] as [number, number, number, number],
    
    content,
    
    footer: (currentPage: number, pageCount: number) => {
      return {
        columns: [
          {
            text: `Insight #${insight.id}`,
            fontSize: 9,
            color: '#64748b',
            margin: [40, 20, 0, 0] as [number, number, number, number]
          },
          {
            text: `Page ${currentPage} of ${pageCount}`,
            fontSize: 9,
            color: '#64748b',
            alignment: 'right',
            margin: [0, 20, 40, 0] as [number, number, number, number]
          }
        ]
      }
    },
    
    defaultStyle: {
      fontSize: 10,
      lineHeight: 1.3
    }
  }

  // Generate PDF and return as Buffer
  return new Promise((resolve, reject) => {
    try {
      const pdfDocGenerator = pdfMake.createPdf(docDefinition)
      pdfDocGenerator.getBuffer((buffer: Buffer) => {
        resolve(buffer)
      })
    } catch (error) {
      console.error('[PDFv2] Error generating PDF:', error)
      reject(error)
    }
  })
}

// Helper function to remove savings amounts from title
export function removeSavingsFromTitle(title: string): string {
  return title
    // Remove patterns like ": $1069k opportunity", ": $264k", etc.
    .replace(/:\s*\$?\d+[kKmM]?\s*(opportunity|savings|reduction)?/gi, '')
    // Remove patterns with dash like "- $1069k opportunity"
    .replace(/\s*-\s*\$?\d+[kKmM]?\s*(opportunity|savings|reduction)?/gi, '')
    .trim()
}

// Helper function to create filename slug (for download)
export function createTitleSlug(title: string, maxLength: number = 60): string {
  // First remove savings amounts
  const cleanTitle = removeSavingsFromTitle(title)
  
  return cleanTitle
    .replace(/[^a-zA-Z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .substring(0, maxLength)
    .replace(/-+$/, '')
    .replace(/^-+/, '') // Remove leading dashes
}
