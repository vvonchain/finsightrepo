import jsPDF from 'jspdf'

export interface ChatExportData {
  title: string
  mode: 'analyst' | 'executive'
  messages: Array<{
    role: string
    content: string
    timestamp?: string
    mode?: string
    metadata?: any
    feedback?: 'positive' | 'negative'
  }>
  metadata?: {
    updatedAt: string
    messageCount: number
    evidenceReferences?: Array<{
      evidenceId: string
      evidenceType: string
      confidenceScore?: number
      dataSource?: string
    }>
  }
}

export class ChatConversationPDF {
  private doc: jsPDF
  private currentY: number = 20
  private margin: number = 20
  private pageWidth: number
  private pageHeight: number
  private contentWidth: number

  constructor() {
    this.doc = new jsPDF('p', 'mm', 'a4')
    this.pageWidth = this.doc.internal.pageSize.getWidth()
    this.pageHeight = this.doc.internal.pageSize.getHeight()
    this.contentWidth = this.pageWidth - 2 * this.margin
  }

  public async generateChatReport(data: ChatExportData): Promise<void> {
    // Add header
    this.addHeader(data.title, data.mode, data.metadata?.updatedAt || new Date().toISOString())
    
    // Add metadata summary
    this.addMetadataSummary(data)
    
    // Add conversation messages
    this.addMessages(data.messages)
    
    // Add footer
    this.addFooter()
  }

  private addHeader(title: string, mode: string, timestamp: string): void {
    // Header background
    this.doc.setFillColor(79, 70, 229) // violet-600
    this.doc.rect(0, 0, this.pageWidth, 40, 'F')
    
    // LiveAgent branding
    this.doc.setTextColor(255, 255, 255)
    this.doc.setFontSize(22)
    this.doc.setFont('helvetica', 'bold')
    this.doc.text('LiveAgent Chat', this.margin, 20)
    
    // Mode badge
    const modeBadge = mode === 'executive' ? 'Executive Mode' : 'Analyst Mode'
    this.doc.setFontSize(10)
    this.doc.setFont('helvetica', 'normal')
    const modeX = this.pageWidth - this.margin - this.doc.getTextWidth(modeBadge) - 4
    this.doc.setFillColor(mode === 'executive' ? 147 : 59, mode === 'executive' ? 51 : 130, mode === 'executive' ? 234 : 246) // purple/blue
    this.doc.roundedRect(modeX, 14, this.doc.getTextWidth(modeBadge) + 4, 8, 2, 2, 'F')
    this.doc.text(modeBadge, modeX + 2, 20)
    
    // Subtitle
    this.doc.setFontSize(11)
    this.doc.text('Conversation Export', this.margin, 30)
    
    // Timestamp
    this.doc.setFontSize(9)
    this.doc.text(`Generated: ${new Date().toLocaleString()}`, this.margin, 36)
    
    // Conversation title
    this.currentY = 55
    this.doc.setTextColor(31, 41, 55)
    this.doc.setFontSize(16)
    this.doc.setFont('helvetica', 'bold')
    const titleLines = this.doc.splitTextToSize(title, this.contentWidth)
    titleLines.forEach((line: string, index: number) => {
      this.doc.text(line, this.margin, this.currentY + index * 7)
    })
    
    this.currentY += titleLines.length * 7 + 10
    this.addHorizontalLine()
  }

  private addMetadataSummary(data: ChatExportData): void {
    this.checkPageBreak(40)
    
    // Summary section header
    this.doc.setFillColor(239, 246, 255) // blue-50
    this.doc.rect(this.margin, this.currentY - 2, this.contentWidth, 10, 'F')
    this.doc.setTextColor(37, 99, 235) // blue-600
    this.doc.setFontSize(12)
    this.doc.setFont('helvetica', 'bold')
    this.doc.text('Conversation Summary', this.margin + 3, this.currentY + 5)
    
    this.currentY += 15
    
    // Metadata grid
    this.doc.setTextColor(55, 65, 81)
    this.doc.setFontSize(10)
    this.doc.setFont('helvetica', 'normal')
    
    const metadata = [
      { label: 'Total Messages', value: data.metadata?.messageCount?.toString() || '0' },
      { label: 'Mode', value: data.mode === 'executive' ? 'Executive (Strategic)' : 'Analyst (Tactical)' },
      { label: 'Last Updated', value: data.metadata?.updatedAt ? new Date(data.metadata.updatedAt).toLocaleString() : 'N/A' },
      { label: 'Evidence Artifacts', value: data.metadata?.evidenceReferences?.length?.toString() || '0' }
    ]
    
    metadata.forEach((item, index) => {
      const yPos = this.currentY + Math.floor(index / 2) * 10
      const xPos = index % 2 === 0 ? this.margin : this.pageWidth / 2
      
      this.doc.setFont('helvetica', 'bold')
      this.doc.text(`${item.label}:`, xPos, yPos)
      this.doc.setFont('helvetica', 'normal')
      this.doc.text(item.value, xPos + 35, yPos)
    })
    
    this.currentY += 25
    
    // Evidence references
    if (data.metadata?.evidenceReferences && data.metadata.evidenceReferences.length > 0) {
      this.doc.setFillColor(243, 244, 246) // gray-100
      this.doc.rect(this.margin, this.currentY, this.contentWidth, 8, 'F')
      this.doc.setFont('helvetica', 'bold')
      this.doc.setFontSize(9)
      this.doc.text('Evidence Artifacts', this.margin + 2, this.currentY + 5)
      this.currentY += 10
      
      data.metadata.evidenceReferences.slice(0, 5).forEach((evidence, index) => {
        this.doc.setFont('helvetica', 'normal')
        this.doc.setFontSize(8)
        const evidenceText = `• ${evidence.evidenceType.replace('_', ' ')} ${evidence.confidenceScore ? `(${Math.round(evidence.confidenceScore)}% confidence)` : ''} - ${evidence.dataSource || 'N/A'}`
        this.doc.text(evidenceText, this.margin + 4, this.currentY)
        this.currentY += 5
      })
      
      if (data.metadata.evidenceReferences.length > 5) {
        this.doc.setTextColor(107, 114, 128)
        this.doc.text(`... and ${data.metadata.evidenceReferences.length - 5} more artifacts`, this.margin + 4, this.currentY)
        this.currentY += 5
      }
    }
    
    this.currentY += 10
    this.addHorizontalLine()
  }

