/**
 * Improved Insights Query Test Suite
 * - Better entity extraction (no sentence fragments)
 * - SQL-focused queries (specific entity + dimension queries)
 * - Highly specific followup queries
 */

const fs = require('fs');

// SQL-focused queries that should generate actual SQL code
const SQL_FOCUSED_QUERIES = [
  'What is our total spend for LEAsheville?',
  'Show LEAsheville Manufacturing Overhead spending by fiscal year',
  'Compare Manufacturing Overhead spending between 2023 and 2024',
  'What are our top 5 accounts by spend in 2024?',
  'Show Service Overhead spending by entity',
  'What is the monthly spending pattern for LEAsheville in 2024?',
  'Which accounts contribute most to Manufacturing Overhead?',
  'Show quarterly spending breakdown for 2023 and 2024',
  'Compare LEAsheville spending to other entities in 2024',
  'What is our year-over-year spend growth for Service Overhead?'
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
  let evidenceRows = [];
  let thinkingTrace = '';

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
        
        if (data.type === 'thinking' && data.content) {
          thinkingTrace += data.content;
        }
        
        if (data.type === 'evidence' && data.rows) {
          evidenceRows = data.rows;
        }
      } catch (e) {
        // Skip malformed JSON
      }
    }
  }

  return { sqlCode, responseText, evidenceRows, thinkingTrace };
}

function extractCleanEntities(text) {
  const entities = {
    hfmEntities: new Set(),
    costGroups: new Set(),
    accounts: new Set(),
    fiscalYears: new Set()
  };

  // HFM Entities (exact matches only)
  const entityPattern = /\b(LEAsheville|LEColbert|LEShawnee|LearCorp)\b/g;
  const entityMatches = text.match(entityPattern);
  if (entityMatches) {
    entityMatches.forEach(e => entities.hfmEntities.add(e));
  }

  // Cost Groups (exact matches)
  const costGroupPattern = /\b(Manufacturing Overhead|Service Overhead|R&D|G&A)\b/g;
  const cgMatches = text.match(costGroupPattern);
  if (cgMatches) {
    cgMatches.forEach(cg => entities.costGroups.add(cg));
  }

  // Accounts (capitalized terms followed by specific keywords)
  const accountPattern = /\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)\s+(?:account|Account)/g;
  let match;
  while ((match = accountPattern.exec(text)) !== null) {
    if (match[1].length > 2 && match[1].length < 30) {
      entities.accounts.add(match[1]);
    }
  }

  // Fiscal years
  const yearPattern = /\b(FY)?20(23|24|25)\b/g;
  const yearMatches = text.match(yearPattern);
  if (yearMatches) {
    yearMatches.forEach(y => entities.fiscalYears.add(y));
  }

  return entities;
}

function generateSpecificFollowups(entities, originalQuery) {
  const followups = [];
  
  // Entity-based followups
  entities.hfmEntities.forEach(entity => {
    followups.push(`Show ${entity} spending breakdown by HFM cost group for 2024`);
    followups.push(`What are the top 5 accounts in ${entity} by total spend?`);
    followups.push(`Compare ${entity} spending between 2023 and 2024 by quarter`);
  });

  // Cost group followups
  entities.costGroups.forEach(costGroup => {
    followups.push(`Which entities spend the most on ${costGroup}?`);
    followups.push(`Show ${costGroup} monthly trends for 2024`);
    
    // Combine with entities if available
    if (entities.hfmEntities.size > 0) {
      const firstEntity = Array.from(entities.hfmEntities)[0];
      followups.push(`What is ${firstEntity} ${costGroup} spending by account?`);
    }
  });

  // Account-based followups
  entities.accounts.forEach(account => {
    followups.push(`Show ${account} spending trends over the past 2 years`);
    followups.push(`Which entities have the highest ${account} spending?`);
  });

  return followups.slice(0, 3); // Top 3 most specific
}

