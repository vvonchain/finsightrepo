/**
 * Validation Test: 50-Query Comprehensive Suite (Post-Fix)
 * Tests all queries after span-based contamination fix and hasEntityFilter fix
 */

const TEST_QUERIES = [
  // === HFM Entity Queries (10) ===
  { id: 1, category: 'HFM Entity', query: 'What is our total spend for LEAsheville?' },
  { id: 2, category: 'HFM Entity', query: 'Show me spending trends for LEAsheville over the past 2 years' },
  { id: 3, category: 'HFM Entity', query: 'Compare spending between LEAsheville and other entities' },
  { id: 4, category: 'HFM Entity', query: 'What are the top cost centers in LEAsheville?' },
  { id: 5, category: 'HFM Entity', query: 'Break down LEAsheville spending by HFM cost group' },
  { id: 6, category: 'HFM Entity', query: 'Show LEAsheville spending by commodity category' },
  { id: 7, category: 'HFM Entity', query: 'Which suppliers does LEAsheville use most?' },
  { id: 8, category: 'HFM Entity', query: 'What is the monthly spending pattern for LEAsheville in 2024?' },
  { id: 9, category: 'HFM Entity', query: 'What is LEAsheville spending on Manufacturing Overhead?' },
  { id: 10, category: 'HFM Entity', query: 'Analyze Q1 2024 spending for LEAsheville compared to Q1 2023' },

  // === HFM Cost Group Queries (8) ===
  { id: 11, category: 'HFM Cost Group', query: 'What is our total Manufacturing Overhead spending?' },
  { id: 12, category: 'HFM Cost Group', query: 'Compare Manufacturing Overhead spending between 2023 and 2024' },
  { id: 13, category: 'HFM Cost Group', query: 'Show Service Overhead spending by entity' },
  { id: 14, category: 'HFM Cost Group', query: 'What percentage of our total spend is Manufacturing Overhead vs Service Overhead?' },
  { id: 15, category: 'HFM Cost Group', query: 'Show monthly Manufacturing Overhead trends for 2024' },
  { id: 16, category: 'HFM Cost Group', query: 'Which accounts contribute most to Manufacturing Overhead spending?' },
  { id: 17, category: 'HFM Cost Group', query: 'Analyze R&D spending by supplier' },
  { id: 18, category: 'HFM Cost Group', query: 'What is the quarterly breakdown of Manufacturing Overhead for 2024?' },

  // === HFM Account Queries (6) ===
  { id: 19, category: 'HFM Account', query: 'Show spending for Professional Services account' },
  { id: 20, category: 'HFM Account', query: 'What are our top 5 accounts by spend?' },
  { id: 21, category: 'HFM Account', query: 'Compare Professional Services spending 2023 vs 2024' },
  { id: 22, category: 'HFM Account', query: 'Show me all accounts under Manufacturing Overhead cost group' },
  { id: 23, category: 'HFM Account', query: 'Which account has the highest growth rate in 2024?' },
  { id: 24, category: 'HFM Account', query: 'Break down Professional Services by supplier' },

  // === Cost Center Queries (4) ===
  { id: 25, category: 'Cost Center', query: 'What are our top cost centers by spend?' },
  { id: 26, category: 'Cost Center', query: 'Show spending for cost center 1000' },
  { id: 27, category: 'Cost Center', query: 'Compare cost center spending across entities' },
  { id: 28, category: 'Cost Center', query: 'Which cost centers have the most suppliers?' },

  // === GL Code Queries (3) ===
  { id: 29, category: 'GL Code', query: 'Show spending by GL account code' },
  { id: 30, category: 'GL Code', query: 'What is the top GL code by spend in 2024?' },
  { id: 31, category: 'GL Code', query: 'Analyze GL code 61200 spending over time' },

  // === Commodity Queries (5) ===
  { id: 32, category: 'Commodity', query: 'What are our top commodities by spend?' },
  { id: 33, category: 'Commodity', query: 'Show Professional Services commodity spending' },
  { id: 34, category: 'Commodity', query: 'Compare commodity spending 2023 vs 2024' },
  { id: 35, category: 'Commodity', query: 'Which commodities have the most suppliers?' },
  { id: 36, category: 'Commodity', query: 'Show monthly trends for IT Services commodity' },

  // === Supplier Queries (6) ===
  { id: 37, category: 'Supplier', query: 'Who are our top 10 suppliers?' },
  { id: 38, category: 'Supplier', query: 'Show spending with Accenture' },
  { id: 39, category: 'Supplier', query: 'Analyze supplier diversity by commodity' },
  { id: 40, category: 'Supplier', query: 'Which suppliers serve multiple entities?' },
  { id: 41, category: 'Supplier', query: 'Show supplier consolidation opportunities' },
  { id: 42, category: 'Supplier', query: 'Compare top suppliers 2023 vs 2024' },

  // === Temporal Queries (4) ===
  { id: 43, category: 'Temporal', query: 'Show monthly spending trends for 2024' },
  { id: 44, category: 'Temporal', query: 'Compare Q4 2023 vs Q4 2024 spending' },
  { id: 45, category: 'Temporal', query: 'What is our year-over-year spend growth?' },
  { id: 46, category: 'Temporal', query: 'Show quarterly spending breakdown for 2023 and 2024' },

  // === Complex/Multi-Dimension Queries (4) ===
  { id: 47, category: 'Complex', query: 'Show top suppliers for Manufacturing Overhead in LEAsheville' },
  { id: 48, category: 'Complex', query: 'Analyze Professional Services spending by entity and supplier' },
  { id: 49, category: 'Complex', query: 'What are the cost drivers for Q1 2024 Manufacturing Overhead?' },
  { id: 50, category: 'Complex', query: 'Show spending variance by entity and cost group compared to last year' }
];

