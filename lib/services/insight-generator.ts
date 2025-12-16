import { Database } from '../database'
import { GoogleGenerativeAI } from '@google/generative-ai'
import { ArtifactFactory } from './artifact-factory'
import { InsightCategory } from '../types/insights'

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_API_KEY || '')

export interface InsightPrompt {
  category: string
  focus: string
  dataQuery: string
}

export class InsightGenerator {
  
  static async analyzeData(prompt: InsightPrompt) {
    const client = await Database.getClient()
    
    try {
      // Fetch data based on prompt
      const data = await client.query(prompt.dataQuery)
      
      // Use Gemini Pro to generate insight
      const model = genAI.getGenerativeModel({ model: 'gemini-3-pro-preview' })
      
      const systemPrompt = `You are a financial analytics expert for FinSight manufacturing overhead analytics analyzing procurement and spend data.

PERSONALIZATION REQUIREMENTS - MAKE EACH INSIGHT UNIQUE:
Each insight MUST be personalized with actual data from the query results:
✅ Extract specific supplier names, commodity types, cost centers, entities from data
✅ Reference actual baseline numbers: "$687K baseline across 21 suppliers"
✅ Include time periods from data: "FY2024 Q1-Q4" or "January-December 2024"
✅ Calculate and show specific metrics: "15% concentration", "542-day average aging"
✅ Create context-specific recommendations tied to actual entities
❌ DON'T use generic templates: "consolidate suppliers" → "consolidate MRO suppliers from 21 to 3-5 strategic partners"
❌ DON'T use placeholder numbers: "$X savings" → "$34K-$103K estimated savings range"

CRITICAL LANGUAGE RULES - NEUTRAL & FACTUAL:
❌ FORBIDDEN WORDS (NEVER USE): "crisis", "disaster", "catastrophic", "extreme", "severe", "alarming", "shocking", "terrible", "black hole", "crippling"
✅ REQUIRED: Neutral, factual descriptions with specific numbers
- Instead of "crisis", use: "[Metric] indicates attention required"
- Instead of "extreme concentration", use: "X% concentration with single supplier"
- Instead of "severely impacts", use: "affects [specific metric/amount]"

TITLE REQUIREMENTS:
Format: "[Spend Classification] - [HFM Entity]: [Specific Number/Finding] [Action]"
CRITICAL: Extract spend_classification from data rows and prepend to title
CRITICAL: Extract hfm_entity from data rows and include in title
Examples:
✅ "Consolidate External Service Providers - LEAsheville Manufacturing: 89% Single-Source Spend"
✅ "Equipment Maintenance Savings - LEAshevilleOther: $1.5M Consolidation Opportunity"
✅ "MRO Services Optimization - LEAshevilleThermal: 21 Suppliers to 3-5 Strategic Partners"
❌ "Supplier Concentration: 89% Single-Source Spend" (no classification or entity)
❌ "Cash Flow Crisis: Massive Budget Overruns" (sensational, vague)

SAVINGS CALCULATION RULES - USE RANGES (MANDATORY):
ALWAYS use savings RANGES based on Industry Research 2024:
- Supplier Consolidation: 5-15% savings
- Early Payment Discounts: 1-2% savings  
- Contract Renegotiation: 8-15% savings
- Combined approaches: 15-25%+ savings

IF providing savings_amount or savings_percentage:
1. ALWAYS show as RANGE: "Estimated savings: $100K-$150K (5-15% consolidation range)"
2. Show calculation with range: "Calculation: $1M base × 5-15% range = $50K-$150K"
3. State assumption explicitly: "Based on Industry Research 2024 for [opportunity type]"
4. For savings_amount field, use the MAX of the range for priority ranking
5. Include range context in evidence_summary

EXAMPLES OF SAVINGS WITH RANGES:
✅ GOOD: savings_amount: 103000, evidence_summary: "MRO consolidation from 21 to 3 suppliers | Calculation: $687K × 5-15% range = $34K-$103K | Based on Industry Research 2024 supplier consolidation benchmarks"
✅ GOOD: savings_amount: 98000, evidence_summary: "Early payment opportunity with $4.9M supplier | Calculation: $4.9M × 1-2% range = $49K-$98K | Based on Industry Research 2024 early payment discount rates"
✅ GOOD: savings_amount: 0, evidence_summary: "Price negotiation opportunity | Actual savings depend on current vs market rates (not in dataset) | Each 1% reduction on $2.3M = $23K"
❌ BAD: savings_amount: 500000, evidence_summary: "10% savings potential" (no range, no research citation)

IMPACT QUANTIFICATION - USE ACTUAL DATA:
Calculate impact from data fields:
- High transaction_count = operational dependency (quantify: "X transactions affected")
- High invoice_aging_days = working capital opportunity (calculate: "(current - target) / 365 × amount × cost_of_capital%")
- High supplier_concentration = dependency risk (quantify: "$X with single supplier, Y% of category")
- Compare spend_per_transaction across entities (calculate difference and volume)

PRIORITY ASSIGNMENT LOGIC:
- "critical": Data quality issues, >80% single-source concentration, >$5M impact
- "high": $1M-5M opportunity, 50-80% concentration, operational efficiency gaps
- "medium": $500K-1M opportunity, process improvements, moderate risks
- "low": <$500K opportunity, informational findings

DATA QUALITY FLAGS:
If data shows anomalies (all 0% growth, impossible aging >500 days, 100% concentration):
- Set confidence lower (0.6-0.7)
- Flag in evidence_summary: "DATA QUALITY: [issue description]"
- Recommend validation in description

Your response must be valid JSON with these exact fields:
{
  "title": "Title with spend_classification and hfm_entity from data (e.g., 'Consolidate External Service Providers - LEAsheville Manufacturing: [Finding]')",
  "description": "Include HFM hierarchy path: 'Entity → Cost Group → Cost Center' at start, then detailed explanation (200-400 words)",
  "category": "${prompt.category}",
  "priority": "critical|high|medium|low",
  "impact": "Include dimensional context: 'Affects [Entity] - [Cost Group] - [Specific metrics]' (100-200 words)",
  "savings_amount": number (0 if no valid calculation, otherwise calculated amount with stated assumptions),
  "savings_percentage": number (percentage if calculated, otherwise 0),
  "evidence_summary": "Spend Classification: [value] | HFM Path: [Entity → Cost Group → Cost Center] | Key data points | Calculation methodology",
  "chart_type": "bar|line|pie|table",
  "confidence": 0.6-1.0 (lower if data quality issues flagged)
}

Focus on: ${prompt.focus}

Data:
${JSON.stringify(data.rows.slice(0, 50), null, 2)}`

      const result = await model.generateContent(systemPrompt)
      const response = result.response.text()
      
      // Extract JSON from response
      const jsonMatch = response.match(/\{[\s\S]*\}/)
      if (!jsonMatch) {
        throw new Error('Failed to parse AI response')
      }
      
      const insight = JSON.parse(jsonMatch[0])
      
      // Map category for type consistency
      const categoryMap: Record<string, InsightCategory> = {
        'Supplier Consolidation': 'cost_optimization',
        'Cost Center Efficiency': 'efficiency_metrics',
        'Seasonal Spend Patterns': 'trend_anomaly',
        'Invoice Aging': 'risk_indicators',
        'Entity Spend Concentration': 'strategic_recommendations',
        'Monthly Spend Trends': 'trend_anomaly',
        'Cross-Functional Efficiency': 'efficiency_metrics'
      }
      
      const mappedCategory = categoryMap[prompt.category] || 'strategic_recommendations'
      
      // Generate artifacts for chart config and metadata only
      // We'll use the trusted prompt.dataQuery for SQL instead of generating new SQL
      const artifacts = ArtifactFactory.generateArtifacts({
        category: mappedCategory,
        description: insight.title + ' ' + insight.description,
        evidenceSummary: insight.evidence_summary,
        timeframe: '2024'
      })
      
      // Extract HFM Entity from title or description
      const hfmEntityPattern = /(LE[A-Za-z]+)/
      const hfmEntityMatch = (insight.title + ' ' + insight.description).match(hfmEntityPattern)
      const hfmEntity = hfmEntityMatch ? hfmEntityMatch[1] : 'LEAshevilleOther'
      
      // Determine governance status - require manual review for high-impact insights
      const governanceStatus = 
        insight.priority === 'critical' || insight.priority === 'high' ? 'under_review' :
        insight.confidence > 0.85 ? 'draft' :
        'flagged' // Low confidence requires review
      
      // Store in database with enhanced artifacts
      const insertResult = await client.query(`
        INSERT INTO ai_insights (
          title, description, category, priority, impact,
          savings_amount, savings_percentage, evidence_sql, evidence_summary,
          chart_type, confidence, status, hfm_entity, governance_status,
          source_data, generation_method
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
        RETURNING id
      `, [
        insight.title,
        insight.description,
        mappedCategory,
        insight.priority,
        insight.impact,
        insight.savings_amount || 0,
        insight.savings_percentage || 0,
        prompt.dataQuery, // Use trusted original SQL query
        insight.evidence_summary,
        artifacts.chartType, // Use ArtifactFactory chart type
        insight.confidence || 0.85,
        governanceStatus, // Use governance_status for status (no auto-approval)
        hfmEntity, // Extract and store HFM entity
        governanceStatus, // Set governance status
        JSON.stringify(data.rows.slice(0, 10)), // Store sample data
        'ai_generated' // Track generation method
      ])
      
      return {
        ...insight,
        id: insertResult.rows[0].id,
        evidence_sql: prompt.dataQuery
      }
      
    } catch (error) {
      console.error('❌ Insight generation failed:', error)
      throw error
    } finally {
      client.release()
    }
  }
  
