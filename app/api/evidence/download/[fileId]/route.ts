import { NextRequest, NextResponse } from 'next/server'
import { Database } from '@/lib/database'
import { ObjectStorageService, objectStorageClient } from '@/server/objectStorage'
import Papa from 'papaparse'

/**
 * Embedding and technical columns to filter from CSV exports
 */
const EMBEDDING_COLUMNS = [
  'supplier_embedding',
  'supplier_embedding_768',
  'commodity_embedding',
  'commodity_embedding_768',
  'combined_text_embedding',
  'combined_text_embedding_768',
  'search_text',
  'supplier_e',
  'commodit',
  'combined_search_text',
  'combined_text_embe',
  'embedding',
  'vector',
  'search_vector',
  'tsv',
  'tsvector'
]

/**
 * Filter out embedding and technical columns from data
 */
function filterEmbeddingColumns(data: any[]): any[] {
  if (!data || data.length === 0) return data
  
  return data.map(row => {
    const cleaned: any = {}
    Object.keys(row).forEach(key => {
      const isEmbeddingColumn = EMBEDDING_COLUMNS.some(
        embCol => key.toLowerCase().includes(embCol.toLowerCase())
      )
      
      if (!isEmbeddingColumn) {
        cleaned[key] = row[key]
      }
    })
    return cleaned
  })
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ fileId: string }> }
) {
  try {
    const { fileId: fileIdStr } = await params
    const fileId = parseInt(fileIdStr)

    // Handle virtual evidence files (id=-1) that use evidence_data_json fallback
    if (fileId === -1) {
      const insightId = request.nextUrl.searchParams.get('insightId')
      
      if (!insightId) {
        return NextResponse.json(
          { error: 'insightId query parameter required for virtual evidence' },
          { status: 400 }
        )
      }

      // Get insight with evidence_data_json
      const insightResult = await Database.query(
        `SELECT id, title, evidence_data_json FROM ai_insights WHERE id = $1`,
        [parseInt(insightId)]
      )

      if (insightResult.rows.length === 0) {
        return NextResponse.json(
          { error: 'Insight not found' },
          { status: 404 }
        )
      }

      const insight = insightResult.rows[0]
      let evidenceData: any[] = []

      // Parse evidence_data_json
      try {
        const rawData = insight.evidence_data_json
        if (typeof rawData === 'string') {
          evidenceData = JSON.parse(rawData)
        } else if (Array.isArray(rawData)) {
          evidenceData = rawData
        }
      } catch (e) {
        console.error('[EvidenceAPI] Could not parse evidence_data_json:', e)
        return NextResponse.json(
          { error: 'Invalid evidence data format' },
          { status: 500 }
        )
      }

      // Filter out summary rows
      let transactions = evidenceData.filter(row => !row._summary_row)

      if (transactions.length === 0) {
        return NextResponse.json(
          { error: 'No evidence data available' },
          { status: 404 }
        )
      }

      // CRITICAL FIX: Filter out embedding columns before CSV export
      transactions = filterEmbeddingColumns(transactions)
      console.log(`[EvidenceAPI] Filtered embedding columns from ${transactions.length} virtual evidence records`)

      // Convert JSON array to CSV using Papa.unparse
      const csv = Papa.unparse(transactions)

      // Generate filename with insight ID (create slug from title to match ZIP/PDF downloads)
      const titleSlug = insight.title
        .substring(0, 50)
        .replace(/[^a-z0-9\s-]/gi, '')
        .replace(/\s+/g, '-')
        .toLowerCase()
        .replace(/-+$/, '')
      
      const filename = `Insight-${insightId}-${titleSlug}-baanspending.csv`

      console.log(`[EvidenceAPI] Generated CSV for virtual evidence: insight #${insightId}, ${transactions.length} records`)

      // Return CSV as download
      return new NextResponse(csv, {
        headers: {
          'Content-Type': 'text/csv',
          'Content-Disposition': `attachment; filename="${filename}"`,
          'Cache-Control': 'private, max-age=3600'
        }
      })
    }

    // Handle regular evidence files from object storage
    // Get evidence file metadata from database (including insight title for slugified filename)
    const result = await Database.query(
      `SELECT ief.*, ai.id as insight_id, ai.title as insight_title
       FROM insight_evidence_files ief
       JOIN ai_insights ai ON ai.id = ief.insight_id
       WHERE ief.id = $1`,
      [fileId]
    )

    if (result.rows.length === 0) {
      return NextResponse.json(
        { error: 'Evidence file not found' },
        { status: 404 }
      )
    }

    const evidenceFile = result.rows[0]
    const filePath = evidenceFile.file_path

    // Parse object storage path
    const pathParts = filePath.split('/')
    const bucketName = pathParts[1]
    const objectName = pathParts.slice(2).join('/')

    // Get file from object storage
    const bucket = objectStorageClient.bucket(bucketName)
    const file = bucket.file(objectName)

    // Check if file exists
    const [exists] = await file.exists()
    if (!exists) {
      return NextResponse.json(
        { error: 'File not found in object storage' },
        { status: 404 }
      )
    }

    // Get file content
    const [fileContent] = await file.download()

    // CRITICAL FIX: Parse CSV, filter embedding columns, then re-export
    const csvString = fileContent.toString('utf-8')
    
    // Parse CSV
    const parseResult = Papa.parse(csvString, {
      header: true,
      skipEmptyLines: true,
      dynamicTyping: true
    })

    if (parseResult.errors.length > 0) {
      console.warn('[EvidenceAPI] CSV parse warnings:', parseResult.errors)
    }

    // Filter embedding columns
    const filteredData = filterEmbeddingColumns(parseResult.data)
    console.log(`[EvidenceAPI] Filtered embedding columns from ${filteredData.length} stored evidence records`)

    // Convert back to CSV
    const filteredCSV = Papa.unparse(filteredData)

    // Generate slugified filename to match ZIP and PDF download format
    const titleSlug = evidenceFile.insight_title
      .substring(0, 50)
      .replace(/[^a-z0-9\s-]/gi, '')
      .replace(/\s+/g, '-')
      .toLowerCase()
      .replace(/-+$/, '')
    
    const filename = `Insight-${evidenceFile.insight_id}-${titleSlug}-${evidenceFile.evidence_type}.csv`

    console.log(`[EvidenceAPI] Generated filtered CSV for stored evidence: insight #${evidenceFile.insight_id}, filename: ${filename}`)

    // Return filtered file as download
    return new NextResponse(filteredCSV, {
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'private, max-age=3600',
        'X-Filtered-Embeddings': 'true',
        'X-Record-Count': filteredData.length.toString()
      }
    })
  } catch (error: any) {
    console.error('[EvidenceAPI] Error downloading file:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to download file' },
      { status: 500 }
    )
  }
}
