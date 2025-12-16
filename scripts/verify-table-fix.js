/**
 * Quick verification that table routing fix is working
 * Test the specific queries that were problematic
 */

const TEST_QUERIES = [
  'Compare total spending between 2023 and 2024',
  'Show monthly spending trends for 2024',
  'What is our total spend for LEAsheville?',
  'Show spending breakdown by account in 2024'
];

function extractTableAndColumns(sqlCode) {
  const tableMatch = sqlCode.match(/FROM\s+(baanspending|coupaspending)/i);
  const table = tableMatch ? tableMatch[1].toLowerCase() : null;
  
  // Extract year column being used
  const yearColMatch = sqlCode.match(/(fiscal_year_number|year(?!_)|baan_year)/i);
  const yearCol = yearColMatch ? yearColMatch[1] : null;
  
  return { table, yearCol };
}

function extractSQLFromThinking(thinkingTrace) {
  const match = thinkingTrace.match(/"sql":\s*"([^"]+)"/);
  if (match) {
    return match[1]
      .replace(/\\n/g, '\n')
      .replace(/\\"/g, '"')
      .replace(/\\\\/g, '\\')
      .trim();
  }
  return null;
}

async function runQuery(query) {
  const response = await fetch('http://localhost:5000/api/chat/analyst', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: query,
      sessionId: `verify-${Date.now()}`,
      persona: 'Pro'
    })
  });

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let thinkingTrace = '';
  let dataRows = [];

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
        if (data.type === 'thinking' && data.content) {
          thinkingTrace += data.content + '\n';
        }
        if (data.type === 'data' && data.preview) {
          dataRows = data.preview;
        }
      } catch (e) {}
    }
  }

  const sqlCode = extractSQLFromThinking(thinkingTrace);
  const { table, yearCol } = sqlCode ? extractTableAndColumns(sqlCode) : { table: null, yearCol: null };

  return { sqlCode, table, yearCol, dataRows };
}

async function verify() {
  console.log('='.repeat(80));
  console.log('TABLE ROUTING VERIFICATION');
  console.log('='.repeat(80));
  console.log('');
  
  for (const query of TEST_QUERIES) {
    console.log(`Query: "${query}"`);
    
    const result = await runQuery(query);
    
    if (result.table) {
      const icon = result.table === 'coupaspending' ? '✅' : '❌';
      console.log(`  ${icon} Table: ${result.table}`);
      console.log(`  ${icon} Year Column: ${result.yearCol || 'N/A'}`);
      console.log(`  ${icon} Data Rows: ${result.dataRows ? result.dataRows.length : 0}`);
      
      if (result.dataRows && result.dataRows.length > 0) {
        const columns = Object.keys(result.dataRows[0]);
        console.log(`  ${icon} Columns: ${columns.join(', ')}`);
      }
    } else {
      console.log(`  ❌ No SQL generated`);
    }
    
    console.log('');
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  
  console.log('='.repeat(80));
  console.log('VERIFICATION COMPLETE');
  console.log('All temporal and HFM queries should use coupaspending');
  console.log('='.repeat(80));
}

verify().catch(console.error);
