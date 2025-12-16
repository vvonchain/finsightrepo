import { NextResponse } from 'next/server'
import { PortfolioSummaryService } from '@/lib/services/portfolio-summary-service'

export const dynamic = 'force-dynamic'
export const revalidate = 0

export async function GET() {
  try {
    const summary = await PortfolioSummaryService.getPortfolioSummary()
    return NextResponse.json(summary)
  } catch (error) {
    console.error('Error fetching portfolio summary:', error)
    return NextResponse.json(
      { error: 'Failed to fetch portfolio summary' },
      { status: 500 }
    )
  }
}
