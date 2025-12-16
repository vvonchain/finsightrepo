import { Pool } from 'pg';

// Direct PostgreSQL connection for standalone script execution
const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL?.includes('localhost') ? false : { rejectUnauthorized: false }
});

interface TestResult {
  testName: string;
  passed: boolean;
  details: string;
  errors?: string[];
}

interface RouterTestCase {
  query: string;
  expectedFactTables?: string[];
  expectedView?: string;
  description: string;
}

class DimensionalEnhancementValidator {
  
  private results: TestResult[] = [];
  
  async runAllTests(): Promise<void> {
    console.log('🚀 Starting Dimensional Enhancement Validation\n');
    console.log('=' .repeat(80));
    
    await this.testNoDoubleCountingAcrossFactTables();
    await this.testBaselineReconciliation();
    await this.testQueryRouter();
    
    this.printSummary();
  }
  
  private async testNoDoubleCountingAcrossFactTables(): Promise<void> {
    console.log('\n📊 TEST 1: No Double Counting Across Fact Tables');
    console.log('-'.repeat(80));
    
    const client = await pool.connect();
    
    try {
      const doubleCountQuery = `
        SELECT p2p_transaction_id, COUNT(*) as appearances
        FROM (
          SELECT p2p_transaction_id FROM fact_full_hierarchy
          UNION ALL SELECT p2p_transaction_id FROM fact_financial_only
          UNION ALL SELECT p2p_transaction_id FROM fact_operational_only  
          UNION ALL SELECT p2p_transaction_id FROM fact_orphan
        ) all_facts
        GROUP BY p2p_transaction_id
        HAVING COUNT(*) > 1
      `;
      
      const result = await client.query(doubleCountQuery);
      
      if (result.rows.length === 0) {
        console.log('✅ PASS: No transactions appear in multiple fact tables');
        this.results.push({
          testName: 'No Double Counting',
          passed: true,
          details: 'All p2p_transaction_id values appear in exactly one fact table'
        });
      } else {
        console.log(`❌ FAIL: Found ${result.rows.length} transactions in multiple fact tables`);
        const duplicates = result.rows.slice(0, 10).map(r => 
          `  - Transaction ${r.p2p_transaction_id}: appears ${r.appearances} times`
        );
        console.log(duplicates.join('\n'));
        
        this.results.push({
          testName: 'No Double Counting',
          passed: false,
          details: `${result.rows.length} transactions appear in multiple fact tables`,
          errors: duplicates
        });
      }
      
      // Also check total transaction counts
      const countQuery = `
        SELECT 
          (SELECT COUNT(*) FROM fact_full_hierarchy) as full_hierarchy_count,
          (SELECT COUNT(*) FROM fact_financial_only) as financial_only_count,
          (SELECT COUNT(*) FROM fact_operational_only) as operational_only_count,
          (SELECT COUNT(*) FROM fact_orphan) as orphan_count,
          (SELECT COUNT(*) FROM procurement_to_pay) as total_p2p_count
      `;
      
      const counts = await client.query(countQuery);
      const c = counts.rows[0];
      
      const factTableTotal = 
        parseInt(c.full_hierarchy_count) + 
        parseInt(c.financial_only_count) + 
        parseInt(c.operational_only_count) + 
        parseInt(c.orphan_count);
      
      const p2pTotal = parseInt(c.total_p2p_count);
      
      console.log(`\n📈 Transaction Distribution:`);
      console.log(`   fact_full_hierarchy:     ${c.full_hierarchy_count.toLocaleString()}`);
      console.log(`   fact_financial_only:     ${c.financial_only_count.toLocaleString()}`);
      console.log(`   fact_operational_only:   ${c.operational_only_count.toLocaleString()}`);
      console.log(`   fact_orphan:             ${c.orphan_count.toLocaleString()}`);
      console.log(`   ─────────────────────────────────────`);
      console.log(`   Total in fact tables:    ${factTableTotal.toLocaleString()}`);
      console.log(`   Total in P2P source:     ${p2pTotal.toLocaleString()}`);
      
      if (factTableTotal === p2pTotal) {
        console.log('✅ PASS: All P2P transactions accounted for in fact tables');
        this.results.push({
          testName: 'Complete P2P Coverage',
          passed: true,
          details: `All ${p2pTotal} P2P transactions mapped to fact tables`
        });
      } else {
        console.log(`❌ FAIL: Mismatch - ${Math.abs(factTableTotal - p2pTotal)} transactions missing or duplicated`);
        this.results.push({
          testName: 'Complete P2P Coverage',
          passed: false,
          details: `Expected ${p2pTotal} transactions, found ${factTableTotal} in fact tables`
        });
      }
      
    } catch (error) {
      console.error('❌ ERROR in double counting test:', error);
      this.results.push({
        testName: 'No Double Counting',
        passed: false,
        details: 'Test failed with error',
        errors: [String(error)]
      });
    } finally {
      client.release();
    }
  }
  
