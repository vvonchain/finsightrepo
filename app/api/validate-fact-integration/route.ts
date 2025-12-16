import { NextResponse } from 'next/server'
import { Database } from '@/lib/database'
// TODO: Consolidation - FactTableRouter service removed

interface ValidationResult {
  test: string
  status: 'pass' | 'fail'
  message: string
  duration_ms?: number
  data?: any
}

export async function GET() {
  const results: ValidationResult[] = []
  const startTime = Date.now()

  try {
    // Test 1: Fact Tables Exist
    const factTableTest = await testFactTablesExist()
    results.push(factTableTest)

    // Test 2: Dimension Tables Exist
    const dimensionTableTest = await testDimensionTablesExist()
    results.push(dimensionTableTest)

    // Test 3: FactTableRouter Basic Functionality
    const routerTest = await testFactTableRouter()
    results.push(routerTest)

    // Test 4: Dimension Joins Work
    const dimensionJoinTest = await testDimensionJoins()
    results.push(dimensionJoinTest)

    // Test 5: Semantic Embeddings Exist
    const embeddingsTest = await testSemanticEmbeddings()
    results.push(embeddingsTest)

    // Test 6: Graph Relationships Exist
    const graphTest = await testGraphRelationships()
    results.push(graphTest)

    // Test 7: Agent Query Execution (spend-agent)
    const spendAgentTest = await testSpendAgent()
    results.push(spendAgentTest)

    // Test 8: Agent Query Execution (commodity-agent)
    const commodityAgentTest = await testCommodityAgent()
    results.push(commodityAgentTest)

    // Test 9: Agent Query Execution (supplier-agent)
    const supplierAgentTest = await testSupplierAgent()
    results.push(supplierAgentTest)

    // Test 10: HFM Hierarchy Breadcrumbs
    const breadcrumbTest = await testHFMBreadcrumbs()
    results.push(breadcrumbTest)

    // Summary
    const totalTests = results.length
    const passedTests = results.filter(r => r.status === 'pass').length
    const failedTests = totalTests - passedTests
    const totalDuration = Date.now() - startTime

    return NextResponse.json({
      summary: {
        total: totalTests,
        passed: passedTests,
        failed: failedTests,
        success_rate: `${((passedTests / totalTests) * 100).toFixed(1)}%`,
        total_duration_ms: totalDuration
      },
      results,
      timestamp: new Date().toISOString()
    })
  } catch (error) {
    return NextResponse.json({
      error: 'Validation failed',
      message: error instanceof Error ? error.message : 'Unknown error',
      results
    }, { status: 500 })
  }
}

async function testFactTablesExist(): Promise<ValidationResult> {
  const start = Date.now()
  try {
    const tables = ['fact_full_hierarchy', 'fact_financial_only', 'fact_operational_only', 'fact_orphan']
    const counts: Record<string, number> = {}

    for (const table of tables) {
      const result = await Database.query(`SELECT COUNT(*) as count FROM ${table}`)
      counts[table] = parseInt(result.rows[0].count)
    }

    const allExist = Object.values(counts).every(c => c > 0)
    const totalRecords = Object.values(counts).reduce((a, b) => a + b, 0)

    return {
      test: 'Fact Tables Exist',
      status: allExist ? 'pass' : 'fail',
      message: allExist 
        ? `All 4 fact tables exist with ${totalRecords.toLocaleString()} total records`
        : 'Some fact tables are missing data',
      duration_ms: Date.now() - start,
      data: counts
    }
  } catch (error) {
    return {
      test: 'Fact Tables Exist',
      status: 'fail',
      message: error instanceof Error ? error.message : 'Unknown error',
      duration_ms: Date.now() - start
    }
  }
}

async function testDimensionTablesExist(): Promise<ValidationResult> {
  const start = Date.now()
  try {
    const dimensions = [
      'dim_hfm_entity',
      'dim_hfm_cost_group',
      'dim_fim_account',
      'dim_cost_center',
      'dim_account',
      'dim_commodity',
      'dim_supplier'
    ]
    const counts: Record<string, number> = {}

    for (const dim of dimensions) {
      const result = await Database.query(`SELECT COUNT(*) as count FROM ${dim}`)
      counts[dim] = parseInt(result.rows[0].count)
    }

    const allExist = Object.values(counts).every(c => c > 0)
    const totalRecords = Object.values(counts).reduce((a, b) => a + b, 0)

    return {
      test: 'Dimension Tables Exist',
      status: allExist ? 'pass' : 'fail',
      message: allExist 
        ? `All 7 dimension tables exist with ${totalRecords} total records`
        : 'Some dimension tables are missing data',
      duration_ms: Date.now() - start,
      data: counts
    }
  } catch (error) {
    return {
      test: 'Dimension Tables Exist',
      status: 'fail',
      message: error instanceof Error ? error.message : 'Unknown error',
      duration_ms: Date.now() - start
    }
  }
}

