import Database from '../database';

export interface DrillDownSuggestion {
  label: string;
  query: string;
  icon: 'building' | 'users' | 'chart' | 'alert' | 'target' | 'layers';
  priority: number;
}

export interface InsightContext {
  insightId: number;
  insightNumber: number;
  title: string;
  dimensionalBreakdown: any;
  costCenters: string[];
  suppliers: string[];
  commodities: string[];
  hfmEntities: string[];
  dataCompleteness: number;
  factTableSources: any;
}

export class ChatAutoSuggestionService {
  
  static detectInsightReference(message: string): number | null {
    const patterns = [
      /insight\s*#?(\d+)/i,
      /show\s+me\s+insight\s+(\d+)/i,
      /tell\s+me\s+about\s+insight\s+(\d+)/i,
      /insight\s+number\s+(\d+)/i,
      /\binsight\s+(\d+)\b/i,
      /#(\d+)/
    ];
    
    for (const pattern of patterns) {
      const match = message.match(pattern);
      if (match && match[1]) {
        return parseInt(match[1]);
      }
    }
    
    return null;
  }
  
  static async getInsightContext(insightNumber: number): Promise<InsightContext | null> {
    const client = await Database.getClient();
    
    try {
      const result = await client.query(`
        SELECT 
          id,
          title,
          dimensional_breakdown,
          cost_centers,
          suppliers,
          commodities,
          hfm_entities,
          data_completeness_percentage,
          fact_table_sources
        FROM ai_insights
        WHERE id = $1
      `, [insightNumber]);
      
      if (result.rows.length === 0) {
        return null;
      }
      
      const row = result.rows[0];
      
      return {
        insightId: row.id,
        insightNumber: row.id,
        title: row.title,
        dimensionalBreakdown: row.dimensional_breakdown || {},
        costCenters: row.cost_centers || [],
        suppliers: row.suppliers || [],
        commodities: row.commodities || [],
        hfmEntities: row.hfm_entities || [],
        dataCompleteness: parseFloat(row.data_completeness_percentage || '0'),
        factTableSources: row.fact_table_sources || {}
      };
      
    } finally {
      client.release();
    }
  }
  