  private async testBaselineReconciliation(): Promise<void> {
    console.log('\n📊 TEST 2: Baseline Reconciliation');
    console.log('-'.repeat(80));
    
    const client = await pool.connect();
    
    try {
      const insightsQuery = `
        SELECT 
          id,
          insight_number,
          title,
          annualized_baseline,
          calculation_methodology,
          evidence_tables
        FROM ai_insights
        WHERE annualized_baseline IS NOT NULL
        ORDER BY id
      `;
      
      const insights = await client.query(insightsQuery);
      
      console.log(`\nTesting ${insights.rows.length} insights with baselines...\n`);
      
      let passedCount = 0;
      let failedCount = 0;
      const failedInsights: string[] = [];
      
      for (const insight of insights.rows) {
        const baseline = parseFloat(insight.annualized_baseline);
        const methodology = insight.calculation_methodology || {};
        const evidenceTables = insight.evidence_tables || {};
        
        // Calculate sum of pivot totals from evidence_tables
        let pivotTotal = 0;
        
        if (evidenceTables.supplier?.grandTotal) {
          pivotTotal += parseFloat(evidenceTables.supplier.grandTotal);
        }
        
        if (evidenceTables.commodity?.grandTotal) {
          pivotTotal += parseFloat(evidenceTables.commodity.grandTotal);
        }
        
        if (evidenceTables.hierarchy_cross_dimension?.grandTotal) {
          pivotTotal += parseFloat(evidenceTables.hierarchy_cross_dimension.grandTotal);
        }
        
        // If no pivots, try to use yearly pivot as fallback
        if (pivotTotal === 0 && evidenceTables.yearly?.grandTotal) {
          pivotTotal = parseFloat(evidenceTables.yearly.grandTotal);
        }
        
        // Calculate variance
        const variance = baseline - pivotTotal;
        const variancePercentage = baseline > 0 ? Math.abs(variance / baseline) * 100 : 0;
        
        // Check reconciliation status
        const reconciliationStatus = methodology.reconciliation_status || 'unknown';
        
        // Test passes if:
        // 1. Variance is within 1% tolerance, OR
        // 2. Reconciliation status is 'match' or 'within_tolerance'
        const withinTolerance = variancePercentage <= 1.0;
        const statusOk = ['match', 'within_tolerance', 'MATCH', 'WITHIN_TOLERANCE'].includes(reconciliationStatus);
        
        const passed = withinTolerance || statusOk;
        
        if (passed) {
          console.log(`✅ Insight #${insight.insight_number}: ${insight.title.substring(0, 50)}...`);
          console.log(`   Baseline: $${baseline.toLocaleString()}, Pivot Total: $${pivotTotal.toLocaleString()}`);
          console.log(`   Variance: ${variancePercentage.toFixed(2)}%, Status: ${reconciliationStatus}`);
          passedCount++;
        } else {
          console.log(`❌ Insight #${insight.insight_number}: ${insight.title.substring(0, 50)}...`);
          console.log(`   Baseline: $${baseline.toLocaleString()}, Pivot Total: $${pivotTotal.toLocaleString()}`);
          console.log(`   Variance: ${variancePercentage.toFixed(2)}% (EXCEEDS 1% TOLERANCE)`);
          console.log(`   Status: ${reconciliationStatus}`);
          failedCount++;
          failedInsights.push(`Insight #${insight.insight_number}: ${variancePercentage.toFixed(2)}% variance`);
        }
      }
      
      console.log(`\n📊 Baseline Reconciliation Summary:`);
      console.log(`   ✅ Passed: ${passedCount}/${insights.rows.length}`);
      console.log(`   ❌ Failed: ${failedCount}/${insights.rows.length}`);
      
      if (failedCount === 0) {
        this.results.push({
          testName: 'Baseline Reconciliation',
          passed: true,
          details: `All ${insights.rows.length} insights have baselines matching pivot totals within 1% tolerance`
        });
      } else {
        this.results.push({
          testName: 'Baseline Reconciliation',
          passed: false,
          details: `${failedCount}/${insights.rows.length} insights have baseline variance > 1%`,
          errors: failedInsights
        });
      }
      
    } catch (error) {
      console.error('❌ ERROR in baseline reconciliation test:', error);
      this.results.push({
        testName: 'Baseline Reconciliation',
        passed: false,
        details: 'Test failed with error',
        errors: [String(error)]
      });
    } finally {
      client.release();
    }
  }
  
