#!/usr/bin/env ts-node

/**
 * Comprehensive Authentication Flow Test
 * Tests login, logout, and session management for thermofisher.com accounts
 */

import { Pool } from 'pg';

const DATABASE_URL = process.env.DATABASE_URL;
const APP_URL = process.env.REPLIT_DEV_DOMAIN 
  ? `https://${process.env.REPLIT_DEV_DOMAIN}`
  : 'http://localhost:5000';

interface TestResult {
  test: string;
  status: 'PASS' | 'FAIL' | 'SKIP';
  message: string;
  details?: any;
}

const results: TestResult[] = [];

async function testDatabaseConnection(): Promise<TestResult> {
  try {
    const pool = new Pool({ connectionString: DATABASE_URL });
    const result = await pool.query('SELECT COUNT(*) FROM "user" WHERE email LIKE $1', ['%thermofisher.com%']);
    const count = parseInt(result.rows[0].count);
    await pool.end();
    
    return {
      test: 'Database Connection',
      status: 'PASS',
      message: `Found ${count} thermofisher.com accounts in database`,
      details: { accountCount: count }
    };
  } catch (error: any) {
    return {
      test: 'Database Connection',
      status: 'FAIL',
      message: error.message
    };
  }
}

async function testAuthEndpoint(): Promise<TestResult> {
  try {
    const response = await fetch(`${APP_URL}/api/auth/session`, {
      method: 'GET',
      headers: { 'Content-Type': 'application/json' }
    });
    
    return {
      test: 'Auth Endpoint Available',
      status: response.ok ? 'PASS' : 'FAIL',
      message: `Auth endpoint returned ${response.status}`,
      details: { status: response.status, statusText: response.statusText }
    };
  } catch (error: any) {
    return {
      test: 'Auth Endpoint Available',
      status: 'FAIL',
      message: error.message
    };
  }
}

async function testLoginFlow(email: string, password: string): Promise<TestResult> {
  try {
    const response = await fetch(`${APP_URL}/api/auth/sign-in/email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    
    const data = await response.json();
    const cookies = response.headers.get('set-cookie');
    
    return {
      test: 'Login Flow',
      status: response.ok ? 'PASS' : 'FAIL',
      message: response.ok 
        ? `Successfully logged in as ${email}` 
        : `Login failed: ${data.error?.message || 'Unknown error'}`,
      details: { 
        status: response.status, 
        hasCookies: !!cookies,
        email 
      }
    };
  } catch (error: any) {
    return {
      test: 'Login Flow',
      status: 'FAIL',
      message: error.message
    };
  }
}

async function testLogoutFlow(sessionCookie?: string): Promise<TestResult> {
  try {
    const headers: HeadersInit = { 'Content-Type': 'application/json' };
    if (sessionCookie) {
      headers['Cookie'] = sessionCookie;
    }
    
    const response = await fetch(`${APP_URL}/api/auth/sign-out`, {
      method: 'POST',
      headers
    });
    
    return {
      test: 'Logout Flow',
      status: response.ok ? 'PASS' : 'FAIL',
      message: response.ok ? 'Successfully logged out' : `Logout failed`,
      details: { status: response.status }
    };
  } catch (error: any) {
    return {
      test: 'Logout Flow',
      status: 'FAIL',
      message: error.message
    };
  }
}

async function getThermofisherAccounts(): Promise<{ email: string; name: string }[]> {
  const pool = new Pool({ connectionString: DATABASE_URL });
  const result = await pool.query(
    'SELECT email, name FROM "user" WHERE email LIKE $1 ORDER BY email LIMIT 5',
    ['%thermofisher.com%']
  );
  await pool.end();
  return result.rows;
}

async function runTests() {
  console.log('🧪 Authentication Flow Testing Suite');
  console.log('=====================================\n');
  console.log(`App URL: ${APP_URL}`);
  console.log(`Database: ${DATABASE_URL ? 'Connected' : 'Not configured'}\n`);
  
  // Test 1: Database Connection
  console.log('1️⃣  Testing database connection...');
  results.push(await testDatabaseConnection());
  
  // Test 2: Auth Endpoint
  console.log('2️⃣  Testing auth endpoint availability...');
  results.push(await testAuthEndpoint());
  
  // Test 3: Get test accounts
  console.log('3️⃣  Fetching thermofisher.com test accounts...');
  const accounts = await getThermofisherAccounts();
  if (accounts.length > 0) {
    console.log(`   Found ${accounts.length} accounts to test with:`);
    accounts.forEach((acc, i) => {
      console.log(`   ${i + 1}. ${acc.name} (${acc.email})`);
    });
  }
  
  // Test 4: Login with thermofisher.com account
  console.log('\n4️⃣  Testing login with thermofisher.com account...');
  if (accounts.length > 0) {
    const testAccount = accounts[0];
    results.push(await testLoginFlow(testAccount.email, 'Smarthead@123'));
  } else {
    results.push({
      test: 'Login Flow',
      status: 'SKIP',
      message: 'No thermofisher.com accounts found'
    });
  }
  
  // Test 5: Logout
  console.log('5️⃣  Testing logout flow...');
  results.push(await testLogoutFlow());
  
  // Print Results
  console.log('\n\n📊 Test Results Summary');
  console.log('=====================\n');
  
  results.forEach((result, index) => {
    const icon = result.status === 'PASS' ? '✅' : result.status === 'FAIL' ? '❌' : '⏭️';
    console.log(`${icon} ${result.test}`);
    console.log(`   Status: ${result.status}`);
    console.log(`   Message: ${result.message}`);
    if (result.details) {
      console.log(`   Details:`, JSON.stringify(result.details, null, 2));
    }
    console.log('');
  });
  
  const passed = results.filter(r => r.status === 'PASS').length;
  const failed = results.filter(r => r.status === 'FAIL').length;
  const skipped = results.filter(r => r.status === 'SKIP').length;
  
  console.log('─────────────────────────────');
  console.log(`Total: ${results.length} | Passed: ${passed} | Failed: ${failed} | Skipped: ${skipped}`);
  
  if (failed > 0) {
    console.log('\n⚠️  Some tests failed. Review the details above.');
    process.exit(1);
  } else {
    console.log('\n✨ All tests passed successfully!');
    process.exit(0);
  }
}

runTests().catch(error => {
  console.error('❌ Test suite failed:', error);
  process.exit(1);
});
