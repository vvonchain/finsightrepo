import { NextRequest, NextResponse } from 'next/server'
import { Database } from '@/lib/database'
import { generatePrinterFriendlyPDF } from '@/lib/services/insight-pdf-printer-friendly'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id: idStr } = await params
    const insightId = parseInt(idStr)
    
    if (isNaN(insightId)) {
      return NextResponse.json(
        { error: 'Invalid insight ID' },
        { status: 400 }
      )
    }

    const insightResult = await Database.query(
      `SELECT 
        id,
        title,
        category,
        description,
        hfm_entities,
        hfm_cost_groups,
        suppliers,
        commodities,
        time_period_years,
        annualized_baseline,
        savings_lower_bound,
        savings_upper_bound,
        confidence,
        key_findings,
        recommendations,
        review_status
      FROM ai_insights 
      WHERE id = $1`,
      [insightId]
    )

    if (insightResult.rows.length === 0) {
      return NextResponse.json(
        { error: 'Insight not found' },
        { status: 404 }
      )
    }

    const insight = insightResult.rows[0]

    console.log(`[PDF] Generating printer-friendly PDF for Insight #${insightId}`)

    const pdfBuffer = await generatePrinterFriendlyPDF(insight)

    const titleSlug = insight.title
      .substring(0, 40)
      .replace(/[^a-z0-9\s-]/gi, '')
      .replace(/\s+/g, '-')
      .toLowerCase()
      .replace(/-+$/, '')
      .replace(/^-+/, '')
    
    const filename = `Insight-${insightId}-${titleSlug}.pdf`

    console.log(`[PDF] PDF generated successfully: ${filename}`)

    return new NextResponse(pdfBuffer, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Content-Length': pdfBuffer.length.toString()
      }
    })
  } catch (error: any) {
    console.error('[PDF] Error generating PDF:', error)
    return NextResponse.json(
      { 
        error: 'Failed to generate PDF',
        details: error.message 
      },
      { status: 500 }
    )
  }
}