  static async generateDrillDownSuggestions(
    insightContext: InsightContext
  ): Promise<DrillDownSuggestion[]> {
    const suggestions: DrillDownSuggestion[] = [];
    
    // Priority 1: Cost Center drill-down (if multiple cost centers present)
    if (insightContext.costCenters && insightContext.costCenters.length > 0) {
      const primaryCostCenter = insightContext.costCenters[0];
      const costCenterCount = insightContext.costCenters.length;
      
      if (costCenterCount === 1) {
        suggestions.push({
          label: `Drill to Cost Center ${primaryCostCenter}`,
          query: `Show detailed spending breakdown for cost center ${primaryCostCenter} from insight ${insightContext.insightNumber}`,
          icon: 'building',
          priority: 1
        });
      } else {
        suggestions.push({
          label: `Compare ${costCenterCount} Cost Centers`,
          query: `Compare spending across cost centers ${insightContext.costCenters.slice(0, 3).join(', ')} from insight ${insightContext.insightNumber}`,
          icon: 'layers',
          priority: 1
        });
      }
    }
    
    // Priority 2: Supplier breakdown (if suppliers present)
    if (insightContext.suppliers && insightContext.suppliers.length > 0) {
      const supplierCount = insightContext.suppliers.length;
      
      if (supplierCount <= 3) {
        suggestions.push({
          label: `Analyze ${supplierCount} Supplier${supplierCount > 1 ? 's' : ''}`,
          query: `Show detailed supplier breakdown for ${insightContext.suppliers.join(', ')} from insight ${insightContext.insightNumber}`,
          icon: 'users',
          priority: 2
        });
      } else {
        suggestions.push({
          label: `Supplier Concentration Analysis`,
          query: `Analyze top suppliers and concentration risk for insight ${insightContext.insightNumber}`,
          icon: 'users',
          priority: 2
        });
      }
    }
    
    // Priority 3: Commodity breakdown (if commodities present)
    if (insightContext.commodities && insightContext.commodities.length > 0) {
      const commodityCount = insightContext.commodities.length;
      
      if (commodityCount === 1) {
        suggestions.push({
          label: `Deep Dive: ${insightContext.commodities[0]}`,
          query: `Show detailed commodity analysis for ${insightContext.commodities[0]} from insight ${insightContext.insightNumber}`,
          icon: 'chart',
          priority: 3
        });
      } else {
        suggestions.push({
          label: `Compare ${commodityCount} Commodities`,
          query: `Compare spending patterns across commodities ${insightContext.commodities.slice(0, 3).join(', ')} from insight ${insightContext.insightNumber}`,
          icon: 'chart',
          priority: 3
        });
      }
    }
    
    // Priority 4: HFM Entity comparison (if multiple entities present)
    if (insightContext.hfmEntities && insightContext.hfmEntities.length > 1) {
      const entityCount = insightContext.hfmEntities.length;
      
      suggestions.push({
        label: `Compare ${entityCount} HFM Entities`,
        query: `Compare spending across HFM entities ${insightContext.hfmEntities.slice(0, 3).join(', ')} from insight ${insightContext.insightNumber}`,
        icon: 'layers',
        priority: 4
      });
    }
    
    // Priority 5: Data quality gaps (if completeness < 90%)
    if (insightContext.dataCompleteness < 90) {
      suggestions.push({
        label: `Investigate Data Quality Gaps`,
        query: `Show data quality analysis and missing fields for insight ${insightContext.insightNumber} (${insightContext.dataCompleteness.toFixed(1)}% complete)`,
        icon: 'alert',
        priority: 5
      });
    }
    
    // Priority 6: Temporal analysis suggestion
    suggestions.push({
      label: 'Analyze Spending Trends Over Time',
      query: `Show monthly and quarterly spending trends for insight ${insightContext.insightNumber}`,
      icon: 'chart',
      priority: 6
    });
    
    // Priority 7: Savings opportunity deep-dive
    suggestions.push({
      label: 'Calculate Savings Potential',
      query: `Calculate detailed savings opportunities and implementation roadmap for insight ${insightContext.insightNumber}`,
      icon: 'target',
      priority: 7
    });
    
    // Sort by priority and return top 4 suggestions
    return suggestions
      .sort((a, b) => a.priority - b.priority)
      .slice(0, 4);
  }
  
  static async generateSuggestionsForMessage(
    message: string
  ): Promise<DrillDownSuggestion[]> {
    const insightNumber = this.detectInsightReference(message);
    
    if (!insightNumber) {
      return [];
    }
    
    const insightContext = await this.getInsightContext(insightNumber);
    
    if (!insightContext) {
      return [];
    }
    
    return this.generateDrillDownSuggestions(insightContext);
  }
  
  static formatSuggestionsAsMarkdown(suggestions: DrillDownSuggestion[]): string {
    if (suggestions.length === 0) {
      return '';
    }
    
    const iconMap = {
      building: '🏢',
      users: '👥',
      chart: '📊',
      alert: '⚠️',
      target: '🎯',
      layers: '📂'
    };
    
    const buttons = suggestions.map(suggestion => {
      const icon = iconMap[suggestion.icon] || '💡';
      return `[${icon} ${suggestion.label}]`;
    });
    
    return `\n\n💡 **Drill Deeper:** ${buttons.join(' | ')}`;
  }
  
  static async addSuggestionsToResponse(
    message: string,
    response: string
  ): Promise<string> {
    const suggestions = await this.generateSuggestionsForMessage(message);
    
    if (suggestions.length === 0) {
      return response;
    }
    
    const markdownSuggestions = this.formatSuggestionsAsMarkdown(suggestions);
    
    return `${response}${markdownSuggestions}`;
  }
}
