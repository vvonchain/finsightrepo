/**
 * Add rishika@agenticlabs.io and abhishek@agenticlabs.io users
 */

import { Pool } from 'pg';
import { auth } from '../lib/better-auth';

const USERS = [
  {
    name: 'Rishika',
    email: 'rishika@agenticlabs.io',
    password: 'demo2024',
    role: 'member',
  },
  {
    name: 'Abhishek',
    email: 'abhishek@agenticlabs.io',
    password: 'demo2024',
    role: 'member',
  }
];

async function addUsers() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
  });

  try {
    for (const userData of USERS) {
      console.log(`\n📝 Adding user: ${userData.name} (${userData.email})...`);

      // Check if user already exists
      const existingUser = await pool.query(
        'SELECT id, email, role FROM "user" WHERE email = $1',
        [userData.email]
      );

      if (existingUser.rows.length > 0) {
        console.log(`⚠️  User already exists: ${userData.email}`);
        console.log(`   Current role: ${existingUser.rows[0].role}`);
        
        if (existingUser.rows[0].role !== userData.role) {
          await pool.query('UPDATE "user" SET role = $1 WHERE id = $2', [
            userData.role,
            existingUser.rows[0].id,
          ]);
          console.log(`✅ Updated role to: ${userData.role}`);
        }
        
        continue;
      }

      // Use Better Auth to create the user
      console.log('🔐 Creating user with Better Auth...');
      const result = await auth.api.signUpEmail({
        body: {
          name: userData.name,
          email: userData.email,
          password: userData.password,
        },
      });

      if (!result || !result.user) {
        throw new Error('Failed to create user - no user returned from Better Auth');
      }

      console.log(`✅ User created with ID: ${result.user.id}`);

      // Update the user's role
      await pool.query('UPDATE "user" SET role = $1 WHERE id = $2', [
        userData.role,
        result.user.id,
      ]);

      console.log(`✅ Updated role to: ${userData.role}`);
    }

    console.log('\n🎉 All users created successfully!');

    // Verify users
    const verification = await pool.query(
      'SELECT id, name, email, role FROM "user" WHERE email = ANY($1)',
      [USERS.map(u => u.email)]
    );

    console.log('\n📊 Final verification:');
    verification.rows.forEach(row => {
      console.log(`   ${row.name} (${row.email}) - ${row.role}`);
    });

  } catch (error) {
    console.error('❌ Fatal error:', error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

addUsers();
