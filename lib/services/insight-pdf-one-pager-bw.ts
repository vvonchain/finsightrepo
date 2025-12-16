import type { TDocumentDefinitions, Content } from 'pdfmake/interfaces'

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
  category: string
  savings_amount: number | string
  impact: number | string
  executive_summary?: string
  business_context?: string
  key_findings?: any
  strategic_recommendations?: any
  hfm_entity?: string
  hfm_cost_groups?: string[]
  annualized_baseline?: number
  baseline_time_period?: string
  review_status?: string
}

function formatCurrency(amount: number): string {
  if (!amount || isNaN(amount)) return '$0'
  
  if (amount >= 1000000) {
    return `$${(amount / 1000000).toFixed(2)}M`
  } else if (amount >= 1000) {
    return `$${(amount / 1000).toFixed(0)}K`
  } else {
    return `$${Math.round(amount).toLocaleString()}`
  }
}

function formatCurrencyFull(amount: number): string {
  if (!amount || isNaN(amount)) return '$0'
  return `$${amount.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`
}

function parseJsonField(field: any): any[] {
  try {
    if (typeof field === 'string') {
      return JSON.parse(field)
    } else if (Array.isArray(field)) {
      return field
    }
  } catch (e) {}
  return []
}

function cleanBulletText(text: string): string {
  return text
    .replace(/^\*\*[^*]+\*\*:?\s*/i, '')
    .replace(/^\d+\.\s*/, '')
    .replace(/^[-•]\s*/, '')
    .trim()
}

function parseNumericValue(value: any): number {
  if (typeof value === 'number') return value
  if (typeof value === 'string') {
    // Remove currency symbols, commas, and whitespace
    const cleaned = value.replace(/[$,\s]/g, '')
    const parsed = parseFloat(cleaned)
    return isNaN(parsed) ? 0 : parsed
  }
  return 0
}

