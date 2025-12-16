/**
 * Test Example Queries Script
 * Runs the new example queries and documents responses, SQL, and evidence
 */

import { Database } from '@/lib/database';

const EXAMPLE_QUERIES = [
  'What are the top cost savings opportunities?',
  'Show top 10 suppliers by spend in 2024',
  'Show Professional Services spending by year',
  'LEAsheville spending by cost group',
  'Compare FY2023 vs FY2024 spending',
  'Show quarterly spending trends'
];

interface QueryResult {
  query: string;
  responseTime: number;
  response: string;
  sql?: string;
  evidenceCount: number;
  evidencePreview: any[];
  error?: string;
}

async function runQuery(query: string): Promise<QueryResult> {
  const startTime = Date.now();
  
  try {
    const response = await fetch('http://localhost:5000/api/chat', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Internal-Request': 'true'
      },
      body: JSON.stringify({
        message: query,
        persona: 'pro'
      })
    });

    const responseTime = Date.now() - startTime;
    
    if (!response.ok) {
      return {
        query,
        responseTime,
        response: `Error: ${response.status}`,
        evidenceCount: 0,
        evidencePreview: [],
        error: `HTTP ${response.status}`
      };
    }

    // Read streaming response
    const reader = response.body?.getReader();
    if (!reader) {
      return {
        query,
        responseTime,
        response: 'No response body',
        evidenceCount: 0,
        evidencePreview: [],
        error: 'No response body'
      };
    }

    const decoder = new TextDecoder();
    let fullText = '';
    let sql = '';
    let evidence: any[] = [];

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      
      const chunk = decoder.decode(value);
      const lines = chunk.split('\n');
      
      for (const line of lines) {
        if (line.startsWith('data: ')) {
          try {
            const data = JSON.parse(line.slice(6));
            if (data.type === 'text') {
              fullText += data.content;
            } else if (data.type === 'artifact' && data.artifact?.type === 'sql') {
              sql = data.artifact.content || '';
            } else if (data.type === 'artifact' && data.artifact?.type === 'evidence') {
              evidence = data.artifact.content || [];
            } else if (data.type === 'final') {
              if (data.retrievedData) {
                evidence = data.retrievedData;
              }
            }
          } catch (e) {
            // Skip non-JSON lines
          }
        }
      }
    }

    return {
      query,
      responseTime,
      response: fullText,
      sql,
      evidenceCount: evidence.length,
      evidencePreview: evidence.slice(0, 5)
    };

  } catch (error: any) {
    return {
      query,
      responseTime: Date.now() - startTime,
      response: '',
      evidenceCount: 0,
      evidencePreview: [],
      error: error.message
    };
  }
}

async function generateMarkdownReport(results: QueryResult[]): Promise<string> {
  const timestamp = new Date().toISOString();
  
  let md = `# Example Query Results\n\n`;
  md += `**Generated:** ${timestamp}\n`;
  md += `**Total Queries:** ${results.length}\n`;
  md += `**Mode:** Pro Mode\n\n`;
  md += `---\n\n`;

  for (const result of results) {
    md += `## Query: ${result.query}\n\n`;
    md += `**Response Time:** ${result.responseTime}ms\n`;
    md += `**Evidence Count:** ${result.evidenceCount} rows\n\n`;
    
    if (result.error) {
      md += `**Error:** ${result.error}\n\n`;
    }
    
    md += `### AI Response\n\n`;
    md += `${result.response || '*No response*'}\n\n`;
    
    if (result.sql) {
      md += `### SQL Query\n\n`;
      md += `\`\`\`sql\n${result.sql}\n\`\`\`\n\n`;
    }
    
    if (result.evidencePreview.length > 0) {
      md += `### Evidence Data (First 5 Rows)\n\n`;
      md += `\`\`\`json\n${JSON.stringify(result.evidencePreview, null, 2)}\n\`\`\`\n\n`;
    }
    
    md += `---\n\n`;
  }

  return md;
}

async function main() {
  console.log('Running example queries test...\n');
  
  const results: QueryResult[] = [];
  
  for (const query of EXAMPLE_QUERIES) {
    console.log(`Testing: ${query}`);
    const result = await runQuery(query);
    results.push(result);
    console.log(`  Response time: ${result.responseTime}ms, Evidence: ${result.evidenceCount} rows`);
    if (result.error) {
      console.log(`  Error: ${result.error}`);
    }
  }
  
  const report = await generateMarkdownReport(results);
  
  // Write report to file
  const fs = require('fs');
  fs.writeFileSync('example-query-results.md', report);
  
  console.log('\nReport written to example-query-results.md');
  
  // Close database connection
  await Database.close();
}

main().catch(console.error);
