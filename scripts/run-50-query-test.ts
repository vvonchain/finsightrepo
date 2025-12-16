/**
 * Comprehensive 50-Query Test Suite
 * 
 * Tests all query types in Pro mode and generates detailed markdown report
 * with SQL queries, evidence data, and AI responses.
 */

import fs from 'fs';
import path from 'path';

interface TestQuery {
  id: number;
  category: string;
  query: string;
  expected_table: string;
}

interface QueryResult {
  id: number;
  category: string;
  query: string;
  success: boolean;
  sql?: string;
  evidence?: any[];
  response?: string;
  thinking_traces?: string[];
  error?: string;
  duration_ms?: number;
}

const API_URL = 'http://localhost:5000/api/chat/analyst';

async function runSingleQuery(testQuery: TestQuery): Promise<QueryResult> {
  const startTime = Date.now();
  
  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messages: [
          {
            role: 'user',
            content: testQuery.query
          }
        ],
        persona: 'pro' // Pro mode for thinking traces
      })
    });

    if (!response.ok) {
      return {
        id: testQuery.id,
        category: testQuery.category,
        query: testQuery.query,
        success: false,
        error: `HTTP ${response.status}: ${response.statusText}`,
        duration_ms: Date.now() - startTime
      };
    }

    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error('No response body');
    }

    let fullResponse = '';
    let sql = '';
    let evidence: any[] = [];
    let thinking_traces: string[] = [];

    const decoder = new TextDecoder();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      const chunk = decoder.decode(value);
      const lines = chunk.split('\n');

      for (const line of lines) {
        if (line.startsWith('data: ')) {
          const data = line.slice(6);
          if (data === '[DONE]') continue;

          try {
            const parsed = JSON.parse(data);
            
            // Capture different types of data
            if (parsed.type === 'text') {
              fullResponse += parsed.content;
            } else if (parsed.type === 'thinking') {
              thinking_traces.push(parsed.content);
            } else if (parsed.type === 'sql') {
              sql = parsed.content;
            } else if (parsed.type === 'evidence') {
              evidence = parsed.content;
            }
          } catch (e) {
            // Skip invalid JSON
          }
        }
      }
    }

    return {
      id: testQuery.id,
      category: testQuery.category,
      query: testQuery.query,
      success: true,
      sql,
      evidence,
      response: fullResponse,
      thinking_traces,
      duration_ms: Date.now() - startTime
    };

  } catch (error: any) {
    return {
      id: testQuery.id,
      category: testQuery.category,
      query: testQuery.query,
      success: false,
      error: error.message,
      duration_ms: Date.now() - startTime
    };
  }
}

async function main() {
  console.log('🚀 Starting 50-Query Comprehensive Test Suite');
  console.log('═══════════════════════════════════════════════\n');

  // Load test queries
  const queriesPath = path.join(process.cwd(), 'test_queries_50.json');
  const testQueries: TestQuery[] = JSON.parse(fs.readFileSync(queriesPath, 'utf-8'));

  const results: QueryResult[] = [];
  let successCount = 0;
  let failureCount = 0;

  // Run queries sequentially to avoid overwhelming the server
  for (const testQuery of testQueries) {
    console.log(`\n[${testQuery.id}/50] ${testQuery.category}: ${testQuery.query}`);
    console.log('─'.repeat(80));

    const result = await runSingleQuery(testQuery);
    results.push(result);

    if (result.success) {
      successCount++;
      console.log(`✅ Success (${result.duration_ms}ms)`);
      if (result.sql) {
        console.log(`   SQL: ${result.sql.substring(0, 100)}...`);
      }
      if (result.evidence && result.evidence.length > 0) {
        console.log(`   Evidence: ${result.evidence.length} rows`);
      }
    } else {
      failureCount++;
      console.log(`❌ Failed: ${result.error}`);
    }

    // Small delay between requests
    await new Promise(resolve => setTimeout(resolve, 1000));
  }

  console.log('\n\n📊 Test Suite Complete');
  console.log('═══════════════════════════════════════════════');
  console.log(`✅ Successful: ${successCount}/${testQueries.length}`);
  console.log(`❌ Failed: ${failureCount}/${testQueries.length}`);
  console.log(`📈 Success Rate: ${((successCount / testQueries.length) * 100).toFixed(1)}%`);

  // Generate markdown report
  generateMarkdownReport(results);

  // Save raw JSON results
  const jsonPath = path.join(process.cwd(), 'test_results_50.json');
  fs.writeFileSync(jsonPath, JSON.stringify(results, null, 2));
  console.log(`\n💾 Raw results saved to: ${jsonPath}`);
}

function generateMarkdownReport(results: QueryResult[]) {
  const reportPath = path.join(process.cwd(), 'TEST_REPORT_50_QUERIES.md');
  
  let markdown = `# FinSight AI: 50-Query Comprehensive Test Report\n\n`;
  markdown += `Generated: ${new Date().toISOString()}\n\n`;
  markdown += `## Summary\n\n`;
  
  const successCount = results.filter(r => r.success).length;
  const totalQueries = results.length;
  
  markdown += `- **Total Queries**: ${totalQueries}\n`;
  markdown += `- **Successful**: ${successCount}\n`;
  markdown += `- **Failed**: ${totalQueries - successCount}\n`;
  markdown += `- **Success Rate**: ${((successCount / totalQueries) * 100).toFixed(1)}%\n\n`;

  // Group by category
  const categories = [...new Set(results.map(r => r.category))];
  
  for (const category of categories) {
    const categoryResults = results.filter(r => r.category === category);
    const categorySuccess = categoryResults.filter(r => r.success).length;
    
    markdown += `\n## ${category} (${categorySuccess}/${categoryResults.length} passed)\n\n`;
    
    for (const result of categoryResults) {
      markdown += `### Query ${result.id}: ${result.query}\n\n`;
      
      if (result.success) {
        markdown += `**Status**: ✅ Success (${result.duration_ms}ms)\n\n`;
        
        if (result.thinking_traces && result.thinking_traces.length > 0) {
          markdown += `**Thinking Traces**:\n`;
          result.thinking_traces.forEach((trace, idx) => {
            markdown += `${idx + 1}. ${trace}\n`;
          });
          markdown += `\n`;
        }
        
        if (result.sql) {
          markdown += `**SQL Query**:\n\`\`\`sql\n${result.sql}\n\`\`\`\n\n`;
        }
        
        if (result.evidence && result.evidence.length > 0) {
          markdown += `**Evidence Data** (${result.evidence.length} rows):\n\n`;
          
          // Create markdown table from evidence
          if (result.evidence.length > 0) {
            const headers = Object.keys(result.evidence[0]);
            markdown += `| ${headers.join(' | ')} |\n`;
            markdown += `| ${headers.map(() => '---').join(' | ')} |\n`;
            
            // Show first 5 rows
            result.evidence.slice(0, 5).forEach(row => {
              markdown += `| ${headers.map(h => row[h] ?? '').join(' | ')} |\n`;
            });
            
            if (result.evidence.length > 5) {
              markdown += `\n*... and ${result.evidence.length - 5} more rows*\n`;
            }
            markdown += `\n`;
          }
        }
        
        if (result.response) {
          markdown += `**AI Response**:\n\n${result.response}\n\n`;
        }
      } else {
        markdown += `**Status**: ❌ Failed\n\n`;
        markdown += `**Error**: ${result.error}\n\n`;
      }
      
      markdown += `---\n\n`;
    }
  }

  fs.writeFileSync(reportPath, markdown);
  console.log(`\n📄 Markdown report generated: ${reportPath}`);
}

main().catch(console.error);