export async function generateBlackWhiteOnePagerPDF(insight: InsightData): Promise<Buffer> {
  const pdfMake = await loadPdfMake()
  
  const impactAmount = parseNumericValue(insight.impact)
  const baselineAmount = parseNumericValue(insight.annualized_baseline)
  const savingsPercent = baselineAmount > 0 ? (impactAmount / baselineAmount * 100) : 0
  
  const keyFindings = parseJsonField(insight.key_findings).slice(0, 6)
  const recommendations = parseJsonField(insight.strategic_recommendations).slice(0, 4)
  
  let executiveSummary = insight.executive_summary || 'Procurement optimization opportunity identified through comprehensive data analysis of spending patterns and supplier performance.'
  executiveSummary = executiveSummary.substring(0, 600)
  
  let businessContext = insight.business_context || ''
  businessContext = businessContext.split('\n\n')[0].substring(0, 400)
  
  const content: Content[] = [
    // PROFESSIONAL HEADER BAR
    {
      canvas: [
        { type: 'rect', x: 0, y: 0, w: 515, h: 4, color: '#1a1a1a' }
      ],
      margin: [0, 0, 0, 15] as [number, number, number, number]
    },
    
    // TITLE AND INSIGHT ID
    {
      columns: [
        {
          stack: [
            { text: 'PROCUREMENT INSIGHT REPORT', fontSize: 9, color: '#666666', margin: [0, 0, 0, 4] as [number, number, number, number] },
            { text: insight.title, fontSize: 18, bold: true, color: '#1a1a1a', lineHeight: 1.1 }
          ],
          width: '*'
        },
        {
          stack: [
            { text: `Insight #${insight.id}`, fontSize: 8, color: '#666666', alignment: 'right' },
            { text: (insight.review_status || 'Draft').toUpperCase(), fontSize: 10, bold: true, alignment: 'right', margin: [0, 4, 0, 0] as [number, number, number, number] }
          ],
          width: 100
        }
      ],
      margin: [0, 0, 0, 20] as [number, number, number, number]
    },
    
    // FINANCIAL IMPACT BOX
    {
      table: {
        widths: ['*'],
        body: [
          [
            {
              stack: [
                { text: 'FINANCIAL IMPACT SUMMARY', fontSize: 10, bold: true, margin: [0, 0, 0, 12] as [number, number, number, number] },
                {
                  columns: [
                    {
                      stack: [
                        { text: 'Annualized Baseline', fontSize: 8, color: '#666666' },
                        { text: formatCurrencyFull(baselineAmount), fontSize: 16, bold: true, margin: [0, 2, 0, 0] as [number, number, number, number] }
                      ],
                      width: '*'
                    },
                    {
                      stack: [
                        { text: 'Identified Savings', fontSize: 8, color: '#666666' },
                        { text: formatCurrency(impactAmount), fontSize: 22, bold: true, color: '#1a1a1a', margin: [0, 0, 0, 0] as [number, number, number, number] }
                      ],
                      width: '*',
                      alignment: 'center'
                    },
                    {
                      stack: [
                        { text: 'Savings Rate', fontSize: 8, color: '#666666' },
                        { text: `${savingsPercent.toFixed(1)}%`, fontSize: 16, bold: true, margin: [0, 2, 0, 0] as [number, number, number, number] }
                      ],
                      width: '*',
                      alignment: 'right'
                    }
                  ]
                },
                {
                  canvas: [
                    { type: 'line', x1: 0, y1: 0, x2: 475, y2: 0, lineWidth: 0.5, dash: { length: 2 } }
                  ],
                  margin: [0, 12, 0, 8] as [number, number, number, number]
                },
                {
                  columns: [
                    {
                      text: [
                        { text: 'Calculation: ', fontSize: 8, color: '#666666' },
                        { text: `${formatCurrencyFull(baselineAmount)} baseline × ${savingsPercent.toFixed(1)}% = ${formatCurrency(impactAmount)} annual savings`, fontSize: 8 }
                      ]
                    },
                    {
                      text: [
                        { text: 'Period: ', fontSize: 8, color: '#666666' },
                        { text: insight.baseline_time_period || 'FY2024', fontSize: 8, bold: true }
                      ],
                      alignment: 'right'
                    }
                  ]
                }
              ],
              fillColor: '#f8f8f8',
              margin: [15, 12, 15, 12] as [number, number, number, number]
            }
          ]
        ]
      },
      layout: {
        hLineWidth: () => 1,
        vLineWidth: () => 1,
        hLineColor: () => '#e0e0e0',
        vLineColor: () => '#e0e0e0'
      },
      margin: [0, 0, 0, 20] as [number, number, number, number]
    },
    
    // EXECUTIVE SUMMARY
    {
      text: 'EXECUTIVE SUMMARY',
      fontSize: 11,
      bold: true,
      color: '#1a1a1a',
      margin: [0, 0, 0, 8] as [number, number, number, number]
    },
    {
      text: executiveSummary,
      fontSize: 9,
      lineHeight: 1.4,
      color: '#333333',
      margin: [0, 0, 0, 16] as [number, number, number, number]
    },
    
    // TWO-COLUMN LAYOUT: Key Findings & Recommendations
    {
      columns: [
        // KEY FINDINGS
        {
          stack: [
            {
              text: 'KEY FINDINGS',
              fontSize: 10,
              bold: true,
              color: '#1a1a1a',
              margin: [0, 0, 0, 8] as [number, number, number, number]
            },
            ...(keyFindings.length > 0 
              ? keyFindings.map((finding, idx) => ({
                  columns: [
                    { text: '•', fontSize: 9, width: 10, color: '#1a1a1a' },
                    { text: cleanBulletText(finding), fontSize: 8, lineHeight: 1.3, color: '#333333' }
                  ],
                  margin: [0, 0, 0, 4] as [number, number, number, number]
                }))
              : [{
                  text: '• Data-driven insights derived from procurement transaction analysis',
                  fontSize: 8,
                  color: '#333333'
                }]
            )
          ],
          width: '50%'
        },
        { text: '', width: 15 },
        // STRATEGIC RECOMMENDATIONS
        {
          stack: [
            {
              text: 'RECOMMENDED ACTIONS',
              fontSize: 10,
              bold: true,
              color: '#1a1a1a',
              margin: [0, 0, 0, 8] as [number, number, number, number]
            },
            ...(recommendations.length > 0
              ? recommendations.map((rec, idx) => ({
                  columns: [
                    { text: `${idx + 1}.`, fontSize: 9, width: 14, bold: true, color: '#1a1a1a' },
                    { text: cleanBulletText(rec), fontSize: 8, lineHeight: 1.3, color: '#333333' }
                  ],
                  margin: [0, 0, 0, 5] as [number, number, number, number]
                }))
              : [{
                  text: '1. Execute strategic sourcing initiative based on analysis',
                  fontSize: 8,
                  color: '#333333'
                }]
            )
          ],
          width: '*'
        }
      ],
      margin: [0, 0, 0, 18] as [number, number, number, number]
    },
    
    // BUSINESS CONTEXT (if available)
    ...(businessContext ? [
      {
        text: 'BUSINESS CONTEXT',
        fontSize: 10,
        bold: true,
        color: '#1a1a1a',
        margin: [0, 0, 0, 6] as [number, number, number, number]
      },
      {
        text: businessContext,
        fontSize: 8,
        lineHeight: 1.3,
        color: '#444444',
        margin: [0, 0, 0, 16] as [number, number, number, number]
      }
    ] : []),
    
    // SCOPE SECTION
    {
      canvas: [
        { type: 'line', x1: 0, y1: 0, x2: 515, y2: 0, lineWidth: 0.5 }
      ],
      margin: [0, 0, 0, 12] as [number, number, number, number]
    },
    {
      columns: [
        {
          stack: [
            { text: 'HFM ENTITY', fontSize: 7, color: '#666666', margin: [0, 0, 0, 2] as [number, number, number, number] },
            { text: insight.hfm_entity || 'Multiple Entities', fontSize: 9, bold: true }
          ],
          width: '*'
        },
        {
          stack: [
            { text: 'COST GROUPS', fontSize: 7, color: '#666666', margin: [0, 0, 0, 2] as [number, number, number, number] },
            { text: (insight.hfm_cost_groups || ['G&A', 'Manufacturing Overhead']).join(', '), fontSize: 9, bold: true }
          ],
          width: '*'
        },
        {
          stack: [
            { text: 'CATEGORY', fontSize: 7, color: '#666666', margin: [0, 0, 0, 2] as [number, number, number, number] },
            { text: insight.category || 'Cost Optimization', fontSize: 9, bold: true }
          ],
          width: '*',
          alignment: 'right'
        }
      ],
      margin: [0, 0, 0, 16] as [number, number, number, number]
    },
    
    // EVIDENCE REFERENCE
    {
      table: {
        widths: ['*'],
        body: [
          [
            {
              stack: [
                {
                  columns: [
                    { text: 'SUPPORTING EVIDENCE', fontSize: 8, bold: true },
                    { text: `insights/${insight.id}`, fontSize: 8, color: '#666666', alignment: 'right' }
                  ]
                },
                {
                  text: 'Download the complete evidence package (transaction tables and pivot analyses) from the FinSight platform insight page.',
                  fontSize: 7,
                  color: '#555555',
                  margin: [0, 4, 0, 0] as [number, number, number, number]
                }
              ],
              margin: [10, 8, 10, 8] as [number, number, number, number],
              fillColor: '#fafafa'
            }
          ]
        ]
      },
      layout: {
        hLineWidth: () => 0.5,
        vLineWidth: () => 0.5,
        hLineColor: () => '#ddd',
        vLineColor: () => '#ddd'
      }
    }
  ]
  
  const docDefinition: TDocumentDefinitions = {
    pageSize: 'A4',
    pageMargins: [40, 50, 40, 50] as [number, number, number, number],
    
    header: () => ({
      columns: [
        { text: 'FINSIGHT', fontSize: 8, bold: true, margin: [40, 25, 0, 0] as [number, number, number, number], color: '#1a1a1a' },
        { 
          text: 'Procurement Analytics Report', 
          fontSize: 8, 
          alignment: 'right',
          margin: [0, 25, 40, 0] as [number, number, number, number],
          color: '#666666'
        }
      ]
    }),
    
    footer: (currentPage, pageCount) => ({
      columns: [
        { 
          text: 'CONFIDENTIAL - For Internal Use Only', 
          fontSize: 7, 
          color: '#999999',
          margin: [40, 0, 0, 25] as [number, number, number, number]
        },
        { 
          text: `Generated: ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}  |  Page ${currentPage}`, 
          fontSize: 7, 
          color: '#999999',
          alignment: 'right',
          margin: [0, 0, 40, 25] as [number, number, number, number]
        }
      ]
    }),
    
    content,
    
    defaultStyle: {
      font: 'Roboto'
    }
  }
  
  return new Promise((resolve, reject) => {
    const pdfDocGenerator = pdfMake.createPdf(docDefinition)
    pdfDocGenerator.getBuffer((buffer: Buffer) => {
      resolve(buffer)
    })
  })
}
