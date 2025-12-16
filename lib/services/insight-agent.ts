/**
 * InsightAgent - Dedicated Agent for Insight-Related Queries
 * 
 * Handles all insight-specific operations including:
 * - Explain insight (detailed breakdown of a specific insight)
 * - Verify claims (validate savings calculations and evidence)
 * - Get recommendations (suggest relevant insights for entity/category)
 * - Deep-dive analysis (comprehensive analysis with follow-up questions)
 * - List/filter insights by various criteria
 */

import Database from '@/lib/database';
import { InsightQualityService } from './insight-quality-service';
import { InsightQualityGate } from './insight-quality-gate';
import { GoogleGenerativeAI } from '@google/generative-ai';

const genAI = new GoogleGenerativeAI(process.env.GOOGLE_API_KEY || '');

export type InsightQueryType = 
  | 'explain'           // Explain a specific insight
  | 'verify'            // Verify claims/savings of an insight
  | 'recommend'         // Recommend insights for entity/category
  | 'list'              // List insights with optional filters
  | 'deep_dive'         // Deep-dive analysis
  | 'compare'           // Compare multiple insights
  | 'summary'           // Executive summary of insights
  | 'unknown';

export interface InsightQueryContext {
  queryType: InsightQueryType;
  insightId?: number;
  insightIds?: number[];
  entity?: string;
  category?: string;
  costGroup?: string;
  limit?: number;
  originalQuery: string;
}

export interface InsightAgentResponse {
  answer: string;
  queryType: InsightQueryType;
  data?: any;
  confidence: number;
  sources?: string[];
  followUpQuestions?: string[];
}

export class InsightAgent {
  
  /**
   * Detect if a query is insight-related and extract context
   * 
   * IMPORTANT: Only routes queries that EXPLICITLY mention insights.
   * Generic spend/savings analytics queries should continue to the main pipeline.
   */
  static detectInsightQuery(query: string): InsightQueryContext | null {
    const normalizedQuery = query.toLowerCase().trim();
    
    // STRICT: Must contain explicit insight reference
    // Generic terms like "savings", "opportunity" alone should NOT trigger InsightAgent
    // These go to the main analytics pipeline
    const hasExplicitInsightRef = 
      // Direct insight reference
      /\binsight\b/i.test(normalizedQuery) ||
      // Insight ID patterns
      /\binsight\s*#\d+/i.test(normalizedQuery) ||
      // AI insights reference
      /\bai\s+insights?\b/i.test(normalizedQuery) ||
      // Approved insights
      /\bapproved\s+insights?\b/i.test(normalizedQuery) ||
      // "List insights" or "show insights"
      /\b(list|show|view|all)\s+(the\s+)?insights?\b/i.test(normalizedQuery) ||
      // "Which insights" pattern
      /\bwhich\s+insights?\b/i.test(normalizedQuery) ||
      // "Recommend insights"
      /\brecommend\s+insights?\b/i.test(normalizedQuery) ||
      // "Compare insights"
      /\bcompare\s+insights?\b/i.test(normalizedQuery) ||
      // "Verify insight" or "validate insight"
      /\b(verify|validate)\s+(the\s+)?insights?\b/i.test(normalizedQuery);
    
    if (!hasExplicitInsightRef) {
      return null;
    }
    
    const context: InsightQueryContext = {
      queryType: 'unknown',
      originalQuery: query
    };
    
    // Extract insight ID if present
    const idPatterns = [
      /insight\s*#(\d+)/i,
      /insight\s+(\d+)/i,
      /insight\s+number\s+(\d+)/i,
      /insight\s+id\s+(\d+)/i,
    ];
    
    for (const pattern of idPatterns) {
      const match = query.match(pattern);
      if (match && match[1]) {
        context.insightId = parseInt(match[1], 10);
        break;
      }
    }
    
    // Detect query type
    if (/explain|tell\s+me\s+about|what\s+is|describe|details?\s+(?:of|about|on)/i.test(normalizedQuery)) {
      context.queryType = 'explain';
    } else if (/verify|validate|check|confirm|accurate|correct/i.test(normalizedQuery)) {
      context.queryType = 'verify';
    } else if (/recommend|suggest|relevant|applicable|for\s+(?:me|us)|which\s+insights?/i.test(normalizedQuery)) {
      context.queryType = 'recommend';
    } else if (/list|show|all|available|catalog/i.test(normalizedQuery)) {
      context.queryType = 'list';
    } else if (/deep\s*dive|detailed\s+analysis|comprehensive|full\s+analysis/i.test(normalizedQuery)) {
      context.queryType = 'deep_dive';
    } else if (/compare|versus|vs|difference|between/i.test(normalizedQuery)) {
      context.queryType = 'compare';
    } else if (/summary|summarize|overview|executive/i.test(normalizedQuery)) {
      context.queryType = 'summary';
    } else if (context.insightId) {
      // If we have an insight ID, default to explain
      context.queryType = 'explain';
    } else {
      context.queryType = 'list';
    }
    
    // Extract entity filter
    const entityMatch = query.match(/(?:for|entity|location)\s+([A-Z][A-Za-z]+(?:ville|Other|Svc)?)/i);
    if (entityMatch) {
      context.entity = entityMatch[1];
    }
    
    // Extract category filter
    const categoryMatch = query.match(/(?:category|type)\s+["']?([^"']+)["']?/i);
    if (categoryMatch) {
      context.category = categoryMatch[1].trim();
    }
    
    // Extract cost group filter
    const costGroupMatch = query.match(/(?:cost\s*group|overhead)\s+["']?([^"']+)["']?/i);
    if (costGroupMatch) {
      context.costGroup = costGroupMatch[1].trim();
    }
    
    // Extract limit
    const limitMatch = query.match(/(?:top|first|limit)\s+(\d+)/i);
    if (limitMatch) {
      context.limit = parseInt(limitMatch[1], 10);
    }
    
    return context;
  }
  