async function runTests() {
  console.log('='.repeat(80));
  console.log('IMPROVED INSIGHTS QUERY TEST');
  console.log('SQL-focused queries with clean entity extraction and specific followups');
  console.log('='.repeat(80));
  console.log('');
  
  const results = [];
  const allFollowups = [];
  
  // Run SQL-focused queries
  console.log('PHASE 1: Running 10 SQL-focused queries...\n');
  
  for (let i = 0; i < SQL_FOCUSED_QUERIES.length; i++) {
    const query = SQL_FOCUSED_QUERIES[i];
    const sessionId = `sql-test-${Date.now()}-${i}`;
    
    console.log(`[${i+1}/10] ${query}`);
    
    try {
      const result = await runQuery(query, sessionId);
      
      // Extract clean entities
      const entities = extractCleanEntities(result.responseText + ' ' + result.thinkingTrace);
      
      // Generate specific followups
      const followups = generateSpecificFollowups(entities, query);
      
      results.push({
        number: i + 1,
        query,
        sqlCode: result.sqlCode,
        responseText: result.responseText,
        evidenceRows: result.evidenceRows,
        entities,
        followupQueries: followups
      });
      
      allFollowups.push(...followups.map(f => ({ parent: query, followup: f })));
      
      const hasSQL = result.sqlCode && typeof result.sqlCode === 'string' && result.sqlCode.trim().length > 0;
      const evidenceCount = result.evidenceRows ? result.evidenceRows.length : 0;
      console.log(`  ✓ ${hasSQL ? 'SQL' : 'No SQL'} | ${evidenceCount} evidence rows | ${entities.hfmEntities.size + entities.costGroups.size + entities.accounts.size} entities`);
      
      await new Promise(resolve => setTimeout(resolve, 200));
    } catch (error) {
      console.log(`  ✗ Error: ${error.message}`);
      results.push({ number: i + 1, query, error: error.message });
    }
  }
  
  console.log('\nPHASE 2: Running 10 specific followup queries...\n');
  
  // Select most specific followups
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
        evidenceRows: result.evidenceRows
      });
      
      const hasSQL = result.sqlCode && typeof result.sqlCode === 'string' && result.sqlCode.trim().length > 0;
      const evidenceCount = result.evidenceRows ? result.evidenceRows.length : 0;
      console.log(`  ✓ ${hasSQL ? 'SQL' : 'No SQL'} | ${evidenceCount} evidence rows`);
      
      await new Promise(resolve => setTimeout(resolve, 200));
    } catch (error) {
      console.log(`  ✗ Error: ${error.message}`);
    }
  }
  
  // Generate markdown report
  console.log('\n' + '='.repeat(80));
  console.log('Generating comprehensive markdown report...');
  console.log('='.repeat(80));
  console.log('');
  
  let markdown = '# Insights Query Test Results - Improved\n\n';
  markdown += `**Generated**: ${new Date().toLocaleString()}\n`;
  markdown += `**Total Queries**: ${results.length} (10 SQL-focused + 10 specific followups)\n\n`;
  markdown += '## Summary\n\n';
  
  const withSQL = results.filter(r => r.sqlCode && typeof r.sqlCode === 'string' && r.sqlCode.trim()).length;
  const withEvidence = results.filter(r => r.evidenceRows && r.evidenceRows.length > 0).length;
  
  markdown += `- **Queries with SQL**: ${withSQL}/${results.length} (${(withSQL/results.length*100).toFixed(1)}%)\n`;
  markdown += `- **Queries with Evidence**: ${withEvidence}/${results.length} (${(withEvidence/results.length*100).toFixed(1)}%)\n`;
  markdown += `- **Entity Extraction**: Clean (no sentence fragments)\n`;
  markdown += `- **Followup Specificity**: High (entity + dimension combinations)\n\n`;
  markdown += '---\n\n';
  
  results.forEach(result => {
    if (result.error) {
      markdown += `## Query ${result.number}: ${result.query}\n\n`;
      markdown += `❌ **Error**: ${result.error}\n\n`;
      markdown += '---\n\n';
      return;
    }
    
    markdown += `## Query ${result.number}: ${result.query}\n\n`;
    
    if (result.parentQuery) {
      markdown += `🔗 **Followup to**: "${result.parentQuery}"\n\n`;
    }
    
    // SQL Code
    if (result.sqlCode && typeof result.sqlCode === 'string' && result.sqlCode.trim()) {
      markdown += '### 📊 SQL Query\n\n';
      markdown += '```sql\n';
      markdown += result.sqlCode.trim() + '\n';
      markdown += '```\n\n';
    } else {
      markdown += '**SQL**: ❌ No SQL generated\n\n';
    }
    
    // Response
    if (result.responseText) {
      markdown += '### 💬 Response\n\n';
      // First 600 chars
      const preview = result.responseText.substring(0, 600).trim();
      markdown += preview;
      if (result.responseText.length > 600) {
        markdown += '...\n\n';
      } else {
        markdown += '\n\n';
      }
    }
    
    // Evidence Data
    if (result.evidenceRows && result.evidenceRows.length > 0) {
      markdown += `### 📋 Evidence Data\n\n`;
      markdown += `**Total Rows**: ${result.evidenceRows.length}\n\n`;
      
      if (result.evidenceRows.length > 0) {
        markdown += '**Sample Row**:\n\n';
        markdown += '```json\n';
        markdown += JSON.stringify(result.evidenceRows[0], null, 2) + '\n';
        markdown += '```\n\n';
      }
    }
    
    // Clean entities
    if (result.entities) {
      const { hfmEntities, costGroups, accounts, fiscalYears } = result.entities;
      const totalEntities = hfmEntities.size + costGroups.size + accounts.size + fiscalYears.size;
      
      if (totalEntities > 0) {
        markdown += '### 🏷️ Entities Extracted\n\n';
        
        if (hfmEntities.size > 0) {
          markdown += `- **HFM Entities**: ${Array.from(hfmEntities).join(', ')}\n`;
        }
        if (costGroups.size > 0) {
          markdown += `- **Cost Groups**: ${Array.from(costGroups).join(', ')}\n`;
        }
        if (accounts.size > 0) {
          markdown += `- **Accounts**: ${Array.from(accounts).join(', ')}\n`;
        }
        if (fiscalYears.size > 0) {
          markdown += `- **Fiscal Years**: ${Array.from(fiscalYears).join(', ')}\n`;
        }
        markdown += '\n';
      }
    }
    
    // Followup queries
    if (result.followupQueries && result.followupQueries.length > 0) {
      markdown += '### 🔄 Generated Followup Queries\n\n';
      result.followupQueries.forEach((fq, idx) => {
        markdown += `${idx + 1}. ${fq}\n`;
      });
      markdown += '\n';
    }
    
    markdown += '---\n\n';
  });
  
  // Save to file
  const outputPath = 'insights-query-results-improved.md';
  fs.writeFileSync(outputPath, markdown);
  
  console.log(`✅ Report saved to: ${outputPath}`);
  console.log(`   Total queries: ${results.length}`);
  console.log(`   With SQL: ${withSQL}`);
  console.log(`   With evidence: ${withEvidence}`);
  console.log('');
}

runTests().catch(console.error);
