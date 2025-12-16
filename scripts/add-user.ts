/**
 * Add Krystyna Sterio user to the authentication system
 * Email: krystyna.sterio@thermofisher.com
 * Role: member
 * Password: demo2024
 */

import { Pool } from 'pg';
import { auth } from '../lib/better-auth';

const USER_DATA = {
  name: 'Krystyna Sterio',
  email: 'krystyna.sterio@thermofisher.com',
  password: 'demo2024',
  role: 'member',
};

async function addUser() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
  });

  try {
    console.log(`\n📝 Adding user: ${USER_DATA.name} (${USER_DATA.email})...`);

    // Check if user already exists
    const existingUser = await pool.query(
      'SELECT id, email, role FROM "user" WHERE email = $1',
      [USER_DATA.email]
    );

    if (existingUser.rows.length > 0) {
      console.log(`⚠️  User already exists: ${USER_DATA.email}`);
      console.log(`   Current role: ${existingUser.rows[0].role}`);
      
      // Update role if different
      if (existingUser.rows[0].role !== USER_DATA.role) {
        await pool.query('UPDATE "user" SET role = $1 WHERE id = $2', [
          USER_DATA.role,
          existingUser.rows[0].id,
        ]);
        console.log(`✅ Updated role to: ${USER_DATA.role}`);
      }
      
      return;
    }

    // Use Better Auth to create the user
    console.log('🔐 Creating user with Better Auth...');
    const result = await auth.api.signUpEmail({
      body: {
        name: USER_DATA.name,
        email: USER_DATA.email,
        password: USER_DATA.password,
      },
    });

    if (!result || !result.user) {
      throw new Error('Failed to create user - no user returned from Better Auth');
    }

    console.log(`✅ User created with ID: ${result.user.id}`);

    // Update the user's role
    await pool.query('UPDATE "user" SET role = $1 WHERE id = $2', [
      USER_DATA.role,
      result.user.id,
    ]);

    console.log(`✅ Updated role to: ${USER_DATA.role}`);

    console.log('\n🎉 User creation complete!');
    console.log(`\n📊 Summary:`);
    console.log(`   Name: ${USER_DATA.name}`);
    console.log(`   Email: ${USER_DATA.email}`);
    console.log(`   Role: ${USER_DATA.role}`);
    console.log(`   ID: ${result.user.id}`);

    // Verify user was created
    const verification = await pool.query(
      'SELECT id, name, email, role FROM "user" WHERE email = $1',
      [USER_DATA.email]
    );

    if (verification.rows.length > 0) {
      console.log('\n✅ Verification successful - user exists in database');
    } else {
      console.error('\n❌ Verification failed - user not found in database');
    }
  } catch (error) {
    console.error('❌ Fatal error:', error);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

addUser();
