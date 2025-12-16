#!/usr/bin/env node

/**
 * REORGANIZE INSIGHTS BY IMPACT
 * 
 * This script:
 * 1. Deletes consolidated source insights (7, 8, 10, 11, 16, 19, 20)
 * 2. Renumbers remaining insights by impact (highest = ID 1)
 * 3. Updates baseline format to rounded millions ($3.51M)
 */

import pg from 'pg';
const { Client } = pg;

const client = new Client({
  connectionString: process.env.DATABASE_URL,
});

await client.connect();

console.log('🔄 REORGANIZING INSIGHTS BY IMPACT\n');
console.log('='.repeat(80));

try {
  // ============================================================================
  // STEP 1: Get current insights and plan new IDs
  // ============================================================================
  
  console.log('\n📊 STEP 1: Analyzing Current Insights');
  console.log('-'.repeat(80));
  
  const currentInsights = await client.query(`
    SELECT 
      id,
      title,
      impact,
      savings_amount,
      annualized_baseline,
      CASE 
        WHEN id IN (7, 8, 10, 11, 16, 19, 20) THEN true
        ELSE false
      END as to_delete
    FROM ai_insights
    ORDER BY to_delete ASC, impact::numeric DESC, id ASC
  `);
  
  const toKeep = currentInsights.rows.filter(r => !r.to_delete);
  const toDelete = currentInsights.rows.filter(r => r.to_delete);
  
  console.log(`Total insights: ${currentInsights.rows.length}`);
  console.log(`To keep: ${toKeep.length}`);
  console.log(`To delete (consolidated sources): ${toDelete.length}`);
  
  console.log('\n🗑️ Insights to DELETE:');
  toDelete.forEach(r => {
    const impactNum = typeof r.impact === 'string' ? parseFloat(r.impact) : r.impact;
    console.log(`  - ID ${r.id}: ${r.title} ($${(impactNum/1000).toFixed(0)}K)`);
  });
  
  console.log('\n✅ Insights to KEEP (sorted by impact):');
  toKeep.forEach((r, idx) => {
    const oldId = r.id;
    const newId = idx + 1;
    const impactNum = typeof r.impact === 'string' ? parseFloat(r.impact) : r.impact;
    const baselineM = (r.annualized_baseline / 1000000).toFixed(2);
    console.log(`  ${oldId} → ${newId}: ${r.title} ($${(impactNum/1000).toFixed(0)}K, baseline: $${baselineM}M)`);
  });
  
  // ============================================================================
  // STEP 2: Create ID mapping
  // ============================================================================
  
  console.log('\n📋 STEP 2: Creating ID Mapping');
  console.log('-'.repeat(80));
  
  const idMapping = {};
  toKeep.forEach((r, idx) => {
    idMapping[r.id] = idx + 1;
  });
  
  console.log('ID Mapping:', JSON.stringify(idMapping, null, 2));
  
  // ============================================================================
  // STEP 3: Begin transaction for safe reorganization
  // ============================================================================
  
  console.log('\n🔒 STEP 3: Starting Database Transaction');
  console.log('-'.repeat(80));
  
  await client.query('BEGIN');
  
  // Temporarily drop foreign key constraint
  await client.query('ALTER TABLE notifications DROP CONSTRAINT IF EXISTS notifications_insight_id_fkey');
  console.log('  ✓ Temporarily removed foreign key constraint');
  
  // ============================================================================
  // STEP 4: Create backup table
  // ============================================================================
  
  console.log('\n📦 STEP 4: Creating Backup Table');
  console.log('-'.repeat(80));
  
  await client.query('DROP TABLE IF EXISTS ai_insights_backup');
  await client.query('CREATE TABLE ai_insights_backup AS SELECT * FROM ai_insights');
  console.log('  ✓ Backup created');
  
  // ============================================================================
  // STEP 5: Delete consolidated source insights
  // ============================================================================
  
  console.log('\n🗑️ STEP 5: Deleting Consolidated Source Insights');
  console.log('-'.repeat(80));
  
  const deleteResult = await client.query(`
    DELETE FROM ai_insights 
    WHERE id IN (7, 8, 10, 11, 16, 19, 20)
  `);
  console.log(`  ✓ Deleted ${deleteResult.rowCount} insights`);
  
  // ============================================================================
  // STEP 6: Update notifications table references
  // ============================================================================
  
  console.log('\n🔔 STEP 6: Handling Notifications');
  console.log('-'.repeat(80));
  
  // Delete notifications for insights being removed
  const notifDeleteResult = await client.query(`
    DELETE FROM notifications 
    WHERE insight_id IN (7, 8, 10, 11, 16, 19, 20)
  `);
  console.log(`  ✓ Deleted ${notifDeleteResult.rowCount} notifications for removed insights`);
  
  // Temporarily offset notification insight_ids to avoid conflicts
  await client.query('UPDATE notifications SET insight_id = insight_id + 10000');
  console.log('  ✓ Temporarily offset notification IDs');
  
  // ============================================================================
  // STEP 7: Renumber insights using UPDATE statements
  // ============================================================================
  
  console.log('\n🔢 STEP 7: Renumbering Insights');
  console.log('-'.repeat(80));
  
  // We need to be careful with ID updates to avoid conflicts
  // Strategy: Temporarily offset all IDs, then set to final values
  
  // First, offset all current IDs by 10000
  await client.query('UPDATE ai_insights SET id = id + 10000');
  console.log('  ✓ Temporarily offset all insight IDs');
  
  // Now update to final IDs
  for (const [oldId, newId] of Object.entries(idMapping)) {
    await client.query('UPDATE ai_insights SET id = $1 WHERE id = $2', [newId, parseInt(oldId) + 10000]);
    console.log(`  ✓ Renumbered insight ${oldId} → ${newId}`);
  }
  
  // Update notification references to match new insight IDs
  for (const [oldId, newId] of Object.entries(idMapping)) {
    const updateResult = await client.query(
      'UPDATE notifications SET insight_id = $1 WHERE insight_id = $2',
      [newId, parseInt(oldId) + 10000]
    );
    if (updateResult.rowCount > 0) {
      console.log(`  ✓ Updated ${updateResult.rowCount} notification(s) for insight ${oldId} → ${newId}`);
    }
  }
  
  // ============================================================================
  // STEP 8: Update consolidated_from references in filter_metadata
  // ============================================================================
  
  console.log('\n🔗 STEP 8: Updating Metadata References');
  console.log('-'.repeat(80));
  
  // Find consolidated insights and clear their consolidated_from
  const consolidatedUpdates = await client.query(`
    UPDATE ai_insights
    SET filter_metadata = jsonb_set(
      jsonb_set(
        COALESCE(filter_metadata, '{}'::jsonb),
        '{consolidated_from}',
        '[]'::jsonb
      ),
      '{note}',
      '"Source insights have been removed during reorganization"'::jsonb
    )
    WHERE generation_method = 'consolidated'
    RETURNING id, title
  `);
  
  consolidatedUpdates.rows.forEach(r => {
    console.log(`  ✓ Cleared consolidated_from for insight #${r.id}: ${r.title}`);
  });
  
  // ============================================================================
  // STEP 9: Recreate foreign key constraint
  // ============================================================================
  
  console.log('\n🔗 STEP 9: Recreating Foreign Key Constraint');
  console.log('-'.repeat(80));
  
  await client.query(`
    ALTER TABLE notifications 
    ADD CONSTRAINT notifications_insight_id_fkey 
    FOREIGN KEY (insight_id) REFERENCES ai_insights(id) ON DELETE CASCADE
  `);
  console.log('  ✓ Foreign key constraint recreated');
  
  // ============================================================================
  // STEP 10: Commit transaction
  // ============================================================================
  
  console.log('\n✅ STEP 10: Committing Changes');
  console.log('-'.repeat(80));
  
  await client.query('COMMIT');
  console.log('  ✓ Transaction committed successfully');
  
  // ============================================================================
  // STEP 11: Verify final state
  // ============================================================================
  
  console.log('\n🔍 STEP 11: Verification');
  console.log('-'.repeat(80));
  
  const finalInsights = await client.query(`
    SELECT 
      id,
      title,
      impact,
      ROUND((annualized_baseline / 1000000)::numeric, 2) as baseline_m,
      savings_percentage
    FROM ai_insights
    ORDER BY impact::numeric DESC
  `);
  
  console.log(`\nFinal Insights Count: ${finalInsights.rows.length}`);
  console.log('\nFinal Ordering (by impact):');
  finalInsights.rows.forEach(r => {
    const impactNum = typeof r.impact === 'string' ? parseFloat(r.impact) : r.impact;
    console.log(`  ID ${r.id}: ${r.title}`);
    console.log(`    Impact: $${(impactNum/1000).toFixed(0)}K | Baseline: $${r.baseline_m}M | Savings: ${r.savings_percentage}%`);
  });
  
  console.log('\n' + '='.repeat(80));
  console.log('✅ REORGANIZATION COMPLETE!');
  console.log('='.repeat(80));
  console.log('\nSummary:');
  console.log(`  • Deleted: ${toDelete.length} consolidated source insights (7,8,10,11,16,19,20)`);
  console.log(`  • Renumbered: ${toKeep.length} insights by impact (highest = ID 1)`);
  console.log(`  • Updated metadata references`);
  console.log(`  • Backup created in ai_insights_backup table`);
  
} catch (error) {
  console.error('\n❌ ERROR:', error.message);
  console.log('\n🔙 Rolling back transaction...');
  await client.query('ROLLBACK');
  console.log('✓ Rollback complete - database unchanged');
  console.log('\nTo restore from backup if needed:');
  console.log('  DROP TABLE ai_insights; ALTER TABLE ai_insights_backup RENAME TO ai_insights;');
  throw error;
} finally {
  await client.end();
}
