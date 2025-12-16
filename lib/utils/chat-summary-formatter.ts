/**
 * Chat Summary Formatter
 * 
 * Converts executive summaries to be LaTeX-safe for chat display.
 * Markdown renderers treat `$` as math delimiters, breaking formatting like `**$5.1M**`.
 * This formatter escapes or converts dollar amounts to prevent conflicts.
 */

export class ChatSummaryFormatter {
  /**
   * Convert executive summary to chat-safe format
   * Strategy: Escape dollar signs with backslash to prevent LaTeX interpretation
   */
  static formatForChat(executiveSummary: string): string {
    if (!executiveSummary) return '';
    
    // Strategy 1: Escape $ signs that are part of currency amounts
    // This preserves the original formatting while preventing LaTeX interpretation
    let formatted = executiveSummary;
    
    // Match patterns like $5.1M, $154K-$412K, $5,000, etc.
    // Escape the $ by adding backslash: $5.1M → \$5.1M
    formatted = formatted.replace(/\$(\d+(?:,\d{3})*(?:\.\d+)?[KMB]?)/g, '\\$$1');
    
    // Also handle ranges like $154K-$412K (second $ might not be caught)
    formatted = formatted.replace(/(\d+[KMB]?)-\$(\d+)/g, '$1-\\$$2');
    
    return formatted;
  }
  
  /**
   * Alternative: Convert to plain text format
   * Use this if escaping doesn't work in the chat renderer
   */
  static formatAsPlainText(executiveSummary: string): string {
    if (!executiveSummary) return '';
    
    let formatted = executiveSummary;
    
    // Convert currency symbols to text
    // $5.1M → 5.1 million dollars
    // $154K → 154 thousand dollars
    
    // Handle millions
    formatted = formatted.replace(/\$(\d+(?:\.\d+)?)\s*M(?:illion)?/gi, (match, num) => {
      return `${num} million dollars`;
    });
    
    // Handle thousands
    formatted = formatted.replace(/\$(\d+(?:,\d{3})*(?:\.\d+)?)\s*K/gi, (match, num) => {
      const cleanNum = num.replace(/,/g, '');
      return `${cleanNum} thousand dollars`;
    });
    
    // Handle billions
    formatted = formatted.replace(/\$(\d+(?:\.\d+)?)\s*B(?:illion)?/gi, (match, num) => {
      return `${num} billion dollars`;
    });
    
    // Handle plain dollar amounts with commas: $5,000 → 5,000 dollars
    formatted = formatted.replace(/\$(\d+(?:,\d{3})*(?:\.\d+)?)/g, (match, num) => {
      return `${num} dollars`;
    });
    
    return formatted;
  }
  
  /**
   * Hybrid approach: Use text for inline amounts, keep $ for headers/emphasis
   * This provides the best balance of readability and formatting
   */
  static formatHybrid(executiveSummary: string): string {
    if (!executiveSummary) return '';
    
    let formatted = executiveSummary;
    
    // Within bold/emphasis markdown (**$5.1M**), escape the $
    // This preserves the bold formatting while preventing math mode
    formatted = formatted.replace(/\*\*\$(\d+(?:\.\d+)?[KMB]?)\*\*/g, '**\\$$1**');
    
    // For inline text outside markdown emphasis, convert to plain text
    // This makes it more readable: "spending of $5.1M" → "spending of 5.1 million dollars"
    formatted = formatted.replace(/(?<!\*)\$(\d+(?:\.\d+)?)\s*M(?!\*)(?:illion)?/gi, '$1 million dollars');
    formatted = formatted.replace(/(?<!\*)\$(\d+)\s*K(?!\*)(?:housand)?/gi, '$1 thousand dollars');
    
    return formatted;
  }
  
