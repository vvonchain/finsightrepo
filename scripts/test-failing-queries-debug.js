/**
 * Debug the 8 failing queries to see what parameters are being passed
 */

const FAILING_QUERIES = [
  { id: 4, query: 'What are the top cost centers in LEAsheville?', expectedIssue: 'cost_center ILIKE filter when should be TOP without filter' },
  { id: 5, query: 'Break down LEAsheville spending by HFM cost group', expectedIssue: 'account ILIKE filter when asking for cost group breakdown' },
  { id: 22, query: 'Show me all accounts under Manufacturing Overhead cost group', expectedIssue: 'account ILIKE filter when asking for accounts' },
  { id: 26, query: 'Show spending for cost center 1000', expectedIssue: 'May be searching for wrong cost_center value' },
  { id: 34, query: 'Compare commodity spending 2023 vs 2024', expectedIssue: 'commodity ILIKE filter when should show ALL commodities' },
  { id: 38, query: 'Show top suppliers by spend', expectedIssue: 'supplier ILIKE filter when should be TOP without filter' },
  { id: 39, query: 'Analyze supplier diversity by commodity', expectedIssue: 'supplier ILIKE filter when asking for diversity' },
  { id: 41, query: 'Show supplier consolidation opportunities', expectedIssue: 'supplier ILIKE filter when asking for consolidation' }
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

function extractContextFromThinking(thinkingTrace) {
  // Extract CONTEXT_INGESTION phase
  const contextMatch = thinkingTrace.match(/CONTEXT_INGESTION:([^]*?)(?:INTENT_GROUNDING|$)/);
  if (contextMatch) {
    return contextMatch[1].trim();
  }
  return null;
}

async function runQuery(queryObj) {
  const sessionId = `debug-${Date.now()}-${queryObj.id}`;
  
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
      } catch (e) {}
    }
  }

  const sqlCode = extractSQLFromThinking(thinkingTrace);
  const contextIngestion = extractContextFromThinking(thinkingTrace);

  return { sqlCode, contextIngestion };
}

async function debug() {
  console.log('='.repeat(80));
  console.log('DEBUGGING 8 FAILING QUERIES');
  console.log('='.repeat(80));
  console.log('');
  
  for (const queryObj of FAILING_QUERIES) {
    console.log(`\n[${ queryObj.id}] ${queryObj.query}`);
    console.log(`Expected Issue: ${queryObj.expectedIssue}`);
    console.log('─'.repeat(80));
    
    const result = await runQuery(queryObj);
    
    if (result.contextIngestion) {
      console.log('\nCONTEXT_INGESTION (extracted entities):');
      console.log(result.contextIngestion.substring(0, 500));
    }
    
    if (result.sqlCode) {
      // Extract WHERE clause
      const whereMatch = result.sqlCode.match(/WHERE ([^GROUP]+)/);
      if (whereMatch) {
        console.log('\nWHERE CLAUSE:');
        console.log(whereMatch[1].trim());
      }
    }
    
    console.log('');
    await new Promise(resolve => setTimeout(resolve, 300));
  }
  
  console.log('\n' + '='.repeat(80));
  console.log('ANALYSIS COMPLETE');
  console.log('='.repeat(80));
  console.log('\nKey findings:');
  console.log('- Queries asking for "top X" should NOT have ILIKE filters on that dimension');
  console.log('- Queries asking for "breakdown by Y" should NOT have ILIKE filters on Y');
  console.log('- Entity resolution is incorrectly extracting dimension names from queries');
}

debug().catch(console.error);