  private addMessages(messages: ChatExportData['messages']): void {
    this.doc.setFontSize(12)
    this.doc.setFont('helvetica', 'bold')
    this.doc.setTextColor(31, 41, 55)
    this.doc.text('Conversation Transcript', this.margin, this.currentY)
    this.currentY += 10
    
    messages.forEach((message, index) => {
      this.checkPageBreak(30)
      
      // Message header
      const isUser = message.role === 'user'
      const bgColor = isUser ? [59, 130, 246] : [139, 92, 246] // blue-500 / violet-500
      const lightBg = isUser ? [239, 246, 255] : [245, 243, 255] // blue-50 / violet-50
      
      // Message number and role
      this.doc.setFillColor(bgColor[0], bgColor[1], bgColor[2])
      this.doc.rect(this.margin, this.currentY, this.contentWidth, 8, 'F')
      
      this.doc.setTextColor(255, 255, 255)
      this.doc.setFontSize(10)
      this.doc.setFont('helvetica', 'bold')
      this.doc.text(`Message ${index + 1}: ${isUser ? 'User Query' : 'AI Response'}`, this.margin + 2, this.currentY + 5)
      
      // Mode and timestamp
      if (!isUser && message.mode) {
        const modeText = message.mode === 'executive' ? 'Executive' : 'Analyst'
        const textWidth = this.doc.getTextWidth(modeText)
        this.doc.setFontSize(8)
        this.doc.text(modeText, this.pageWidth - this.margin - textWidth - 2, this.currentY + 5)
      }
      
      this.currentY += 10
      
      // Message content
      this.doc.setFillColor(lightBg[0], lightBg[1], lightBg[2])
      const contentStartY = this.currentY
      
      this.doc.setTextColor(55, 65, 81)
      this.doc.setFontSize(9)
      this.doc.setFont('helvetica', 'normal')
      
      // Split content into lines
      const contentLines = this.doc.splitTextToSize(message.content, this.contentWidth - 6)
      const contentHeight = contentLines.length * 5 + 8
      
      // Draw content background
      this.doc.rect(this.margin, contentStartY, this.contentWidth, contentHeight, 'F')
      
      // Draw content text
      contentLines.forEach((line: string, lineIndex: number) => {
        this.checkPageBreak(6)
        this.doc.text(line, this.margin + 3, this.currentY + 5 + lineIndex * 5)
      })
      
      this.currentY += contentHeight + 2
      
      // Metadata footer
      if (message.metadata || message.feedback || message.timestamp) {
        this.doc.setTextColor(107, 114, 128)
        this.doc.setFontSize(7)
        const footerItems = []
        
        if (message.timestamp) {
          footerItems.push(`Time: ${new Date(message.timestamp).toLocaleTimeString()}`)
        }
        if (message.metadata?.executionTime) {
          footerItems.push(`Exec: ${(message.metadata.executionTime / 1000).toFixed(2)}s`)
        }
        if (message.metadata?.confidence) {
          footerItems.push(`Confidence: ${Math.round(message.metadata.confidence * 100)}%`)
        }
        if (message.feedback) {
          footerItems.push(`Feedback: ${message.feedback === 'positive' ? '👍 Helpful' : '👎 Not Helpful'}`)
        }
        
        if (footerItems.length > 0) {
          this.doc.text(footerItems.join(' | '), this.margin + 3, this.currentY)
          this.currentY += 6
        }
      }
      
      this.currentY += 8
    })
  }