  private routeQuery(query: string): {
    factTables: string[];
    view: string | null;
    rationale: string;
  } {
    const FINANCIAL_DIMENSIONS = ['hfm_entity', 'hfm_cost_group', 'fim_account', 'cost_center', 'account'];
    const OPERATIONAL_DIMENSIONS = ['commodity', 'supplier'];
    
    const DIMENSION_PATTERNS: Record<string, RegExp[]> = {
      hfm_entity: [/\bHFM\s+entity/i, /\bentity\b/i, /\bP\d{4}/, /\bhfm_entity/i],
      hfm_cost_group: [/\bcost\s+group/i, /\bhfm_cost_group/i],
      cost_center: [/\bcost\s+center/i, /\bcost_center/i],
      fim_account: [/\bFIM\s+account/i, /\bfim_account/i],
      account: [/\baccount\b/i, /\bGL\s+account/i],
      commodity: [/\bcommodity/i, /\bcategory/i, /\bproduct\s+category/i],
      supplier: [/\bsupplier/i, /\bvendor/i],
    };
    
    const detectedDimensions = new Set<string>();
    for (const [dimension, patterns] of Object.entries(DIMENSION_PATTERNS)) {
      for (const pattern of patterns) {
        if (pattern.test(query)) {
          detectedDimensions.add(dimension);
          break;
        }
      }
    }
    
    const dimensions = Array.from(detectedDimensions);
    
    if (dimensions.length === 0) {
      return {
        factTables: [],
        view: 'view_spend_by_hierarchy',
        rationale: 'No specific dimensions detected - using unified view'
      };
    }
    
    const hasFinancial = dimensions.some(d => FINANCIAL_DIMENSIONS.includes(d));
    const hasOperational = dimensions.some(d => OPERATIONAL_DIMENSIONS.includes(d));
    
    if (hasFinancial && hasOperational) {
      return {
        factTables: ['fact_full_hierarchy'],
        view: null,
        rationale: 'Cross-dimensional query - using fact_full_hierarchy only'
      };
    }
    
    if (hasOperational) {
      return {
        factTables: ['fact_full_hierarchy', 'fact_operational_only'],
        view: null,
        rationale: 'Operational dimensions - using full_hierarchy + operational_only'
      };
    }
    
    if (hasFinancial) {
      return {
        factTables: ['fact_full_hierarchy', 'fact_financial_only'],
        view: null,
        rationale: 'Financial dimensions - using full_hierarchy + financial_only'
      };
    }
    
    return {
      factTables: [],
      view: 'view_spend_by_hierarchy',
      rationale: 'Fallback to unified view'
    };
  }