  /**
   * Main entry point - process an insight query
   */
  static async processQuery(context: InsightQueryContext): Promise<InsightAgentResponse> {
    console.log(`[InsightAgent] Processing ${context.queryType} query`);
    
    switch (context.queryType) {
      case 'explain':
        return this.handleExplainQuery(context);
      case 'verify':
        return this.handleVerifyQuery(context);
      case 'recommend':
        return this.handleRecommendQuery(context);
      case 'list':
        return this.handleListQuery(context);
      case 'deep_dive':
        return this.handleDeepDiveQuery(context);
      case 'compare':
        return this.handleCompareQuery(context);
      case 'summary':
        return this.handleSummaryQuery(context);
      default:
        return this.handleListQuery(context);
    }
  }
  
  /**
   * Explain a specific insight in detail
   */
  private static async handleExplainQuery(context: InsightQueryContext): Promise<InsightAgentResponse> {
    if (!context.insightId) {
      return {
        answer: "Please specify which insight you'd like me to explain. For example, 'Explain insight #1' or 'Tell me about insight 5'.",
        queryType: 'explain',
        confidence: 0.9,
        followUpQuestions: [
          "Show me all available insights",
          "Which insights have the highest savings?",
          "List insights for Manufacturing Overhead"
        ]
      };
    }
    
    const client = await Database.getClient();
    
    try {
      const result = await client.query(`
        SELECT 
          id, title, description, category, status,
          savings_amount, savings_percentage, savings_lower_bound, savings_upper_bound,
          annualized_baseline, time_period_years,
          executive_summary, impact, confidence,
          hfm_entities, hfm_cost_groups, suppliers, commodities,
          calculation_methodology, evidence_filter_criteria,
          recommended_actions, assumptions,
          structured_summary,
          created_at, updated_at
        FROM ai_insights
        WHERE id = $1
      `, [context.insightId]);
      
      if (result.rows.length === 0) {
        return {
          answer: `Insight #${context.insightId} was not found in the database. Please check the insight number and try again.`,
          queryType: 'explain',
          confidence: 1.0,
          followUpQuestions: [
            "Show me all available insights",
            "List the top 5 insights by savings"
          ]
        };
      }
      
      const insight = result.rows[0];
      
      // Build comprehensive explanation
      const sections: string[] = [];
      
      // Title and status
      sections.push(`## Insight #${insight.id}: ${insight.title}`);
      sections.push(`**Status**: ${insight.status || 'Active'} | **Category**: ${insight.category}`);
      sections.push('');
      
      // Executive Summary
      if (insight.executive_summary) {
        sections.push('### Executive Summary');
        sections.push(insight.executive_summary);
        sections.push('');
      }
      
      // Financial Impact
      sections.push('### Financial Impact');
      const savingsAmount = parseFloat(insight.savings_amount) || 0;
      const baseline = parseFloat(insight.annualized_baseline) || 0;
      const savingsLower = parseFloat(insight.savings_lower_bound);
      const savingsUpper = parseFloat(insight.savings_upper_bound);
      
      if (savingsLower && savingsUpper) {
        sections.push(`- **Estimated Savings Range**: ${this.formatCurrency(savingsLower)} - ${this.formatCurrency(savingsUpper)}`);
      } else {
        sections.push(`- **Estimated Savings**: ${this.formatCurrency(savingsAmount)}`);
      }
      
      if (baseline > 0) {
        sections.push(`- **Annualized Baseline**: ${this.formatCurrency(baseline)}`);
      }
      
      if (insight.savings_percentage) {
        sections.push(`- **Savings Percentage**: ${insight.savings_percentage}%`);
      }
      sections.push('');
      
      // Scope
      if (insight.hfm_entities || insight.hfm_cost_groups) {
        sections.push('### Scope');
        if (insight.hfm_entities) {
          const entities = Array.isArray(insight.hfm_entities) ? insight.hfm_entities : [insight.hfm_entities];
          sections.push(`- **Entities**: ${entities.join(', ')}`);
        }
        if (insight.hfm_cost_groups) {
          const costGroups = Array.isArray(insight.hfm_cost_groups) ? insight.hfm_cost_groups : [insight.hfm_cost_groups];
          sections.push(`- **Cost Groups**: ${costGroups.join(', ')}`);
        }
        if (insight.suppliers) {
          const suppliers = Array.isArray(insight.suppliers) ? insight.suppliers.slice(0, 5) : [insight.suppliers];
          sections.push(`- **Key Suppliers**: ${suppliers.join(', ')}${insight.suppliers?.length > 5 ? ` (+${insight.suppliers.length - 5} more)` : ''}`);
        }
        sections.push('');
      }
      
      // Recommended Actions
      if (insight.recommended_actions) {
        sections.push('### Recommended Actions');
        const actions = Array.isArray(insight.recommended_actions) ? insight.recommended_actions : [insight.recommended_actions];
        actions.forEach((action: string, i: number) => {
          sections.push(`${i + 1}. ${action}`);
        });
        sections.push('');
      }
      
      // Calculation Methodology (brief)
      if (insight.calculation_methodology) {
        sections.push('### Calculation Approach');
        const methodology = typeof insight.calculation_methodology === 'string' 
          ? insight.calculation_methodology 
          : JSON.stringify(insight.calculation_methodology);
        sections.push(methodology.substring(0, 500) + (methodology.length > 500 ? '...' : ''));
        sections.push('');
      }
      
      // Confidence
      sections.push(`**Confidence Score**: ${Math.round((insight.confidence || 0.8) * 100)}%`);
      
      return {
        answer: sections.join('\n'),
        queryType: 'explain',
        data: insight,
        confidence: 0.95,
        sources: [`ai_insights.id = ${context.insightId}`],
        followUpQuestions: [
          `Verify the claims in insight #${context.insightId}`,
          `Show deep-dive analysis for insight #${context.insightId}`,
          "What are similar insights?",
          "List all insights for this entity"
        ]
      };
      
    } finally {
      client.release();
    }
  }
  
