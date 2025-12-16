import { NextResponse } from 'next/server'
// TODO: Consolidation - MastraOrchestrator service removed
import { SummaryValidator } from '@/lib/utils/summary-validator'
import Database from '@/lib/database'

export const runtime = 'nodejs'
export const maxDuration = 60

// Direct insight generation for testing
export async function POST(req: Request) {
  try {
    const { category, count = 3 } = await req.json()

    const insights = []
    const batchId = `test-${Date.now()}`

    // Define test queries for each category
    const queries: Record<string, string[]> = {
      supplier_risk: [
        'Analyze ILENSYS total spend in 2024 - identify dependency risks and cost concentration',
        'Find FASTENAL payment reliability and spend trends in 2024 - calculate totals',
        'Identify KLOECKNER cost variance in 2024 - quantify impact on overhead'
      ],
      cost_variance: [
        'Analyze cost center 120 total spend in 2024 - identify variance patterns',
        'Compare IT Services commodity spend in 2024 - calculate total spend',
        'Identify Asheville spending patterns in 2024 - find top cost centers'
      ],
      p2p_issues: [
        'Find procurement_to_pay transactions with match confidence <50% in 2024',
        'Identify cost centers with highest unmatched invoice rates in 2024',
        'Analyze P2P cycle time trends by supplier in 2024 - find delays over 30 days'
      ]
    }

    const selectedQueries = queries[category] || queries.supplier_risk
    // TODO: Consolidation - service removed
    // const orchestrator = new MastraOrchestrator()

    for (let i = 0; i < Math.min(count, selectedQueries.length); i++) {
      const query = selectedQueries[i]

      try {
        // TODO: Consolidation - service removed
        throw new Error('MastraOrchestrator service removed during consolidation')
        // const dataResult = await orchestrator.executeQuery(query)

        if (!dataResult.retrievedData || dataResult.retrievedData.length === 0) {
          insights.push({
            query,
            success: false,
            error: 'No data retrieved',
            confidence: 0
          })
          continue
        }

        // Calculate total spend for validation
        const calculatedTotal = dataResult.retrievedData.reduce((sum: number, r: any) => {
          return sum + (Number(r.reporting_total || r.total_spend || 0))
        }, 0)

        // Extract entity and validate
        const queryLower = query.toLowerCase()
        let validation = { isValid: true, reason: 'No validation needed' }

        if (queryLower.includes('ilensys')) {
          const validationResult = await SummaryValidator.validateSupplierSpend('ILENSYS', calculatedTotal)
          validation = { isValid: validationResult.isValid, reason: validationResult.message || '' }
        } else if (queryLower.includes('fastenal')) {
          const validationResult = await SummaryValidator.validateSupplierSpend('FASTENAL', calculatedTotal)
          validation = { isValid: validationResult.isValid, reason: validationResult.message || '' }
        } else if (queryLower.includes('leashevilleother')) {
          const validationResult = await SummaryValidator.validateHFMEntitySpend('LEAshevilleOther', calculatedTotal)
          validation = { isValid: validationResult.isValid, reason: validationResult.message || '' }
        }

        // Calculate confidence
        let confidence = 0.5
        const recordCount = dataResult.retrievedData.length
        if (recordCount > 500) confidence += 0.2
        else if (recordCount > 100) confidence += 0.15
        else if (recordCount > 50) confidence += 0.1
        else if (recordCount > 10) confidence += 0.05

        if (validation.isValid) confidence += 0.2
        confidence += (dataResult.confidence || 0) * 0.1
        confidence = Math.min(confidence, 1.0)

        // Quality check
        const passesQuality = confidence >= 0.75 && validation.isValid

        // Store insight if passes quality
        let insightId = null
        if (passesQuality) {
          const title = `${category.replace('_', ' ').replace(/\b\w/g, l => l.toUpperCase())}: ${query.split(' ').slice(0, 8).join(' ')}...`
          const description = dataResult.answer || 'AI-generated insight based on data analysis'

          const result = await Database.query(`
            INSERT INTO ai_insights (
              title, description, category, priority, impact,
              savings_amount, confidence, status, generation_method,
              batch_id, source_data, validation_metrics, evidence_sql
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
            RETURNING id, title, confidence, status
          `, [
            title,
            description,
            category,
            confidence >= 0.9 ? 'high' : confidence >= 0.75 ? 'medium' : 'low',
            `Based on analysis of ${recordCount} records`,
            calculatedTotal * 0.05,
            confidence,
            'pending',
            'test_generated',
            batchId,
            JSON.stringify({ query, timeframe: '2025 Q2', recordCount }),
            JSON.stringify({ validation, calculatedTotal }),
            dataResult.queryAnalysis?.strategy || ''
          ])

          insightId = result.rows[0].id
        }

        insights.push({
          query,
          success: true,
          insightId,
          recordCount,
          calculatedTotal,
          confidence,
          validation,
          passesQuality,
          answer: dataResult.answer?.substring(0, 200) + '...'
        })
      } catch (error: any) {
        insights.push({
          query,
          success: false,
          error: error.message,
          confidence: 0
        })
      }
    }

    return NextResponse.json({
      success: true,
      batchId,
      category,
      insights,
      summary: {
        total: insights.length,
        generated: insights.filter(i => i.success && i.passesQuality).length,
        failed: insights.filter(i => !i.success).length,
        lowQuality: insights.filter(i => i.success && !i.passesQuality).length
      }
    })
  } catch (error: any) {
    console.error('Test generation error:', error)
    return NextResponse.json({
      error: error.message
    }, { status: 500 })
  }
}
