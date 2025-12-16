import { StagedEvidenceGenerator } from '../lib/services/staged-evidence-generator.ts';

async function main() {
  const generator = new StagedEvidenceGenerator();
  
  console.log('Regenerating evidence for Insight #16...');
  const result16 = await generator.generateEvidenceForInsight(16);
  console.log('\nInsight #16 Results:');
  console.log(`- Baseline: $${result16.validationReport.annualizedBaseline.toLocaleString()}`);
  console.log(`- Evidence: $${result16.validationReport.evidenceTotal.toLocaleString()}`);
  console.log(`- Variance: ${result16.validationReport.variancePercent.toFixed(2)}%`);
  console.log(`- Valid: ${result16.validationReport.isValid ? '✅' : '❌'}`);
  
  console.log('\n---\n');
  
  console.log('Regenerating evidence for Insight #17...');
  const result17 = await generator.generateEvidenceForInsight(17);
  console.log('\nInsight #17 Results:');
  console.log(`- Baseline: $${result17.validationReport.annualizedBaseline.toLocaleString()}`);
  console.log(`- Evidence: $${result17.validationReport.evidenceTotal.toLocaleString()}`);
  console.log(`- Variance: ${result17.validationReport.variancePercent.toFixed(2)}%`);
  console.log(`- Valid: ${result17.validationReport.isValid ? '✅' : '❌'}`);
}

main().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});
