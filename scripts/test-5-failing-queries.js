/**
 * Test the 5 queries that failed to generate SQL
 * Diagnose issues and capture full error details
 */

const fs = require('fs');

const FAILING_QUERIES = [
  { id: 17, category: 'HFM Cost Group', query: 'Analyze R&D spending by supplier' },
  { id: 30, category: 'GL Code', query: 'What is the top GL code by spend in 2024?' },
  { id: 38, category: 'Supplier', query: 'Show spending with Accenture' },
  { id: 44, category: 'Temporal', query: 'Compare Q4 2023 vs Q4 2024 spending' },
  { id: 45, category: 'Temporal', query: 'What is our year-over-year spend growth?' }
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

function extractErrorFromThinking(thinkingTrace) {
  // Look for error messages in REASONING phase
  const errorMatch = thinkingTrace.match(/Pipeline failed: (.+?)(?:REASONING|$)/);
  if (errorMatch) {
    return errorMatch[1].trim();
  }
  
  // Look for validation errors
  const validationMatch = thinkingTrace.match(/entityValidationValid":(false|true)/);
  if (validationMatch && validationMatch[1] === 'false') {
    const unresolvedMatch = thinkingTrace.match(/"unresolvedDimensions":\[([^\]]+)\]/);
    if (unresolvedMatch) {
      return `Entity validation failed: ${unresolvedMatch[1]}`;
    }
  }
  
  return null;
}

async function runQuery(queryObj) {
  const sessionId = `failing-query-${Date.now()}-${queryObj.id}`;
  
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
  let responseText = '';
  let thinkingTrace = '';
  let strategy = '';
  let dataRows = [];
  let allEvents = [];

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
        allEvents.push(data);
        
        if (data.type === 'text' && data.content) {
          responseText += data.content;
        }
        
        if (data.type === 'thinking' && data.content) {
          thinkingTrace += data.content + '\n';
        }
        
        if (data.type === 'data' && data.preview) {
          dataRows = data.preview;
        }
        
        if (data.type === 'strategy' && data.content) {
          strategy = data.content;
        }
      } catch (e) {
        // Skip malformed JSON
      }
    }
  }

  const sqlCode = extractSQLFromThinking(thinkingTrace);
  const errorDetails = extractErrorFromThinking(thinkingTrace);

  return { 
    sqlCode, 
    responseText, 
    dataRows,
    thinkingTrace,
    strategy,
    errorDetails,
    allEvents
  };
}

