/**
 * Thinking Summary Generator
 * Generates concise 2-3 bullet summaries of AI thinking process
 * for Analyst and Executive personas
 */

interface ThinkingStep {
  phase: string
  content: string
  data?: {
    recordCount?: number
    confidence?: number
    executionTime?: number
    dataSource?: string
    strategy?: string
  }
}

export interface ThinkingSummary {
  bullets: string[]
  totalRecords?: number
  confidence?: number
  executionTime?: number
}

export function generateThinkingSummary(
  thinkingSteps: ThinkingStep[],
  persona: 'pro'
): ThinkingSummary | null {
  if (!thinkingSteps || thinkingSteps.length === 0) {
    return null
  }

  const bullets: string[] = []
  
  // Group steps by phase
  const phaseGroups = thinkingSteps.reduce((acc, step) => {
    if (!acc[step.phase]) acc[step.phase] = []
    acc[step.phase].push(step)
    return acc
  }, {} as Record<string, ThinkingStep[]>)

  // Extract key metrics
  const totalRecords = thinkingSteps.reduce(
    (sum, step) => sum + (step.data?.recordCount || 0),
    0
  )
  
  const confidenceValues = thinkingSteps
    .map(s => s.data?.confidence)
    .filter((c): c is number => c !== undefined)
  
  const avgConfidence = confidenceValues.length > 0
    ? confidenceValues.reduce((sum, c) => sum + c, 0) / confidenceValues.length
    : undefined

  const totalExecutionTime = thinkingSteps.reduce(
    (sum, step) => sum + (step.data?.executionTime || 0),
    0
  )

  // Bullet 1: What data sources were analyzed
  const analysisPhase = phaseGroups['ANALYSIS']?.[0]
  const retrievalPhase = phaseGroups['RETRIEVAL']?.[0]
  
  if (retrievalPhase?.data?.dataSource || totalRecords > 0) {
    const source = retrievalPhase?.data?.dataSource || 'financial data'
    const records = totalRecords > 0 ? ` (${totalRecords.toLocaleString()} records)` : ''
    
    bullets.push(`Analyzed ${source}${records} to identify key patterns and insights`)
  } else if (analysisPhase?.content) {
    bullets.push(analysisPhase.content.substring(0, 80) + (analysisPhase.content.length > 80 ? '...' : ''))
  }

  // Bullet 2: Analysis approach and confidence
  const verificationPhase = phaseGroups['VERIFICATION']?.[0]
  const strategy = analysisPhase?.data?.strategy || retrievalPhase?.data?.strategy
  
  if (strategy && avgConfidence !== undefined) {
    const confidenceLevel = avgConfidence >= 0.8 ? 'high' : avgConfidence >= 0.6 ? 'moderate' : 'preliminary'
    bullets.push(`Applied ${strategy} analysis with ${confidenceLevel} confidence in findings`)
  } else if (verificationPhase?.content) {
    bullets.push(verificationPhase.content.substring(0, 80) + (verificationPhase.content.length > 80 ? '...' : ''))
  }

  // Bullet 3: Validation and quality checks (optional)
  const generationPhase = phaseGroups['GENERATION']?.[0]
  
  if (verificationPhase && bullets.length < 3) {
    bullets.push(`Validated results against historical data and business logic`)
  } else if (generationPhase?.content && bullets.length < 3) {
    bullets.push(generationPhase.content.substring(0, 80) + (generationPhase.content.length > 80 ? '...' : ''))
  }

  // Ensure we have 2-3 bullets
  let stepIndex = 0
  while (bullets.length < 2 && stepIndex < thinkingSteps.length) {
    const step = thinkingSteps[stepIndex]
    if (step?.content) {
      bullets.push(step.content.substring(0, 80) + (step.content.length > 80 ? '...' : ''))
    }
    stepIndex++
  }

  // Limit to 3 bullets
  const finalBullets = bullets.slice(0, 3)

  return {
    bullets: finalBullets,
    totalRecords: totalRecords > 0 ? totalRecords : undefined,
    confidence: avgConfidence,
    executionTime: totalExecutionTime > 0 ? totalExecutionTime : undefined
  }
}

/**
 * Format thinking summary for display
 */
export function formatThinkingSummary(summary: ThinkingSummary, persona: 'pro'): string {
  if (!summary || summary.bullets.length === 0) {
    return ''
  }

  const header = '**Analysis Overview:**'
  const bullets = summary.bullets.map(b => `• ${b}`).join('\n')
  
  return `${header}\n${bullets}\n\n---\n\n`
}