async function testFactTableRouter(): Promise<ValidationResult> {
  const start = Date.now()
  try {
    // TODO: Consolidation - service removed
    // const router = new FactTableRouter()
    // const fullHierarchyTable = router.selectTable(['hfm_entity', 'hfm_cost_group', 'cost_center'])
    // const financialTable = router.selectTable(['hfm_entity', 'hfm_cost_group'])
    // const operationalTable = router.selectTable(['commodity', 'supplier'])

    return {
      test: 'FactTableRouter Functionality',
      status: 'fail',
      message: 'FactTableRouter service removed during consolidation',
      duration_ms: Date.now() - start,
      data: {}
    }
  } catch (error) {
    return {
      test: 'FactTableRouter Functionality',
      status: 'fail',
      message: error instanceof Error ? error.message : 'Unknown error',
      duration_ms: Date.now() - start
    }
  }
}

async function testDimensionJoins(): Promise<ValidationResult> {
  const start = Date.now()
  try {
    // Test join between fact_full_hierarchy and dim_commodity
    const result = await Database.query(`
      SELECT 
        f.commodity,
        c.category,
        c.spend_classification,
        COUNT(*) as record_count
      FROM fact_full_hierarchy f
      LEFT JOIN dim_commodity c ON f.commodity = c.commodity_name
      WHERE c.spend_classification IS NOT NULL
      GROUP BY f.commodity, c.category, c.spend_classification
      LIMIT 5
    `)

    const success = result.rows.length > 0

    return {
      test: 'Dimension Joins',
      status: success ? 'pass' : 'fail',
      message: success 
        ? `Successfully joined fact tables with dimensions (${result.rows.length} sample records)`
        : 'Dimension join failed',
      duration_ms: Date.now() - start,
      data: result.rows
    }
  } catch (error) {
    return {
      test: 'Dimension Joins',
      status: 'fail',
      message: error instanceof Error ? error.message : 'Unknown error',
      duration_ms: Date.now() - start
    }
  }
}

async function testSemanticEmbeddings(): Promise<ValidationResult> {
  const start = Date.now()
  try {
    const result = await Database.query(`
      SELECT COUNT(*) as count FROM dimension_embeddings
    `)
    const count = parseInt(result.rows[0].count)

    return {
      test: 'Semantic Embeddings',
      status: count > 0 ? 'pass' : 'fail',
      message: count > 0 
        ? `${count} semantic embeddings available for natural language search`
        : 'No semantic embeddings found',
      duration_ms: Date.now() - start,
      data: { count }
    }
  } catch (error) {
    return {
      test: 'Semantic Embeddings',
      status: 'fail',
      message: error instanceof Error ? error.message : 'Unknown error',
      duration_ms: Date.now() - start
    }
  }
}

async function testGraphRelationships(): Promise<ValidationResult> {
  const start = Date.now()
  try {
    const result = await Database.query(`
      SELECT COUNT(*) as count, SUM(transaction_value) as total_value 
      FROM entity_relationships
    `)
    const count = parseInt(result.rows[0].count)
    const totalValue = parseFloat(result.rows[0].total_value || '0')

    return {
      test: 'Graph Relationships',
      status: count > 0 ? 'pass' : 'fail',
      message: count > 0 
        ? `${count} graph relationships tracking $${(totalValue / 1000000).toFixed(1)}M`
        : 'No graph relationships found',
      duration_ms: Date.now() - start,
      data: { count, total_value: totalValue }
    }
  } catch (error) {
    return {
      test: 'Graph Relationships',
      status: 'fail',
      message: error instanceof Error ? error.message : 'Unknown error',
      duration_ms: Date.now() - start
    }
  }
}

