/**
 * Generate a bcrypt password hash for admin user creation
 * Usage: npx tsx scripts/hash-password.ts "YourPassword123!"
 */

import bcrypt from 'bcryptjs';

async function hashPassword() {
  const password = process.argv[2];
  
  if (!password) {
    console.error('❌ Error: Please provide a password');
    console.log('\nUsage: npx tsx scripts/hash-password.ts "YourPassword123!"');
    process.exit(1);
  }
  
  if (password.length < 8) {
    console.error('❌ Error: Password must be at least 8 characters');
    process.exit(1);
  }
  
  console.log('\n🔐 Generating password hash...\n');
  
  const hash = await bcrypt.hash(password, 10);
  
  console.log('✅ Password hash generated:');
  console.log('─'.repeat(60));
  console.log(hash);
  console.log('─'.repeat(60));
  console.log('\n📋 SQL to create admin user:');
  console.log('─'.repeat(60));
  console.log(`
-- Insert user
INSERT INTO "user" (id, name, email, "emailVerified", "createdAt", "updatedAt")
VALUES (
  gen_random_uuid()::text,
  'Admin User',
  'admin@finsight.local',
  true,
  NOW(),
  NOW()
) RETURNING id;

-- Then insert account (replace USER_ID with the returned id above)
INSERT INTO account (
  id, "accountId", "providerId", "userId", 
  password, "createdAt", "updatedAt"
)
VALUES (
  gen_random_uuid()::text,
  'admin@finsight.local',
  'credential',
  'USER_ID',
  '${hash}',
  NOW(),
  NOW()
);
`);
  console.log('─'.repeat(60));
  console.log('\n💡 Or simply use the sign-up page at /sign-in\n');
}

hashPassword().catch(console.error);
