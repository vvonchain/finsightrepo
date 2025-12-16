/**
 * Insight Content Sanitizer
 * Detects commodity-specific and supplier-specific insights
 * and removes cost_group references from summaries and recommendations
 */

interface SanitizeResult {
  shouldSanitize: boolean
  reason?: 'commodity' | 'supplier'
  sanitizedExecutiveSummary?: string
  sanitizedChatSummary?: string
  sanitizedRecommendations?: string[]
}

export class InsightContentSanitizer {
  /**
   * Detect if an insight is commodity-specific or supplier-specific
   * based on title, filters, and evidence SQL
   */
  static detectInsightFocus(insight: {
    title?: string
    filters?: any
    evidence_sql?: string
    recommendations?: string[]
  }): { isCommodityFocused: boolean; isSupplierFocused: boolean } {
    const title = insight.title?.toLowerCase() || ''
    const evidenceSQL = insight.evidence_sql?.toLowerCase() || ''
    const filters = JSON.stringify(insight.filters || {}).toLowerCase()
    
    // Check for commodity focus
    const commodityIndicators = [
      'commodity',
      'professional services',
      'equipment maintenance',
      'calibration',
      'software',
      'it services',
      'consulting'
    ]
    
    const hasCommodityKeywords = commodityIndicators.some(keyword => 
      title.includes(keyword) || 
      evidenceSQL.includes(`baan_commodity`) ||
      evidenceSQL.includes(`commodity_group`) ||
      evidenceSQL.includes(`commodity_category`)
    )
    
    // Check for supplier focus
    const supplierIndicators = [
      'supplier',
      'vendor',
      'cyient',
      'strategic volume deal'
    ]
    
    const hasSupplierKeywords = supplierIndicators.some(keyword => 
      title.includes(keyword) || 
      evidenceSQL.includes(`baan_supplier`) ||
      evidenceSQL.includes(`supplier_name`)
    )
    
    return {
      isCommodityFocused: hasCommodityKeywords,
      isSupplierFocused: hasSupplierKeywords
    }
  }

  /**
   * Remove cost_group references from text
   */
  static stripCostGroupReferences(text: string): string {
    if (!text) return text
    
    // Patterns to remove
    const costGroupPatterns = [
      /\s*\(?\s*(?:across|in|within|for)\s+(?:Manufacturing Overhead|G&A|Manufacturing|Overhead|cost group[s]?)\s*\)?/gi,
      /\s*Manufacturing Overhead\s*(?:and|&|\/)\s*G&A/gi,
      /\s*G&A\s*(?:and|&|\/)\s*Manufacturing Overhead/gi,
      /\s*in Manufacturing Overhead/gi,
      /\s*across cost groups/gi,
      /\s*\bcost group[s]?:\s*[^,\.\n]+/gi
    ]
    
    let cleanedText = text
    costGroupPatterns.forEach(pattern => {
      cleanedText = cleanedText.replace(pattern, '')
    })
    
    // Clean up double spaces and punctuation
    cleanedText = cleanedText
      .replace(/\s{2,}/g, ' ')
      .replace(/\s+([,\.\)])/g, '$1')
      .replace(/\(\s*\)/g, '')
      .trim()
    
    return cleanedText
  }

  /**
   * Main sanitization function
   */
  static sanitizeInsight(insight: {
    title?: string
    filters?: any
    evidence_sql?: string
    executive_summary?: string
    chat_summary?: string
    recommendations?: string[]
  }): SanitizeResult {
    const { isCommodityFocused, isSupplierFocused } = this.detectInsightFocus(insight)
    
    if (!isCommodityFocused && !isSupplierFocused) {
      return { shouldSanitize: false }
    }
    
    const reason = isCommodityFocused ? 'commodity' : 'supplier'
    
    return {
      shouldSanitize: true,
      reason,
      sanitizedExecutiveSummary: insight.executive_summary 
        ? this.stripCostGroupReferences(insight.executive_summary)
        : undefined,
      sanitizedChatSummary: insight.chat_summary 
        ? this.stripCostGroupReferences(insight.chat_summary)
        : undefined,
      sanitizedRecommendations: insight.recommendations?.map(rec => 
        this.stripCostGroupReferences(rec)
      )
    }
  }

  /**
   * Batch sanitize multiple insights
   */
  static sanitizeInsights(insights: any[]): any[] {
    return insights.map(insight => {
      const result = this.sanitizeInsight(insight)
      
      if (!result.shouldSanitize) {
        return insight
      }
      
      return {
        ...insight,
        executive_summary: result.sanitizedExecutiveSummary || insight.executive_summary,
        chat_summary: result.sanitizedChatSummary || insight.chat_summary,
        recommendations: result.sanitizedRecommendations || insight.recommendations
      }
    })
  }
}
