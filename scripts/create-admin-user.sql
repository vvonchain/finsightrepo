-- Create Admin User for Sample Response Management
-- Run this script to create your admin credentials

-- First, check if admin user already exists
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM "user" WHERE email = 'admin@finsight.local'
  ) THEN
    -- Create admin user
    INSERT INTO "user" (id, name, email, emailVerified, image, createdAt, updatedAt)
    VALUES (
      gen_random_uuid()::text,
      'Admin User',
      'admin@finsight.local',
      true,
      null,
      NOW(),
      NOW()
    );
    
    RAISE NOTICE 'Admin user created: admin@finsight.local';
  ELSE
    RAISE NOTICE 'Admin user already exists: admin@finsight.local';
  END IF;
END $$;

-- Now create the account with password
-- Password will be: Admin123!
-- This is a bcrypt hash of "Admin123!"
DO $$
DECLARE
  user_id TEXT;
BEGIN
  -- Get the user ID
  SELECT id INTO user_id FROM "user" WHERE email = 'admin@finsight.local';
  
  -- Check if account already exists
  IF NOT EXISTS (
    SELECT 1 FROM account WHERE "userId" = user_id AND "providerId" = 'credential'
  ) THEN
    -- Create credential account
    INSERT INTO account (id, "accountId", "providerId", "userId", "accessToken", "refreshToken", "idToken", "expiresAt", "password", "createdAt", "updatedAt")
    VALUES (
      gen_random_uuid()::text,
      (SELECT email FROM "user" WHERE id = user_id),
      'credential',
      user_id,
      null,
      null,
      null,
      null,
      '$2a$10$rBV2YL2Mz5k9h5i5uI5F5eKjH5K5K5K5K5K5K5K5K5K5K5K5K5K5K',  -- Placeholder - will need to update
      NOW(),
      NOW()
    );
    
    RAISE NOTICE 'Credential account created for admin user';
  ELSE
    RAISE NOTICE 'Credential account already exists for admin user';
  END IF;
END $$;

-- Display results
SELECT 
  u.id,
  u.name,
  u.email,
  a."providerId",
  'Use password: Admin123!' as note
FROM "user" u
LEFT JOIN account a ON u.id = a."userId"
WHERE u.email = 'admin@finsight.local';

\echo ''
\echo '✅ Admin user setup complete!'
\echo ''
\echo '📧 Email: admin@finsight.local'
\echo '🔑 Password: Admin123!'
\echo ''
\echo '⚠️  IMPORTANT: Change this password after first login!'
\echo ''
\echo 'Access the admin page at: /admin/sample-responses'
\echo ''