  /**
   * Verify claims and savings calculations for an insight
   */
  private static async handleVerifyQuery(context: InsightQueryContext): Promise<InsightAgentResponse> {
    if (!context.insightId) {
      return {
        answer: "Please specify which insight you'd like me to verify. For example, 'Verify insight #1' or 'Check the claims in insight 5'.",
        queryType: 'verify',
        confidence: 0.9,
        followUpQuestions: [
          "Show me all available insights",
          "Which insights need verification?"
        ]
      };
    }
    
    const client = await Database.getClient();
    
    try {
      const result = await client.query(`
        SELECT 
          id, title, savings_amount, savings_percentage,
          annualized_baseline, evidence_data_json,
          evidence_filter_criteria, calculation_methodology,
          impact, evidence_tables, quality_score, quality_issues
        FROM ai_insights
        WHERE id = $1
      `, [context.insightId]);
      
      if (result.rows.length === 0) {
        return {
          answer: `Insight #${context.insightId} was not found.`,
          queryType: 'verify',
          confidence: 1.0
        };
      }
      
      const insight = result.rows[0];
      
      // Run quality validation
      const qualityResult = await InsightQualityService.validateInsight({
        id: insight.id,
        impact: insight.impact,
        savings_amount: insight.savings_amount,
        evidence_tables: insight.evidence_tables,
        calculation_methodology: insight.calculation_methodology,
        executive_summary: insight.executive_summary
      });
      
      // Run quality gate validation
      const gateResult = InsightQualityGate.validate({
        impact: insight.impact,
        savings_amount: insight.savings_amount,
        evidence_tables: insight.evidence_tables,
        calculation_methodology: insight.calculation_methodology
      });
      
      // Build verification report
      const sections: string[] = [];
      
      sections.push(`## Verification Report: Insight #${context.insightId}`);
      sections.push(`**Title**: ${insight.title}`);
      sections.push('');
      
      // Overall status
      const overallPassed = qualityResult.passed && gateResult.passed;
      sections.push(`### Overall Status: ${overallPassed ? '✅ VERIFIED' : '⚠️ NEEDS ATTENTION'}`);
      sections.push(`- **Quality Score**: ${qualityResult.score}/100`);
      sections.push(`- **Quality Gate**: ${gateResult.passed ? 'Passed' : 'Failed'} (${gateResult.score}/100)`);
      sections.push('');
      
      // Financial validation
      sections.push('### Financial Validation');
      const savingsAmount = parseFloat(insight.savings_amount) || 0;
      const baseline = parseFloat(insight.annualized_baseline) || 0;
      
      if (baseline > 0 && savingsAmount > 0) {
        const calculatedPct = (savingsAmount / baseline) * 100;
        sections.push(`- Baseline: ${this.formatCurrency(baseline)}`);
        sections.push(`- Claimed Savings: ${this.formatCurrency(savingsAmount)}`);
        sections.push(`- Calculated %: ${calculatedPct.toFixed(1)}%`);
        sections.push(`- Claimed %: ${insight.savings_percentage || 'N/A'}%`);
        
        if (insight.savings_percentage) {
          const diff = Math.abs(calculatedPct - insight.savings_percentage);
          if (diff < 1) {
            sections.push(`- ✅ Percentage calculation verified (within 1% tolerance)`);
          } else {
            sections.push(`- ⚠️ Percentage discrepancy: ${diff.toFixed(1)}% difference`);
          }
        }
      }
      sections.push('');
      
      // Issues found
      if (qualityResult.issues.length > 0) {
        sections.push('### Issues Found');
        qualityResult.issues.forEach((issue, i) => {
          const severityIcon = issue.severity === 'critical' ? '🔴' : issue.severity === 'high' ? '🟠' : '🟡';
          sections.push(`${i + 1}. ${severityIcon} **${issue.category}**: ${issue.message}`);
        });
        sections.push('');
      }
      
      // Warnings
      if (qualityResult.warnings.length > 0) {
        sections.push('### Warnings');
        qualityResult.warnings.forEach((warning, i) => {
          sections.push(`${i + 1}. ⚠️ ${warning}`);
        });
        sections.push('');
      }
      
      if (overallPassed && qualityResult.issues.length === 0) {
        sections.push('✅ All validation checks passed. This insight meets CFO-grade standards.');
      }
      
      return {
        answer: sections.join('\n'),
        queryType: 'verify',
        data: { insight, qualityResult, gateResult },
        confidence: 0.95,
        sources: ['InsightQualityService', 'InsightQualityGate'],
        followUpQuestions: [
          `Explain insight #${context.insightId}`,
          "Which other insights need verification?",
          "Show me insights with quality issues"
        ]
      };
      
    } finally {
      client.release();
    }
  }
  
