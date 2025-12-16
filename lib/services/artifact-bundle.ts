/**
 * Artifact Bundle Service
 * Creates ZIP archives of all artifacts from a conversation thread
 */

import JSZip from 'jszip'
import { artifactStorage, type Artifact } from '@/lib/storage/artifact-storage'

export interface BundleOptions {
  conversationId: string
  title?: string
  includeMetadata?: boolean
}

export class ArtifactBundleService {
  /**
   * Create ZIP bundle of all artifacts for a conversation
   */
  static async createBundle(options: BundleOptions): Promise<Blob> {
    const { conversationId, title, includeMetadata = true } = options
    
    // Fetch all artifacts for the conversation
    const artifacts = await artifactStorage.getByConversation(conversationId)
    
    if (artifacts.length === 0) {
      throw new Error('No artifacts found for this conversation')
    }
    
    const zip = new JSZip()
    
    // Group artifacts by type for organization
    const folderMap = {
      sql_query: 'SQL Queries',
      data_table: 'Data Tables',
      chart: 'Charts',
      summary: 'Summaries',
      evidence: 'Evidence'
    }
    
    // Add artifacts to ZIP
    for (const artifact of artifacts) {
      const folderName = folderMap[artifact.type as keyof typeof folderMap] || 'Other'
      const folder = zip.folder(folderName)
      
      if (!folder) continue
      
      // Determine file format and content based on artifact type
      let filename: string
      let content: string
      
      switch (artifact.type) {
        case 'sql_query':
          filename = this.sanitizeFilename(`${artifact.title}.sql`)
          content = typeof artifact.data === 'string' 
            ? artifact.data 
            : artifact.data.query || JSON.stringify(artifact.data, null, 2)
          break
          
        case 'data_table':
          filename = this.sanitizeFilename(`${artifact.title}.json`)
          content = JSON.stringify(artifact.data, null, 2)
          
          // Also create CSV if data is tabular
          if (artifact.data.rows && Array.isArray(artifact.data.rows)) {
            const csvFilename = this.sanitizeFilename(`${artifact.title}.csv`)
            const csvContent = this.convertToCSV(artifact.data.rows, artifact.data.columns)
            folder.file(csvFilename, csvContent)
          }
          break
          
        case 'chart':
          filename = this.sanitizeFilename(`${artifact.title}.json`)
          content = JSON.stringify(artifact.data, null, 2)
          break
          
        case 'summary':
        case 'evidence':
          filename = this.sanitizeFilename(`${artifact.title}.txt`)
          content = typeof artifact.data === 'string'
            ? artifact.data
            : artifact.data.content || JSON.stringify(artifact.data, null, 2)
          break
          
        default:
          filename = this.sanitizeFilename(`${artifact.title}.json`)
          content = JSON.stringify(artifact.data, null, 2)
      }
      
      folder.file(filename, content)
      
      // Add metadata file for each artifact if requested
      if (includeMetadata) {
        const metadataFilename = this.sanitizeFilename(`${artifact.title}_metadata.json`)
        const metadataContent = JSON.stringify({
          id: artifact.id,
          type: artifact.type,
          title: artifact.title,
          metadata: artifact.metadata,
          createdAt: artifact.createdAt,
          expiresAt: artifact.expiresAt
        }, null, 2)
        folder.file(metadataFilename, metadataContent)
      }
    }
    
    // Add README file
    const readme = this.generateReadme(title || 'Conversation', artifacts.length)
    zip.file('README.txt', readme)
    
    // Add manifest file
    if (includeMetadata) {
      const manifest = this.generateManifest(artifacts)
      zip.file('manifest.json', JSON.stringify(manifest, null, 2))
    }
    
    // Generate ZIP blob
    return await zip.generateAsync({ 
      type: 'blob',
      compression: 'DEFLATE',
      compressionOptions: { level: 6 }
    })
  }

  /**
   * Download artifact bundle
   */
  static async downloadBundle(options: BundleOptions): Promise<void> {
    try {
      const blob = await this.createBundle(options)
      const filename = this.generateBundleFilename(options.title)
      
      // Trigger download
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      URL.revokeObjectURL(url)
    } catch (error) {
      console.error('[ArtifactBundle] Download error:', error)
      throw error
    }
  }

  /**
   * Generate bundle filename
   */
  private static generateBundleFilename(title: string | undefined): string {
    const sanitized = (title || 'conversation')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .substring(0, 50)
    
    const timestamp = new Date().toISOString().split('T')[0]
    return `finsight-artifacts-${sanitized}-${timestamp}.zip`
  }

  /**
   * Sanitize filename for ZIP
   */
  private static sanitizeFilename(filename: string): string {
    return filename
      .replace(/[<>:"/\\|?*]/g, '_')
      .replace(/\s+/g, '_')
      .substring(0, 200)
  }

  /**
   * Convert table data to CSV
   */
  private static convertToCSV(rows: any[], columns?: string[]): string {
    if (rows.length === 0) return ''
    
    const headers = columns || Object.keys(rows[0])
    const csvRows: string[] = []
    
    // Add header row
    csvRows.push(headers.map(h => this.escapeCSVField(String(h))).join(','))
    
    // Add data rows
    for (const row of rows) {
      const values = headers.map(header => {
        const value = row[header]
        return this.escapeCSVField(value != null ? String(value) : '')
      })
      csvRows.push(values.join(','))
    }
    
    return csvRows.join('\n')
  }

  /**
   * Escape CSV field
   */
  private static escapeCSVField(field: string): string {
    if (field.includes(',') || field.includes('"') || field.includes('\n')) {
      return `"${field.replace(/"/g, '""')}"`
    }
    return field
  }

  /**
   * Generate README content
   */
  private static generateReadme(title: string, artifactCount: number): string {
    return `FinSight Artifact Bundle
=========================

Conversation: ${title}
Exported: ${new Date().toLocaleString()}
Total Artifacts: ${artifactCount}

This ZIP archive contains all artifacts generated during your FinSight conversation.

Folder Structure:
-----------------
- SQL Queries/     SQL queries generated during the conversation
- Data Tables/     Data tables in JSON and CSV formats
- Charts/          Chart configurations and data
- Summaries/       Summary reports and analysis
- Evidence/        Supporting evidence and documentation

Files:
------
- manifest.json    Complete list of all artifacts with metadata
- README.txt       This file

For more information, visit: https://finsight.io/docs
`
  }

  /**
   * Generate manifest file
   */
  private static generateManifest(artifacts: Artifact[]): any {
    return {
      version: '1.0',
      generatedAt: new Date().toISOString(),
      artifactCount: artifacts.length,
      artifacts: artifacts.map(a => ({
        id: a.id,
        type: a.type,
        title: a.title,
        createdAt: a.createdAt,
        metadata: {
          query: a.metadata.query,
          persona: a.metadata.persona,
          recordCount: a.metadata.recordCount,
          dataSource: a.metadata.dataSource
        }
      }))
    }
  }
}