  private addFooter(): void {
    const footerY = this.pageHeight - 15
    
    this.doc.setFillColor(249, 250, 251) // gray-50
    this.doc.rect(0, footerY - 5, this.pageWidth, 20, 'F')
    
    this.doc.setTextColor(107, 114, 128)
    this.doc.setFontSize(8)
    this.doc.setFont('helvetica', 'normal')
    
    this.doc.text('LiveAgent Financial Analytics Platform', this.pageWidth / 2, footerY + 5, { align: 'center' })
    this.doc.text('Confidential - For Internal Use Only', this.pageWidth / 2, footerY + 10, { align: 'center' })
  }

  private addHorizontalLine(): void {
    this.doc.setDrawColor(229, 231, 235) // gray-200
    this.doc.setLineWidth(0.5)
    this.doc.line(this.margin, this.currentY, this.pageWidth - this.margin, this.currentY)
    this.currentY += 5
  }

  private checkPageBreak(requiredSpace: number): void {
    if (this.currentY + requiredSpace > this.pageHeight - 25) {
      this.doc.addPage()
      this.currentY = 20
    }
  }

  public save(filename: string): void {
    this.doc.save(filename)
  }
}

export async function exportChatToPDF(data: ChatExportData): Promise<void> {
  const pdfGenerator = new ChatConversationPDF()
  await pdfGenerator.generateChatReport(data)
  
  const sanitizedTitle = data.title.replace(/[^a-z0-9]/gi, '_').substring(0, 50)
  const filename = `LiveAgent_Chat_${sanitizedTitle}_${new Date().toISOString().split('T')[0]}.pdf`
  pdfGenerator.save(filename)
}

export async function exportChatToCSV(data: ChatExportData): Promise<void> {
  const rows: string[][] = []
  
  // Header row
  rows.push([
    'Message #',
    'Role',
    'Mode',
    'Content',
    'Timestamp',
    'Execution Time (s)',
    'Confidence',
    'Feedback',
    'Evidence Type',
    'Evidence Confidence',
    'Data Source'
  ])
  
  // Create a mapping of message evidence if available
  const evidenceByMessage = new Map<number, any>()
  
  // Data rows
  data.messages.forEach((message, index) => {
    const evidence = data.metadata?.evidenceReferences?.[index]
    
    rows.push([
      (index + 1).toString(),
      message.role === 'user' ? 'User' : 'AI',
      message.mode || data.mode || 'N/A',
      `"${message.content.replace(/"/g, '""')}"`, // Escape quotes in CSV
      message.timestamp ? new Date(message.timestamp).toISOString() : 'N/A',
      message.metadata?.executionTime ? (message.metadata.executionTime / 1000).toFixed(2) : 'N/A',
      message.metadata?.confidence ? Math.round(message.metadata.confidence * 100).toString() + '%' : 'N/A',
      message.feedback || 'N/A',
      evidence?.evidenceType || 'N/A',
      evidence?.confidenceScore ? Math.round(evidence.confidenceScore).toString() + '%' : 'N/A',
      evidence?.dataSource || 'N/A'
    ])
  })
  
  // Add dataset summary section
  rows.push([]) // Empty row
  rows.push(['DATASET SUMMARY'])
  rows.push(['Total Messages', data.metadata?.messageCount?.toString() || '0'])
  rows.push(['Conversation Mode', data.mode === 'executive' ? 'Executive (Strategic)' : 'Analyst (Tactical)'])
  rows.push(['Last Updated', data.metadata?.updatedAt ? new Date(data.metadata.updatedAt).toLocaleString() : 'N/A'])
  rows.push(['Total Evidence Artifacts', data.metadata?.evidenceReferences?.length?.toString() || '0'])
  
  if (data.metadata?.evidenceReferences && data.metadata.evidenceReferences.length > 0) {
    rows.push([]) // Empty row
    rows.push(['EVIDENCE ARTIFACTS SUMMARY'])
    rows.push(['Evidence ID', 'Type', 'Confidence', 'Data Source'])
    
    data.metadata.evidenceReferences.forEach(evidence => {
      rows.push([
        evidence.evidenceId,
        evidence.evidenceType,
        evidence.confidenceScore ? Math.round(evidence.confidenceScore).toString() + '%' : 'N/A',
        evidence.dataSource || 'N/A'
      ])
    })
  }
  
  // Convert to CSV string
  const csvContent = rows.map(row => row.join(',')).join('\n')
  
  // Download CSV
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const link = document.createElement('a')
  const url = URL.createObjectURL(blob)
  
  const sanitizedTitle = data.title.replace(/[^a-z0-9]/gi, '_').substring(0, 50)
  link.setAttribute('href', url)
  link.setAttribute('download', `LiveAgent_Chat_${sanitizedTitle}_${new Date().toISOString().split('T')[0]}.csv`)
  link.style.visibility = 'hidden'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
}