  /**
   * Recommend insights based on entity, category, or cost group
   */
  private static async handleRecommendQuery(context: InsightQueryContext): Promise<InsightAgentResponse> {
    const client = await Database.getClient();
    const limit = context.limit || 5;
    
    try {
      let sql = `
        SELECT 
          id, title, category, status,
          savings_amount, savings_percentage,
          annualized_baseline, confidence,
          hfm_entities, hfm_cost_groups
        FROM ai_insights
        WHERE status IN ('approved', 'active', 'pending')
      `;
      const params: any[] = [];
      
      // Add filters based on context
      if (context.entity) {
        params.push(`%${context.entity}%`);
        sql += ` AND (hfm_entities::text ILIKE $${params.length} OR title ILIKE $${params.length})`;
      }
      
      if (context.category) {
        params.push(`%${context.category}%`);
        sql += ` AND category ILIKE $${params.length}`;
      }
      
      if (context.costGroup) {
        params.push(`%${context.costGroup}%`);
        sql += ` AND (hfm_cost_groups::text ILIKE $${params.length} OR title ILIKE $${params.length})`;
      }
      
      sql += ` ORDER BY savings_amount DESC NULLS LAST LIMIT $${params.length + 1}`;
      params.push(limit);
      
      const result = await client.query(sql, params);
      
      if (result.rows.length === 0) {
        const filterDesc = [
          context.entity && `entity: ${context.entity}`,
          context.category && `category: ${context.category}`,
          context.costGroup && `cost group: ${context.costGroup}`
        ].filter(Boolean).join(', ');
        
        return {
          answer: `No insights found matching your criteria${filterDesc ? ` (${filterDesc})` : ''}. Try broadening your search or viewing all available insights.`,
          queryType: 'recommend',
          confidence: 0.9,
          followUpQuestions: [
            "Show me all available insights",
            "List insights by category",
            "What are the top savings opportunities?"
          ]
        };
      }
      
      // Build recommendations
      const sections: string[] = [];
      
      const filterDesc = [
        context.entity && `Entity: ${context.entity}`,
        context.category && `Category: ${context.category}`,
        context.costGroup && `Cost Group: ${context.costGroup}`
      ].filter(Boolean).join(' | ');
      
      sections.push(`## Recommended Insights${filterDesc ? ` for ${filterDesc}` : ''}`);
      sections.push(`Found ${result.rows.length} relevant insight${result.rows.length > 1 ? 's' : ''}:`);
      sections.push('');
      
      result.rows.forEach((insight, i) => {
        const savings = parseFloat(insight.savings_amount) || 0;
        sections.push(`### ${i + 1}. Insight #${insight.id}: ${insight.title}`);
        sections.push(`- **Category**: ${insight.category}`);
        sections.push(`- **Potential Savings**: ${this.formatCurrency(savings)}`);
        if (insight.hfm_entities) {
          const entities = Array.isArray(insight.hfm_entities) ? insight.hfm_entities.slice(0, 3) : [insight.hfm_entities];
          sections.push(`- **Entities**: ${entities.join(', ')}`);
        }
        sections.push('');
      });
      
      // Calculate total potential savings
      const totalSavings = result.rows.reduce((sum, r) => sum + (parseFloat(r.savings_amount) || 0), 0);
      sections.push(`**Total Potential Savings**: ${this.formatCurrency(totalSavings)}`);
      
      return {
        answer: sections.join('\n'),
        queryType: 'recommend',
        data: result.rows,
        confidence: 0.9,
        sources: ['ai_insights'],
        followUpQuestions: result.rows.slice(0, 3).map(r => `Explain insight #${r.id}`)
      };
      
    } finally {
      client.release();
    }
  }
  