async function runTests() {
  console.log('='.repeat(80));
  console.log('TESTING 5 FAILING QUERIES - DIAGNOSTIC MODE');
  console.log('='.repeat(80));
  console.log('');
  
  const results = [];
  
  for (let i = 0; i < FAILING_QUERIES.length; i++) {
    const queryObj = FAILING_QUERIES[i];
    
    console.log(`\n[${ i + 1}/5] Query ${queryObj.id}: ${queryObj.query}`);
    console.log('─'.repeat(80));
    
    try {
      const result = await runQuery(queryObj);
      
      results.push({
        ...queryObj,
        ...result,
        success: true
      });
      
      const hasSQL = result.sqlCode && result.sqlCode.length > 0;
      const dataCount = result.dataRows ? result.dataRows.length : 0;
      
      console.log(`Status: ${hasSQL ? '✓ SQL Generated' : '✗ No SQL'}`);
      console.log(`Data Rows: ${dataCount}`);
      console.log(`Response Length: ${result.responseText.length} chars`);
      
      if (hasSQL) {
        console.log('\nSQL Preview (first 3 lines):');
        const lines = result.sqlCode.split('\n').slice(0, 3);
        lines.forEach(line => console.log(`  ${line}`));
      }
      
      if (result.errorDetails) {
        console.log(`\n⚠️  Error Detected: ${result.errorDetails}`);
      }
      
      // Show thinking trace phases
      const phases = [];
      if (result.thinkingTrace.includes('CONTEXT_INGESTION')) phases.push('CONTEXT_INGESTION');
      if (result.thinkingTrace.includes('INTENT_GROUNDING')) phases.push('INTENT_GROUNDING');
      if (result.thinkingTrace.includes('EXECUTION')) phases.push('EXECUTION');
      if (result.thinkingTrace.includes('REASONING')) phases.push('REASONING');
      
      console.log(`Phases Completed: ${phases.join(' → ')}`);
      
      await new Promise(resolve => setTimeout(resolve, 200));
    } catch (error) {
      console.log(`✗ Error: ${error.message}`);
      results.push({
        ...queryObj,
        error: error.message,
        success: false
      });
    }
  }
  
  console.log('\n' + '='.repeat(80));
  console.log('DIAGNOSTIC SUMMARY');
  console.log('='.repeat(80));
  
  // Generate detailed diagnostic report
  let markdown = '# 5 Failing Queries - Diagnostic Report\n\n';
  markdown += `**Generated**: ${new Date().toLocaleString()}\n\n`;
  
  results.forEach((result, idx) => {
    markdown += `## Query ${result.id}: ${result.query}\n\n`;
    markdown += `**Category**: ${result.category}\n\n`;
    
    if (result.error) {
      markdown += `❌ **Fatal Error**: ${result.error}\n\n`;
    } else {
      const hasSQL = result.sqlCode && result.sqlCode.length > 0;
      
      markdown += `**Status**: ${hasSQL ? '✅ SQL Generated' : '❌ No SQL Generated'}\n\n`;
      
      if (result.errorDetails) {
        markdown += `**Error Details**: ${result.errorDetails}\n\n`;
      }
      
      if (hasSQL) {
        markdown += '### SQL Query\n\n```sql\n';
        markdown += result.sqlCode + '\n';
        markdown += '```\n\n';
      }
      
      if (result.dataRows && result.dataRows.length > 0) {
        markdown += `### Data Results (${result.dataRows.length} rows)\n\n`;
        markdown += '```json\n';
        markdown += JSON.stringify(result.dataRows, null, 2) + '\n';
        markdown += '```\n\n';
      }
      
      markdown += '### Full Response\n\n';
      markdown += result.responseText + '\n\n';
      
      markdown += '### Thinking Trace Analysis\n\n';
      
      // Extract key parts of thinking trace
      const contextMatch = result.thinkingTrace.match(/CONTEXT_INGESTION: ({[^}]+})/);
      if (contextMatch) {
        markdown += '**Context Ingestion**:\n```json\n';
        try {
          const parsed = JSON.parse(contextMatch[1]);
          markdown += JSON.stringify(parsed, null, 2) + '\n';
        } catch (e) {
          markdown += contextMatch[1] + '\n';
        }
        markdown += '```\n\n';
      }
      
      const intentMatch = result.thinkingTrace.match(/INTENT_GROUNDING: ({[^}]+})/);
      if (intentMatch) {
        markdown += '**Intent Grounding**:\n```json\n';
        try {
          const parsed = JSON.parse(intentMatch[1]);
          markdown += JSON.stringify(parsed, null, 2) + '\n';
        } catch (e) {
          markdown += intentMatch[1] + '\n';
        }
        markdown += '```\n\n';
      }
      
      const reasoningMatch = result.thinkingTrace.match(/REASONING: (.+?)(?=CONTEXT_INGESTION|INTENT_GROUNDING|EXECUTION|$)/);
      if (reasoningMatch) {
        markdown += '**Reasoning**:\n```\n';
        markdown += reasoningMatch[1].trim() + '\n';
        markdown += '```\n\n';
      }
    }
    
    markdown += '---\n\n';
  });
  
  // Save report
  fs.writeFileSync('test-results-5-failing-queries.md', markdown);
  
  console.log(`\n✅ Diagnostic report saved: test-results-5-failing-queries.md`);
  console.log(`   Queries with SQL: ${results.filter(r => r.sqlCode && r.sqlCode.length > 0).length}/5`);
  console.log(`   Queries with Data: ${results.filter(r => r.dataRows && r.dataRows.length > 0).length}/5`);
  console.log('');
}

runTests().catch(console.error);
