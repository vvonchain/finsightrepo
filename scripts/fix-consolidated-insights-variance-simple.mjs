#!/usr/bin/env node
/**
 * Fix Consolidated Insights Variance Issues
 * Regenerates evidence for insights 6, 15, 16, 17 and updates database
 */

import pg from 'pg';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const { Pool } = pg;

// Database connection
const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

const INSIGHTS_TO_FIX = [
  { id: 6, name: 'Rush Premium & Spot-Buy Reduction', jsonFile: 'insight_6.json' },
  { id: 15, name: 'Integrated Facilities Management', jsonFile: 'facilities_management.json' },
  { id: 16, name: 'Strategic Asset Management', jsonFile: 'equipment_maintenance.json' },
  { id: 17, name: 'Integrated MRO & Factory Services', jsonFile: 'mro_services.json' }
];

async function updateDatabaseFilters() {
  console.log('='.repeat(80));
  console.log('UPDATING DATABASE WITH NEW FILTERS');
  console.log('='.repeat(80));
  console.log();

  for (const insight of INSIGHTS_TO_FIX) {
    try {
      // Read JSON file to get updated filters
      const jsonPath = path.join(__dirname, '..', 'consolidated-insights-output', insight.jsonFile);
      const jsonData = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
      
      console.log(`\nUpdating insight #${insight.id}: ${insight.name}`);
      console.log('Evidence Filters:', JSON.stringify(jsonData.evidenceFilters, null, 2));

      // Update database with new filters
      await pool.query(
        `UPDATE ai_insights 
         SET evidence_filter_criteria = $1
         WHERE id = $2`,
        [JSON.stringify(jsonData.evidenceFilters), insight.id]
      );
      
      console.log('✓ Database updated successfully');
      
    } catch (error) {
      console.error(`❌ Error updating insight #${insight.id}:`, error.message);
    }
  }
  
  console.log('\n' + '='.repeat(80));
  console.log('DATABASE UPDATE COMPLETE');
  console.log('='.repeat(80));
}

async function main() {
  try {
    await updateDatabaseFilters();
    console.log('\n✓ All database updates complete!');
    console.log('\nNext steps:');
    console.log('1. Run: npm run generate-evidence');
    console.log('2. Or manually regenerate evidence via the admin UI');
    console.log('3. Check validation reports in evidence-staging/');
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

main();