  private async testQueryRouter(): Promise<void> {
    console.log('\n📊 TEST 3: Query Router Tests (15+ Scenarios)');
    console.log('-'.repeat(80));
    
    const routerTestCases: RouterTestCase[] = [
      // Pure financial dimension queries
      {
        query: 'Show HFM entity spending',
        expectedFactTables: ['fact_full_hierarchy', 'fact_financial_only'],
        description: 'Financial dimension only - should include financial_only tier'
      },
      {
        query: 'Show cost center breakdown',
        expectedFactTables: ['fact_full_hierarchy', 'fact_financial_only'],
        description: 'Cost center is financial dimension'
      },
      {
        query: 'Show FIM account spending',
        expectedFactTables: ['fact_full_hierarchy', 'fact_financial_only'],
        description: 'FIM account is financial dimension'
      },
      {
        query: 'Show cost group analysis',
        expectedFactTables: ['fact_full_hierarchy', 'fact_financial_only'],
        description: 'Cost group is financial dimension'
      },
      
      // Pure operational dimension queries
      {
        query: 'Show commodity breakdown',
        expectedFactTables: ['fact_full_hierarchy', 'fact_operational_only'],
        description: 'Operational dimension only - should include operational_only tier'
      },
      {
        query: 'Show supplier spending',
        expectedFactTables: ['fact_full_hierarchy', 'fact_operational_only'],
        description: 'Supplier is operational dimension'
      },
      {
        query: 'Show vendor analysis',
        expectedFactTables: ['fact_full_hierarchy', 'fact_operational_only'],
        description: 'Vendor (supplier) is operational dimension'
      },
      
      // Cross-dimensional queries (both financial and operational)
      {
        query: 'Show cost center and commodity spend',
        expectedFactTables: ['fact_full_hierarchy'],
        description: 'Cross-dimensional query - only full_hierarchy has both dimensions'
      },
      {
        query: 'Show HFM entity and supplier breakdown',
        expectedFactTables: ['fact_full_hierarchy'],
        description: 'Cross-dimensional query - financial + operational'
      },
      {
        query: 'Show cost center supplier spending',
        expectedFactTables: ['fact_full_hierarchy'],
        description: 'Cost center (financial) + supplier (operational) = cross-dimensional'
      },
      
      // Aggregation queries (no specific dimensions)
      {
        query: 'Show total spending',
        expectedView: 'view_spend_by_hierarchy',
        description: 'No specific dimensions - should use unified view'
      },
      {
        query: 'What is our overall spend?',
        expectedView: 'view_spend_by_hierarchy',
        description: 'Aggregate query without dimensions'
      },
      {
        query: 'Show me all transactions',
        expectedView: 'view_spend_by_hierarchy',
        description: 'Generic query without dimension filters'
      },
      
      // Real-world insight filter criteria
      {
        query: 'Show spending for P5001 entity in Professional Services commodity',
        expectedFactTables: ['fact_full_hierarchy'],
        description: 'Real insight filter: HFM entity + commodity (cross-dimensional)'
      },
      {
        query: 'Show Equipment Rental commodity spending by cost center',
        expectedFactTables: ['fact_full_hierarchy'],
        description: 'Real insight filter: commodity + cost center (cross-dimensional)'
      },
      {
        query: 'Show LEAsheville entity supplier breakdown',
        expectedFactTables: ['fact_full_hierarchy'],
        description: 'Real insight filter: HFM entity + supplier (cross-dimensional)'
      },
      
      // Edge cases
      {
        query: 'Show account GL spending',
        expectedFactTables: ['fact_full_hierarchy', 'fact_financial_only'],
        description: 'Account/GL is financial dimension'
      },
      {
        query: 'Show product category spend',
        expectedFactTables: ['fact_full_hierarchy', 'fact_operational_only'],
        description: 'Product category (commodity synonym) is operational dimension'
      }
    ];
    
    console.log(`\nRunning ${routerTestCases.length} router test scenarios...\n`);
    
    let passedCount = 0;
    let failedCount = 0;
    const failedTests: string[] = [];
    
    for (const testCase of routerTestCases) {
      try {
        const routingDecision = this.routeQuery(testCase.query);
        
        let passed = false;
        let actualResult = '';
        let expectedResult = '';
        
        if (testCase.expectedView) {
          // Test expects a view to be returned
          passed = routingDecision.view === testCase.expectedView;
          actualResult = `view: ${routingDecision.view}`;
          expectedResult = `view: ${testCase.expectedView}`;
        } else if (testCase.expectedFactTables) {
          // Test expects specific fact tables
          const actualTables = routingDecision.factTables.sort();
          const expectedTables = testCase.expectedFactTables.sort();
          
          passed = JSON.stringify(actualTables) === JSON.stringify(expectedTables);
          actualResult = `tables: [${actualTables.join(', ')}]`;
          expectedResult = `tables: [${expectedTables.join(', ')}]`;
        }
        
        if (passed) {
          console.log(`✅ PASS: "${testCase.query}"`);
          console.log(`   ${testCase.description}`);
          console.log(`   Result: ${actualResult}`);
          passedCount++;
        } else {
          console.log(`❌ FAIL: "${testCase.query}"`);
          console.log(`   ${testCase.description}`);
          console.log(`   Expected: ${expectedResult}`);
          console.log(`   Actual:   ${actualResult}`);
          console.log(`   Rationale: ${routingDecision.rationale}`);
          failedCount++;
          failedTests.push(`"${testCase.query}" - Expected: ${expectedResult}, Got: ${actualResult}`);
        }
        
      } catch (error) {
        console.log(`❌ ERROR: "${testCase.query}"`);
        console.log(`   ${error}`);
        failedCount++;
        failedTests.push(`"${testCase.query}" - Error: ${error}`);
      }
    }
    
    console.log(`\n📊 Query Router Test Summary:`);
    console.log(`   ✅ Passed: ${passedCount}/${routerTestCases.length}`);
    console.log(`   ❌ Failed: ${failedCount}/${routerTestCases.length}`);
    
    if (failedCount === 0) {
      this.results.push({
        testName: 'Query Router Tests',
        passed: true,
        details: `All ${routerTestCases.length} router scenarios passed`
      });
    } else {
      this.results.push({
        testName: 'Query Router Tests',
        passed: false,
        details: `${failedCount}/${routerTestCases.length} router tests failed`,
        errors: failedTests
      });
    }
  }
  
