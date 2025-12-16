import { type NextRequest, NextResponse } from "next/server"
import { Database } from "@/lib/database"
import { ContentQualityService } from "@/lib/services/content-quality-service"
import { InsightsContextService } from "@/lib/services/insights-context-service"
import { generateStructuredSummary, saveStructuredSummary } from "@/lib/services/structured-summary-generator"
import { InsightFinancialsValidator } from "@/lib/utils/insight-financials-validator"
import { 
  extractTrendDataFromEvidence, 
  analyzeMultiPeriodTrend, 
  generateMultiPeriodTrendSection,
  calculateYoYTrend,
  generateYoYTrendSection
} from "@/lib/utils/yoy-trend-generator"

export const dynamic = 'force-dynamic'

/**
 * Enhance insight content quality with CFO-level executive summaries and recommendations
 * Now includes: Financial validation, YoY trend injection, and narrative quality fixes
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { insightId } = body

    if (!insightId) {
      return NextResponse.json(
        { error: 'Missing insightId parameter' },
        { status: 400 }
      )
    }

    // Fetch insight
    const result = await Database.query(
      'SELECT * FROM ai_insights WHERE id = $1',
      [insightId]
    )

    if (result.rows.length === 0) {
      return NextResponse.json(
        { error: 'Insight not found' },
        { status: 404 }
      )
    }

    const insight = result.rows[0]

    // Parse source_data and evidence_data if strings
    const sourceData = typeof insight.source_data === 'string' 
      ? JSON.parse(insight.source_data) 
      : insight.source_data
    
    const evidenceData = typeof insight.evidence_data_json === 'string'
      ? JSON.parse(insight.evidence_data_json)
      : insight.evidence_data_json

    // PHASE 1: Financial validation - detect issues but don't auto-correct
    const validationResult = InsightFinancialsValidator.validateEnhanced({
      id: insight.id,
      title: insight.title,
      savings_amount: insight.savings_amount,
      annualized_baseline: insight.annualized_baseline,
      confidence: insight.confidence,
      eligible_spend: insight.eligible_spend,
      savings_percentage: insight.savings_percentage
    })
    
    // Log validation issues (don't auto-reconcile per architect guidance)
    if (!validationResult.isValid) {
      console.log(`[EnhanceContent] Insight #${insightId} has ${validationResult.issues.length} validation issues:`)
      validationResult.issues.forEach(issue => console.log(`  - ${issue.field}: ${issue.message}`))
    }

    // PHASE 2: Generate YoY trend section if evidence data available
    let yoyTrendSection = ''
    if (evidenceData && Array.isArray(evidenceData) && evidenceData.length > 0) {
      const trendData = extractTrendDataFromEvidence(evidenceData, 'spend_amount', 'fiscal_year')
      if (trendData.length >= 2) {
        const multiPeriodAnalysis = analyzeMultiPeriodTrend(trendData)
        if (multiPeriodAnalysis) {
          yoyTrendSection = generateMultiPeriodTrendSection(multiPeriodAnalysis)
        }
      } else if (trendData.length === 2) {
        // Simple YoY comparison
        const yoyAnalysis = calculateYoYTrend(
          trendData[1].year || 2024,
          trendData[1].value,
          trendData[0].year || 2023,
          trendData[0].value
        )
        yoyTrendSection = generateYoYTrendSection(yoyAnalysis)
      }
    }

    const input = {
      title: insight.title,
      description: insight.description,
      category: insight.category,
      priority: insight.priority,
      impact: insight.impact,
      savings_amount: insight.savings_amount,
      source_data: sourceData
    }

    // Generate enhanced content
    const executiveSummary = ContentQualityService.generateExecutiveSummary(input)
    const recommendations = ContentQualityService.generateRecommendations(input)
    const impacts = ContentQualityService.generateImpactAnalysis(input)
    const deepDiveQueries = ContentQualityService.generateDeepDiveQueries(input)

    // PHASE 3: Apply content quality improvements
    const qualityAnalysis = ContentQualityService.analyzeContentQuality(
      insight.description + ' ' + (insight.impact || ''),
      insight.category
    )
    
    // Improve description with cleaned content
    let improvedDescription = ContentQualityService.improveContent(
      insight.description || '',
      insight.category
    )
    
    // Add YoY trend section if generated
    if (yoyTrendSection) {
      improvedDescription = improvedDescription + '\n\n' + yoyTrendSection
    }

    // Update insight with enhanced content (including improved description)
    await Database.query(`
      UPDATE ai_insights 
      SET 
        description = $1,
        evidence_summary = $2,
        impact = $3,
        updated_at = NOW()
      WHERE id = $4
    `, [
      improvedDescription,
      executiveSummary,
      impacts.join('\n\n'),
      insightId
    ])

    // Clear insights cache to ensure chat gets fresh data
    InsightsContextService.clearInsightsCache()

    // Auto-regenerate structured summary when insight is enhanced
    try {
      const newSummary = await generateStructuredSummary(insightId)
      if (newSummary) {
        await saveStructuredSummary(insightId, newSummary)
        console.log(`[EnhanceContent] Regenerated structured summary for insight #${insightId}`)
      }
    } catch (summaryError) {
      console.error(`[EnhanceContent] Failed to regenerate structured summary:`, summaryError)
    }

    return NextResponse.json({
      success: true,
      insightId,
      qualityFixes: {
        validationIssues: validationResult.issues.length,
        qualityScore: qualityAnalysis.score,
        yoyTrendAdded: yoyTrendSection.length > 0,
        contentImprovements: qualityAnalysis.improvements.length
      },
      enhanced: {
        executiveSummary,
        recommendations,
        impacts,
        deepDiveQueries
      }
    })

  } catch (error) {
    console.error('Error enhancing content:', error)
    return NextResponse.json(
      { error: 'Failed to enhance content', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}

/**
 * Batch enhance all insights with comprehensive quality fixes
 * Applies: Phase 1 (Financial Validation), Phase 2 (YoY Trends), Phase 3 (Content Quality)
 */
