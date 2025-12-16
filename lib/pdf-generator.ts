import pdfMake from 'pdfmake/build/pdfmake'
import * as pdfFonts from 'pdfmake/build/vfs_fonts'

// Set fonts
(pdfMake as any).vfs = pdfFonts

interface PDFInsightData {
  id: number
  title: string
  category: string
  savings_amount: number
  executive_summary: string
  recommended_actions?: Array<{
    action: string
    timeline?: string
    owner?: string
  }>
}

export function createTitleSlug(title: string, maxLength: number = 60): string {
  return title
    .replace(/[^a-zA-Z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .substring(0, maxLength)
    .replace(/-+$/, '')
}

function parseExecutiveSummary(markdown: string) {
  const lines = markdown.split('\n').filter(line => line.trim())
  const content: any[] = []
  
  lines.forEach(line => {
    const trimmed = line.trim()
    
    // Section headers (e.g., **Opportunity:**)
    if (trimmed.match(/^\*\*(.*?)\*\*:/)) {
      const headerText = trimmed.replace(/\*\*/g, '').replace(':', '')
      content.push({
        text: headerText,
        fontSize: 11,
        bold: true,
        margin: [0, 8, 0, 3],
        color: '#1e293b'
      })
    }
    // Bullet points
    else if (trimmed.startsWith('●') || trimmed.startsWith('•')) {
      const bulletText = trimmed.replace(/^[●•]\s*/, '')
      
      // Parse inline bold (**text**)
      const parts = bulletText.split(/(\*\*.*?\*\*)/).filter(Boolean)
      const textArray = parts.map(part => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return { text: part.replace(/\*\*/g, ''), bold: true }
        }
        return { text: part }
      })
      
      content.push({
        columns: [
          { text: '●', width: 12, fontSize: 9, color: '#475569' },
          { 
            text: textArray.length > 1 ? textArray : bulletText, 
            width: '*', 
            fontSize: 9,
            color: '#334155',
            margin: [0, 0, 0, 3]
          }
        ]
      })
    }
  })
  
  return content
}

export async function generateInsightPDF(insight: PDFInsightData, insightUrl: string): Promise<Blob> {
  const currentDate = new Date().toLocaleDateString('en-US', { 
    year: 'numeric', 
    month: 'long', 
    day: 'numeric' 
  })

  const docDefinition: any = {
    pageSize: 'A4',
    pageMargins: [40, 20, 40, 40],
    
    content: [
      // Header section with blue background
      {
        canvas: [
          {
            type: 'rect',
            x: -40, y: -20,
            w: 595, h: 70,
            color: '#1e3a8a'
          }
        ],
        absolutePosition: { x: 0, y: 0 }
      },
      
      // Title
      {
        text: `Insight #${insight.id}: ${insight.title}`,
        fontSize: 18,
        bold: true,
        color: 'white',
        margin: [0, 8, 0, 5],
        absolutePosition: { x: 40, y: 18 }
      },
      
      // Metadata
      {
        text: `${insight.category} | ${currentDate}`,
        fontSize: 9,
        color: 'white',
        margin: [0, 0, 0, 15],
        absolutePosition: { x: 40, y: 42 }
      },
      
      // Spacer for header
      { text: '', margin: [0, 50, 0, 0] },
      
      // Savings amount box
      {
        table: {
          widths: ['*'],
          body: [[
            {
              stack: [
                { 
                  text: `$${Math.round(insight.savings_amount).toLocaleString()}`, 
                  fontSize: 22, 
                  bold: true,
                  color: 'white',
                  margin: [5, 8, 0, 2]
                },
                {
                  text: 'Annual cost reduction opportunity',
                  fontSize: 8,
                  color: 'white',
                  margin: [5, 0, 0, 8]
                }
              ],
              border: [false, false, false, false]
            }
          ]]
        },
        layout: {
          fillColor: '#22c55e',
          hLineWidth: () => 0,
          vLineWidth: () => 0
        },
        margin: [0, 10, 0, 15]
      },
      
      // Executive Summary section
      {
        text: 'EXECUTIVE SUMMARY',
        fontSize: 12,
        bold: true,
        color: '#0f172a',
        margin: [0, 5, 0, 8]
      },
      
      // Parsed executive summary content
      ...parseExecutiveSummary(insight.executive_summary),
    ],
    
    footer: (currentPage: number, pageCount: number) => {
      return {
        stack: [
          {
            canvas: [
              {
                type: 'rect',
                x: 0, y: 0,
                w: 595, h: 80,
                color: '#f1f5f9'
              }
            ]
          },
          {
            text: 'COMPLETE EVIDENCE PACKAGE',
            fontSize: 11,
            bold: true,
            color: '#0f172a',
            margin: [40, -70, 0, 3]
          },
          {
            text: 'Download all CSV evidence files (Year×Quarter, Suppliers, Commodities, etc.)',
            fontSize: 8,
            color: '#475569',
            margin: [40, 0, 0, 2]
          },
          {
            text: `Evidence Zip: ${insightUrl ? insightUrl.replace(/\/insights\/\d+$/, '') : 'https://finsight.com'}/api/insights/${insight.id}/evidence-zip`,
            fontSize: 8,
            bold: true,
            color: '#2563eb',
            margin: [40, 0, 0, 6]
          },
          {
            text: `View Online: ${insightUrl || `insights.finsight.com/insights/${insight.id}`}`,
            fontSize: 8,
            color: '#475569',
            margin: [40, 0, 0, 8]
          },
          {
            text: `Generated: ${currentDate} | FinSight Analytics Platform`,
            fontSize: 7,
            color: '#94a3b8',
            margin: [40, 0, 0, 10]
          }
        ]
      }
    },
    
    defaultStyle: {
      font: 'Helvetica'
    }
  }

  return new Promise((resolve, reject) => {
    try {
      const pdfDocGenerator = pdfMake.createPdf(docDefinition)
      pdfDocGenerator.getBlob((blob: Blob) => {
        resolve(blob)
      })
    } catch (error) {
      reject(error)
    }
  })
}
