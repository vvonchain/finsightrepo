/**
 * Printer-Friendly PDF Generator
 * Generates a simple, clean PDF that mirrors the insight page structure:
 * Title -> Tags -> Business Context -> Key Findings -> Recommendations
 */

import type { TDocumentDefinitions, Content, ContentText, ContentColumns } from 'pdfmake/interfaces'

let pdfMakeSingleton: any = null

async function loadPdfMake() {
  if (typeof window !== 'undefined') {
    throw new Error('PDF generation is only available on the server side')
  }
  
  if (!pdfMakeSingleton) {
    const pdfMakeModule = await import('pdfmake/build/pdfmake')
    const pdfFontsModule = await import('pdfmake/build/vfs_fonts')
    
    const pdfMake = pdfMakeModule.default || pdfMakeModule
    const pdfFonts = pdfFontsModule as any
    
    ;(pdfMake as any).vfs = pdfFonts.pdfMake?.vfs || pdfFonts.default?.pdfMake?.vfs || pdfFonts.vfs
    
    pdfMakeSingleton = pdfMake
  }
  
  return pdfMakeSingleton
}

interface InsightData {
  id: number
  title: string
  category?: string
  hfm_entities?: any
  hfm_cost_groups?: string[]
  suppliers?: any
  commodities?: any
  time_period_years?: number[]
  description?: string
  annualized_baseline?: number
  savings_lower_bound?: number
  savings_upper_bound?: number
  confidence?: number
  key_findings?: string
  recommendations?: string
  review_status?: string
}

function formatCurrency(amount: number | null | undefined): string {
  if (!amount || isNaN(amount)) return '$0'
  if (amount >= 1000000) {
    return `$${(amount / 1000000).toFixed(1)}M`
  }
  return `$${Math.round(amount / 1000).toLocaleString()}K`
}

