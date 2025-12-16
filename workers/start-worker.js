/**
 * Worker Entry Point
 * 
 * This file starts the TypeScript background worker using tsx.
 * Used by Reserved VM Deployment to run the always-on worker process.
 */

const { execSync } = require('child_process');

console.log('🚀 Starting Replit Native Background Job Worker...');

try {
  // Run the TypeScript worker using npx tsx
  execSync('npx tsx workers/job-processor.ts', {
    stdio: 'inherit',
    env: process.env
  });
} catch (error) {
  console.error('❌ Worker process failed:', error);
  process.exit(1);
}
