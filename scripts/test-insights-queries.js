/**
 * Insights Query Test Suite
 * Runs 10 insights-related queries and generates followup queries based on responses
 */

const fs = require('fs');

const INSIGHT_QUERIES = [
  'What are our top savings opportunities?',
  'Show me insights about Manufacturing Overhead spending',
  'What cost reduction opportunities exist in LEAsheville?',
  'Analyze supplier consolidation opportunities',
  'What are the biggest cost drivers for Service Overhead?',
  'Show insights about Professional Services spending trends',
  'What opportunities exist for overhead rate optimization?',
  'Identify high-spend accounts with potential savings',
  'What are the key variances in quarterly spending?',
  'Show me actionable cost reduction recommendations'
];

async function runQuery(query, sessionId) {
  const response = await fetch('http://localhost:5000/api/chat/analyst', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: query,
      sessionId,
      persona: 'Pro'
    })
  });

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let sqlCode = '';
  let responseText = '';
  let evidenceData = null;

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
        
        if (data.type === 'sql' || data.type === 'artifact') {
          sqlCode = data.content || data.sql || '';
        }
        
        if (data.type === 'text' && data.content) {
          responseText += data.content;
        }
        
        if (data.type === 'evidence' && data.rows) {
          evidenceData = data;
        }
      } catch (e) {
        // Skip malformed JSON
      }
    }
  }

  return { sqlCode, responseText, evidenceData };
}

function extractEntities(text) {
  const entities = new Set();
  const patterns = [
    /\b(LEAsheville|LEColbert|LEShawnee|Lear(?:Corp)?)\b/gi,
    /\b(Manufacturing Overhead|Service Overhead|R&D|G&A)\b/gi,
    /\b(Professional (?:Services|Fees)|IT Services|Utilities)\b/gi,
    /\b(\d{5})\b/g, // Cost centers
    /\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)\s+(?:supplier|vendor|account)/gi
  ];

  patterns.forEach(pattern => {
    const matches = text.match(pattern);
    if (matches) {
      matches.forEach(match => entities.add(match.trim()));
    }
  });

  return Array.from(entities);
}

function generateFollowupQueries(entities, originalQuery) {
  const followups = [];
  
  entities.forEach(entity => {
    if (entity.match(/^(LEAsheville|LEColbert|LEShawnee)/i)) {
      followups.push(`What is the detailed spending breakdown for ${entity} by cost group?`);
      followups.push(`Show monthly spending trends for ${entity} in 2024`);
    } else if (entity.match(/Manufacturing Overhead|Service Overhead|R&D|G&A/i)) {
      followups.push(`Which accounts contribute most to ${entity} spending?`);
      followups.push(`Compare ${entity} spending year-over-year`);
    } else if (entity.match(/Professional|IT|Utilities/i)) {
      followups.push(`Show spending trends for ${entity} over the past year`);
    }
  });

  return followups.slice(0, 3); // Limit to 3 followups per query
}

