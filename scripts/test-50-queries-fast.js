/**
 * Fast 50-query test - only counts success/failure
 */

const QUERIES = [
  'Show me the top cost centers by spend in FY2024',
  'What was total spending in FY2023?',
  'Compare FY2024 vs FY2023 spending',
  'What are the top cost centers in LEAsheville?',
  'Break down LEAsheville spending by HFM cost group',
  'Show spending trends for IT - Asheville cost center',
  'What is total overhead spending across all Asheville entities?',
  'Show top 5 HFM accounts by spend',
  'Compare R&D vs Manufacturing Overhead spending',
  'Show all cost centers under Selling & Marketing cost group',
  'What are the main drivers of Manufacturing Overhead?',
  'Show quarterly spending trends for FY2024',
  'Compare Q1 vs Q4 spending in FY2024',
  'Show monthly breakdown for March 2024',
  'What was the largest spending month in FY2023?',
  'Show me year-over-year growth by cost group',
  'Which cost centers had the biggest increase in FY2024?',
  'Show spending variance between Q2 and Q3 FY2024',
  'What accounts decreased the most in FY2024?',
  'Compare first half vs second half FY2024 spending',
  'Show Professional Services spending trend',
  'Show me all accounts under Manufacturing Overhead cost group',
  'What is spend for Utilities - Natural Gas account?',
  'Show breakdown by entity for R&D cost group',
  'Which entity has the highest overhead rate?',
  'Show spending for cost center 1000',
  'What are the top suppliers in FY2024?',
  'Show commodity breakdown for FY2023',
  'Compare supplier diversity between years',
  'Which commodities had the biggest price increase?',
  'Show top 10 vendors by transaction count',
  'What is the average transaction size by supplier?',
  'Show suppliers with single-source risk',
  'Compare commodity spending 2023 vs 2024',
  'Which suppliers serve multiple cost centers?',
  'Show invoice volume trends by month',
  'What percent of spend is with top 5 suppliers?',
  'Show top suppliers by spend',
  'Analyze supplier diversity by commodity',
  'Which commodities have the most suppliers?',
  'Show supplier consolidation opportunities',
  'Show me LEAsheville R&D spending by account',
  'What is TIG-Sensor spending on Professional Services?',
  'Compare Selling & Marketing across entities',
  'Show Natural Gas utilities spend for all Asheville plants',
  'Break down IT spending by cost center in LEAsheville',
  'What are the top accounts in Manufacturing Overhead for TIG-Sensor?',
  'Show quarterly Professional Services trend for R&D cost group',
  'Which cost centers in LEAsheville have highest YoY growth?',
  'Compare office supplies vs equipment maintenance spending'
];

async function testQuery(query, index) {
  const sessionId = `fast-test-${Date.now()}-${index}`;
  
  try {
    const response = await fetch('http://localhost:5000/api/chat/analyst', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: query,
        sessionId,
        persona: 'Pro'
      })
    });

    if (!response.ok) {
      return { success: false, hasData: false, error: `HTTP ${response.status}` };
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let hasData = false;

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
          if (data.type === 'data' && data.preview && data.preview.length > 0) {
            hasData = true;
          }
        } catch (e) {}
      }
    }

    return { success: true, hasData };
  } catch (error) {
    return { success: false, hasData: false, error: error.message };
  }
}

async function runTests() {
  console.log('='.repeat(80));
  console.log('FAST 50-QUERY TEST');
  console.log('='.repeat(80));
  console.log('');
  
  let executed = 0;
  let withData = 0;
  let failed = 0;
  
  for (let i = 0; i < QUERIES.length; i++) {
    const result = await testQuery(QUERIES[i], i + 1);
    
    if (result.success) {
      executed++;
      if (result.hasData) {
        withData++;
        process.stdout.write('✓');
      } else {
        process.stdout.write('○');
      }
    } else {
      failed++;
      process.stdout.write('✗');
    }
    
    if ((i + 1) % 10 === 0) {
      process.stdout.write(` (${i + 1})\n`);
    }
    
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  
  console.log('\n');
  console.log('='.repeat(80));
  console.log('RESULTS');
  console.log('='.repeat(80));
  console.log(`Total Queries: ${QUERIES.length}`);
  console.log(`Executed Successfully: ${executed}/${QUERIES.length} (${(executed/QUERIES.length*100).toFixed(1)}%)`);
  console.log(`Returned Data: ${withData}/${QUERIES.length} (${(withData/QUERIES.length*100).toFixed(1)}%)`);
  console.log(`Failed: ${failed}/${QUERIES.length} (${(failed/QUERIES.length*100).toFixed(1)}%)`);
  console.log('');
  console.log('Legend: ✓=data returned, ○=no data, ✗=failed');
}

runTests().catch(console.error);