async function testQuery(query, index) {
  const startTime = Date.now();
  const sessionId = `validation-test-${Date.now()}-${index}`;
  
  try {
    const response = await fetch('http://localhost:5000/api/chat/analyst', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: query.query,
        sessionId,
        persona: 'Pro'
      })
    });

    if (!response.ok) {
      return {
        id: query.id,
        category: query.category,
        query: query.query,
        success: false,
        error: `HTTP ${response.status}`,
        duration: Date.now() - startTime
      };
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let foundSQL = false;
    let sqlCode = '';
    let evidenceCount = 0;
    let errorFound = false;
    let errorMessage = '';
    let hasResponse = false;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop();

      for (const line of lines) {
        if (!line.trim() || !line.startsWith('data: ')) continue;
        
        try {
          const data = JSON.parse(line.slice(6));
          
          // Check for SQL artifacts
          if (data.type === 'sql' || data.type === 'artifact') {
            if (data.content || data.sql) {
              foundSQL = true;
              sqlCode = (data.content || data.sql).substring(0, 200); // First 200 chars
            }
          }
          
          // Check for evidence
          if (data.type === 'evidence') {
            if (data.rows && Array.isArray(data.rows)) {
              evidenceCount = data.rows.length;
            }
          }
          
          // Check for text response
          if (data.type === 'text' && data.content) {
            hasResponse = true;
          }
          
          // Check for errors
          if (data.type === 'error') {
            errorFound = true;
            errorMessage = data.content || data.message || 'Unknown error';
          }
        } catch (e) {
          // Skip malformed JSON
        }
      }
    }

    return {
      id: query.id,
      category: query.category,
      query: query.query,
      success: !errorFound && hasResponse,
      foundSQL,
      sqlSnippet: sqlCode,
      evidenceCount,
      error: errorFound ? errorMessage : null,
      duration: Date.now() - startTime
    };

  } catch (error) {
    return {
      id: query.id,
      category: query.category,
      query: query.query,
      success: false,
      error: error.message,
      duration: Date.now() - startTime
    };
  }
}

