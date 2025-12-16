#!/usr/bin/env npx tsx

/**
 * Comprehensive 50-Query Validation Suite
 * Tests cross-dimensional, insights, spend aggregation, temporal, and supplier/commodity queries
 */

interface QueryResult {
  query: string;
  category: string;
  success: boolean;
  sql?: string;
  response?: string;
  evidenceRows?: any[];
  executionTimeMs?: number;
  error?: string;
}

const QUERIES = [
  // === CROSS-DIMENSIONAL QUERIES (15) ===
  { category: "Cross-Dimensional", query: "Top suppliers for Manufacturing Overhead cost group" },
  { category: "Cross-Dimensional", query: "Show me commodity spending by cost center" },
  { category: "Cross-Dimensional", query: "Which suppliers serve the Asheville entity?" },
  { category: "Cross-Dimensional", query: "Supplier breakdown for Service Overhead cost group" },
  { category: "Cross-Dimensional", query: "Show Professional Services spending by HFM entity" },
  { category: "Cross-Dimensional", query: "Top 10 suppliers for the Engineering cost center" },
  { category: "Cross-Dimensional", query: "Which commodities are purchased by Manufacturing Overhead?" },
  { category: "Cross-Dimensional", query: "Supplier diversity across HFM cost groups" },
  { category: "Cross-Dimensional", query: "Show me FASTENAL spending by entity" },
  { category: "Cross-Dimensional", query: "Commodity breakdown for Canton entity" },
  { category: "Cross-Dimensional", query: "Which suppliers provide MRO to Manufacturing Overhead?" },
  { category: "Cross-Dimensional", query: "Cost center purchasing patterns for 2024" },
  { category: "Cross-Dimensional", query: "Entity-level supplier concentration analysis" },
  { category: "Cross-Dimensional", query: "Top 5 commodities by cost group" },
  { category: "Cross-Dimensional", query: "Supplier spend distribution across entities" },

  // === INSIGHTS ANALYTICS (15) ===
  { category: "Insights Analytics", query: "Show me all approved insights" },
  { category: "Insights Analytics", query: "What insights do we have for supplier consolidation?" },
  { category: "Insights Analytics", query: "Top insights by savings amount" },
  { category: "Insights Analytics", query: "Show insights for FASTENAL supplier" },
  { category: "Insights Analytics", query: "Which insights have high confidence scores?" },
  { category: "Insights Analytics", query: "Insights related to Professional Services commodity" },
  { category: "Insights Analytics", query: "Show me insights by HFM entity" },
  { category: "Insights Analytics", query: "What are the total savings from approved insights?" },
  { category: "Insights Analytics", query: "Insights with savings over $50,000" },
  { category: "Insights Analytics", query: "Show insights for Manufacturing Overhead cost group" },
  { category: "Insights Analytics", query: "Average confidence score by insight category" },
  { category: "Insights Analytics", query: "Which commodities have the most insights?" },
  { category: "Insights Analytics", query: "Insights created in the last 30 days" },
  { category: "Insights Analytics", query: "Show me cost center insights breakdown" },
  { category: "Insights Analytics", query: "What's the distribution of insight categories?" },

  // === SPEND AGGREGATIONS (10) ===
  { category: "Spend Aggregation", query: "What was our total spend in 2024?" },
  { category: "Spend Aggregation", query: "Show me total spend for 2023" },
  { category: "Spend Aggregation", query: "What's our total spend across all years?" },
  { category: "Spend Aggregation", query: "How much did we spend in Manufacturing Overhead?" },
  { category: "Spend Aggregation", query: "Total spending by HFM cost group" },
  { category: "Spend Aggregation", query: "Show me spend by FIM account" },
  { category: "Spend Aggregation", query: "What's the spend distribution across entities?" },
  { category: "Spend Aggregation", query: "Total transactions in 2024" },
  { category: "Spend Aggregation", query: "Average transaction value by year" },
  { category: "Spend Aggregation", query: "Spend breakdown by account type" },

  // === TEMPORAL ANALYSIS (5) ===
  { category: "Temporal Analysis", query: "Show me monthly spending trends for 2024" },
  { category: "Temporal Analysis", query: "Compare 2023 vs 2024 spending" },
  { category: "Temporal Analysis", query: "Quarterly spend variance analysis" },
  { category: "Temporal Analysis", query: "Year-over-year growth by cost group" },
  { category: "Temporal Analysis", query: "Monthly trends for Manufacturing Overhead" },

  // === SUPPLIER & COMMODITY (5) ===
  { category: "Supplier & Commodity", query: "Who are our top 10 suppliers by spend?" },
  { category: "Supplier & Commodity", query: "Top 5 commodities by spend" },
  { category: "Supplier & Commodity", query: "Professional Services spending breakdown" },
  { category: "Supplier & Commodity", query: "Which suppliers had the largest spend increase from 2023 to 2024?" },
  { category: "Supplier & Commodity", query: "Show me MRO commodity spending trends" },
];

