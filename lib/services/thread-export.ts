/**
 * Thread Export Service
 * Exports chat conversations as TXT or JSON
 */

export interface ExportMessage {
  role: 'user' | 'assistant'
  content: string
  timestamp?: Date
  persona?: string
}

export interface ExportMetadata {
  title: string
  exportedAt: string
  messageCount: number
  mode: string
}

export class ThreadExportService {
  /**
   * Export conversation as plain text
   */
  static exportAsText(
    messages: ExportMessage[],
    metadata?: Partial<ExportMetadata>
  ): string {
    const lines: string[] = []
    
    // Header
    lines.push('=' .repeat(80))
    lines.push('FINSIGHT CHAT CONVERSATION')
    lines.push('=' .repeat(80))
    lines.push('')
    
    if (metadata?.title) {
      lines.push(`Title: ${metadata.title}`)
    }
    if (metadata?.mode) {
      lines.push(`Mode: ${metadata.mode}`)
    }
    lines.push(`Messages: ${messages.length}`)
    lines.push(`Exported: ${new Date().toLocaleString()}`)
    lines.push('')
    lines.push('-' .repeat(80))
    lines.push('')
    
    // Messages
    messages.forEach((message, index) => {
      const role = message.role === 'user' ? 'USER' : 'ASSISTANT'
      const timestamp = message.timestamp 
        ? ` (${new Date(message.timestamp).toLocaleString()})`
        : ''
      const persona = message.persona ? ` [${message.persona.toUpperCase()}]` : ''
      
      lines.push(`[${index + 1}] ${role}${persona}${timestamp}`)
      lines.push('')
      lines.push(message.content.trim())
      lines.push('')
      lines.push('-' .repeat(80))
      lines.push('')
    })
    
    // Footer
    lines.push('')
    lines.push('End of conversation')
    lines.push(`Total messages: ${messages.length}`)
    lines.push(`Exported at: ${new Date().toLocaleString()}`)
    
    return lines.join('\n')
  }

  /**
   * Export conversation as JSON
   */
  static exportAsJSON(
    messages: ExportMessage[],
    metadata?: Partial<ExportMetadata>
  ): string {
    const exportData = {
      version: '1.0',
      exportedAt: new Date().toISOString(),
      metadata: {
        title: metadata?.title || 'Untitled Conversation',
        mode: metadata?.mode || 'pro',
        messageCount: messages.length,
        ...(metadata || {})
      },
      messages: messages.map((msg, index) => ({
        index: index + 1,
        role: msg.role,
        content: msg.content,
        timestamp: msg.timestamp ? new Date(msg.timestamp).toISOString() : undefined,
        persona: msg.persona
      }))
    }
    
    return JSON.stringify(exportData, null, 2)
  }

  /**
   * Download export as file
   */
  static downloadExport(
    content: string,
    filename: string,
    mimeType: string = 'text/plain'
  ): void {
    const blob = new Blob([content], { type: mimeType })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  /**
   * Generate filename for export
   */
  static generateFilename(
    title: string | undefined,
    format: 'txt' | 'json'
  ): string {
    const sanitizedTitle = (title || 'conversation')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .substring(0, 50)
    
    const timestamp = new Date().toISOString().split('T')[0]
    return `finsight-chat-${sanitizedTitle}-${timestamp}.${format}`
  }

  /**
   * Export and download as TXT
   */
  static exportAndDownloadText(
    messages: ExportMessage[],
    metadata?: Partial<ExportMetadata>
  ): void {
    const content = this.exportAsText(messages, metadata)
    const filename = this.generateFilename(metadata?.title, 'txt')
    this.downloadExport(content, filename, 'text/plain')
  }

  /**
   * Export and download as JSON
   */
  static exportAndDownloadJSON(
    messages: ExportMessage[],
    metadata?: Partial<ExportMetadata>
  ): void {
    const content = this.exportAsJSON(messages, metadata)
    const filename = this.generateFilename(metadata?.title, 'json')
    this.downloadExport(content, filename, 'application/json')
  }
}
