/**
 * Test if the 8 failing queries now return actual data
 */

const FAILING_QUERIES = [
  { id: 4, query: 'What are the top cost centers in LEAsheville?' },
  { id: 5, query: 'Break down LEAsheville spending by HFM cost group' },
  { id: 22, query: 'Show me all accounts under Manufacturing Overhead cost group' },
  { id: 26, query: 'Show spending for cost center 1000' },
  { id: 34, query: 'Compare commodity spending 2023 vs 2024' },
  { id: 38, query: 'Show top suppliers by spend' },
  { id: 39, query: 'Analyze supplier diversity by commodity' },
  { id: 41, query: 'Show supplier consolidation opportunities' }
];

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

async function runQuery(queryObj) {
  const sessionId = `data-test-${Date.now()}-${queryObj.id}`;
  
  const response = await fetch('http://localhost:5000/api/chat/analyst', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: queryObj.query,
      sessionId,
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

  return { sqlCode, dataRows };
}

async function testDataReturn() {
  console.log('='.repeat(80));
  console.log('DATA RETURN TEST - 8 Previously Failing Queries');
  console.log('='.repeat(80));
  console.log('');
  
  let fixed = 0;
  let stillFailing = 0;
  
  for (const queryObj of FAILING_QUERIES) {
    console.log(`\n[${queryObj.id}] ${queryObj.query}`);
    console.log('─'.repeat(80));
    
    const result = await runQuery(queryObj);
    
    const hasSQL = result.sqlCode && result.sqlCode.length > 0 && !result.sqlCode.includes('schema limitation');
    const hasData = result.dataRows && result.dataRows.length > 0;
    
    if (hasSQL && hasData) {
      console.log(`  ✅ FIXED: ${result.dataRows.length} rows returned`);
      const columns = Object.keys(result.dataRows[0]);
      console.log(`  ✅ Columns: ${columns.join(', ')}`);
      fixed++;
    } else if (!hasSQL) {
      console.log(`  ❌ STILL FAILING: No SQL generated`);
      stillFailing++;
    } else {
      console.log(`  ❌ STILL FAILING: SQL generated but no data`);
      console.log(`  SQL Preview: ${result.sqlCode.substring(0, 100)}...`);
      stillFailing++;
    }
    
    await new Promise(resolve => setTimeout(resolve, 300));
  }
  
  console.log('\n' + '='.repeat(80));
  console.log('DATA RETURN TEST RESULTS');
  console.log('='.repeat(80));
  console.log(`Fixed: ${fixed}/${FAILING_QUERIES.length}`);
  console.log(`Still Failing: ${stillFailing}/${FAILING_QUERIES.length}`);
  console.log(`Success Rate: ${(fixed / FAILING_QUERIES.length * 100).toFixed(1)}%`);
  console.log('');
  
  if (fixed === FAILING_QUERIES.length) {
    console.log('✅ ALL 8 QUERIES NOW RETURN DATA!');
  } else if (fixed > 0) {
    console.log(`✅ Progress: ${fixed} queries fixed, ${stillFailing} still need work`);
  } else {
    console.log('❌ No queries fixed yet');
  }
}

testDataReturn().catch(console.error);