async function runTests() {
  console.log('Running 10 insights-related queries...\n');
  
  const results = [];
  const allFollowups = [];
  
  // Run initial queries
  for (let i = 0; i < INSIGHT_QUERIES.length; i++) {
    const query = INSIGHT_QUERIES[i];
    const sessionId = `insights-test-${Date.now()}-${i}`;
    
    console.log(`[${i+1}/10] ${query}`);
    
    try {
      const result = await runQuery(query, sessionId);
      
      // Extract entities from response
      const entities = extractEntities(result.responseText);
      
      // Generate followup queries
      const followups = generateFollowupQueries(entities, query);
      
      results.push({
        number: i + 1,
        query,
        sqlCode: result.sqlCode,
        responseText: result.responseText,
        evidenceData: result.evidenceData,
        entitiesFound: entities,
        followupQueries: followups
      });
      
      allFollowups.push(...followups.map(f => ({ parent: query, followup: f })));
      
      console.log(`  ✓ Completed (${result.sqlCode ? 'SQL' : 'No SQL'}, ${entities.length} entities found)`);
      
      await new Promise(resolve => setTimeout(resolve, 200));
    } catch (error) {
      console.log(`  ✗ Error: ${error.message}`);
      results.push({
        number: i + 1,
        query,
        error: error.message
      });
    }
  }
  
  console.log('\nRunning followup queries...\n');
  
  // Run selected followup queries (up to 10)
  const selectedFollowups = allFollowups.slice(0, 10);
  
  for (let i = 0; i < selectedFollowups.length; i++) {
    const { parent, followup } = selectedFollowups[i];
    const sessionId = `followup-test-${Date.now()}-${i}`;
    
    console.log(`[F${i+1}/10] ${followup}`);
    
    try {
      const result = await runQuery(followup, sessionId);
      
      results.push({
        number: `F${i + 1}`,
        query: followup,
        parentQuery: parent,
        sqlCode: result.sqlCode,
        responseText: result.responseText,
        evidenceData: result.evidenceData
      });
      
      console.log(`  ✓ Completed (${result.sqlCode ? 'SQL' : 'No SQL'})`);
      
      await new Promise(resolve => setTimeout(resolve, 200));
    } catch (error) {
      console.log(`  ✗ Error: ${error.message}`);
    }
  }
  
  // Generate markdown report
  console.log('\nGenerating markdown report...\n');
  
  let markdown = '# Insights Query Test Results\n\n';
  markdown += `**Date**: ${new Date().toLocaleString()}\n`;
  markdown += `**Total Queries**: ${results.length}\n\n`;
  markdown += '---\n\n';
  
  results.forEach(result => {
    if (result.error) {
      markdown += `## Query ${result.number}: ${result.query}\n\n`;
      markdown += `**Status**: ❌ Error\n\n`;
      markdown += `**Error**: ${result.error}\n\n`;
      markdown += '---\n\n';
      return;
    }
    
    markdown += `## Query ${result.number}: ${result.query}\n\n`;
    
    if (result.parentQuery) {
      markdown += `**Followup to**: "${result.parentQuery}"\n\n`;
    }
    
    markdown += `**Status**: ✅ Success\n\n`;
    
    if (result.sqlCode && typeof result.sqlCode === 'string' && result.sqlCode.trim()) {
      markdown += '### SQL Query\n\n';
      markdown += '```sql\n';
      markdown += result.sqlCode.trim() + '\n';
      markdown += '```\n\n';
    } else {
      markdown += '**SQL**: No SQL generated (likely schema limitation or insight-based response)\n\n';
    }
    
    if (result.responseText) {
      markdown += '### Response\n\n';
      const preview = result.responseText.substring(0, 800);
      markdown += preview + (result.responseText.length > 800 ? '...\n\n' : '\n\n');
    }
    
    if (result.evidenceData && result.evidenceData.rows && result.evidenceData.rows.length > 0) {
      markdown += `### Evidence Data (${result.evidenceData.rows.length} rows)\n\n`;
      markdown += '**Sample rows**:\n\n';
      const sampleRows = result.evidenceData.rows.slice(0, 3);
      markdown += '```json\n';
      markdown += JSON.stringify(sampleRows, null, 2) + '\n';
      markdown += '```\n\n';
    }
    
    if (result.entitiesFound && result.entitiesFound.length > 0) {
      markdown += `**Entities Found**: ${result.entitiesFound.join(', ')}\n\n`;
    }
    
    if (result.followupQueries && result.followupQueries.length > 0) {
      markdown += '**Generated Followup Queries**:\n\n';
      result.followupQueries.forEach((fq, idx) => {
        markdown += `${idx + 1}. ${fq}\n`;
      });
      markdown += '\n';
    }
    
    markdown += '---\n\n';
  });
  
  // Save to file
  const outputPath = 'insights-query-results.md';
  fs.writeFileSync(outputPath, markdown);
  
  console.log(`✓ Report saved to: ${outputPath}`);
  console.log(`  Total queries run: ${results.length}`);
  console.log(`  Queries with SQL: ${results.filter(r => r.sqlCode).length}`);
}

runTests().catch(console.error);
