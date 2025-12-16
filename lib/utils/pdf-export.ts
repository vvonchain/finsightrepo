import jsPDF from 'jspdf'
import { Insight, InsightCategory, ConfidenceLevel } from '@/lib/types/insights'

function getCategoryColor(category: InsightCategory): { r: number; g: number; b: number } {
  switch (category) {
    case 'cost_optimization':
      return { r: 34, g: 197, b: 94 }
    case 'risk_indicators':
      return { r: 239, g: 68, b: 68 }
    case 'trend_anomaly':
      return { r: 234, g: 179, b: 8 }
    case 'efficiency_metrics':
      return { r: 59, g: 130, b: 246 }
    case 'strategic_recommendations':
      return { r: 168, g: 85, b: 247 }
    default:
      return { r: 59, g: 130, b: 246 } // Default blue for unknown categories
  }
}

function getCategoryLabel(category: InsightCategory): string {
  switch (category) {
    case 'cost_optimization':
      return 'Cost Optimization'
    case 'risk_indicators':
      return 'Risk Indicator'
    case 'trend_anomaly':
      return 'Trend Anomaly'
    case 'efficiency_metrics':
      return 'Efficiency Metrics'
    case 'strategic_recommendations':
      return 'Strategic Recommendation'
    default:
      return 'Insight' // Default label for unknown categories
  }
}

function getConfidenceLabel(confidence: ConfidenceLevel): string {
  switch (confidence) {
    case 'low':
      return 'Low Confidence'
    case 'medium':
      return 'Medium Confidence'
    case 'high':
      return 'High Confidence'
  }
}

