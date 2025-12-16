import { SAMPLE_QUERIES } from '../lib/config/sample-queries';

async function testQueries() {
  console.log('Testing Sample Queries via /api/chat/analyst endpoint\n');
  console.log('='.repeat(60) + '\n');
  
  const results: { query: string; category: string; status: string; preview: string }[] = [];
  
  for (const sample of SAMPLE_QUERIES) {
    console.log(`Testing: "${sample.query}" (${sample.category})`);
    
    try {
      const response = await fetch('http://localhost:5000/api/chat/analyst', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messages: [{ role: 'user', content: sample.query }],
          model: 'gpt-4.1-mini',
          chatId: `test-${Date.now()}`,
          persona: 'pro'
        })
      });

      if (!response.ok) {
        results.push({
          query: sample.query,
          category: sample.category,
          status: `ERROR: ${response.status}`,
          preview: ''
        });
        console.log(`  ❌ Status: ${response.status}\n`);
        continue;
      }

      // Read the stream
      const text = await response.text();
      const lines = text.split('\n').filter(line => line.startsWith('0:'));
      let content = '';
      
      for (const line of lines) {
        try {
          const json = line.substring(2);
          const parsed = JSON.parse(json);
          if (typeof parsed === 'string') {
            content += parsed;
          }
        } catch {}
      }
      
      const preview = content.substring(0, 200).replace(/\n/g, ' ');
      const hasData = content.includes('SELECT') || content.includes('$') || content.includes('transaction');
      
      results.push({
        query: sample.query,
        category: sample.category,
        status: hasData ? '✅ SUCCESS' : '⚠️ NO DATA',
        preview
      });
      
      console.log(`  ${hasData ? '✅' : '⚠️'} Response preview: ${preview.substring(0, 100)}...\n`);
      
    } catch (error) {
      results.push({
        query: sample.query,
        category: sample.category,
        status: `ERROR: ${error}`,
        preview: ''
      });
      console.log(`  ❌ Error: ${error}\n`);
    }
  }
  
  console.log('\n' + '='.repeat(60));
  console.log('SUMMARY\n');
  
  for (const r of results) {
    console.log(`[${r.category}] "${r.query}"`);
    console.log(`  Status: ${r.status}`);
    if (r.preview) {
      console.log(`  Preview: ${r.preview.substring(0, 150)}...`);
    }
    console.log();
  }
  
  const successCount = results.filter(r => r.status.includes('SUCCESS')).length;
  console.log(`\nTotal: ${successCount}/${results.length} queries working`);
}

testQueries().catch(console.error);