  /**
   * List insights with optional filters
   */
  private static async handleListQuery(context: InsightQueryContext): Promise<InsightAgentResponse> {
    const client = await Database.getClient();
    const limit = context.limit || 10;
    
    try {
      const result = await client.query(`
        SELECT 
          id, title, category, status,
          savings_amount, savings_percentage,
          confidence, created_at
        FROM ai_insights
        ORDER BY savings_amount DESC NULLS LAST
        LIMIT $1
      `, [limit]);
      
      if (result.rows.length === 0) {
        return {
          answer: "No insights are currently available in the system.",
          queryType: 'list',
          confidence: 1.0
        };
      }
      
      const sections: string[] = [];
      
      sections.push(`## Available Insights (Top ${result.rows.length} by Savings)`);
      sections.push('');
      sections.push('| # | ID | Title | Category | Savings |');
      sections.push('|---|-----|-------|----------|---------|');
      
      result.rows.forEach((insight, i) => {
        const savings = parseFloat(insight.savings_amount) || 0;
        const shortTitle = insight.title.length > 50 ? insight.title.substring(0, 47) + '...' : insight.title;
        sections.push(`| ${i + 1} | #${insight.id} | ${shortTitle} | ${insight.category} | ${this.formatCurrency(savings)} |`);
      });
      
      sections.push('');
      
      // Calculate totals
      const totalSavings = result.rows.reduce((sum, r) => sum + (parseFloat(r.savings_amount) || 0), 0);
      sections.push(`**Total Savings Across All Insights**: ${this.formatCurrency(totalSavings)}`);
      
      return {
        answer: sections.join('\n'),
        queryType: 'list',
        data: result.rows,
        confidence: 0.95,
        sources: ['ai_insights'],
        followUpQuestions: [
          "Explain insight #" + result.rows[0]?.id,
          "Which insights are for Manufacturing Overhead?",
          "Verify the top insight"
        ]
      };
      
    } finally {
      client.release();
    }
  }
  
