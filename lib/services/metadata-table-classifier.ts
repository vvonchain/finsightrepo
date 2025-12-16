/**
 * Metadata Table Classifier
 * 
 * Fast table filtering using metadata (no LLM needed).
 * Uses keyword matching + domain detection to quickly narrow down
 * which tables are relevant for a query.
 */

import Database from '@/lib/database';
import { 
  TableMetadata, 
  QueryDomain, 
  TableClassificationResult,
  QueryDescriptor 
} from '@/lib/types/pipeline-types';

interface DomainKeywords {
  domain: QueryDomain;
  keywords: string[];
  weight: number;
}

const DOMAIN_KEYWORDS: DomainKeywords[] = [
  {
    domain: 'insights',
    keywords: ['savings', 'opportunity', 'opportunities', 'recommendation', 'insight', 'insights', 'cost reduction', 'optimize', 'efficiency'],
    weight: 10
  },
  {
    domain: 'temporal',
    keywords: ['monthly', 'quarterly', 'yearly', 'trend', 'trends', 'yoy', 'year over year', 'year-over-year', 'q1', 'q2', 'q3', 'q4', 'month', 'quarter', 'over time', 'seasonal', 'highest spending months', 'spending by month', '2023', '2024', '2025', 'compare 20', 'between 20', 'vs 20', 'versus 20', 'fiscal year', 'fy2023', 'fy2024', 'fy2025'],
    weight: 9
  },
  {
    domain: 'variance',
    keywords: ['increase', 'decrease', 'change', 'growth', 'decline', 'variance', 'difference'],
    weight: 7
  },
  {
    domain: 'hierarchy',
    keywords: ['entity', 'entities', 'cost group', 'cost center', 'r&d', 'manufacturing', 'overhead', 'g&a', 'marketing', 'selling', 'service', 'department', 'organizational'],
    weight: 6
  },
  {
    domain: 'spend_analysis',
    keywords: ['top', 'supplier', 'suppliers', 'vendor', 'commodity', 'spend', 'spending', 'amount', 'total', 'ranking', 'breakdown', 'by category', 'by supplier'],
    weight: 5
  },
  {
    domain: 'operational',
    keywords: ['transaction', 'transactions', 'invoice', 'detail', 'details', 'raw', 'individual'],
    weight: 3
  }
];

export class MetadataTableClassifier {
  private tableMetadataCache: TableMetadata[] | null = null;
  private cacheExpiry: number = 0;
  private readonly CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

  async getTableMetadata(): Promise<TableMetadata[]> {
    if (this.tableMetadataCache && Date.now() < this.cacheExpiry) {
      return this.tableMetadataCache;
    }

    const client = await Database.getClient();
    try {
      const result = await client.query(`
        SELECT 
          table_name,
          description,
          keywords,
          query_domains,
          column_count,
          row_estimate,
          avg_query_time_ms,
          is_primary_fact,
          priority
        FROM table_metadata
        ORDER BY priority DESC
      `);

      this.tableMetadataCache = result.rows.map(row => ({
        tableName: row.table_name,
        description: row.description,
        keywords: row.keywords || [],
        queryDomains: row.query_domains || [],
        columnCount: row.column_count,
        rowEstimate: row.row_estimate,
        avgQueryTimeMs: row.avg_query_time_ms,
        isPrimaryFact: row.is_primary_fact,
        priority: row.priority
      }));

      this.cacheExpiry = Date.now() + this.CACHE_TTL_MS;
      return this.tableMetadataCache;
    } finally {
      client.release();
    }
  }

  detectQueryDomain(query: string): { domain: QueryDomain; confidence: number; reasoning: string } {
    const normalizedQuery = query.toLowerCase();
    const scores: Map<QueryDomain, number> = new Map();
    const matchedKeywords: Map<QueryDomain, string[]> = new Map();

    for (const domainDef of DOMAIN_KEYWORDS) {
      let score = 0;
      const matched: string[] = [];

      for (const keyword of domainDef.keywords) {
        if (normalizedQuery.includes(keyword)) {
          score += domainDef.weight;
          matched.push(keyword);
        }
      }

      if (score > 0) {
        scores.set(domainDef.domain, score);
        matchedKeywords.set(domainDef.domain, matched);
      }
    }

    if (scores.size === 0) {
      return {
        domain: 'spend_analysis',
        confidence: 0.5,
        reasoning: 'No specific domain keywords found, defaulting to spend_analysis'
      };
    }

    const sortedDomains = Array.from(scores.entries())
      .sort((a, b) => b[1] - a[1]);

    const topDomain = sortedDomains[0];
    const totalScore = Array.from(scores.values()).reduce((a, b) => a + b, 0);
    const confidence = Math.min(topDomain[1] / totalScore + 0.3, 0.99);

    const matched = matchedKeywords.get(topDomain[0]) || [];
    const reasoning = `Domain '${topDomain[0]}' detected with keywords: [${matched.join(', ')}]`;

    return {
      domain: topDomain[0],
      confidence,
      reasoning
    };
  }

