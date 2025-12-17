import Database from '../lib/database';

async function initializeDatabase() {
  try {
    console.log('Starting database initialization...');
    
    // Setup main database tables
    console.log('1. Setting up main database...');
    await Database.setupDatabase();
    
    // Setup insights table
    console.log('2. Setting up insights table...');
    await Database.setupInsightsTable();
    
    // Setup query history table
    console.log('3. Setting up query history table...');
    await Database.setupQueryHistoryTable();
    
    console.log('\n✅ Database initialization completed successfully!');
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Database initialization failed:', error);
    process.exit(1);
  }
}

initializeDatabase();