  /**
   * Deep-dive analysis of an insight
   */
  private static async handleDeepDiveQuery(context: InsightQueryContext): Promise<InsightAgentResponse> {
    if (!context.insightId) {
      return {
        answer: "Please specify which insight you'd like a deep-dive analysis for. For example, 'Deep dive into insight #1'.",
        queryType: 'deep_dive',
        confidence: 0.9,
        followUpQuestions: [
          "Show me all available insights",
          "Which insights have deep-dive reports?"
        ]
      };
    }
    
    const client = await Database.getClient();
    
    try {
      const result = await client.query(`
        SELECT 
          i.*,
          dd.sections as deep_dive_sections,
          dd.generated_at as deep_dive_generated_at
        FROM ai_insights i
        LEFT JOIN insight_deep_dives dd ON dd.insight_id = i.id
        WHERE i.id = $1
      `, [context.insightId]);
      
      if (result.rows.length === 0) {
        return {
          answer: `Insight #${context.insightId} was not found.`,
          queryType: 'deep_dive',
          confidence: 1.0
        };
      }
      
      const insight = result.rows[0];
      
      const sections: string[] = [];
      
      sections.push(`## Deep-Dive Analysis: Insight #${context.insightId}`);
      sections.push(`**${insight.title}**`);
      sections.push('');
      
      // If we have a pre-generated deep-dive, use it
      if (insight.deep_dive_sections) {
        sections.push('*Pre-generated comprehensive analysis available*');
        sections.push('');
        // Parse and display deep-dive sections
        const deepDiveSections = typeof insight.deep_dive_sections === 'string' 
          ? JSON.parse(insight.deep_dive_sections) 
          : insight.deep_dive_sections;
          
        if (Array.isArray(deepDiveSections)) {
          deepDiveSections.forEach((section: any) => {
            if (section.title && section.content) {
              sections.push(`### ${section.title}`);
              sections.push(section.content);
              sections.push('');
            }
          });
        }
      } else {
        // Generate on-the-fly analysis
        sections.push('### Financial Overview');
        const savings = parseFloat(insight.savings_amount) || 0;
        const baseline = parseFloat(insight.annualized_baseline) || 0;
        sections.push(`- **Baseline Spend**: ${this.formatCurrency(baseline)}`);
        sections.push(`- **Potential Savings**: ${this.formatCurrency(savings)}`);
        sections.push(`- **ROI**: ${baseline > 0 ? ((savings / baseline) * 100).toFixed(1) : 'N/A'}%`);
        sections.push('');
        
        sections.push('### Scope & Coverage');
        if (insight.hfm_entities) {
          sections.push(`- **Entities**: ${JSON.stringify(insight.hfm_entities)}`);
        }
        if (insight.hfm_cost_groups) {
          sections.push(`- **Cost Groups**: ${JSON.stringify(insight.hfm_cost_groups)}`);
        }
        if (insight.suppliers) {
          sections.push(`- **Suppliers Involved**: ${Array.isArray(insight.suppliers) ? insight.suppliers.length : 1}`);
        }
        sections.push('');
        
        sections.push('### Methodology');
        if (insight.calculation_methodology) {
          const methodology = typeof insight.calculation_methodology === 'string'
            ? insight.calculation_methodology
            : JSON.stringify(insight.calculation_methodology, null, 2);
          sections.push(methodology.substring(0, 800));
        }
        sections.push('');
        
        sections.push('### Evidence Summary');
        if (insight.evidence_filter_criteria) {
          sections.push(`Filters: ${JSON.stringify(insight.evidence_filter_criteria)}`);
        }
      }
      
      return {
        answer: sections.join('\n'),
        queryType: 'deep_dive',
        data: insight,
        confidence: 0.9,
        sources: ['ai_insights', 'insight_deep_dives'],
        followUpQuestions: [
          `Verify insight #${context.insightId}`,
          "What are the recommended actions?",
          "Show similar insights"
        ]
      };
      
    } finally {
      client.release();
    }
  }
  
