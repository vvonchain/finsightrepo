/**
 * Entity Resolution Regression Test Suite
 * Prevents cross-contamination and hasEntityFilter bugs from returning
 */

const REGRESSION_TESTS = [
  {
    name: 'Entity-only query (no spurious cost_center)',
    query: 'What is our total spend for LEAsheville?',
    expectedEntity: 'LEAsheville',
    unexpectedDimensions: ['costCenter'], // Should NOT extract cost_center
    mustHaveSQL: true
  },
  {
    name: 'Multi-dimension with explicit cost center keyword',
    query: 'Show LEAsheville cost center IT - Asheville spending',
    expectedEntity: 'LEAsheville',
    expectedCostCenter: 'IT - Asheville', // Should extract both
    mustHaveSQL: false // Schema incompatible
  },
  {
    name: 'Multi-dimension without explicit keyword',
    query: 'LEAsheville IT - Asheville spend',
    expectedEntity: 'LEAsheville',
    // May or may not extract cost_center - acceptable either way
    mustHaveSQL: false
  },
  {
    name: 'Cost group only',
    query: 'What is our total Manufacturing Overhead spending?',
    expectedCostGroup: 'Manufacturing Overhead',
    unexpectedDimensions: ['entity', 'costCenter'],
    mustHaveSQL: true
  },
  {
    name: 'Entity + Cost group',
    query: 'Show LEAsheville Manufacturing Overhead spending',
    expectedEntity: 'LEAsheville',
    expectedCostGroup: 'Manufacturing Overhead',
    mustHaveSQL: true
  },
  {
    name: 'Supplier only',
    query: 'Who are our top 10 suppliers?',
    unexpectedDimensions: ['entity', 'costCenter', 'commodity'],
    mustHaveSQL: true
  },
  {
    name: 'Schema-incompatible: Entity + Commodity',
    query: 'Show LEAsheville spending by commodity category',
    expectedEntity: 'LEAsheville',
    mustHaveSQL: false, // Should return "data not sufficient"
    expectSchemaLimitation: true
  },
  {
    name: 'Schema-incompatible: Entity + Supplier',
    query: 'Which suppliers does LEAsheville use most?',
    expectedEntity: 'LEAsheville',
    mustHaveSQL: false,
    expectSchemaLimitation: true
  },
  {
    name: 'Temporal with entity',
    query: 'Show monthly spending trends for LEAsheville in 2024',
    expectedEntity: 'LEAsheville',
    mustHaveSQL: true
  },
  {
    name: 'hasEntityFilter trigger test',
    query: 'Compare spending between LEAsheville and other entities',
    expectedEntity: 'LEAsheville',
    mustHaveSQL: true // MUST route to SPEND_AGGREGATION
  }
];

async function runTest(test) {
  try {
    const response = await fetch('http://localhost:5000/api/chat/analyst', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: test.query,
        sessionId: `regression-${Date.now()}`,
        persona: 'Pro'
      })
    });

    if (!response.ok) {
      return { passed: false, error: `HTTP ${response.status}` };
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let foundSQL = false;
    let contextIngested = null;
    let hasResponse = false;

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
            // Extract context from thinking trace
            const contextMatch = data.content.match(/Context ingested.*?({[^}]+})/);
            if (contextMatch) {
              contextIngested = contextMatch[1];
            }
          }
          
          if (data.type === 'sql' || data.type === 'artifact') {
            foundSQL = true;
          }
          
          if (data.type === 'text') {
            hasResponse = true;
          }
        } catch (e) {
          // Skip malformed JSON
        }
      }
    }

    // Validation checks
    const failures = [];

    // Check SQL requirement
    if (test.mustHaveSQL && !foundSQL) {
      failures.push(`Expected SQL but none found`);
    }

    // Check unexpected dimensions (cross-contamination)
    if (test.unexpectedDimensions && contextIngested) {
      for (const dim of test.unexpectedDimensions) {
        if (contextIngested.includes(dim)) {
          failures.push(`Unexpected dimension extracted: ${dim} (cross-contamination!)`);
        }
      }
    }

    // Check expected entity
    if (test.expectedEntity && contextIngested) {
      if (!contextIngested.includes(test.expectedEntity)) {
        failures.push(`Expected entity '${test.expectedEntity}' not found`);
      }
    }

    // Check expected cost center
    if (test.expectedCostCenter && contextIngested) {
      if (!contextIngested.toLowerCase().includes(test.expectedCostCenter.toLowerCase().substring(0, 10))) {
        failures.push(`Expected cost center '${test.expectedCostCenter}' not found`);
      }
    }

    // Check expected cost group
    if (test.expectedCostGroup && contextIngested) {
      if (!contextIngested.toLowerCase().includes(test.expectedCostGroup.toLowerCase().substring(0, 10))) {
        failures.push(`Expected cost group '${test.expectedCostGroup}' not found`);
      }
    }

    return {
      passed: failures.length === 0 && hasResponse,
      failures,
      foundSQL,
      contextIngested
    };

  } catch (error) {
    return { passed: false, error: error.message };
  }
}

async function runAllTests() {
  console.log('='.repeat(80));
  console.log('ENTITY RESOLUTION REGRESSION TEST SUITE');
  console.log('Prevents cross-contamination and hasEntityFilter bugs');
  console.log('='.repeat(80));
  console.log('');

  const results = [];
  
  for (let i = 0; i < REGRESSION_TESTS.length; i++) {
    const test = REGRESSION_TESTS[i];
    process.stdout.write(`[${i+1}/${REGRESSION_TESTS.length}] ${test.name}... `);
    
    const result = await runTest(test);
    results.push({ test, result });
    
    if (result.passed) {
      console.log(`✓ PASS`);
    } else {
      console.log(`✗ FAIL`);
      if (result.failures) {
        result.failures.forEach(f => console.log(`    - ${f}`));
      }
      if (result.error) {
        console.log(`    Error: ${result.error}`);
      }
    }
    
    // Small delay
    await new Promise(resolve => setTimeout(resolve, 100));
  }

  console.log('');
  console.log('='.repeat(80));
  const passed = results.filter(r => r.result.passed).length;
  const failed = results.filter(r => !r.result.passed).length;
  
  console.log(`RESULTS: ${passed}/${REGRESSION_TESTS.length} tests passed`);
  if (failed > 0) {
    console.log(`WARNING: ${failed} regression tests FAILED!`);
    console.log('');
    console.log('Failed tests:');
    results.filter(r => !r.result.passed).forEach(({ test }) => {
      console.log(`  - ${test.name}`);
    });
  } else {
    console.log('✓ All regression tests passed!');
  }
  console.log('='.repeat(80));

  process.exit(failed > 0 ? 1 : 0);
}

runAllTests().catch(console.error);
