/**
 * Insight Mode Followup Query Generator
 * Generates evidence-focused queries for exploring specific insights
 * 
 * Different from Pro mode:
 * - Focuses on evidence validation
 * - Deep dives into transaction details
 * - Root cause analysis
 * - Related insights exploration
 */

export interface InsightFollowupQuery {
  query: string
  description: string
  category: 'evidence' | 'validation' | 'root_cause' | 'related_insights'
}

/**
 * Generate insight-specific followup queries
 * These are deterministic and evidence-focused
 */
export function generateInsightFollowups(
  insightContext: any
): InsightFollowupQuery[] {
  const queries: InsightFollowupQuery[] = []
  
  const insight = insightContext.insight || insightContext
  const evidenceQuery = insightContext.evidenceQuery
  const evidenceFiles = insightContext.evidenceFiles
  
  // Query 1: Show detailed evidence
  if (evidenceFiles && evidenceFiles.length > 0) {
    queries.push({
      query: `Show the detailed transaction evidence for this insight`,
      description: 'View the underlying transactions that support this savings opportunity',
      category: 'evidence'
    })
  }
  
  // Query 2: Supplier/commodity breakdown
  if (evidenceQuery?.filters.commodities && evidenceQuery.filters.commodities.length > 0) {
    const commodity = evidenceQuery.filters.commodities[0]
    queries.push({
      query: `Which suppliers account for most of the ${commodity} spend?`,
      description: 'Identify key suppliers driving this opportunity',
      category: 'root_cause'
    })
  } else if (evidenceQuery?.filters.suppliers && evidenceQuery.filters.suppliers.length > 0) {
    const supplier = evidenceQuery.filters.suppliers[0]
    queries.push({
      query: `What commodities does ${supplier} provide?`,
      description: 'Understand supplier commodity mix',
      category: 'root_cause'
    })
  }
  
  // Query 3: Temporal analysis
  if (evidenceQuery?.filters.fiscal_years && evidenceQuery.filters.fiscal_years.length > 1) {
    const years = evidenceQuery.filters.fiscal_years
    queries.push({
      query: `Show FY${years[0]} vs FY${years[years.length - 1]} spending comparison for this insight`,
      description: 'Understand year-over-year trends',
      category: 'validation'
    })
  }
  
  // Query 4: Related insights
  if (insight.category) {
    queries.push({
      query: `What other ${insight.category} insights exist?`,
      description: 'Explore related savings opportunities',
      category: 'related_insights'
    })
  }
  
  // Fallback queries if we don't have enough context
  if (queries.length < 4) {
    queries.push({
      query: 'How was the baseline calculated for this insight?',
      description: 'Understand the methodology',
      category: 'validation'
    })
  }
  
  if (queries.length < 4) {
    queries.push({
      query: 'Which cost centers are most affected by this opportunity?',
      description: 'Identify impacted areas',
      category: 'root_cause'
    })
  }
  
  return queries.slice(0, 4)
}
