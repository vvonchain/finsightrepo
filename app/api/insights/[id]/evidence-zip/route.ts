import { NextRequest, NextResponse } from 'next/server'
import { Database } from '@/lib/database'
import fs from 'fs/promises'
import path from 'path'
import JSZip from 'jszip'

/**
 * GET /api/insights/[id]/evidence-zip
 * 
 * Downloads a ZIP file containing:
 * 1. Raw transaction evidence tables (the actual data shown in Evidence section)
 * 2. Pivot tables (by supplier, entity, cost group, etc.)
 * 
 * Reads from the same approved evidence directory as the Evidence section
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: idStr } = await params
    const insightId = parseInt(idStr)
    
    if (isNaN(insightId)) {
      return NextResponse.json({ error: 'Invalid insight ID' }, { status: 400 })
    }
    
    // Get insight title and approval info
    const insightResult = await Database.query(
      `SELECT i.id, i.title, ea.approved_file_path, ea.status
       FROM ai_insights i
       LEFT JOIN evidence_approvals ea ON ea.insight_id = i.id
       WHERE i.id = $1`,
      [insightId]
    )
    
    if (insightResult.rows.length === 0) {
      return NextResponse.json({ error: 'Insight not found' }, { status: 404 })
    }
    
    const insight = insightResult.rows[0]
    const insightTitle = insight.title
    
    // Create URL-safe slug from title
    const cleanTitle = insightTitle
      .replace(/:\s*\$?\d+[kKmM]?\s*(opportunity|savings|reduction)?/gi, '')
      .replace(/\s*-\s*\$?\d+[kKmM]?\s*(opportunity|savings|reduction)?/gi, '')
      .trim()
    
    const titleSlug = cleanTitle
      .substring(0, 50)
      .replace(/[^a-z0-9\s-]/gi, '')
      .replace(/\s+/g, '-')
      .toLowerCase()
      .replace(/-+$/, '')
      .replace(/^-+/, '')
    
    // Determine evidence directory path
    let evidenceDir: string
    
    if (insight.approved_file_path) {
      // Use immutable approved directory
      evidenceDir = path.join(process.cwd(), insight.approved_file_path)
    } else {
      // Fallback to staging directory
      const slugTitle = insightTitle
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .substring(0, 50)
      
      evidenceDir = path.join(
        process.cwd(),
        'evidence-staging',
        `insight_${insightId}_${slugTitle}`
      )
    }
    
    // Check if directory exists
    try {
      await fs.access(evidenceDir)
    } catch {
      return NextResponse.json(
        { error: 'Evidence files not found', expectedPath: evidenceDir },
        { status: 404 }
      )
    }
    
    // Create ZIP archive
    const zip = new JSZip()
    
    // Read all CSV files from evidence directory
    const dirFiles = await fs.readdir(evidenceDir)
    const csvFiles = dirFiles.filter(file => file.endsWith('.csv'))
    
    if (csvFiles.length === 0) {
      return NextResponse.json(
        { error: 'No evidence CSV files found in directory' },
        { status: 404 }
      )
    }
    
    console.log(`[EvidenceZip] Processing ${csvFiles.length} CSV files for insight ${insightId}`)
    
    // Add each CSV file to the ZIP - preserve original filenames to avoid collisions
    for (const csvFile of csvFiles) {
      const csvPath = path.join(evidenceDir, csvFile)
      
      try {
        const content = await fs.readFile(csvPath)
        
        // Use original filename to avoid collisions between similar pivot types
        // Original filenames already have insight ID prefix (e.g., "1_professional_services_rationalization_pivot_supplier.csv")
        zip.file(csvFile, content)
        
        console.log(`[EvidenceZip] Added ${csvFile}`)
      } catch (err) {
        console.error(`[EvidenceZip] Failed to read ${csvFile}:`, err)
      }
    }
    
    // Check if we added any files
    const addedFiles = Object.keys(zip.files)
    if (addedFiles.length === 0) {
      return NextResponse.json(
        { error: 'Failed to add any files to ZIP' },
        { status: 500 }
      )
    }
    
    console.log(`[EvidenceZip] Created ZIP with ${addedFiles.length} files`)
    
    // Generate ZIP blob
    const zipBlob = await zip.generateAsync({ type: 'nodebuffer' })
    
    // Create ZIP filename
    const zipFilename = `Insight-${insightId}-${titleSlug}-evidence.zip`
    
    // Return ZIP as download
    return new NextResponse(zipBlob, {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${zipFilename}"`,
        'Content-Length': zipBlob.length.toString()
      }
    })
    
  } catch (error: any) {
    console.error('[EvidenceZipAPI] Error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to generate evidence zip' },
      { status: 500 }
    )
  }
}
