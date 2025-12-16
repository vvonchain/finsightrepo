import { NextResponse } from 'next/server'
import Database from '@/lib/database'
// TODO: Consolidation - MastraOrchestrator and InsightPipeline services removed
import { createOpenRouter } from '@openrouter/ai-sdk-provider'
import { generateText } from 'ai'

export const runtime = 'nodejs'
export const maxDuration = 60

const openrouter = createOpenRouter({
  apiKey: process.env.OPENROUTER_API_KEY
})

export async function POST(req: Request) {
  try {
    const { batchId, category, timeframe } = await req.json()

    if (!batchId) {
      return NextResponse.json({ error: 'batchId required' }, { status: 400 })
    }

    console.log(`[DEV] Generating insight for ${category} in ${timeframe}`)

    // Define query based on category
    let query = ''
    const timeframeContext = timeframe === 'All Data' ? 'from 2023 to 2025' : `in ${timeframe}`
    
    switch (category) {
      case 'hfm_entity_analysis':
        query = `Analyze LEAshevilleOther HFM entity spend trends ${timeframeContext} - identify cost patterns and variance`
        break
      case 'cost_center_analysis':
        query = `Analyze top cost centers by total spend ${timeframeContext} - identify efficiency opportunities`
        break
      case 'cost_variance':
        query = `Analyze cost center spending variance ${timeframeContext} - identify over/under budget performance`
        break
      case 'account_department_analysis':
        query = `Analyze FIM account trends ${timeframeContext} - identify variance and optimization opportunities`
        break
      case 'commodity_supplier_analysis':
        query = `Analyze commodity and supplier spend ${timeframeContext} - identify consolidation opportunities`
        break
      case 'supplier_risk':
        query = `Analyze supplier payment reliability and spend concentration ${timeframeContext} - identify risk factors`
        break
      default:
        query = `Analyze manufacturing overhead ${timeframeContext}`
    }

    // TODO: Consolidation - service removed
    // const orchestrator = new MastraOrchestrator()
    // const dataResult = await orchestrator.executeQuery(query)
    
    return NextResponse.json({
      success: false,
      error: 'MastraOrchestrator service removed during consolidation'
    }, { status: 501 })

    if (!dataResult.retrievedData || dataResult.retrievedData.length === 0) {
      console.log('[DEV] No data retrieved, marking as failed')
      
      await Database.query(`
        UPDATE insight_generation_jobs
        SET failed_insights = failed_insights + 1
        WHERE id = $1
      `, [batchId])

      return NextResponse.json({
        success: false,
        error: 'No data retrieved'
      })
    }

    // STEP 1: Fetch multi-source evidence from all 6 tables
    // CRITICAL FIX: Extract insight context (supplier, commodity, entity) from query/data
    // to ensure evidence is FILTERED, not showing ALL transactions
    const extractSupplier = (text: string): string | undefined => {
      const supplierPattern = /(?:supplier|vendor)[:\s]+([A-Z][A-Za-z0-9\s&.-]+?)(?:\s+(?:shows|holds|accounts|with|has)|[,.]|$)/i
      const match = text.match(supplierPattern)
      return match ? match[1].trim() : undefined
    }
    
    const extractCommodity = (text: string): string | undefined => {
      const commodityPattern = /(?:commodity|category|spending on)[:\s]+([A-Z][A-Za-z\s&-]+?)(?:\s+(?:shows|spending|accounts|with|has)|[,.]|$)/i
      const match = text.match(commodityPattern)
      return match ? match[1].trim() : undefined
    }
    
    const extractHFMEntity = (text: string): string | undefined => {
      const entityPattern = /(?:entity|HFM entity)[:\s]+(LE[A-Za-z]+)/i
      const match = text.match(entityPattern)
      if (match) return match[1].trim()
      
      const knownEntities = ['LEAshevilleOther', 'LEAsheville', 'LEOther']
      for (const entity of knownEntities) {
        if (text.includes(entity)) return entity
      }
      return undefined
    }
    
    const extractCostCenter = (text: string): string | undefined => {
      const costCenterPattern = /(?:cost center|cost_center)[:\s]+([A-Z0-9-]+)/i
      const match = text.match(costCenterPattern)
      return match ? match[1].trim() : undefined
    }
    
    // Extract context from query and first data records
    const queryContext = `${query} ${JSON.stringify(dataResult.retrievedData.slice(0, 3))}`
    const contextFilters: {
      supplier?: string
      commodity?: string
      hfmEntity?: string
      costCenter?: string
      fiscalYear?: number
    } = {
      fiscalYear: 2024
    }
    
    // Try to extract from query first
    contextFilters.supplier = extractSupplier(query)
    contextFilters.commodity = extractCommodity(query)
    contextFilters.hfmEntity = extractHFMEntity(query)
    contextFilters.costCenter = extractCostCenter(query)
    
    // Fallback: Extract from first data record if not found in query
    if (!contextFilters.supplier && dataResult.retrievedData.length > 0) {
      const firstRecord = dataResult.retrievedData[0]
      contextFilters.supplier = firstRecord.supplier || firstRecord.baan_supplier || firstRecord.account
    }
    if (!contextFilters.commodity && dataResult.retrievedData.length > 0) {
      const firstRecord = dataResult.retrievedData[0]
      contextFilters.commodity = firstRecord.commodity || firstRecord.baan_commodity
    }
    if (!contextFilters.hfmEntity && dataResult.retrievedData.length > 0) {
      const firstRecord = dataResult.retrievedData[0]
      contextFilters.hfmEntity = firstRecord.hfm_entity || firstRecord.coupa_hfm_entity
    }
    if (!contextFilters.costCenter && dataResult.retrievedData.length > 0) {
      const firstRecord = dataResult.retrievedData[0]
      contextFilters.costCenter = firstRecord.cost_center || firstRecord.coupa_cost_center
    }
    
    console.log('[DEV] Evidence context filters:', contextFilters)
    
    // TODO: Consolidation - service removed
    // const multiSourceResult = await InsightPipeline.fetchMultiSourceEvidence(contextFilters)
    const multiSourceResult = { validation: { isValid: false } }

    // Check if evidence meets minimum quality standards
    if (!multiSourceResult.validation.isValid) {
      console.log('[DEV] Multi-source validation failed')
      
      await Database.query(`
        UPDATE insight_generation_jobs
        SET failed_insights = failed_insights + 1
        WHERE id = $1
      `, [batchId])

      return NextResponse.json({
        success: false,
        error: 'Evidence quality validation failed',
        details: {
          qualityScore: multiSourceResult.validation.qualityScore,
          failedChecks: multiSourceResult.validation.failedChecks,
          recommendations: multiSourceResult.validation.recommendations
        }
      })
    }

    console.log(`[DEV] Multi-source evidence validated: ${multiSourceResult.validation.qualityScore.toFixed(1)}% quality score`)

    // STEP 2: Generate insight using AI with multi-source context
    const dataStats = {
      recordCount: dataResult.retrievedData.length,
      totalSpend: dataResult.retrievedData.reduce((sum: number, r: any) => 
        sum + (Number(r.reporting_total || r.total_spend || 0)), 0),
      multiSourceStats: {
        totalRows: multiSourceResult.evidence.totalRowCount,
        sourceCoverage: multiSourceResult.evidence.sourceCoverage,
        qualityScore: multiSourceResult.validation.qualityScore
      }
    }

    const insightPrompt = `You are a CFO-grade financial analyst for manufacturing overhead. Analyze this data and generate ONE actionable, evidence-backed cost savings insight.

QUERY: ${query}

DATA EVIDENCE (Multi-Source Validation):
- Records Analyzed: ${dataStats.recordCount}
- Total Spend: $${dataStats.totalSpend.toLocaleString()}
- Evidence Quality:
  * Total Transaction Rows: ${dataStats.multiSourceStats.totalRows.toLocaleString()} (Minimum Required: 10,000)
  * Source Coverage: ${dataStats.multiSourceStats.sourceCoverage.toFixed(1)}% (6 tables validated)
  * Quality Score: ${dataStats.multiSourceStats.qualityScore.toFixed(1)}%
- Representative Sample: ${JSON.stringify(dataResult.retrievedData.slice(0, 5), null, 2)}

CRITICAL REQUIREMENTS:

1. TEMPORAL ACCURACY (2025 Data Handling):
   - Historical data available: 2023-2024 (complete), 2025 Q1-Q2 (H1 actuals only)
   - MANDATORY PHRASE: Your description MUST contain exactly "Through Q2 2025 (H1 actuals)" when referencing any 2025 data
   - Alternative acceptable: "2025 H1 actuals" or "H1 2025 actuals"
   - For full-year 2025 projections: Apply 1.27× seasonal multiplier to H1 actuals (based on 2024 patterns)
   - Example: "2023-2024 baseline spend was $1.2M annually. Through Q2 2025 (H1 actuals), spend is $560K, projecting to $712K for full year 2025 (1.27× multiplier)"

2. CONSERVATIVE CALCULATION (CFO-Approved Business Rules):
   Use ONLY these approved methodology ranges for savings claims:
   - Volume Discounts: 5-8% (typical: 6.5%) → USE MINIMUM 5% if lower
   - Supplier Consolidation: 5-10% (typical: 7.5%) → USE MINIMUM 5% if lower
   - Waste Elimination: 100% (full elimination only)
   - Payment Terms (2/10 net 30): 2-3% (typical: 2.5%) → USE MINIMUM 2% if lower
   - Strategic Initiatives (low-cost sourcing, insourcing): 10-30% (typical: 20%) → USE MINIMUM 10% if lower
   - Process Optimization: 3-12% (typical: 7%) → USE MINIMUM 3% if lower
   - Contract Renegotiation: 4-15% (typical: 8%) → USE MINIMUM 4% if lower
   
   CRITICAL: If your calculated savings percentage falls below the minimum, round UP to the minimum. If above maximum, round DOWN to maximum. NEVER output a percentage outside these ranges.

3. EVIDENCE-BACKED CLAIMS:
   - Cite specific transaction counts (e.g., "Analysis of 12,450 transactions...")
   - Reference multiple data sources (e.g., "Cross-validated between Baan and Coupa systems...")
   - Provide baseline spend period and amount
   - Calculate savings percentage and ensure it falls within approved methodology range

4. OUTPUT FORMAT:
Generate a CFO-ready insight with these exact fields:

{
  "title": "[Max 80 chars] [Metric]: [Specific Number] [Action/Finding]",
  "description": "[2-3 sentences] Key finding with SPECIFIC numbers, data period (including 2025 temporal language), baseline spend, projected savings, methodology used, and conservative approach note if applicable.",
  "confidence": [0-100, reduce if evidence quality <90% or savings near maximum approved range],
  "savingsAmount": [Dollar amount - MUST be within approved methodology percentage],
  "baselineSpend": [Dollar amount for the baseline period - MUST be from actual transaction data]
}

EXAMPLE OUTPUT:
{
  "title": "Supplier Consolidation: $85K Annual Savings Opportunity in MRO Spend",
  "description": "Cross-validated analysis of 15,240 transactions across Baan ERP and Coupa procurement systems (2023-2024 baseline) shows $1.2M annual MRO spend fragmented across 18 suppliers. Through Q2 2025 (H1 actuals), spend patterns remain consistent with historical fragmentation. Consolidating to 5 preferred suppliers (conservative 7% savings rate per approved supplier consolidation methodology, validated against supplier performance metrics) would generate $85K annual savings while maintaining service levels.",
  "confidence": 82,
  "savingsAmount": 85000,
  "baselineSpend": 1200000
}

Generate your insight now:`

    // Try primary model first, with fallbacks if overloaded
    let result
    const models = [
      'google/gemini-3-pro-preview',
      'x-ai/grok-4.1-fast',
      'openai/gpt-5-mini'
    ]
    
    for (const modelId of models) {
      try {
        console.log(`[DEV] Attempting generation with ${modelId}`)
        result = await generateText({
          model: openrouter(modelId),
          messages: [{ role: 'user', content: insightPrompt }]
        })
        console.log(`[DEV] Successfully generated with ${modelId}`)
        break // Success, exit loop
      } catch (error: any) {
        console.error(`[DEV] Model ${modelId} failed:`, error.message)
        if (modelId === models[models.length - 1]) {
          // Last model failed, throw error
          throw new Error(`All models failed. Last error: ${error.message}`)
        }
        // Continue to next model
        continue
      }
    }
    
    if (!result) {
      throw new Error('No model was able to generate insight')
    }

    let insight
    try {
      // Strip markdown code fences if present
      let jsonText = result.text.trim()
      if (jsonText.startsWith('```')) {
        jsonText = jsonText.replace(/```json\s*\n?/g, '').replace(/```\s*$/g, '').trim()
      }
      insight = JSON.parse(jsonText)
    } catch (error) {
      console.error('[DEV] Failed to parse AI response:', result.text)
      // Fallback if AI doesn't return valid JSON
      insight = {
        title: `${category}: Analysis of ${dataStats.recordCount} records`,
        description: result.text.substring(0, 500),
        confidence: 75,
        savingsAmount: 0,
        baselineSpend: 0
      }
    }

    // STEP 3: Pre-validate insight against business rules (if savings claimed)
    if (insight.savingsAmount && insight.savingsAmount > 0 && insight.baselineSpend && insight.baselineSpend > 0) {
      console.log('[DEV] Running business rules pre-validation...')
      
      // TODO: Consolidation - service removed
      // const preValidation = await InsightPipeline.preValidateInsight({
      //   title: insight.title,
      //   description: insight.description,
      //   savingsAmount: insight.savingsAmount,
      //   baselineSpend: insight.baselineSpend
      // })
      const preValidation = { isValid: true, confidence: 80 }

      if (preValidation && !preValidation.isValid) {
        console.log('[DEV] Business rules validation failed')
        
        await Database.query(`
          UPDATE insight_generation_jobs
          SET failed_insights = failed_insights + 1
          WHERE id = $1
        `, [batchId])

        return NextResponse.json({
          success: false,
          error: 'Business rules validation failed',
          details: {
            confidence: preValidation.confidence,
            errors: preValidation.errors,
            recommendations: preValidation.recommendations
          }
        })
      }

      console.log(`[DEV] Business rules validation passed: ${preValidation?.confidence}% confidence`)
    }

    // STEP 4: Post-process insight to ensure 100% compliance
    const { postProcessInsight, validateProcessedInsight } = await import('@/lib/services/insight-post-processor')
    
    console.log('[DEV] Running post-processing quality gate...')
    const processedInsight = postProcessInsight({
      title: insight.title,
      description: insight.description,
      savingsAmount: insight.savingsAmount,
      baselineSpend: insight.baselineSpend,
      confidence: insight.confidence
    })
    
    if (processedInsight.corrections.length > 0) {
      console.log(`[DEV] Applied ${processedInsight.corrections.length} auto-corrections:`)
      processedInsight.corrections.forEach(c => console.log(`  - ${c}`))
    }
    
    const validation = validateProcessedInsight(processedInsight)
    console.log(`[DEV] Post-processing validation score: ${validation.score}%`)
    validation.checks.forEach(check => console.log(`  ${check.message}`))
    
    if (!validation.isValid) {
      console.log('[DEV] Post-processing validation failed')
      
      await Database.query(`
        UPDATE insight_generation_jobs
        SET failed_insights = failed_insights + 1
        WHERE id = $1
      `, [batchId])
      
      return NextResponse.json({
        success: false,
        error: 'Post-processing validation failed',
        details: {
          score: validation.score,
          checks: validation.checks,
          corrections: processedInsight.corrections
        }
      })
    }
    
    // Use processed insight for database save
    insight = {
      title: processedInsight.title,
      description: processedInsight.description,
      savingsAmount: processedInsight.savingsAmount,
      baselineSpend: processedInsight.baselineSpend,
      confidence: processedInsight.confidence
    }
    
    console.log(`[DEV] Post-processing complete. Final confidence: ${insight.confidence}%`)

    // Save insight to database
    const client = await Database.getClient()
    try {
      // Convert confidence from 0-100 scale to 0-1 scale for numeric(3,2) column
      const normalizedConfidence = insight.confidence / 100
      
      // Prepare evidence summary with multi-source information
      const evidenceSummary = `Retrieved ${dataStats.recordCount} records with total spend of $${dataStats.totalSpend.toLocaleString()}
Multi-Source Evidence (FILTERED by insight context):
- Context Filters: ${JSON.stringify(contextFilters)}
- Total Rows: ${dataStats.multiSourceStats.totalRows.toLocaleString()} across 6 tables
- Source Coverage: ${dataStats.multiSourceStats.sourceCoverage.toFixed(1)}%
- Quality Score: ${dataStats.multiSourceStats.qualityScore.toFixed(1)}%
- baanspending: ${multiSourceResult.evidence.baanspending.rowCount.toLocaleString()} filtered rows
- coupaspending: ${multiSourceResult.evidence.coupaspending.rowCount.toLocaleString()} filtered rows
- procurement_to_pay: ${multiSourceResult.evidence.procurement_to_pay.rowCount.toLocaleString()} filtered rows
- supplier_performance_metrics: ${multiSourceResult.evidence.supplier_performance_metrics.rowCount.toLocaleString()} rows
- cost_center_efficiency_metrics: ${multiSourceResult.evidence.cost_center_efficiency_metrics.rowCount.toLocaleString()} rows
- temporal_spend_trends: ${multiSourceResult.evidence.temporal_spend_trends.rowCount.toLocaleString()} rows`
      
      // CRITICAL FIX: Store FILTERED evidence instead of unfiltered dataResult
      // Combine all filtered transaction data from multi-source evidence
      const filteredEvidenceData = [
        ...multiSourceResult.evidence.baanspending.data.slice(0, 500),
        ...multiSourceResult.evidence.coupaspending.data.slice(0, 500),
        ...multiSourceResult.evidence.procurement_to_pay.data.slice(0, 500)
      ]
      
      console.log(`[DEV] Storing ${filteredEvidenceData.length} FILTERED evidence records (vs ${dataResult.retrievedData.length} unfiltered)`)
      
      const insertResult = await client.query(`
        INSERT INTO ai_insights (
          title, description, category, confidence, status, 
          generation_method, batch_id, evidence_sql, evidence_summary, 
          source_data, source_query, source_tables, evidence_filter_criteria
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
        RETURNING id
      `, [
        insight.title,
        insight.description,
        category,
        normalizedConfidence,
        'pending',
        'ai_generated_multi_source',
        batchId,
        dataResult.usedStrategy || 'N/A', // Store the strategy used
        evidenceSummary, // Summary with multi-source information
        JSON.stringify(filteredEvidenceData), // FILTERED evidence records (NOT all transactions)
        query, // Original query
        ['baanspending', 'coupaspending', 'procurement_to_pay', 'supplier_performance_metrics', 'cost_center_efficiency_metrics', 'temporal_spend_trends'], // All 6 source tables
        JSON.stringify(contextFilters) // Store the filter criteria for future reference
      ])

      const insightId = insertResult.rows[0].id

      // Update batch job counters
      await client.query(`
        UPDATE insight_generation_jobs
        SET generated_insights = generated_insights + 1,
            ${insight.confidence >= 85 ? 'high_confidence_count = high_confidence_count + 1' : 
              insight.confidence >= 75 ? 'medium_confidence_count = medium_confidence_count + 1' :
              'low_confidence_count = low_confidence_count + 1'}
        WHERE id = $1
      `, [batchId])

      console.log(`[DEV] Insight generated successfully: ${insightId}`)

      return NextResponse.json({
        success: true,
        insightId,
        insight: {
          ...insight,
          id: insightId,
          category,
          status: 'pending'
        }
      })
    } finally {
      client.release()
    }
  } catch (error: any) {
    console.error('[DEV] Insight generation error:', error)
    return NextResponse.json({
      error: error.message || 'Failed to generate insight'
    }, { status: 500 })
  }
}
