import { SampleQueryResponseGenerator } from '../lib/services/sample-query-response-generator';

async function main() {
  console.log('\n🚀 Starting sample query response generation...\n');
  console.log('This will generate 16 responses (8 queries × 2 personas)\n');
  console.log('━'.repeat(60));
  
  try {
    await SampleQueryResponseGenerator.generateAllResponses();
    
    console.log('\n━'.repeat(60));
    console.log('\n✅ All sample responses generated successfully!\n');
    console.log('📄 Responses stored in: sample_query_responses table\n');
    console.log('To review responses:');
    console.log('  1. Query: SELECT * FROM sample_query_responses WHERE approval_status = \'pending\'');
    console.log('  2. Or use the admin API: GET /api/admin/sample-responses?status=pending\n');
    console.log('To approve a response:');
    console.log('  POST /api/admin/sample-responses with {"action": "approve", "responseId": X}\n');
    
  } catch (error) {
    console.error('\n❌ Generation failed:', error);
    process.exit(1);
  }
}

main().then(() => process.exit(0));
