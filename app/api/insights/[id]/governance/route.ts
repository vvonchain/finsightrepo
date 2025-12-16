import { NextRequest, NextResponse } from 'next/server'
import { Database } from '@/lib/database'
import { InsightNarrativeValidator } from '@/lib/services/insight-narrative-validator'
import { InsightsContextService } from '@/lib/services/insights-context-service'
import { generateStructuredSummary, saveStructuredSummary } from '@/lib/services/structured-summary-generator'

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const insightId = parseInt(id)
    const body = await request.json()
    const { review_status, assigned_to, changed_by } = body
    
    // Validate narrative-evidence consistency before approval
    if (review_status === 'approved') {
      const insightResult = await Database.query(
        `SELECT executive_summary, evidence_data_json, annualized_baseline 
         FROM ai_insights 
         WHERE id = $1`,
        [insightId]
      )
      
      if (insightResult.rows.length > 0) {
        const insight = insightResult.rows[0]
        const validator = new InsightNarrativeValidator()
        const validation = validator.validate({
          executive_summary: insight.executive_summary || '',
          evidence_data_json: insight.evidence_data_json,
          annualized_baseline: insight.annualized_baseline || 0
        })
        
        if (!validation.valid) {
          return NextResponse.json({
            error: 'Insight validation failed',
            details: validation.discrepancies,
            warnings: validation.warnings,
            message: 'Cannot approve insight with narrative-evidence discrepancies. Please regenerate the executive summary or fix the discrepancies.'
          }, { status: 400 })
        }
        
        if (validation.warnings.length > 0) {
          console.warn(`[GovernanceAPI] Insight ${insightId} validation warnings:`, validation.warnings)
        }
      }
    }
    
    // Get current insight for comparison
    const currentResult = await Database.query(
      `SELECT title, review_status, assigned_to FROM ai_insights WHERE id = $1`,
      [insightId]
    )
    
    if (currentResult.rows.length === 0) {
      return NextResponse.json({ error: 'Insight not found' }, { status: 404 })
    }
    
    const current = currentResult.rows[0]
    const updates: string[] = []
    const values: any[] = []
    let paramIndex = 1
    
    // Build dynamic UPDATE query
    if (review_status !== undefined) {
      updates.push(`review_status = $${paramIndex}`)
      values.push(review_status)
      paramIndex++
    }
    
    if (assigned_to !== undefined) {
      updates.push(`assigned_to = $${paramIndex}`)
      // Convert "unassigned" to null for database storage
      values.push(assigned_to === 'unassigned' ? null : assigned_to)
      paramIndex++
    }
    
    updates.push(`updated_at = NOW()`)
    values.push(insightId)
    
    // Update insight
    await Database.query(
      `UPDATE ai_insights SET ${updates.join(', ')} WHERE id = $${paramIndex}`,
      values
    )
    
    // Create notifications for status change
    if (review_status && review_status !== current.review_status) {
      await Database.query(
        `INSERT INTO notifications (user_id, insight_id, type, message, metadata)
         VALUES (NULL, $1, $2, $3, $4)`,
        [
          insightId,
          'status_changed',
          `${changed_by || 'Someone'} changed Insight #${insightId} "${current.title.substring(0, 50)}..." status to ${review_status.replace('_', ' ')}`,
          JSON.stringify({
            old_value: current.review_status,
            new_value: review_status,
            changed_by: changed_by || 'Unknown',
            field: 'review_status'
          })
        ]
      )
    }
    
    // Create notifications for assignment change (including unassignment)
    // FIX: Also notify when UNASSIGNING (current has value, new is empty/null)
    if (assigned_to !== undefined && assigned_to !== current.assigned_to) {
      const assignedToValue = assigned_to === 'unassigned' ? null : assigned_to
      await Database.query(
        `INSERT INTO notifications (user_id, insight_id, type, message, metadata)
         VALUES (NULL, $1, $2, $3, $4)`,
        [
          insightId,
          'assigned_changed',
          `${changed_by || 'Someone'} ${assignedToValue ? 'assigned' : 'unassigned'} Insight #${insightId} "${current.title.substring(0, 50)}..."${assignedToValue ? ' to ' + assignedToValue : ''}`,
          JSON.stringify({
            old_value: current.assigned_to,
            new_value: assignedToValue,
            changed_by: changed_by || 'Unknown',
            field: 'assigned_to'
          })
        ]
      )
    }
    
    // Clear insights cache to ensure chat gets fresh data
    InsightsContextService.clearInsightsCache()
    
    // Auto-regenerate structured summary when insight is modified
    try {
      const newSummary = await generateStructuredSummary(insightId)
      if (newSummary) {
        await saveStructuredSummary(insightId, newSummary)
        console.log(`[GovernanceAPI] Regenerated structured summary for insight #${insightId}`)
      }
    } catch (summaryError) {
      console.error(`[GovernanceAPI] Failed to regenerate structured summary for insight #${insightId}:`, summaryError)
    }
    
    return NextResponse.json({ 
      success: true,
      message: 'Governance updated successfully'
    })
    
  } catch (error: any) {
    console.error('[GovernanceAPI] Error:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to update governance' },
      { status: 500 }
    )
  }
}
