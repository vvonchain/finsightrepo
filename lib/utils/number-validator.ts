export interface ToolResult {
  toolName: string
  result: any
  data?: any[]
}

export function extractNumbers(text: string): number[] {
  const numberPatterns = [
    /\$?\s*([0-9]{1,3}(?:,[0-9]{3})*(?:\.[0-9]+)?)\s*[MKB]?/g,
    /([0-9]+(?:\.[0-9]+)?)\s*%/g,
    /\b([0-9]+(?:\.[0-9]+)?)\b/g,
  ]
  
  const numbers: number[] = []
  
  for (const pattern of numberPatterns) {
    const matches = text.matchAll(pattern)
    for (const match of matches) {
      let numStr = match[1].replace(/,/g, '')
      
      if (text.includes(match[0] + 'M')) {
        numbers.push(parseFloat(numStr) * 1000000)
      } else if (text.includes(match[0] + 'K')) {
        numbers.push(parseFloat(numStr) * 1000)
      } else if (text.includes(match[0] + 'B')) {
        numbers.push(parseFloat(numStr) * 1000000000)
      } else {
        const num = parseFloat(numStr)
        if (!isNaN(num)) {
          numbers.push(num)
        }
      }
    }
  }
  
  return [...new Set(numbers)]
}

export function validateNumbers(
  llmResponse: string,
  toolResults: ToolResult[],
  options: { tolerance?: number; strict?: boolean } = {}
): { valid: boolean; violations: string[] } {
  const { tolerance = 0.02, strict = false } = options
  
  const responseNumbers = extractNumbers(llmResponse)
  const toolNumbers = extractNumbers(JSON.stringify(toolResults))
  
  const violations: string[] = []
  
  for (const num of responseNumbers) {
    const match = toolNumbers.find(tn => {
      if (num === tn) return true
      
      const relativeError = Math.abs(num - tn) / Math.max(Math.abs(tn), 1)
      return relativeError < tolerance
    })
    
    if (!match) {
      violations.push(
        `Number ${num} not found in tool results. Valid numbers: ${toolNumbers.slice(0, 10).join(', ')}${toolNumbers.length > 10 ? '...' : ''}`
      )
    }
  }
  
  if (strict && violations.length > 0) {
    throw new Error(`HALLUCINATION DETECTED:\n${violations.join('\n')}`)
  }
  
  return {
    valid: violations.length === 0,
    violations,
  }
}

export function extractToolNumbers(toolResults: ToolResult[]): Map<string, number[]> {
  const toolNumberMap = new Map<string, number[]>()
  
  for (const result of toolResults) {
    const numbers = extractNumbers(JSON.stringify(result.result))
    toolNumberMap.set(result.toolName, numbers)
  }
  
  return toolNumberMap
}