  /**
   * Compare multiple insights
   */
  private static async handleCompareQuery(context: InsightQueryContext): Promise<InsightAgentResponse> {
    // Extract multiple insight IDs from query
    const idMatches = context.originalQuery.match(/\d+/g);
    const insightIds = idMatches ? idMatches.map(id => parseInt(id, 10)).filter(id => id > 0) : [];
    
    if (insightIds.length < 2) {
      return {
        answer: "Please specify at least two insights to compare. For example, 'Compare insight #1 and #2' or 'Compare insights 1, 2, and 3'.",
        queryType: 'compare',
        confidence: 0.9,
        followUpQuestions: [
          "Show me all available insights",
          "List the top 5 insights by savings"
        ]
      };
    }
    
    const client = await Database.getClient();
    
    try {
      const placeholders = insightIds.map((_, i) => `$${i + 1}`).join(', ');
      const result = await client.query(`
        SELECT 
          id, title, category, savings_amount, savings_percentage,
          annualized_baseline, confidence, hfm_entities, hfm_cost_groups
        FROM ai_insights
        WHERE id IN (${placeholders})
        ORDER BY savings_amount DESC
      `, insightIds);
      
      if (result.rows.length === 0) {
        return {
          answer: "None of the specified insights were found.",
          queryType: 'compare',
          confidence: 1.0
        };
      }
      
      const sections: string[] = [];
      
      sections.push(`## Insight Comparison`);
      sections.push('');
      sections.push('| Metric | ' + result.rows.map(r => `Insight #${r.id}`).join(' | ') + ' |');
      sections.push('|--------|' + result.rows.map(() => '------').join('|') + '|');
      
      // Title row
      sections.push('| **Title** | ' + result.rows.map(r => r.title.substring(0, 30) + '...').join(' | ') + ' |');
      
      // Category row
      sections.push('| **Category** | ' + result.rows.map(r => r.category).join(' | ') + ' |');
      
      // Savings row
      sections.push('| **Savings** | ' + result.rows.map(r => this.formatCurrency(parseFloat(r.savings_amount) || 0)).join(' | ') + ' |');
      
      // Baseline row
      sections.push('| **Baseline** | ' + result.rows.map(r => this.formatCurrency(parseFloat(r.annualized_baseline) || 0)).join(' | ') + ' |');
      
      // Confidence row
      sections.push('| **Confidence** | ' + result.rows.map(r => `${Math.round((r.confidence || 0.8) * 100)}%`).join(' | ') + ' |');
      
      sections.push('');
      
      // Summary
      const totalSavings = result.rows.reduce((sum, r) => sum + (parseFloat(r.savings_amount) || 0), 0);
      const highestSavings = result.rows[0];
      
      sections.push('### Summary');
      sections.push(`- **Combined Savings Potential**: ${this.formatCurrency(totalSavings)}`);
      sections.push(`- **Highest Impact**: Insight #${highestSavings.id} (${this.formatCurrency(parseFloat(highestSavings.savings_amount) || 0)})`);
      
      return {
        answer: sections.join('\n'),
        queryType: 'compare',
        data: result.rows,
        confidence: 0.9,
        sources: ['ai_insights'],
        followUpQuestions: result.rows.map(r => `Explain insight #${r.id}`)
      };
      
    } finally {
      client.release();
    }
  }
  