  /**
   * Generate chat summary from insight data
   * This creates a fresh chat-optimized summary using current insight numbers
   * Now includes Methodology, Evidence Data, Suggested Recommendations, and Follow-up Questions
   */
  static generateChatSummary(insight: {
    title: string;
    category: string;
    executive_summary: string;
    savings_lower_bound?: number;
    savings_upper_bound?: number;
    savings_amount?: number;
    annualized_baseline?: number;
    review_status?: string;
    use_average_baseline?: boolean;
    filtered_transaction_count?: number;
    source_tables?: string[];
    time_period_years?: number[];
  }): string {
    // Start with the executive summary and make it chat-safe
    const safeSummary = this.formatForChat(insight.executive_summary);
    
    // Add context header for chat
    const savingsText = insight.savings_lower_bound !== null && insight.savings_lower_bound !== undefined && 
                        insight.savings_upper_bound !== null && insight.savings_upper_bound !== undefined
      ? `\\$${Math.round(insight.savings_lower_bound / 1000)}K - \\$${Math.round(insight.savings_upper_bound / 1000)}K`
      : insight.savings_amount !== null && insight.savings_amount !== undefined
      ? `\\$${Math.round(insight.savings_amount / 1000)}K`
      : 'TBD';
    
    const status = insight.review_status === 'approved' ? '✅ Approved' : 
                   insight.review_status === 'under_review' ? '🔍 Under Review' : 
                   '📝 Draft';
    
    // Methodology section
    const baselineApproach = insight.use_average_baseline 
      ? 'multi-year average baseline'
      : 'current fiscal year baseline';
    
    const spendAnalysis = insight.annualized_baseline !== null && insight.annualized_baseline !== undefined
      ? ` We examined \\$${(insight.annualized_baseline / 1_000_000).toFixed(1)}M in annual spend${
          insight.filtered_transaction_count 
            ? ` across ${insight.filtered_transaction_count.toLocaleString()} transactions`
            : ''
        }.`
      : ' The analysis is based on procurement and financial data from our systems.';
    
    const methodology = `**Methodology**

This analysis used a ${baselineApproach} approach.${spendAnalysis}`;
    
    // Evidence Data section
    const sourceCount = insight.source_tables?.length || 0;
    
    // Build source tables text with actual table names
    let sourcesText = '';
    if (sourceCount > 0 && insight.source_tables) {
      if (sourceCount === 1) {
        sourcesText = `the ${insight.source_tables[0]} table`;
      } else if (sourceCount === 2) {
        sourcesText = `the ${insight.source_tables[0]} and ${insight.source_tables[1]} tables`;
      } else {
        const firstTwo = insight.source_tables.slice(0, 2).join(', ');
        sourcesText = `${firstTwo}, and ${sourceCount - 2} other source table${sourceCount - 2 > 1 ? 's' : ''}`;
      }
    } else {
      sourcesText = 'procurement and financial records';
    }
    
    // Build fiscal year range text
    let fiscalYearText = '';
    if (insight.time_period_years && insight.time_period_years.length > 0) {
      const sortedYears = [...insight.time_period_years].sort((a, b) => a - b);
      if (sortedYears.length === 1) {
        fiscalYearText = ` for FY${sortedYears[0]}`;
      } else {
        fiscalYearText = ` spanning FY${sortedYears[0]}-FY${sortedYears[sortedYears.length - 1]}`;
      }
    } else {
      fiscalYearText = ' spanning FY2023-FY2024';
    }
    
    const evidenceData = `**Evidence Data**

Our analysis examined data from ${sourcesText}${fiscalYearText}. The findings are backed by transaction-level evidence and financial data.`;
    
    // Suggested Recommendations
    const recommendations = `**Suggested Recommendations**

- Conduct supplier rationalization review to identify consolidation opportunities
- Negotiate improved contract terms leveraging spend analysis findings
- Implement tracking mechanisms to monitor savings realization`;
    
    // Follow-up Questions
    const followUpQuestions = `**Follow-up Questions to Explore**

1. Which specific suppliers or cost centers are driving the largest portion of this opportunity?
2. What is the implementation timeline and resource requirements?
3. Can you show me a breakdown by fiscal year or business unit?
4. What are the key risks or dependencies for realizing these savings?`;
    
    return `### ${insight.title}

**Category**: ${insight.category}  
**Estimated Savings**: ${savingsText}  
**Status**: ${status}

${safeSummary}

${methodology}

${evidenceData}

${recommendations}

${followUpQuestions}

---
*This is a pre-generated comprehensive insight report. You can ask follow-up questions to explore specific aspects in detail.*`;
  }
}