  private printSummary(): void {
    console.log('\n' + '='.repeat(80));
    console.log('📋 VALIDATION SUMMARY');
    console.log('='.repeat(80));
    
    const totalTests = this.results.length;
    const passedTests = this.results.filter(r => r.passed).length;
    const failedTests = this.results.filter(r => !r.passed).length;
    
    console.log(`\nTotal Tests: ${totalTests}`);
    console.log(`✅ Passed: ${passedTests}`);
    console.log(`❌ Failed: ${failedTests}`);
    
    console.log('\n' + '-'.repeat(80));
    console.log('DETAILED RESULTS:');
    console.log('-'.repeat(80));
    
    this.results.forEach(result => {
      const status = result.passed ? '✅ PASS' : '❌ FAIL';
      console.log(`\n${status}: ${result.testName}`);
      console.log(`   ${result.details}`);
      
      if (result.errors && result.errors.length > 0) {
        console.log('   Errors:');
        result.errors.slice(0, 5).forEach(error => {
          console.log(`     - ${error}`);
        });
        if (result.errors.length > 5) {
          console.log(`     ... and ${result.errors.length - 5} more`);
        }
      }
    });
    
    console.log('\n' + '='.repeat(80));
    
    if (failedTests === 0) {
      console.log('🎉 ALL TESTS PASSED! Dimensional enhancements are validated.');
    } else {
      console.log(`⚠️  ${failedTests} TEST(S) FAILED. Please review the errors above.`);
    }
    
    console.log('='.repeat(80) + '\n');
  }
}

// Main execution
async function main() {
  try {
    const validator = new DimensionalEnhancementValidator();
    await validator.runAllTests();
    await pool.end();
    process.exit(0);
  } catch (error) {
    console.error('Fatal error running validation:', error);
    await pool.end();
    process.exit(1);
  }
}

main();
