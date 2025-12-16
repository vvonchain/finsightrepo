import { NextRequest, NextResponse } from 'next/server'
import { Database } from '@/lib/database'
import { ChatSummaryFormatter } from '@/lib/utils/chat-summary-formatter'
import { InsightContentSanitizer } from '@/lib/services/insight-content-sanitizer'
import { requireAuth } from '@/lib/dal'

export const dynamic = 'force-dynamic'
export const maxDuration = 300 // 5 minutes for long-running operation

interface Insight {
  id: number
  title: string
  category: string
  executive_summary: string
  evidence_sql: string | null
  savings_amount: number | null
  savings_lower_bound: number | null
  savings_upper_bound: number | null
  annualized_baseline: number | null
  review_status: string
  use_average_baseline: boolean | null
  filtered_transaction_count: number | null
  source_tables: string[] | null
  time_period_years: number[] | null
}

export async function POST(request: NextRequest) {
  try {
    // Require authentication
    await requireAuth()
    
    console.log('[Regenerate Chat Summaries] Starting regeneration...')
    
    // Fetch all insights including evidence_sql for sanitization detection
    const result = await Database.query(`
      SELECT 
        id,
        title,
        category,
        executive_summary,
        evidence_sql,
        savings_amount,
        savings_lower_bound,
        savings_upper_bound,
        annualized_baseline,
        review_status,
        use_average_baseline,
        filtered_transaction_count,
        source_tables,
        time_period_years
      FROM ai_insights
      WHERE archived_at IS NULL
      ORDER BY id ASC
    `)
    
    const insights = result.rows as Insight[]
    console.log(`[Regenerate Chat Summaries] Found ${insights.length} insights to process`)
    
    const results = {
      total: insights.length,
      success: 0,
      skipped: 0,
      errors: 0,
      details: [] as Array<{ id: number; title: string; status: string; message?: string }>
    }
    
    for (const insight of insights) {
      try {
        // Skip if no executive summary
        if (!insight.executive_summary || insight.executive_summary.trim() === '') {
          results.skipped++
          results.details.push({
            id: insight.id,
            title: insight.title,
            status: 'skipped',
            message: 'No executive summary'
          })
          continue
        }
        
        // Apply content sanitizer for commodity/supplier-specific insights
        const sanitizeResult = InsightContentSanitizer.sanitizeInsight({
          title: insight.title,
          evidence_sql: insight.evidence_sql || undefined,
          executive_summary: insight.executive_summary
        })
        
        // Use sanitized or original executive summary
        const executiveSummaryToUse = sanitizeResult.shouldSanitize && sanitizeResult.sanitizedExecutiveSummary
          ? sanitizeResult.sanitizedExecutiveSummary
          : insight.executive_summary
        
        if (sanitizeResult.shouldSanitize) {
          console.log(`[Regenerate Chat Summaries] 🧹 Insight #${insight.id}: Sanitized ${sanitizeResult.reason}-focused content`)
        }
        
        // Generate chat-safe summary with all metadata (use nullish coalescing to preserve zero values)
        const chatSummary = ChatSummaryFormatter.generateChatSummary({
          title: insight.title,
          category: insight.category ?? 'General',
          executive_summary: executiveSummaryToUse,
          savings_lower_bound: insight.savings_lower_bound ?? undefined,
          savings_upper_bound: insight.savings_upper_bound ?? undefined,
          savings_amount: insight.savings_amount ?? undefined,
          annualized_baseline: insight.annualized_baseline ?? undefined,
          review_status: insight.review_status,
          use_average_baseline: insight.use_average_baseline ?? undefined,
          filtered_transaction_count: insight.filtered_transaction_count ?? undefined,
          source_tables: insight.source_tables ?? undefined,
          time_period_years: insight.time_period_years ?? undefined
        })
        
        // Update the database - also update executive_summary if sanitized
        if (sanitizeResult.shouldSanitize && sanitizeResult.sanitizedExecutiveSummary) {
          await Database.query(`
            UPDATE ai_insights
            SET 
              executive_summary = $1,
              chat_summary = $2,
              updated_at = CURRENT_TIMESTAMP
            WHERE id = $3
          `, [sanitizeResult.sanitizedExecutiveSummary, chatSummary, insight.id])
        } else {
          await Database.query(`
            UPDATE ai_insights
            SET 
              chat_summary = $1,
              updated_at = CURRENT_TIMESTAMP
            WHERE id = $2
          `, [chatSummary, insight.id])
        }
        
        results.success++
        results.details.push({
          id: insight.id,
          title: insight.title,
          status: 'success',
          message: sanitizeResult.shouldSanitize ? `Sanitized (${sanitizeResult.reason}-focused)` : undefined
        })
        
        console.log(`[Regenerate Chat Summaries] ✅ Insight #${insight.id}: Chat summary regenerated`)
      } catch (error) {
        results.errors++
        const errorMessage = error instanceof Error ? error.message : 'Unknown error'
        results.details.push({
          id: insight.id,
          title: insight.title,
          status: 'error',
          message: errorMessage
        })
        console.error(`[Regenerate Chat Summaries] ❌ Insight #${insight.id}: Error - ${errorMessage}`)
      }
    }
    
    console.log('[Regenerate Chat Summaries] Regeneration complete:')
    console.log(`  ✅ Success: ${results.success}`)
    console.log(`  ⚠️  Skipped: ${results.skipped}`)
    console.log(`  ❌ Errors: ${results.errors}`)
    
    return NextResponse.json({
      success: true,
      message: 'Chat summary regeneration complete',
      results
    })
  } catch (error) {
    console.error('[Regenerate Chat Summaries] Fatal error:', error)
    return NextResponse.json(
      {
        success: false,
        error: 'Failed to regenerate chat summaries',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    )
  }
}