  /**
   * Executive summary of insights
   */
  private static async handleSummaryQuery(context: InsightQueryContext): Promise<InsightAgentResponse> {
    const client = await Database.getClient();
    
    try {
      // Get summary statistics
      const statsResult = await client.query(`
        SELECT 
          COUNT(*) as total_insights,
          COUNT(CASE WHEN status = 'approved' THEN 1 END) as approved_count,
          SUM(COALESCE(savings_amount::numeric, 0)) as total_savings,
          AVG(COALESCE(savings_amount::numeric, 0)) as avg_savings,
          AVG(COALESCE(confidence, 0.8)) as avg_confidence
        FROM ai_insights
      `);
      
      // Get category breakdown
      const categoryResult = await client.query(`
        SELECT 
          category,
          COUNT(*) as count,
          SUM(COALESCE(savings_amount::numeric, 0)) as savings
        FROM ai_insights
        GROUP BY category
        ORDER BY savings DESC
        LIMIT 10
      `);
      
      // Get top insights
      const topResult = await client.query(`
        SELECT id, title, savings_amount
        FROM ai_insights
        ORDER BY savings_amount DESC NULLS LAST
        LIMIT 3
      `);
      
      const stats = statsResult.rows[0];
      
      const sections: string[] = [];
      
      sections.push('## Executive Summary: AI Insights Portfolio');
      sections.push('');
      
      sections.push('### Overview');
      sections.push(`- **Total Insights**: ${stats.total_insights}`);
      sections.push(`- **Approved**: ${stats.approved_count}`);
      sections.push(`- **Total Savings Potential**: ${this.formatCurrency(parseFloat(stats.total_savings) || 0)}`);
      sections.push(`- **Average Savings per Insight**: ${this.formatCurrency(parseFloat(stats.avg_savings) || 0)}`);
      sections.push(`- **Average Confidence**: ${Math.round((parseFloat(stats.avg_confidence) || 0.8) * 100)}%`);
      sections.push('');
      
      sections.push('### By Category');
      categoryResult.rows.forEach(cat => {
        sections.push(`- **${cat.category}**: ${cat.count} insights, ${this.formatCurrency(parseFloat(cat.savings) || 0)} potential`);
      });
      sections.push('');
      
      sections.push('### Top 3 Opportunities');
      topResult.rows.forEach((insight, i) => {
        sections.push(`${i + 1}. **Insight #${insight.id}**: ${insight.title} (${this.formatCurrency(parseFloat(insight.savings_amount) || 0)})`);
      });
      
      return {
        answer: sections.join('\n'),
        queryType: 'summary',
        data: { stats, categories: categoryResult.rows, topInsights: topResult.rows },
        confidence: 0.95,
        sources: ['ai_insights'],
        followUpQuestions: [
          "Show me all insights",
          "Explain insight #" + topResult.rows[0]?.id,
          "Which insights need verification?"
        ]
      };
      
    } finally {
      client.release();
    }
  }
  
  /**
   * Format currency values
   */
  private static formatCurrency(amount: number): string {
    if (!amount || isNaN(amount)) return '$0';
    
    if (amount >= 1000000) {
      return `$${(amount / 1000000).toFixed(1)}M`;
    } else if (amount >= 1000) {
      return `$${Math.round(amount / 1000).toLocaleString()}K`;
    } else {
      return `$${Math.round(amount).toLocaleString()}`;
    }
  }
}

export default InsightAgent;
