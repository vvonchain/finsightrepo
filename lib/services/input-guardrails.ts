/**
 * Input Guardrails Service
 * Ensures queries stay focused on financial and procurement analytics
 */

export interface GuardrailResult {
  isValid: boolean
  reason?: string
  redirectMessage?: string
}

export class InputGuardrails {
  
  private static readonly OFF_TOPIC_KEYWORDS = [
    'poem', 'story', 'joke', 'recipe', 'weather', 'news', 'sports',
    'movie', 'game', 'music', 'celebrity', 'politics', 'translate',
    'define', 'what is the meaning', 'how do i cook', 'travel',
    'health', 'medical', 'diagnosis', 'legal advice'
  ]
  
  private static readonly VALID_DOMAINS = [
    'spend', 'cost', 'supplier', 'vendor', 'commodity', 'procurement',
    'finance', 'budget', 'overhead', 'expense', 'invoice', 'payment',
    'account', 'entity', 'department', 'variance', 'savings', 'trend',
    'quarter', 'fiscal', 'year', 'total', 'amount', 'price'
  ]
  
  /**
   * Check if query is on-topic for financial/procurement analytics
   */
  static validate(query: string, enabled: boolean = true): GuardrailResult {
    // If guardrails disabled, allow everything
    if (!enabled) {
      return { isValid: true }
    }
    
    const queryLower = query.toLowerCase().trim()
    
    // Allow very short queries (likely entity names or simple requests)
    if (queryLower.length < 10) {
      return { isValid: true }
    }
    
    // Check if query has valid domain context
    const hasValidDomain = this.VALID_DOMAINS.some(domain => 
      queryLower.includes(domain)
    )
    
    // Special check: completely generic queries like "help me" or "what can you do"
    const isGenericHelp = this.isGenericHelpQuery(queryLower)
    
    if (isGenericHelp) {
      return { isValid: true } // Allow help queries
    }
    
    // Check for off-topic keywords ONLY if no financial context exists
    // This prevents false positives like "marketing spend for game licensing"
    const hasOffTopicKeyword = this.OFF_TOPIC_KEYWORDS.some(keyword => 
      queryLower.includes(keyword)
    )
    
    if (hasOffTopicKeyword && !hasValidDomain) {
      // Only block if it has off-topic keywords AND no financial context
      return {
        isValid: false,
        reason: 'Off-topic query detected',
        redirectMessage: this.getRedirectMessage()
      }
    }
    
    // If query is short and has no valid domain keywords, it might be off-topic
    // But don't be too strict - only block if it's clearly non-business
    if (!hasValidDomain && queryLower.length < 30) {
      const seemsNonBusiness = this.seemsNonBusinessQuery(queryLower)
      
      if (seemsNonBusiness) {
        return {
          isValid: false,
          reason: 'Query does not appear related to financial or procurement analytics',
          redirectMessage: this.getRedirectMessage()
        }
      }
    }
    
    // Default: allow the query
    return { isValid: true }
  }
  
  /**
   * Check if query is a generic help request
   */
  private static isGenericHelpQuery(query: string): boolean {
    const helpPatterns = [
      'what can you do',
      'how can you help',
      'what are you',
      'help me',
      'show me examples',
      'what data',
      'available data'
    ]
    
    return helpPatterns.some(pattern => query.includes(pattern))
  }
  
  /**
   * Check if query seems unrelated to business analytics
   */
  private static seemsNonBusinessQuery(query: string): boolean {
    const nonBusinessIndicators = [
      'write a', 'create a', 'generate a',
      'tell me about', 'explain quantum', 'how does',
      'what is the best', 'recommend a'
    ]
    
    // Check if it starts with a non-business phrase
    return nonBusinessIndicators.some(indicator => query.startsWith(indicator))
  }
  
  /**
   * Get friendly redirect message
   */
  private static getRedirectMessage(): string {
    return `I'm specialized in procurement and financial analytics. I can help you analyze spend data, track suppliers, identify savings opportunities, and provide insights on manufacturing overhead costs. Try asking about spend trends, vendor analysis, or cost variances.`
  }
}
