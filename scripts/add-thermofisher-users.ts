/**
 * Add ThermoFisher users to the authentication system
 * Password: Smarthead@123 (same as agenticlabs.io team)
 */

import { Pool } from 'pg'
import { randomUUID } from 'crypto'

// Use bcrypt from better-auth's dependency
const bcrypt = require('bcryptjs')

const thermofisherUsers = [
  { email: 'david.thompsonjr@thermofisher.com', name: 'David Thompson Jr' },
  { email: 'matt.hershfeld@thermofisher.com', name: 'Matt Hershfeld' },
  { email: 'manuele.burdese@thermofisher.com', name: 'Manuele Burdese' },
  { email: 'somanna.muthanna@thermofisher.com', name: 'Somanna Muthanna' },
  { email: 'john.brute@thermofisher.com', name: 'John Brute' },
  { email: 'tanya.matta@thermofisher.com', name: 'Tanya Matta' },
  { email: 'alex.bost@thermofisher.com', name: 'Alex Bost' },
  { email: 'deniz.demicri@thermofisher.com', name: 'Deniz Demicri' },
  { email: 'matthew.kerner@thermofisher.com', name: 'Matthew Kerner' },
  { email: 'derek.patton@thermofisher.com', name: 'Derek Patton' },
  { email: 'ashley.foxworth@thermofisher.com', name: 'Ashley Foxworth' },
  { email: 'rick.england@thermofisher.com', name: 'Rick England' },
  { email: 'chris.mccaulley@thermofisher.com', name: 'Chris McCaulley' },
  { email: 'kim.hixson@thermofisher.com', name: 'Kim Hixson' },
  { email: 'tim.hamel@thermofisher.com', name: 'Tim Hamel' },
  { email: 'kara.wheeler@thermofisher.com', name: 'Kara Wheeler' },
  { email: 'russell.davis@thermofisher.com', name: 'Russell Davis' },
  { email: 'trey.hellums@thermofisher.com', name: 'Trey Hellums' },
]

const PASSWORD = 'Smarthead@123'
const ROLE = 'member'

async function addUsers() {
  const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
  })

  try {
    console.log('🔐 Hashing password...')
    const hashedPassword = await bcrypt.hash(PASSWORD, 10)
    console.log('✅ Password hashed successfully')

    console.log(`\n📝 Adding ${thermofisherUsers.length} ThermoFisher users...`)

    for (const user of thermofisherUsers) {
      try {
        // Check if user already exists
        const existingUser = await pool.query(
          'SELECT id, email FROM "user" WHERE email = $1',
          [user.email]
        )

        if (existingUser.rows.length > 0) {
          console.log(`⚠️  User already exists: ${user.email}`)
          continue
        }

        // Generate UUIDs
        const userId = randomUUID()
        const accountId = randomUUID()

        // Insert user
        await pool.query(
          `INSERT INTO "user" (id, name, email, "emailVerified", role, "createdAt", "updatedAt")
           VALUES ($1, $2, $3, $4, $5, NOW(), NOW())`,
          [userId, user.name, user.email, false, ROLE]
        )

        // Insert account with password
        // CRITICAL: providerId must be 'credential' for Better Auth email/password authentication
        // 'credential' is the official providerId for email/password auth in Better Auth
        // Using 'email' or other values will cause "Invalid email or password" errors
        // Reference: https://www.better-auth.com/docs/authentication/email-password
        await pool.query(
          `INSERT INTO account (id, "accountId", "providerId", "userId", password, "createdAt", "updatedAt")
           VALUES ($1, $2, $3, $4, $5, NOW(), NOW())`,
          [accountId, user.email, 'credential', userId, hashedPassword]
        )

        console.log(`✅ Added: ${user.name} (${user.email})`)
      } catch (error: any) {
        console.error(`❌ Error adding ${user.email}:`, error.message)
      }
    }

    console.log('\n🎉 User addition complete!')
    console.log(`\n📊 Summary:`)
    
    const totalUsers = await pool.query(
      'SELECT COUNT(*) as count FROM "user" WHERE email LIKE \'%thermofisher.com\''
    )
    console.log(`   Total ThermoFisher users: ${totalUsers.rows[0].count}`)
    
    const totalMembers = await pool.query(
      'SELECT COUNT(*) as count FROM "user" WHERE role = \'member\''
    )
    console.log(`   Total member users: ${totalMembers.rows[0].count}`)

  } catch (error) {
    console.error('❌ Fatal error:', error)
    process.exit(1)
  } finally {
    await pool.end()
  }
}

addUsers()