async function runTests() {
  console.log('='.repeat(80));
  console.log('50-QUERY VALIDATION TEST (POST-FIX)');
  console.log('Testing span-based cross-contamination fix + hasEntityFilter fix');
  console.log('='.repeat(80));
  console.log(`Testing ${TEST_QUERIES.length} queries...`);
  console.log('');

  const results = [];
  
  for (let i = 0; i < TEST_QUERIES.length; i++) {
    const query = TEST_QUERIES[i];
    const queryPreview = query.query.length > 60 ? query.query.substring(0, 57) + '...' : query.query;
    process.stdout.write(`[${String(i+1).padStart(2)}/${TEST_QUERIES.length}] ${queryPreview.padEnd(60)} `);
    
    const result = await testQuery(query, i);
    results.push(result);
    
    if (result.success) {
      const markers = [];
      if (result.foundSQL) markers.push('SQL');
      if (result.evidenceCount > 0) markers.push(`${result.evidenceCount} rows`);
      console.log(`✓ ${markers.length > 0 ? '[' + markers.join(', ') + ']' : '[OK]'} (${result.duration}ms)`);
    } else {
      console.log(`✗ ${result.error} (${result.duration}ms)`);
    }
    
    // Small delay to avoid overwhelming the server
    await new Promise(resolve => setTimeout(resolve, 100));
  }

  console.log('');
  console.log('='.repeat(80));
  console.log('SUMMARY');
  console.log('='.repeat(80));
  
  const successful = results.filter(r => r.success).length;
  const withSQL = results.filter(r => r.foundSQL).length;
  const withEvidence = results.filter(r => r.evidenceCount > 0).length;
  const failed = results.filter(r => !r.success).length;
  
  console.log(`Total Queries:    ${TEST_QUERIES.length}`);
  console.log(`Successful:       ${successful} (${(successful/TEST_QUERIES.length*100).toFixed(1)}%)`);
  console.log(`Failed:           ${failed} (${(failed/TEST_QUERIES.length*100).toFixed(1)}%)`);
  console.log(`With SQL:         ${withSQL} (${(withSQL/TEST_QUERIES.length*100).toFixed(1)}%)`);
  console.log(`With Evidence:    ${withEvidence} (${(withEvidence/TEST_QUERIES.length*100).toFixed(1)}%)`);
  console.log('');
  
  // Category breakdown
  const categories = {};
  results.forEach(r => {
    if (!categories[r.category]) {
      categories[r.category] = { total: 0, success: 0, sql: 0, evidence: 0 };
    }
    categories[r.category].total++;
    if (r.success) categories[r.category].success++;
    if (r.foundSQL) categories[r.category].sql++;
    if (r.evidenceCount > 0) categories[r.category].evidence++;
  });
  
  console.log('BY CATEGORY:');
  Object.keys(categories).sort().forEach(cat => {
    const stats = categories[cat];
    console.log(`  ${cat.padEnd(20)} ${stats.success}/${stats.total} success, ${stats.sql}/${stats.total} SQL, ${stats.evidence}/${stats.total} evidence`);
  });
  console.log('');
  
  // Save detailed results
  const fs = require('fs');
  const outputPath = 'test-results-postfix.json';
  fs.writeFileSync(outputPath, JSON.stringify(results, null, 2));
  console.log(`Detailed results saved to: ${outputPath}`);
  
  // Show failures
  const failures = results.filter(r => !r.success);
  if (failures.length > 0) {
    console.log('');
    console.log('FAILURES:');
    failures.forEach(f => {
      console.log(`  [${f.id}] ${f.query}`);
      console.log(`      Error: ${f.error}`);
    });
  }
  
  console.log('');
  console.log('='.repeat(80));
  console.log(`BASELINE: 29/50 (58%) | CURRENT: ${successful}/50 (${(successful/50*100).toFixed(1)}%)`);
  console.log(`IMPROVEMENT: ${successful > 29 ? '+' + (successful - 29) : (successful - 29)} queries`);
  console.log('='.repeat(80));
}

runTests().catch(console.error);
