/**
 * 50-Query Pro Mode Test (SQL Generation, Not Insights)
 * Forces SQL generation by using Pro persona and capturing all SQL artifacts
 */

const fs = require('fs');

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

async function runQuery(queryObj) {
  const sessionId = `pro-mode-${Date.now()}-${queryObj.id}`;
  
  const response = await fetch('http://localhost:5000/api/chat/analyst', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: queryObj.query,
      sessionId,
      persona: 'Pro' // Pro mode for SQL generation
    })
  });

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let sqlCode = '';
  let responseText = '';
  let evidenceRows = [];
  let thinkingTrace = '';
  let strategy = '';
  let allArtifacts = [];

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
        
        // Capture SQL from multiple possible sources
        if (data.type === 'sql') {
          sqlCode = data.content || data.sql || '';
          allArtifacts.push({ type: 'sql', content: sqlCode });
        }
        
        if (data.type === 'artifact' && (data.artifactType === 'sql' || data.language === 'sql')) {
          sqlCode = data.content || data.sql || '';
          allArtifacts.push({ type: 'artifact-sql', content: sqlCode });
        }
        
        if (data.type === 'text' && data.content) {
          responseText += data.content;
        }
        
        if (data.type === 'thinking' && data.content) {
          thinkingTrace += data.content;
        }
        
        if (data.type === 'evidence' && data.rows) {
          evidenceRows = data.rows;
        }
        
        if (data.type === 'strategy' && data.content) {
          strategy = data.content;
        }
      } catch (e) {
        // Skip malformed JSON
      }
    }
  }

  return { 
    sqlCode, 
    responseText, 
    evidenceRows, 
    thinkingTrace,
    strategy,
    allArtifacts
  };
}

