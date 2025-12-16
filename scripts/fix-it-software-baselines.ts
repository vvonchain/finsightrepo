/**
 * Fix IT Services Partnership and Software License Rationalization Baselines
 * Both insights had missing account/commodity filters, causing 10x inflated baselines
 */

import { Database } from '@/lib/database';

interface InsightFix {
  id: number;
  title: string;
  correctedBaseline: number;
  transactionCount: number;
  savingsPercentage: number;
  evidenceSql: string;
}

const IT_SERVICES_FIX: InsightFix = {
  id: 8,
  title: 'IT Services Partnership Strategy',
  correctedBaseline: 1928676.94,
  transactionCount: 89,
  savingsPercentage: 19,
  evidenceSql: `SELECT
      COALESCE(coupa_fiscal_year_number, baan_year) as fiscal_year,
      coupa_hfm_entity as hfm_entity,
      coupa_hfm_cost_group as hfm_cost_group,
      coupa_account,
      baan_commodity,
      COUNT(*) as transaction_count,
      SUM(
        CASE
          WHEN is_matched THEN COALESCE(baan_reporting_total, coupa_amount)
          ELSE COALESCE(baan_reporting_total, 0) + COALESCE(coupa_amount, 0)
        END
      ) as total_spend
    FROM procurement_to_pay
    WHERE coupa_hfm_entity LIKE 'LEAsheville%'
      AND COALESCE(coupa_fiscal_year_number, baan_year) IN (2024)
      AND (
        coupa_account ILIKE '%IT - Software%' OR
        coupa_account ILIKE '%IT - Hardware%' OR
        coupa_account ILIKE '%IT Consultant%' OR
        baan_commodity ILIKE '%IT Consultant Services%' OR
        baan_commodity ILIKE '%IT Hardware%'
      )
    GROUP BY COALESCE(coupa_fiscal_year_number, baan_year), coupa_hfm_entity, coupa_hfm_cost_group, coupa_account, baan_commodity
    ORDER BY fiscal_year DESC, total_spend DESC`
};

const SOFTWARE_LICENSE_FIX: InsightFix = {
  id: 10,
  title: 'Software License Rationalization',
  correctedBaseline: 1500703.22,
  transactionCount: 42,
  savingsPercentage: 24,
  evidenceSql: `SELECT
      COALESCE(coupa_fiscal_year_number, baan_year) as fiscal_year,
      coupa_hfm_entity as hfm_entity,
      coupa_hfm_cost_group as hfm_cost_group,
      coupa_account,
      baan_commodity,
      COUNT(*) as transaction_count,
      SUM(
        CASE
          WHEN is_matched THEN COALESCE(baan_reporting_total, coupa_amount)
          ELSE COALESCE(baan_reporting_total, 0) + COALESCE(coupa_amount, 0)
        END
      ) as total_spend
    FROM procurement_to_pay
    WHERE coupa_hfm_entity LIKE 'LEAsheville%'
      AND COALESCE(coupa_fiscal_year_number, baan_year) IN (2024)
      AND (
        coupa_account ILIKE '%Software%' OR
        baan_commodity ILIKE '%Software%' OR
        baan_commodity ILIKE '%Application Software%'
      )
    GROUP BY COALESCE(coupa_fiscal_year_number, baan_year), coupa_hfm_entity, coupa_hfm_cost_group, coupa_account, baan_commodity
    ORDER BY fiscal_year DESC, total_spend DESC`
};

async function fixInsightBaseline(fix: InsightFix) {
  console.log(`\n🔧 Fixing: ${fix.title}`);
  console.log(`   ID: ${fix.id}`);
  console.log(`   Corrected Baseline: $${(fix.correctedBaseline / 1000000).toFixed(2)}M`);
  console.log(`   Transactions: ${fix.transactionCount}`);
  console.log(`   Savings %: ${fix.savingsPercentage}%`);

  // Calculate new savings amounts
  const newSavingsAmount = Math.round((fix.correctedBaseline * fix.savingsPercentage / 100) * 100) / 100;
  const newLowerBound = Math.round((fix.correctedBaseline * (fix.savingsPercentage - 1) / 100) * 100) / 100;
  const newUpperBound = Math.round((fix.correctedBaseline * (fix.savingsPercentage + 1) / 100) * 100) / 100;

  console.log(`   New Savings Amount: $${(newSavingsAmount / 1000).toFixed(1)}K`);

  // Update the insight with corrected values
  const updateQuery = `
    UPDATE ai_insights
    SET 
      annualized_baseline = $1,
      savings_amount = $2,
      savings_lower_bound = $3,
      savings_upper_bound = $4,
      evidence_sql = $5,
      updated_at = NOW()
    WHERE id = $6
    RETURNING id, title, annualized_baseline, savings_amount;
  `;

  const result = await Database.query(updateQuery, [
    fix.correctedBaseline,
    newSavingsAmount,
    newLowerBound,
    newUpperBound,
    fix.evidenceSql,
    fix.id
  ]);

  console.log(`   ✅ Updated:`, result.rows[0]);
  return result.rows[0];
}

async function main() {
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('🔧 IT Services & Software License Baseline Correction');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  try {
    // Fix both insights
    await fixInsightBaseline(IT_SERVICES_FIX);
    await fixInsightBaseline(SOFTWARE_LICENSE_FIX);

    // Verify total platform baseline after fix
    const totalQuery = `
      SELECT 
        COUNT(*) as insight_count,
        SUM(annualized_baseline) as total_baseline,
        SUM(savings_amount) as total_savings
      FROM ai_insights
      WHERE status = 'active';
    `;
    
    const totalResult = await Database.query(totalQuery);
    const { insight_count, total_baseline, total_savings } = totalResult.rows[0];

    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('✅ CORRECTION COMPLETE');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`\n📊 Platform Totals (${insight_count} active insights):`);
    console.log(`   Total Baseline: $${(parseFloat(total_baseline) / 1000000).toFixed(2)}M`);
    console.log(`   Total Savings: $${(parseFloat(total_savings) / 1000000).toFixed(2)}M`);
    console.log('\n✅ Both insights now have correct account/commodity filters applied');
    console.log('✅ Baselines reduced from $18.9M to correct values (~$1.5-1.9M each)');
    console.log('✅ Savings amounts recalculated based on corrected baselines\n');

  } catch (error) {
    console.error('❌ Error fixing baselines:', error);
    throw error;
  } finally {
    await Database.end();
  }
}

main();