export async function exportInsightToPDF(insight: Insight): Promise<void> {
  try {
    const pdf = new jsPDF('p', 'mm', 'a4')
    const pageWidth = pdf.internal.pageSize.getWidth()
    const pageHeight = pdf.internal.pageSize.getHeight()
    const margin = 20
    const contentWidth = pageWidth - 2 * margin
    
    const currentDate = new Date().toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })
    const currentTimestamp = new Date().toLocaleString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })

    let currentPage = 1
    const totalPages = 2

    const addFooter = () => {
      pdf.setFontSize(9)
      pdf.setTextColor(128, 128, 128)
      pdf.text(
        'FinSight Manufacturing Analytics',
        pageWidth / 2,
        pageHeight - 10,
        { align: 'center' }
      )
      pdf.text(
        `Generated: ${currentTimestamp}`,
        margin,
        pageHeight - 10
      )
      pdf.text(
        `Page ${currentPage} of ${totalPages}`,
        pageWidth - margin,
        pageHeight - 10,
        { align: 'right' }
      )
    }

    const addGradientHeader = (color: { r: number; g: number; b: number }) => {
      const headerHeight = 15
      for (let i = 0; i < headerHeight; i++) {
        const fade = 1 - (i / headerHeight) * 0.8
        const r = Math.round(color.r + (255 - color.r) * (1 - fade))
        const g = Math.round(color.g + (255 - color.g) * (1 - fade))
        const b = Math.round(color.b + (255 - color.b) * (1 - fade))
        pdf.setFillColor(r, g, b)
        pdf.rect(margin, margin + i, contentWidth, 1, 'F')
      }
    }

    const categoryColor = getCategoryColor(insight.category)

    // ========== PAGE 1: Title + Executive Summary ==========
    
    // Header banner
    pdf.setFillColor(categoryColor.r, categoryColor.g, categoryColor.b)
    pdf.rect(0, 0, pageWidth, 35, 'F')
    
    pdf.setFontSize(24)
    pdf.setTextColor(255, 255, 255)
    pdf.setFont('helvetica', 'bold')
    pdf.text('FinSight Executive Report', pageWidth / 2, 22, { align: 'center' })

    let yPos = 50
    
    // Title
    pdf.setFontSize(20)
    pdf.setTextColor(0, 0, 0)
    pdf.setFont('helvetica', 'bold')
    const titleLines = pdf.splitTextToSize(insight.title, contentWidth)
    pdf.text(titleLines, margin, yPos)
    yPos += titleLines.length * 8 + 10

    // Category badge
    pdf.setFillColor(categoryColor.r, categoryColor.g, categoryColor.b)
    pdf.roundedRect(margin, yPos, 65, 10, 2, 2, 'F')
    pdf.setFontSize(10)
    pdf.setTextColor(255, 255, 255)
    pdf.setFont('helvetica', 'bold')
    pdf.text(getCategoryLabel(insight.category), margin + 32.5, yPos + 7, { align: 'center' })
    yPos += 20

    // Date
    pdf.setFontSize(9)
    pdf.setTextColor(100, 100, 100)
    pdf.setFont('helvetica', 'normal')
    pdf.text(`Generated: ${currentDate}`, margin, yPos)
    yPos += 15

    // Executive Summary section
    pdf.setFontSize(14)
    pdf.setTextColor(0, 0, 0)
    pdf.setFont('helvetica', 'bold')
    pdf.text('Executive Summary', margin, yPos)
    yPos += 8

    pdf.setFontSize(10)
    pdf.setFont('helvetica', 'normal')
    pdf.setTextColor(40, 40, 40)
    const summaryText = (insight as any).executive_summary || insight.summary || insight.description || 'Summary not available'
    const summaryLines = pdf.splitTextToSize(summaryText, contentWidth)
    pdf.text(summaryLines.slice(0, 25), margin, yPos)
    yPos += Math.min(summaryLines.length, 25) * 5 + 10

    // Financial Impact box
    yPos = Math.max(yPos, pageHeight - 75)
    pdf.setFillColor(236, 253, 245)
    pdf.setDrawColor(167, 243, 208)
    pdf.roundedRect(margin, yPos, contentWidth, 28, 3, 3, 'FD')
    
    pdf.setFontSize(11)
    pdf.setTextColor(0, 0, 0)
    pdf.setFont('helvetica', 'bold')
    pdf.text('Financial Impact', margin + 5, yPos + 8)
    
    pdf.setFontSize(18)
    pdf.setTextColor(21, 128, 61)
    pdf.setFont('helvetica', 'bold')
    const savingsText = (insight as any).savings_amount 
      ? `$${Math.round((insight as any).savings_amount).toLocaleString()}`
      : 'TBD'
    pdf.text(savingsText, margin + 5, yPos + 20)
    
    pdf.setFontSize(8)
    pdf.setTextColor(100, 100, 100)
    pdf.setFont('helvetica', 'normal')
    pdf.text('Annual cost reduction opportunity', margin + 5, yPos + 25)

    addFooter()

    // ========== PAGE 2: Recommendations + Methodology ==========
    
    pdf.addPage()
    currentPage++
    yPos = margin

    // Header banner
    pdf.setFillColor(categoryColor.r, categoryColor.g, categoryColor.b)
    pdf.rect(0, 0, pageWidth, 25, 'F')
    
    pdf.setFontSize(16)
    pdf.setTextColor(255, 255, 255)
    pdf.setFont('helvetica', 'bold')
    pdf.text('Recommendations & Methodology', pageWidth / 2, 16, { align: 'center' })
    
    yPos = 40

    // Executive Deep Dive section
    const deepDiveText = (insight as any).executive_deep_dive || (insight as any).impact || ''
    if (deepDiveText) {
      pdf.setFontSize(14)
      pdf.setTextColor(0, 0, 0)
      pdf.setFont('helvetica', 'bold')
      pdf.text('Executive Deep Dive', margin, yPos)
      yPos += 8

      pdf.setFontSize(10)
      pdf.setFont('helvetica', 'normal')
      pdf.setTextColor(40, 40, 40)
      const deepDiveLines = pdf.splitTextToSize(deepDiveText, contentWidth)
      pdf.text(deepDiveLines.slice(0, 15), margin, yPos)
      yPos += Math.min(deepDiveLines.length, 15) * 5 + 10
    }

    // Recommendations section
    pdf.setFontSize(14)
    pdf.setTextColor(0, 0, 0)
    pdf.setFont('helvetica', 'bold')
    pdf.text('Recommended Actions', margin, yPos)
    yPos += 10

    pdf.setFontSize(10)
    pdf.setFont('helvetica', 'normal')
    pdf.setTextColor(40, 40, 40)

    let actions: any[] = []
    try {
      const recommendedActions = (insight as any).recommended_actions || []
      const parsedActions = typeof recommendedActions === 'string' 
        ? JSON.parse(recommendedActions) 
        : recommendedActions
      actions = Array.isArray(parsedActions) ? parsedActions.slice(0, 5) : []
    } catch (e) {
      console.error('Failed to parse recommended_actions:', e)
      actions = []
    }

    if (actions.length > 0) {
      actions.forEach((action: any, index: number) => {
        const actionText = typeof action === 'string' ? action : action.action || JSON.stringify(action)
        
        pdf.setFillColor(148, 163, 184)
        pdf.circle(margin + 3, yPos + 1, 2, 'F')

        const actionLines = pdf.splitTextToSize(actionText, contentWidth - 10)
        pdf.text(actionLines, margin + 8, yPos + 3)
        yPos += actionLines.length * 5 + 6
      })
    } else {
      pdf.text('Detailed recommendations are available in the full insight view.', margin, yPos)
      yPos += 6
    }

    yPos += 10

    // Calculation Methodology section
    pdf.setFontSize(14)
    pdf.setTextColor(0, 0, 0)
    pdf.setFont('helvetica', 'bold')
    pdf.text('Calculation Methodology', margin, yPos)
    yPos += 10

    pdf.setFontSize(10)
    pdf.setFont('helvetica', 'normal')
    pdf.setTextColor(40, 40, 40)
    
    let steps: string[] = []
    try {
      const methodology = (insight as any).calculation_methodology
      if (methodology) {
        const parsedMethodology = typeof methodology === 'string' ? JSON.parse(methodology) : methodology
        if (parsedMethodology && parsedMethodology.step_by_step_instructions) {
          const rawSteps = parsedMethodology.step_by_step_instructions
          steps = typeof rawSteps === 'string' ? JSON.parse(rawSteps) : rawSteps
        }
      }
    } catch (e) {
      console.error('Failed to parse calculation_methodology:', e)
      steps = []
    }
    
    if (steps.length > 0) {
      steps.slice(0, 5).forEach((step: string, idx: number) => {
        pdf.setFont('helvetica', 'bold')
        pdf.text(`${idx + 1}.`, margin, yPos)
        pdf.setFont('helvetica', 'normal')
        
        const stepLines = pdf.splitTextToSize(step, contentWidth - 8)
        pdf.text(stepLines, margin + 6, yPos)
        yPos += stepLines.length * 5 + 4
      })
    } else {
      pdf.text('Step-by-step verification instructions are available in the full insight view.', margin, yPos)
      yPos += 6
    }

    yPos += 10

    // Evidence Files Download section
    pdf.setFillColor(241, 245, 249)
    pdf.setDrawColor(203, 213, 225)
    pdf.roundedRect(margin, yPos, contentWidth, 28, 3, 3, 'FD')
    
    pdf.setFontSize(11)
    pdf.setTextColor(0, 0, 0)
    pdf.setFont('helvetica', 'bold')
    pdf.text('Complete Evidence Package', margin + 5, yPos + 9)
    
    pdf.setFontSize(9)
    pdf.setTextColor(71, 85, 105)
    pdf.setFont('helvetica', 'normal')
    pdf.text('Download transaction data, SQL queries, and supporting evidence from the', margin + 5, yPos + 16)
    pdf.text('insight detail page at insights.finsight.com', margin + 5, yPos + 22)

    addFooter()

    const filename = `FinSight_Insight_${insight.category}_${new Date().toISOString().split('T')[0]}.pdf`
    pdf.save(filename)
  } catch (error) {
    console.error('PDF generation failed:', error)
    throw error
  }
}