async function runTests() {
  console.log('='.repeat(80));
  console.log('50-QUERY PRO MODE TEST - SQL GENERATION');
  console.log('Using Pro persona to generate SQL queries, not insights');
  console.log('='.repeat(80));
  console.log('');
  
  const results = [];
  const startTime = Date.now();
  
  for (let i = 0; i < TEST_QUERIES.length; i++) {
    const queryObj = TEST_QUERIES[i];
    
    console.log(`[${queryObj.id}/50] ${queryObj.category}: ${queryObj.query}`);
    
    try {
      const result = await runQuery(queryObj);
      
      results.push({
        ...queryObj,
        sqlCode: result.sqlCode,
        responseText: result.responseText,
        evidenceRows: result.evidenceRows,
        thinkingTrace: result.thinkingTrace,
        strategy: result.strategy,
        allArtifacts: result.allArtifacts,
        success: true
      });
      
      const hasSQL = result.sqlCode && typeof result.sqlCode === 'string' && result.sqlCode.trim().length > 0;
      const evidenceCount = result.evidenceRows ? result.evidenceRows.length : 0;
      const responseLength = result.responseText ? result.responseText.length : 0;
      const artifactCount = result.allArtifacts ? result.allArtifacts.length : 0;
      
      console.log(`  ✓ ${hasSQL ? 'SQL ✓' : 'No SQL ✗'} | ${evidenceCount} evidence | ${responseLength} chars | ${artifactCount} artifacts`);
      
      await new Promise(resolve => setTimeout(resolve, 200));
    } catch (error) {
      console.log(`  ✗ Error: ${error.message}`);
      results.push({
        ...queryObj,
        error: error.message,
        success: false
      });
    }
  }
  
  const totalTime = ((Date.now() - startTime) / 1000).toFixed(1);
  
  console.log('\n' + '='.repeat(80));
  console.log('Generating Pro Mode markdown report with SQL...');
  console.log('='.repeat(80));
  console.log('');
  
  // Generate markdown report
  let markdown = '# 50-Query Pro Mode Report - SQL Code & Full Responses\n\n';
  markdown += `**Generated**: ${new Date().toLocaleString()}\n`;
  markdown += `**Mode**: Pro (SQL Generation, Not Insights)\n`;
  markdown += `**Total Queries**: ${TEST_QUERIES.length}\n`;
  markdown += `**Total Time**: ${totalTime}s\n`;
  markdown += `**Average Time**: ${(parseFloat(totalTime) / TEST_QUERIES.length).toFixed(2)}s per query\n\n`;
  
  // Summary statistics
  markdown += '## Executive Summary\n\n';
  const withSQL = results.filter(r => r.sqlCode && typeof r.sqlCode === 'string' && r.sqlCode.trim()).length;
  const withEvidence = results.filter(r => r.evidenceRows && r.evidenceRows.length > 0).length;
  const successful = results.filter(r => r.success).length;
  
  markdown += `- **Success Rate**: ${successful}/${results.length} (${(successful/results.length*100).toFixed(1)}%)\n`;
  markdown += `- **Queries with SQL Code**: ${withSQL}/${results.length} (${(withSQL/results.length*100).toFixed(1)}%)\n`;
  markdown += `- **Queries with Evidence Data**: ${withEvidence}/${results.length} (${(withEvidence/results.length*100).toFixed(1)}%)\n`;
  markdown += `- **Total Processing Time**: ${totalTime}s\n\n`;
  
  // Category breakdown
  markdown += '### Query Breakdown by Category\n\n';
  const categories = {};
  results.forEach(r => {
    if (!categories[r.category]) {
      categories[r.category] = { total: 0, withSQL: 0, withEvidence: 0 };
    }
    categories[r.category].total++;
    if (r.sqlCode && typeof r.sqlCode === 'string' && r.sqlCode.trim()) {
      categories[r.category].withSQL++;
    }
    if (r.evidenceRows && r.evidenceRows.length > 0) {
      categories[r.category].withEvidence++;
    }
  });
  
  Object.keys(categories).sort().forEach(cat => {
    const stats = categories[cat];
    markdown += `- **${cat}**: ${stats.total} queries (${stats.withSQL} with SQL, ${stats.withEvidence} with evidence)\n`;
  });
  
  markdown += '\n---\n\n';
  
  // Individual query results
  results.forEach((result, idx) => {
    markdown += `## Query ${result.id}: ${result.query}\n\n`;
    markdown += `**Category**: ${result.category}\n\n`;
    
    if (result.error) {
      markdown += `❌ **Error**: ${result.error}\n\n`;
      markdown += '---\n\n';
      return;
    }
    
    // Strategy
    if (result.strategy) {
      markdown += `**Strategy**: ${result.strategy}\n\n`;
    }
    
    // SQL Code (primary capture)
    if (result.sqlCode && typeof result.sqlCode === 'string' && result.sqlCode.trim()) {
      markdown += '### 📊 SQL Query\n\n';
      markdown += '```sql\n';
      markdown += result.sqlCode.trim() + '\n';
      markdown += '```\n\n';
    } else {
      markdown += '**SQL**: ❌ No SQL code generated\n\n';
    }
    
    // All artifacts (for debugging)
    if (result.allArtifacts && result.allArtifacts.length > 0) {
      markdown += `**Artifacts Captured**: ${result.allArtifacts.length}\n`;
      result.allArtifacts.forEach((artifact, idx) => {
        markdown += `- Artifact ${idx + 1}: ${artifact.type} (${artifact.content ? artifact.content.length : 0} chars)\n`;
      });
      markdown += '\n';
    }
    
    // Full Response
    if (result.responseText) {
      markdown += '### 💬 Full Response\n\n';
      markdown += result.responseText.trim() + '\n\n';
    } else {
      markdown += '**Response**: ⚠️ No response text captured\n\n';
    }
    
    // Evidence Data
    if (result.evidenceRows && result.evidenceRows.length > 0) {
      markdown += `### 📋 Evidence Data\n\n`;
      markdown += `**Total Rows**: ${result.evidenceRows.length}\n\n`;
      
      // Show first 3 rows
      const rowsToShow = Math.min(3, result.evidenceRows.length);
      for (let i = 0; i < rowsToShow; i++) {
        markdown += `**Row ${i + 1}**:\n\n`;
        markdown += '```json\n';
        markdown += JSON.stringify(result.evidenceRows[i], null, 2) + '\n';
        markdown += '```\n\n';
      }
      
      if (result.evidenceRows.length > rowsToShow) {
        markdown += `*... and ${result.evidenceRows.length - rowsToShow} more rows*\n\n`;
      }
    } else {
      markdown += '**Evidence Data**: ❌ No evidence rows returned\n\n';
    }
    
    markdown += '---\n\n';
  });
  
  // Save to file
  const outputPath = 'test-results-50queries-pro-mode.md';
  fs.writeFileSync(outputPath, markdown);
  
  console.log(`✅ Pro Mode report saved to: ${outputPath}`);
  console.log(`   File size: ${(markdown.length / 1024).toFixed(1)}KB`);
  console.log(`   Total queries: ${results.length}`);
  console.log(`   Successful: ${successful}`);
  console.log(`   With SQL: ${withSQL}`);
  console.log(`   With evidence: ${withEvidence}`);
  console.log(`   Total time: ${totalTime}s`);
  console.log('');
}

runTests().catch(console.error);