async function testSpendAgent(): Promise<ValidationResult> {
  const start = Date.now()
  try {
    // Simulate spend-agent query
    const result = await Database.query(`
      SELECT 
        f.hfm_entity,
        f.hfm_cost_group,
        SUM(f.amount_yearly) as total_spend,
        COUNT(*) as transaction_count
      FROM fact_full_hierarchy f
      WHERE f.hfm_entity = $1
      GROUP BY f.hfm_entity, f.hfm_cost_group
      LIMIT 5
    `, ['LEAsheville'])

    const success = result.rows.length > 0

    return {
      test: 'Spend Agent Query',
      status: success ? 'pass' : 'fail',
      message: success 
        ? `Spend agent can query fact tables (${result.rows.length} results)`
        : 'Spend agent query failed',
      duration_ms: Date.now() - start,
      data: result.rows
    }
  } catch (error) {
    return {
      test: 'Spend Agent Query',
      status: 'fail',
      message: error instanceof Error ? error.message : 'Unknown error',
      duration_ms: Date.now() - start
    }
  }
}

async function testCommodityAgent(): Promise<ValidationResult> {
  const start = Date.now()
  try {
    // Test commodity-agent with dim_commodity join (using category, not commodity_description)
    const result = await Database.query(`
      SELECT 
        f.commodity,
        c.category,
        c.spend_classification,
        SUM(f.amount_yearly) as total_spend
      FROM fact_operational_only f
      LEFT JOIN dim_commodity c ON f.commodity = c.commodity_name
      WHERE f.hfm_entity = $1 AND f.commodity IS NOT NULL
      GROUP BY f.commodity, c.category, c.spend_classification
      LIMIT 5
    `, ['LEAsheville'])

    const success = result.rows.length > 0

    return {
      test: 'Commodity Agent Query',
      status: success ? 'pass' : 'fail',
      message: success 
        ? `Commodity agent can query with category field (${result.rows.length} results)`
        : 'Commodity agent query failed',
      duration_ms: Date.now() - start,
      data: result.rows
    }
  } catch (error) {
    return {
      test: 'Commodity Agent Query',
      status: 'fail',
      message: error instanceof Error ? error.message : 'Unknown error',
      duration_ms: Date.now() - start
    }
  }
}

async function testSupplierAgent(): Promise<ValidationResult> {
  const start = Date.now()
  try {
    // Test supplier consolidation query (two-stage CTE, no nested aggregates)
    const result = await Database.query(`
      WITH supplier_totals AS (
        SELECT 
          f.commodity,
          f.supplier,
          SUM(f.amount_yearly) as supplier_spend
        FROM fact_full_hierarchy f
        WHERE f.hfm_entity = $1 AND f.commodity ILIKE $2
        GROUP BY f.commodity, f.supplier
      )
      SELECT 
        commodity,
        COUNT(DISTINCT supplier) as supplier_count,
        SUM(supplier_spend) as total_spend,
        AVG(supplier_spend) as avg_supplier_spend
      FROM supplier_totals
      GROUP BY commodity
      HAVING COUNT(DISTINCT supplier) >= 2
      LIMIT 3
    `, ['LEAsheville', '%Equipment%'])

    const success = result.rows.length >= 0 // 0 is OK if no data matches

    return {
      test: 'Supplier Agent Query',
      status: success ? 'pass' : 'fail',
      message: success 
        ? `Supplier agent consolidation query works (${result.rows.length} results)`
        : 'Supplier agent query failed',
      duration_ms: Date.now() - start,
      data: result.rows
    }
  } catch (error) {
    return {
      test: 'Supplier Agent Query',
      status: 'fail',
      message: error instanceof Error ? error.message : 'Unknown error',
      duration_ms: Date.now() - start
    }
  }
}

async function testHFMBreadcrumbs(): Promise<ValidationResult> {
  const start = Date.now()
  try {
    // Test HFM breadcrumb generation
    const result = await Database.query(`
      SELECT 
        f.hfm_entity || ' → ' || 
        COALESCE(f.hfm_cost_group, 'Various') || ' → ' || 
        COALESCE(f.commodity, 'N/A') as breadcrumb,
        COUNT(*) as record_count
      FROM fact_full_hierarchy f
      WHERE f.hfm_entity = $1
      GROUP BY breadcrumb
      LIMIT 5
    `, ['LEAsheville'])

    const success = result.rows.length > 0 && result.rows.every(r => r.breadcrumb.includes('→'))

    return {
      test: 'HFM Hierarchy Breadcrumbs',
      status: success ? 'pass' : 'fail',
      message: success 
        ? `HFM breadcrumbs generated successfully (${result.rows.length} samples)`
        : 'HFM breadcrumb generation failed',
      duration_ms: Date.now() - start,
      data: result.rows
    }
  } catch (error) {
    return {
      test: 'HFM Hierarchy Breadcrumbs',
      status: 'fail',
      message: error instanceof Error ? error.message : 'Unknown error',
      duration_ms: Date.now() - start
    }
  }
}
