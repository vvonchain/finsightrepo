import pkg from 'pg';
const { Client } = pkg;

const client = new Client({
  connectionString: process.env.DATABASE_URL,
});

await client.connect();

async function regenerateAllEvidence() {
  console.log('🔄 Starting evidence regeneration for all insights...\n');

  const result = await client.query(
    `SELECT id, title, baseline_time_period 
     FROM ai_insights 
     WHERE status = 'approved'
     ORDER BY id ASC`
  );

  const insights = result.rows;
  console.log(`Found ${insights.length} insights to process\n`);

  const insightIds = insights.map(i => i.id);
  
  console.log(`Calling /api/insights/regenerate-evidence with ${insightIds.length} insights...`);
  console.log(`Insight IDs: ${insightIds.join(', ')}\n`);
  
  // Always use localhost since script runs on same machine as server
  const baseUrl = 'http://127.0.0.1:5000';
  
  const response = await fetch(`${baseUrl}/api/insights/regenerate-evidence`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      insightIds,
      threshold: 50
    })
  });
  
  if (!response.ok) {
    const error = await response.text();
    throw new Error(`API call failed: ${response.status} ${error}`);
  }
  
  const apiResult = await response.json();
  
  console.log('\n' + '='.repeat(80));
  console.log('📋 DETAILED RESULTS');
  console.log('='.repeat(80));
  
  const emptyEvidence = [];
  
  for (const item of apiResult.results) {
    const insight = insights.find(i => i.id === item.insightId);
    console.log(`\n${'─'.repeat(80)}`);
    console.log(`Insight #${item.insightId}: ${insight?.title || 'Unknown'}`);
    console.log(`Baseline: ${insight?.baseline_time_period || 'N/A'}`);
    console.log('─'.repeat(80));
    
    if (item.success) {
      const isEmpty = item.stats?.filteredRecordCount === 0;
      
      if (isEmpty) {
        console.log(`⚠️  EMPTY EVIDENCE (no matching data after filters)`);
        console.log(`   This is expected if filters are too restrictive`);
        emptyEvidence.push({
          id: item.insightId,
          title: insight?.title || 'Unknown'
        });
      } else {
        console.log(`✅ SUCCESS`);
        console.log(`   Original records: ${item.stats?.originalRecordCount || 0}`);
        console.log(`   Filtered records: ${item.stats?.filteredRecordCount || 0}`);
        console.log(`   Avg relevance score: ${item.stats?.avgRelevanceScore?.toFixed(1) || 'N/A'}`);
        console.log(`   Pivots generated: ${item.stats?.pivotsGenerated || 0}`);
      }
    } else {
      console.log(`❌ FAILED: ${item.error || 'Unknown error'}`);
    }
  }
  
  console.log('\n\n' + '='.repeat(80));
  console.log('📊 SUMMARY');
  console.log('='.repeat(80));
  
  const successful = apiResult.results.filter(r => r.success && r.stats?.filteredRecordCount > 0).length;
  const empty = emptyEvidence.length;
  const failed = apiResult.results.filter(r => !r.success).length;

  console.log(`\nTotal Insights: ${insights.length}`);
  console.log(`✅ Successful: ${successful}`);
  console.log(`⚠️  Empty Evidence: ${empty}`);
  console.log(`❌ Failed: ${failed}`);

  if (emptyEvidence.length > 0) {
    console.log('\n⚠️  Insights with Empty Evidence:');
    emptyEvidence.forEach(i => {
      console.log(`   - Insight #${i.id}: ${i.title}`);
    });
  }

  console.log('\n' + '='.repeat(80));
  console.log('✅ Evidence regeneration complete!');
  
  await client.end();
  process.exit(0);
}

regenerateAllEvidence().catch((error) => {
  console.error('❌ Fatal error:', error);
  client.end().finally(() => process.exit(1));
});