function formatCategory(category: string | undefined): string {
  if (!category) return 'Cost Optimization'
  return category
    .split('_')
    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

function parseTextToArray(text: string | null | undefined): string[] {
  if (!text) return []
  return text
    .split('\n')
    .map(line => line.replace(/^[-•*]\s*/, '').trim())
    .filter(line => line.length > 0)
}

export async function generatePrinterFriendlyPDF(insight: InsightData): Promise<Buffer> {
  const pdfMake = await loadPdfMake()
  
  const keyFindings = parseTextToArray(insight.key_findings)
  const recommendations = parseTextToArray(insight.recommendations)
  
  const content: Content[] = []
  
  content.push({
    text: insight.title,
    style: 'title',
    margin: [0, 0, 0, 15]
  })
  
  const tags: ContentText[] = []
  
  if (insight.category) {
    tags.push({ text: formatCategory(insight.category), style: 'tag' })
  }
  if (insight.review_status) {
    tags.push({ text: insight.review_status.replace(/_/g, ' ').toUpperCase(), style: 'tag' })
  }
  if (insight.time_period_years && insight.time_period_years.length > 0) {
    tags.push({ text: `FY ${insight.time_period_years.join(', ')}`, style: 'tag' })
  }
  
  if (tags.length > 0) {
    content.push({
      columns: tags.map(tag => ({
        text: tag.text,
        style: 'tag',
        width: 'auto',
        margin: [0, 0, 8, 0]
      })),
      margin: [0, 0, 0, 20]
    })
  }
  
  const entityTags: string[] = []
  const hfmEntities = Array.isArray(insight.hfm_entities) ? insight.hfm_entities : 
    (typeof insight.hfm_entities === 'object' && insight.hfm_entities?.names ? insight.hfm_entities.names : [])
  if (hfmEntities.length > 0) {
    entityTags.push(...hfmEntities.map((e: string) => `Entity: ${e}`))
  }
  if (insight.hfm_cost_groups && insight.hfm_cost_groups.length > 0) {
    entityTags.push(...insight.hfm_cost_groups.map((c: string) => `Cost Group: ${c}`))
  }
  const suppliers = Array.isArray(insight.suppliers) ? insight.suppliers : 
    (typeof insight.suppliers === 'object' && insight.suppliers?.names ? insight.suppliers.names : [])
  if (suppliers.length > 0) {
    entityTags.push(...suppliers.slice(0, 3).map((s: string) => `Supplier: ${s}`))
  }
  const commodities = Array.isArray(insight.commodities) ? insight.commodities : 
    (typeof insight.commodities === 'object' && insight.commodities?.names ? insight.commodities.names : [])
  if (commodities.length > 0) {
    entityTags.push(...commodities.slice(0, 3).map((c: string) => `Commodity: ${c}`))
  }
  
  if (entityTags.length > 0) {
    content.push({
      text: entityTags.join('  |  '),
      style: 'entityTags',
      margin: [0, 0, 0, 20]
    })
  }
  
  content.push({
    text: 'Business Context',
    style: 'sectionHeader',
    margin: [0, 0, 0, 10]
  })
  
  if (insight.description) {
    content.push({
      text: insight.description,
      style: 'body',
      margin: [0, 0, 0, 15]
    })
  }
  
  const baseline = parseFloat(String(insight.annualized_baseline)) || 0
  const savingsLower = parseFloat(String(insight.savings_lower_bound)) || 0
  const savingsUpper = parseFloat(String(insight.savings_upper_bound)) || 0
  const confidence = parseFloat(String(insight.confidence)) || 0.85
  
  content.push({
    columns: [
      {
        width: '*',
        stack: [
          { text: 'Annualized Baseline', style: 'metricLabel' },
          { text: formatCurrency(baseline), style: 'metricValue' }
        ]
      },
      {
        width: '*',
        stack: [
          { text: 'Savings Opportunity', style: 'metricLabel' },
          { text: `${formatCurrency(savingsLower)} - ${formatCurrency(savingsUpper)}`, style: 'metricValue' }
        ]
      },
      {
        width: '*',
        stack: [
          { text: 'Confidence', style: 'metricLabel' },
          { text: `${Math.round(confidence * 100)}%`, style: 'metricValue' }
        ]
      }
    ],
    margin: [0, 0, 0, 25]
  })
  
  if (keyFindings.length > 0) {
    content.push({
      text: 'Key Findings',
      style: 'sectionHeader',
      margin: [0, 10, 0, 10]
    })
    
    content.push({
      ol: keyFindings.slice(0, 5).map(finding => ({
        text: finding,
        style: 'listItem',
        margin: [0, 0, 0, 8]
      })),
      margin: [0, 0, 0, 20]
    })
  }
  
  if (recommendations.length > 0) {
    content.push({
      text: 'Strategic Recommendations',
      style: 'sectionHeader',
      margin: [0, 10, 0, 10]
    })
    
    content.push({
      ol: recommendations.slice(0, 5).map(rec => ({
        text: rec,
        style: 'listItem',
        margin: [0, 0, 0, 8]
      })),
      margin: [0, 0, 0, 20]
    })
  }
  
  content.push({
    text: `Generated: ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}`,
    style: 'footer',
    margin: [0, 30, 0, 0]
  })
  
  const docDefinition: TDocumentDefinitions = {
    pageSize: 'LETTER',
    pageMargins: [50, 50, 50, 50],
    content,
    styles: {
      title: {
        fontSize: 18,
        bold: true,
        color: '#1a1a1a'
      },
      tag: {
        fontSize: 9,
        color: '#666666',
        background: '#f0f0f0'
      },
      entityTags: {
        fontSize: 10,
        color: '#555555',
        italics: true
      },
      sectionHeader: {
        fontSize: 14,
        bold: true,
        color: '#333333'
      },
      body: {
        fontSize: 11,
        color: '#444444',
        lineHeight: 1.5
      },
      metricLabel: {
        fontSize: 9,
        color: '#666666'
      },
      metricValue: {
        fontSize: 14,
        bold: true,
        color: '#1a1a1a'
      },
      listItem: {
        fontSize: 11,
        color: '#444444',
        lineHeight: 1.4
      },
      footer: {
        fontSize: 9,
        color: '#999999',
        italics: true
      }
    },
    defaultStyle: {
      fontSize: 11
    }
  }
  
  return new Promise((resolve, reject) => {
    try {
      const pdfDoc = pdfMake.createPdf(docDefinition)
      pdfDoc.getBuffer((buffer: Buffer) => {
        resolve(buffer)
      })
    } catch (error) {
      reject(error)
    }
  })
}