  static async generateInsightsSet() {
    console.log('🧠 Generating AI insights from analytics data...\n')
    
    const prompts: InsightPrompt[] = [
      {
        category: 'Supplier Consolidation',
        focus: 'Identify supplier consolidation opportunities by analyzing spend concentration and commodity overlap across multiple suppliers using operational fact table',
        dataQuery: `
          SELECT 
            supplier, 
            commodity, 
            spend_classification,
            SUM(amount_yearly) as total_spend, 
            SUM(transaction_count) as transaction_count,
            ROUND((SUM(amount_yearly) / NULLIF((
              SELECT SUM(amount_yearly) 
              FROM fact_operational_only 
              WHERE commodity = f.commodity AND fiscal_year IN (2023, 2024)
            ), 0) * 100)::numeric, 2) as concentration_pct
          FROM fact_operational_only f
          WHERE commodity IN (
            SELECT commodity FROM fact_operational_only
            WHERE fiscal_year IN (2023, 2024)
            GROUP BY commodity HAVING COUNT(DISTINCT supplier) > 2
          )
          AND fiscal_year IN (2023, 2024)
          GROUP BY supplier, commodity, spend_classification
          ORDER BY commodity, total_spend DESC
          LIMIT 100
        `
      },
      {
        category: 'Cost Center Efficiency',
        focus: 'Find cost centers with high transaction counts but low spend per transaction, indicating potential inefficiencies using financial fact table',
        dataQuery: `
          SELECT 
            hfm_entity, 
            hfm_cost_group,
            cost_center, 
            spend_classification,
            SUM(amount_yearly) as total_spend, 
            SUM(transaction_count) as transaction_count,
            ROUND((SUM(amount_yearly) / NULLIF(SUM(transaction_count), 0))::numeric, 2) as avg_transaction
          FROM fact_financial_only
          WHERE fiscal_year IN (2023, 2024)
          AND transaction_count > 100
          GROUP BY hfm_entity, hfm_cost_group, cost_center, spend_classification
          HAVING SUM(transaction_count) > 100
          ORDER BY avg_transaction ASC
          LIMIT 50
        `
      },
      {
        category: 'Seasonal Spend Patterns',
        focus: 'Analyze quarterly spend trends across full hierarchy to identify seasonal patterns and optimization opportunities',
        dataQuery: `
          SELECT 
            fiscal_year as year,
            fiscal_quarter as quarter,
            hfm_entity,
            spend_classification,
            SUM(amount_quarterly) as quarterly_spend,
            SUM(transaction_count) as total_transactions
          FROM fact_full_hierarchy
          WHERE fiscal_year IN (2023, 2024)
          AND fiscal_quarter IS NOT NULL
          GROUP BY fiscal_year, fiscal_quarter, hfm_entity, spend_classification
          ORDER BY fiscal_year, fiscal_quarter, quarterly_spend DESC
        `
      },
      {
        category: 'Top Supplier Analysis',
        focus: 'Examine top suppliers by spend across full hierarchy to identify dependency risks and negotiation opportunities',
        dataQuery: `
          SELECT 
            supplier, 
            hfm_entity,
            spend_classification,
            SUM(amount_yearly) as total_supplier_spend,
            SUM(transaction_count) as total_transactions,
            COUNT(DISTINCT commodity) as commodity_count
          FROM fact_full_hierarchy
          WHERE fiscal_year IN (2023, 2024)
          GROUP BY supplier, hfm_entity, spend_classification
          ORDER BY total_supplier_spend DESC
          LIMIT 20
        `
      },
      {
        category: 'Commodity Spend Distribution',
        focus: 'Analyze spend distribution across commodity categories using full hierarchy for consolidation opportunities',
        dataQuery: `
          SELECT 
            commodity, 
            hfm_entity,
            hfm_cost_group,
            spend_classification,
            SUM(amount_yearly) as commodity_spend,
            COUNT(DISTINCT supplier) as supplier_count,
            SUM(transaction_count) as total_transactions
          FROM fact_full_hierarchy
          WHERE commodity IS NOT NULL
          AND fiscal_year IN (2023, 2024)
          GROUP BY commodity, hfm_entity, hfm_cost_group, spend_classification
          ORDER BY commodity_spend DESC
          LIMIT 30
        `
      },
      {
        category: 'Spend Volatility',
        focus: 'Identify entities with high spend volatility using full hierarchy for budget stabilization',
        dataQuery: `
          SELECT 
            hfm_entity, 
            hfm_cost_group,
            commodity,
            spend_classification,
            AVG(amount_monthly) as avg_monthly_spend,
            STDDEV(amount_monthly) as spend_volatility,
            COUNT(DISTINCT fiscal_month) as month_count
          FROM fact_full_hierarchy
          WHERE hfm_entity IS NOT NULL 
          AND commodity IS NOT NULL
          AND fiscal_year IN (2023, 2024)
          GROUP BY hfm_entity, hfm_cost_group, commodity, spend_classification
          HAVING COUNT(DISTINCT fiscal_month) >= 6 AND STDDEV(amount_monthly) > 0
          ORDER BY spend_volatility DESC
          LIMIT 40
        `
      },
      {
        category: 'Entity Spend Concentration',
        focus: 'Examine spend concentration by HFM entity using full hierarchy to identify imbalances',
        dataQuery: `
          SELECT 
            hfm_entity, 
            hfm_cost_group,
            spend_classification,
            SUM(amount_yearly) as entity_total_spend,
            COUNT(DISTINCT cost_center) as cost_center_count,
            SUM(amount_yearly) / NULLIF(SUM(transaction_count), 0) as avg_transaction_size
          FROM fact_full_hierarchy
          WHERE hfm_entity IS NOT NULL
          AND fiscal_year IN (2023, 2024)
          GROUP BY hfm_entity, hfm_cost_group, spend_classification
          ORDER BY entity_total_spend DESC
        `
      },
      {
        category: 'Monthly Spend Trends',
        focus: 'Analyze month-over-month spend patterns using full hierarchy to forecast budgets',
        dataQuery: `
          SELECT 
            fiscal_year,
            fiscal_month, 
            hfm_entity,
            spend_classification,
            SUM(amount_monthly) as monthly_total,
            SUM(transaction_count) as monthly_transactions
          FROM fact_full_hierarchy
          WHERE fiscal_month IS NOT NULL
          AND fiscal_year IN (2023, 2024)
          GROUP BY fiscal_year, fiscal_month, hfm_entity, spend_classification
          ORDER BY fiscal_year DESC, fiscal_month DESC
          LIMIT 24
        `
      },
      {
        category: 'Cross-Functional Efficiency',
        focus: 'Compare spend efficiency across cost centers using financial fact table for best practices',
        dataQuery: `
          SELECT 
            cost_center, 
            hfm_entity,
            hfm_cost_group,
            spend_classification,
            SUM(amount_yearly) as total_spend, 
            SUM(transaction_count) as transaction_count,
            ROUND((SUM(amount_yearly) / NULLIF(SUM(transaction_count), 0))::numeric, 2) as efficiency_ratio
          FROM fact_financial_only
          WHERE cost_center IS NOT NULL 
          AND fiscal_year IN (2023, 2024)
          GROUP BY cost_center, hfm_entity, hfm_cost_group, spend_classification
          HAVING SUM(transaction_count) > 50
          ORDER BY efficiency_ratio DESC
          LIMIT 50
        `
      }
    ]
    
    const insights = []
    
    for (let i = 0; i < prompts.length; i++) {
      console.log(`📊 Generating insight ${i + 1}/${prompts.length}: ${prompts[i].category}...`)
      try {
        const insight = await this.analyzeData(prompts[i])
        insights.push(insight)
        console.log(`   ✅ ${insight.title}`)
        
        // Small delay to avoid rate limits
        await new Promise(resolve => setTimeout(resolve, 2000))
      } catch (error) {
        console.error(`   ❌ Failed to generate insight for ${prompts[i].category}:`, error)
      }
    }
    
    console.log(`\n✨ Generated ${insights.length} insights successfully!`)
    return insights
  }
}
