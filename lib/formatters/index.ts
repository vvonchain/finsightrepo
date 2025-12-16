import { formatProResponse } from './pro-formatter'
import { formatInsightResponse } from './insight-formatter'
import { ToolResult } from '@/lib/utils/number-validator'
import { 
  generateDirectAnswer, 
  generateBusinessValueEnhancements,
  validateNumericalIntegrity 
} from '@/lib/utils/response-quality-enhancer'

export type Persona = 'pro' | 'insight'

export interface FormatterResponse {
  text: string
  artifacts?: any[]
  thinking?: string[]
  summary?: string
  qualityMetrics?: {
    hasDirectAnswer: boolean
    hasRecommendations: boolean
    numericalIntegrity: boolean
    savingsEstimate: number | null
  }
}

export function getFormatter(persona: Persona) {
  const formatters = {
    pro: formatProResponse,
    insight: formatInsightResponse,
  }
  
  return formatters[persona] || formatters.pro
}

/**
 * Extract all data from tool results for quality enhancement
 */
function extractDataFromToolResults(toolResults: ToolResult[]): any[] {
  const allData: any[] = []
  for (const result of toolResults) {
    const resultData = result.data ?? (result.result as any)?.data ?? result.result
    if (Array.isArray(resultData)) {
      allData.push(...resultData)
    }
  }
  return allData
}

/**
 * Enhance response with direct answer, business value, and numerical validation
 */
function enhanceWithQuality(
  response: FormatterResponse,
  userQuery: string,
  data: any[]
): FormatterResponse {
  if (data.length === 0) return response
  
  // Generate quality enhancements
  const directAnswer = generateDirectAnswer(userQuery, data)
  const businessValue = generateBusinessValueEnhancements(userQuery, data)
  const validation = validateNumericalIntegrity(data)
  
  // Build enhanced response
  const sections: string[] = []
  
  // 1. Direct Answer (FIRST)
  sections.push(directAnswer.directAnswer)
  sections.push('')
  
  // 2. Original response content
  sections.push(response.text)
  
  // 3. Business recommendations (if valuable)
  if (businessValue.recommendations.length > 0 && businessValue.savingsEstimate && businessValue.savingsEstimate > 50000) {
    sections.push('')
    sections.push('---')
    sections.push('')
    sections.push('**Recommended Actions:**')
    businessValue.recommendations.forEach((rec, i) => {
      sections.push(`${i + 1}. ${rec}`)
    })
    
    if (businessValue.savingsEstimate > 100000) {
      sections.push('')
      sections.push(`**Estimated Annual Savings Potential:** $${(businessValue.savingsEstimate / 1000000).toFixed(1)}M`)
    }
  }
  
  // 4. Data integrity note (only if issues)
  if (!validation.isValid && validation.discrepancyPercent > 5) {
    sections.push('')
    sections.push(`> ⚠️ **Data Note:** ${validation.issues[0]}`)
  }
  
  return {
    ...response,
    text: sections.join('\n'),
    qualityMetrics: {
      hasDirectAnswer: true,
      hasRecommendations: businessValue.recommendations.length > 0,
      numericalIntegrity: validation.isValid,
      savingsEstimate: businessValue.savingsEstimate
    }
  }
}

export async function formatResponse(
  persona: Persona,
  toolResults: ToolResult[],
  userQuery: string,
  options: Record<string, any> = {}
): Promise<FormatterResponse> {
  const formatter = getFormatter(persona)
  const baseResponse = await formatter(toolResults, userQuery, ...Object.values(options))
  
  // Apply quality enhancements
  const data = extractDataFromToolResults(toolResults)
  const enhancedResponse = enhanceWithQuality(baseResponse, userQuery, data)
  
  return enhancedResponse
}