async function executeQuery(queryText: string, category: string): Promise<QueryResult> {
  const startTime = Date.now();
  
  try {
    const response = await fetch('http://localhost:5000/api/chat/analyst', {
      method: 'POST',
      headers: { 
        'Content-Type': 'application/json',
        'X-Internal-Request': 'true' // Skip auth for testing
      },
      body: JSON.stringify({
        messages: [{ role: 'user', content: queryText }],
        persona: 'pro' // Pro mode for SQL artifacts
      })
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    let sqlQuery = '';
    let aiResponse = '';
    let evidenceData: any[] = [];
    
    const text = await response.text();
    const lines = text.split('\n');
    
    for (const line of lines) {
      if (!line.startsWith('data: ')) continue;
      
      try {
        const data = JSON.parse(line.slice(6));
        
        // Capture SQL artifact from various event types
        if (data.type === 'artifact') {
          if (data.artifactType === 'sql' && data.content?.query) {
            sqlQuery = data.content.query;
          } else if (data.artifactType === 'sql_evidence' && data.content?.sql) {
            sqlQuery = data.content.sql;
          }
        }
        
        // Legacy support for old sql_artifact events
        if (data.type === 'sql_artifact' && data.sql) {
          sqlQuery = data.sql;
        }
        
        // Capture evidence data from 'data' event
        if (data.type === 'data' && data.retrievedData) {
          evidenceData = data.retrievedData;
        }
        
        // Also capture from 'artifact' event if it's a table
        if (data.type === 'artifact' && data.artifactType === 'table' && data.content?.data) {
          evidenceData = data.content.data;
        }
        
        // Capture text response
        if (data.type === 'text' && data.content) {
          aiResponse += data.content;
        }
      } catch (e) {
        // Skip non-JSON lines
      }
    }

    const executionTimeMs = Date.now() - startTime;

    return {
      query: queryText,
      category,
      success: true,
      sql: sqlQuery || undefined,
      response: aiResponse || undefined,
      evidenceRows: evidenceData.length > 0 ? evidenceData.slice(0, 5) : undefined,
      executionTimeMs
    };
  } catch (error) {
    return {
      query: queryText,
      category,
      success: false,
      error: error instanceof Error ? error.message : String(error),
      executionTimeMs: Date.now() - startTime
    };
  }
}

function formatEvidence(rows: any[] | undefined): string {
  if (!rows || rows.length === 0) {
    return '*No evidence data captured*';
  }

  const headers = Object.keys(rows[0]);
  const headerRow = '| ' + headers.join(' | ') + ' |';
  const separator = '| ' + headers.map(() => '---').join(' | ') + ' |';
  
  const dataRows = rows.map(row => {
    return '| ' + headers.map(h => {
      const value = row[h];
      if (value === null || value === undefined) return '';
      if (typeof value === 'number') return value.toLocaleString();
      return String(value).substring(0, 50); // Truncate long values
    }).join(' | ') + ' |';
  });

  return [headerRow, separator, ...dataRows].join('\n');
}

function truncateSQL(sql: string | undefined): string {
  if (!sql) return '*No SQL captured*';
  
  // Remove extra whitespace and format nicely
  const cleaned = sql.replace(/\s+/g, ' ').trim();
  
  if (cleaned.length <= 300) {
    return '```sql\n' + cleaned + '\n```';
  }
  
  return '```sql\n' + cleaned.substring(0, 300) + '...\n```\n\n<details>\n<summary>View full SQL</summary>\n\n```sql\n' + cleaned + '\n```\n</details>';
}

async function main() {
  console.log('🚀 Running 50 Comprehensive Queries\n');

  const results: QueryResult[] = [];
  let successCount = 0;

  for (let i = 0; i < QUERIES.length; i++) {
    const { category, query } = QUERIES[i];
    console.log(`[${i + 1}/${QUERIES.length}] ${query}`);
    
    const result = await executeQuery(query, category);
    results.push(result);
    
    if (result.success) {
      successCount++;
      console.log(`  ✅ ${result.executionTimeMs}ms (${result.evidenceRows?.length || 0} evidence rows)\n`);
    } else {
      console.log(`  ❌ Failed: ${result.error}\n`);
    }
    
    // Small delay to avoid overwhelming the server
    await new Promise(resolve => setTimeout(resolve, 100));
  }

  console.log(`\n📊 Summary: ${successCount}/${QUERIES.length} succeeded\n`);

  // Generate markdown report
  const reportLines: string[] = [
    '# Comprehensive 50-Query Validation Report',
    '',
    `**Generated:** ${new Date().toISOString()}`,
    `**Success Rate:** ${successCount}/${QUERIES.length} (${Math.round(successCount / QUERIES.length * 100)}%)`,
    '',
    '---',
    ''
  ];

  // Group by category
  const categories = [...new Set(results.map(r => r.category))];
  
  for (const category of categories) {
    const categoryResults = results.filter(r => r.category === category);
    const categorySuccess = categoryResults.filter(r => r.success).length;
    
    reportLines.push(`## ${category} (${categorySuccess}/${categoryResults.length})`);
    reportLines.push('');

    for (const result of categoryResults) {
      reportLines.push(`### ${result.query}`);
      reportLines.push('');
      reportLines.push(`**Status:** ${result.success ? '✅' : '❌'} ${result.success ? `Success (${result.executionTimeMs}ms)` : `Failed - ${result.error}`}`);
      reportLines.push('');

      if (result.success && result.sql) {
        reportLines.push('**SQL Query:**');
        reportLines.push('');
        reportLines.push(truncateSQL(result.sql));
        reportLines.push('');
      }

      if (result.success && result.response) {
        const shortResponse = result.response.substring(0, 500);
        reportLines.push('**AI Response:**');
        reportLines.push('');
        reportLines.push(shortResponse + (result.response.length > 500 ? '...' : ''));
        reportLines.push('');
      }

      if (result.success && result.evidenceRows && result.evidenceRows.length > 0) {
        reportLines.push('**Evidence Data (Top 5 Rows):**');
        reportLines.push('');
        reportLines.push(formatEvidence(result.evidenceRows));
        reportLines.push('');
      }

      reportLines.push('---');
      reportLines.push('');
    }
  }

  // Save report
  const report = reportLines.join('\n');
  const fs = await import('fs');
  await fs.promises.writeFile('FIFTY_QUERY_VALIDATION.md', report, 'utf-8');
  console.log('✅ Report saved to FIFTY_QUERY_VALIDATION.md');
}

main().catch(console.error);