  calculateTableScore(table: TableMetadata, query: string, domain: QueryDomain): number {
    let score = 0;
    const normalizedQuery = query.toLowerCase();

    // CRITICAL: Completely exclude materialized views from all queries
    // Always use raw tables (coupaspending for temporal, baanspending for supplier/commodity)
    const EXCLUDED_TABLES = ['mv_dimension_aggregates', 'mv_temporal_spend_summary'];
    if (EXCLUDED_TABLES.includes(table.tableName)) {
      return -1000; // Completely excluded
    }

    // RAW TABLES FIRST PRIORITY RULE (CRITICAL)
    // Always prefer raw tables (baanspending, coupaspending) over aggregated/summary tables
    // Only use aggregated tables as backup when raw tables cannot answer the query
    const RAW_TABLES = ['baanspending', 'coupaspending', 'baan_coupa_matched'];
    const isRawTable = RAW_TABLES.includes(table.tableName);
    
    if (isRawTable) {
      score += 100; // Major bonus for raw tables - always preferred
    }

    // Domain match (highest weight after raw table priority)
    if (table.queryDomains.includes(domain)) {
      score += 50;
    }

    // Primary fact table bonus
    if (table.isPrimaryFact) {
      score += 30;
    }

    // Keyword match
    for (const keyword of table.keywords) {
      if (normalizedQuery.includes(keyword.toLowerCase())) {
        score += 10;
      }
    }

    // Priority bonus
    score += table.priority * 2;

    // Penalize aggregated/summary tables (only use as backup)
    if (table.tableName.includes('_summary') || table.tableName.includes('mv_')) {
      score -= 50; // Significant penalty for aggregated tables
    }

    return score;
  }

  async classifyTables(descriptor: QueryDescriptor): Promise<TableClassificationResult> {
    const startTime = Date.now();
    const query = descriptor.normalizedQuery;

    // Step 1: Detect query domain
    const domainResult = this.detectQueryDomain(query);
    
    // Step 2: Get all table metadata and EXCLUDE fact_p2p_unified completely
    const allTables = await this.getTableMetadata();
    const filteredTables = allTables.filter(t => t.tableName !== 'fact_p2p_unified');

    // Step 3: Score each table
    const scoredTables = filteredTables.map(table => ({
      table,
      score: this.calculateTableScore(table, query, domainResult.domain)
    }));

    // Step 4: Sort by score and take top candidates
    const sortedTables = scoredTables
      .sort((a, b) => b.score - a.score)
      .filter(t => t.score > 20); // Minimum threshold

    // Step 5: Select top 3 tables
    const topTables = sortedTables.slice(0, 3).map(t => t.table);
    
    // Step 6: Smart primary table selection - prefer coupaspending for HFM dimension queries, baanspending for commodity/supplier only
    let primaryTable = topTables[0]?.tableName;
    
    // CRITICAL: Route to coupaspending for ALL HFM dimensional queries (entity, cost_group, account, cost_center, reference)
    const hasHFMDimensions = descriptor.entities?.entity || descriptor.entities?.costGroup || 
                              descriptor.entities?.fimAccount || descriptor.entities?.costCenter ||
                              query.includes('entity') || query.includes('cost group') || 
                              query.includes('cost center') || query.includes('overhead') ||
                              query.includes('account') || query.includes('reference') ||
                              query.includes('asheville') || query.includes('lea');
    
    const hasCommodityOrSupplier = descriptor.entities?.commodity || descriptor.entities?.supplier || 
                                    query.includes('commodity') || query.includes('supplier') || query.includes('vendor');
    
    // ROUTING RULES:
    // 1. HFM dimensions (entity, cost_group, account, cost_center, reference) → coupaspending
    // 2. Commodity/supplier WITHOUT HFM dimensions → baanspending
    // 3. Temporal queries WITHOUT commodity/supplier → coupaspending (better fiscal year handling)
    // 4. YoY/comparison queries → coupaspending (require entity/cost_group breakdown)
    // 5. Default → coupaspending
    
    // CRITICAL: Force coupaspending for ALL temporal/comparison queries
    const isTemporalQuery = /year.?over.?year|yoy|compare|vs\s+20\d{2}|trend|monthly|quarterly|q[1-4]/i.test(query);
    
    if (hasHFMDimensions || (!hasCommodityOrSupplier && domainResult.domain === 'temporal') || isTemporalQuery) {
      // Use coupaspending for:
      // - Any query with HFM dimensions (entity, cost_group, account, cost_center, reference)
      // - Temporal queries without commodity/supplier (fiscal year, quarterly, monthly trends)
      primaryTable = 'coupaspending';
      console.log(`[MetadataClassifier] Selected coupaspending (HFM dimensions: ${hasHFMDimensions}, temporal without commodity/supplier: ${!hasCommodityOrSupplier && domainResult.domain === 'temporal'})`);
    } else if (hasCommodityOrSupplier && !hasHFMDimensions) {
      // Use baanspending ONLY for pure commodity/supplier queries (no HFM dimensions)
      primaryTable = 'baanspending';
      console.log(`[MetadataClassifier] Selected baanspending (commodity/supplier query without HFM dimensions)`);
    } else if (!primaryTable) {
      // Default to coupaspending for all other cases
      primaryTable = 'coupaspending';
      console.log(`[MetadataClassifier] Selected coupaspending (default fallback)`);
    }

    const durationMs = Date.now() - startTime;
    const reasoning = `[${durationMs}ms] ${domainResult.reasoning}. Selected tables: [${topTables.map(t => t.tableName).join(', ')}] with primary: ${primaryTable}`;

    console.log(`[MetadataClassifier] ${reasoning}`);

    return {
      tables: topTables,
      primaryTable,
      domain: domainResult.domain,
      confidence: domainResult.confidence,
      reasoning
    };
  }

  clearCache(): void {
    this.tableMetadataCache = null;
    this.cacheExpiry = 0;
  }
}

export const metadataTableClassifier = new MetadataTableClassifier();