export async function PUT(request: NextRequest) {
  try {
    // Fetch all insights
    const result = await Database.query('SELECT * FROM ai_insights ORDER BY id')
    const insights = result.rows

    const enhanced: Array<{
      id: number
      validationIssues: number
      qualityScore: number
      yoyTrendAdded: boolean
    }> = []

    for (const insight of insights) {
      console.log(`[BatchEnhance] Processing Insight #${insight.id}: ${insight.title}`)
      
      const sourceData = typeof insight.source_data === 'string' 
        ? JSON.parse(insight.source_data) 
        : insight.source_data
      
      const evidenceData = typeof insight.evidence_data_json === 'string'
        ? JSON.parse(insight.evidence_data_json)
        : insight.evidence_data_json

      // PHASE 1: Financial validation
      const validationResult = InsightFinancialsValidator.validateEnhanced({
        id: insight.id,
        title: insight.title,
        savings_amount: insight.savings_amount,
        annualized_baseline: insight.annualized_baseline,
        confidence: insight.confidence,
        eligible_spend: insight.eligible_spend,
        savings_percentage: insight.savings_percentage
      })
      
      if (!validationResult.isValid) {
        console.log(`  - ${validationResult.issues.length} validation issues found`)
      }

      // PHASE 2: Generate YoY trend section
      let yoyTrendSection = ''
      if (evidenceData && Array.isArray(evidenceData) && evidenceData.length > 0) {
        const trendData = extractTrendDataFromEvidence(evidenceData, 'spend_amount', 'fiscal_year')
        if (trendData.length >= 2) {
          const multiPeriodAnalysis = analyzeMultiPeriodTrend(trendData)
          if (multiPeriodAnalysis) {
            yoyTrendSection = generateMultiPeriodTrendSection(multiPeriodAnalysis)
          }
        }
      }

      const input = {
        title: insight.title,
        description: insight.description,
        category: insight.category,
        priority: insight.priority,
        impact: insight.impact,
        savings_amount: insight.savings_amount,
        source_data: sourceData
      }

      // Generate enhanced content
      const executiveSummary = ContentQualityService.generateExecutiveSummary(input)
      const recommendations = ContentQualityService.generateRecommendations(input)
      const impacts = ContentQualityService.generateImpactAnalysis(input)

      // PHASE 3: Apply content quality improvements
      const qualityAnalysis = ContentQualityService.analyzeContentQuality(
        insight.description + ' ' + (insight.impact || ''),
        insight.category
      )
      
      let improvedDescription = ContentQualityService.improveContent(
        insight.description || '',
        insight.category
      )
      
      if (yoyTrendSection) {
        improvedDescription = improvedDescription + '\n\n' + yoyTrendSection
      }

      // Update insight with enhanced content
      await Database.query(`
        UPDATE ai_insights 
        SET 
          description = $1,
          evidence_summary = $2,
          impact = $3,
          updated_at = NOW()
        WHERE id = $4
      `, [
        improvedDescription,
        executiveSummary,
        impacts.join('\n\n'),
        insight.id
      ])

      // Auto-regenerate structured summary for each insight
      try {
        const newSummary = await generateStructuredSummary(insight.id)
        if (newSummary) {
          await saveStructuredSummary(insight.id, newSummary)
        }
      } catch (summaryError) {
        console.error(`[BatchEnhance] Failed to regenerate structured summary for insight #${insight.id}:`, summaryError)
      }

      enhanced.push({
        id: insight.id,
        validationIssues: validationResult.issues.length,
        qualityScore: qualityAnalysis.score,
        yoyTrendAdded: yoyTrendSection.length > 0
      })
    }

    // Clear insights cache to ensure chat gets fresh data
    InsightsContextService.clearInsightsCache()

    // Calculate summary statistics
    const totalValidationIssues = enhanced.reduce((sum, e) => sum + e.validationIssues, 0)
    const avgQualityScore = enhanced.reduce((sum, e) => sum + e.qualityScore, 0) / enhanced.length
    const yoyTrendsAdded = enhanced.filter(e => e.yoyTrendAdded).length

    return NextResponse.json({
      success: true,
      message: `Enhanced ${enhanced.length} insights with comprehensive quality fixes`,
      summary: {
        totalInsights: enhanced.length,
        totalValidationIssues,
        averageQualityScore: Math.round(avgQualityScore),
        yoyTrendsAdded
      },
      details: enhanced
    })

  } catch (error) {
    console.error('Error batch enhancing content:', error)
    return NextResponse.json(
      { error: 'Failed to batch enhance content', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}
