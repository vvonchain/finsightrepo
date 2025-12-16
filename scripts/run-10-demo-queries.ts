/**
 * Demo: 10 Representative Queries
 * Faster test covering key query types
 */

import fs from 'fs';
import path from 'path';

const DEMO_QUERIES = [
  { id: 1, category: "Simple Aggregation", query: "What was our total spend in 2024?" },
  { id: 11, category: "Temporal Analysis", query: "Show me monthly spending trends for 2024" },
  { id: 21, category: "Cross-Dimensional (Matched Table)", query: "Show me supplier spend breakdown by HFM entity" },
  { id: 23, category: "Cross-Dimensional (Matched Table)", query: "Commodity spending by cost center" },
  { id: 24, category: "Cross-Dimensional (Matched Table)", query: "Top suppliers for Manufacturing Overhead cost group" },
  { id: 36, category: "Supplier Analysis", query: "Who are our top 10 suppliers by spend?" },
  { id: 41, category: "Commodity Analysis", query: "Top 5 commodities by spend" },
  { id: 42, category: "Commodity Analysis", query: "Professional Services spending breakdown" },
  { id: 46, category: "Variance & Trends", query: "Which suppliers had the largest spend increase from 2023 to 2024?" },
  { id: 50, category: "Variance & Trends", query: "What drove the biggest changes in our spending?" }
];

interface QueryResult {
  id: number;
  category: string;
  query: string;
  success: boolean;
  sql?: string;
  evidence_count?: number;
  response_preview?: string;
  error?: string;
  duration_ms?: number;
}

async function runQuery(testQuery: typeof DEMO_QUERIES[0]): Promise<QueryResult> {
  const startTime = Date.now();
  
  try {
    const response = await fetch('http://localhost:5000/api/chat/analyst', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: [{ role: 'user', content: testQuery.query }],
        persona: 'pro'
      })
    });

    if (!response.ok) {
      return {
        ...testQuery,
        success: false,
        error: `HTTP ${response.status}`,
        duration_ms: Date.now() - startTime
      };
    }

    const reader = response.body?.getReader();
    if (!reader) throw new Error('No response body');

    let sql = '';
    let evidenceCount = 0;
    let responseText = '';

    const decoder = new TextDecoder();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunk = decoder.decode(value);
      for (const line of chunk.split('\n')) {
        if (line.startsWith('data: ')) {
          const data = line.slice(6);
          if (data === '[DONE]') continue;

          try {
            const parsed = JSON.parse(data);
            if (parsed.type === 'text') responseText += parsed.content;
            else if (parsed.type === 'sql') sql = parsed.content;
            else if (parsed.type === 'evidence' && Array.isArray(parsed.content)) {
              evidenceCount = parsed.content.length;
            }
          } catch {}
        }
      }
    }

    return {
      ...testQuery,
      success: true,
      sql: sql.substring(0, 200),
      evidence_count: evidenceCount,
      response_preview: responseText.substring(0, 150),
      duration_ms: Date.now() - startTime
    };

  } catch (error: any) {
    return {
      ...testQuery,
      success: false,
      error: error.message,
      duration_ms: Date.now() - startTime
    };
  }
}

async function main() {
  console.log('🎯 Running 10 Demo Queries\n');
  
  const results: QueryResult[] = [];
  
  for (const query of DEMO_QUERIES) {
    console.log(`[${query.id}] ${query.query}`);
    const result = await runQuery(query);
    results.push(result);
    
    console.log(result.success ? `  ✅ ${result.duration_ms}ms` : `  ❌ ${result.error}`);
    if (result.sql) console.log(`  📊 SQL: ${result.sql.substring(0, 80)}...`);
    console.log('');
    
    await new Promise(r => setTimeout(r, 800));
  }

  const successCount = results.filter(r => r.success).length;
  console.log(`\n📊 Summary: ${successCount}/${results.length} succeeded\n`);

  // Save results
  const markdown = generateReport(results);
  fs.writeFileSync('DEMO_QUERY_REPORT.md', markdown);
  console.log('✅ Report saved to DEMO_QUERY_REPORT.md');
}

function generateReport(results: QueryResult[]): string {
  let md = `# FinSight AI: 10-Query Demo Report\n\n`;
  md += `**Generated**: ${new Date().toISOString()}\n\n`;
  md += `## Summary\n\n`;
  md += `- **Total Queries**: ${results.length}\n`;
  md += `- **Successful**: ${results.filter(r => r.success).length}\n`;
  md += `- **Success Rate**: ${((results.filter(r => r.success).length / results.length) * 100).toFixed(0)}%\n\n`;
  
  const categories = [...new Set(results.map(r => r.category))];
  
  for (const category of categories) {
    const catResults = results.filter(r => r.category === category);
    md += `\n## ${category}\n\n`;
    
    for (const result of catResults) {
      md += `### Query ${result.id}: ${result.query}\n\n`;
      if (result.success) {
        md += `- **Status**: ✅ Success (${result.duration_ms}ms)\n`;
        md += `- **Evidence**: ${result.evidence_count} rows\n`;
        if (result.sql) md += `- **SQL**: \`${result.sql}...\`\n`;
        if (result.response_preview) md += `- **Response**: ${result.response_preview}...\n`;
      } else {
        md += `- **Status**: ❌ ${result.error}\n`;
      }
      md += `\n---\n\n`;
    }
  }
  
  return md;
}

main().catch(console.error);
