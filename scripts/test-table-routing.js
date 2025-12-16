/**
 * Test table routing for HFM dimensional queries
 * Verify that coupaspending is used for entity, account, cost_group queries
 * and temporal queries without commodity/supplier
 */

const TEST_QUERIES = [
  { id: 1, query: 'Compare total spending between 2023 and 2024', expectedTable: 'coupaspending', reason: 'Temporal query without commodity/supplier' },
  { id: 2, query: 'What is our total spend for LEAsheville?', expectedTable: 'coupaspending', reason: 'HFM entity query' },
  { id: 3, query: 'Show spending breakdown by account in 2024', expectedTable: 'coupaspending', reason: 'Account query' },
  { id: 4, query: 'Show monthly spending trends for 2024', expectedTable: 'coupaspending', reason: 'Temporal query without commodity/supplier' },
  { id: 5, query: 'Who are our top 10 suppliers?', expectedTable: 'baanspending', reason: 'Supplier query without HFM dimensions' },
  { id: 6, query: 'What are our top commodities by spend?', expectedTable: 'baanspending', reason: 'Commodity query without HFM dimensions' }
];

function extractTableFromSQL(sqlCode) {
  const match = sqlCode.match(/FROM\s+(baanspending|coupaspending)/i);
  return match ? match[1].toLowerCase() : null;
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

async function runQuery(queryObj) {
  const sessionId = `table-routing-test-${Date.now()}-${queryObj.id}`;
  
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
      } catch (e) {
        // Skip malformed JSON
      }
    }
  }

  const sqlCode = extractSQLFromThinking(thinkingTrace);
  const actualTable = sqlCode ? extractTableFromSQL(sqlCode) : null;

  return { sqlCode, actualTable };
}

async function runTests() {
  console.log('='.repeat(80));
  console.log('TABLE ROUTING TEST');
  console.log('Verifying coupaspending is used for HFM dimensional and temporal queries');
  console.log('='.repeat(80));
  console.log('');
  
  let passed = 0;
  let failed = 0;
  
  for (const queryObj of TEST_QUERIES) {
    console.log(`\n[${queryObj.id}/6] Testing: "${queryObj.query}"`);
    console.log(`  Expected: ${queryObj.expectedTable}`);
    console.log(`  Reason: ${queryObj.reason}`);
    
    try {
      const result = await runQuery(queryObj);
      
      if (!result.sqlCode) {
        console.log(`  ❌ FAILED: No SQL generated`);
        failed++;
      } else if (result.actualTable === queryObj.expectedTable) {
        console.log(`  ✅ PASSED: Used ${result.actualTable}`);
        passed++;
      } else {
        console.log(`  ❌ FAILED: Used ${result.actualTable} instead of ${queryObj.expectedTable}`);
        console.log(`\nSQL:\n${result.sqlCode.split('\n').slice(0, 5).join('\n')}...\n`);
        failed++;
      }
      
      await new Promise(resolve => setTimeout(resolve, 200));
    } catch (error) {
      console.log(`  ❌ ERROR: ${error.message}`);
      failed++;
    }
  }
  
  console.log('\n' + '='.repeat(80));
  console.log('TABLE ROUTING TEST RESULTS');
  console.log('='.repeat(80));
  console.log(`Passed: ${passed}/${TEST_QUERIES.length}`);
  console.log(`Failed: ${failed}/${TEST_QUERIES.length}`);
  console.log(`Success Rate: ${(passed / TEST_QUERIES.length * 100).toFixed(1)}%`);
  console.log('');
  
  if (passed === TEST_QUERIES.length) {
    console.log('✅ ALL TESTS PASSED! Table routing is working correctly.');
  } else {
    console.log('❌ SOME TESTS FAILED! Review the logs above.');
  }
}

runTests().catch(console.error);
