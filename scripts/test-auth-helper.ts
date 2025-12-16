/**
 * Test Authentication Helper
 * Provides session management for automated test scripts
 */

export interface AuthSession {
  sessionToken: string
  cookieHeader: string
  userId: string
  email: string
}

/**
 * Authenticate and get a session token for testing
 * In development mode, uses a special test bypass header
 * In production, would use actual Better Auth flow
 */
export async function authenticateForTests(
  baseUrl: string = 'http://localhost:5000',
  email?: string,
  password?: string
): Promise<AuthSession> {
  const testEmail = email || process.env.TEST_USER_EMAIL || 'admin@finsight.com'
  
  console.log(`🔐 DEV Mode: Using test bypass for ${testEmail}`)

  // In development, we use a test bypass that doesn't require actual cookies
  // The middleware checks for x-test-mode header in development
  return {
    sessionToken: '', // Not needed in test mode
    cookieHeader: '', // Not needed in test mode
    userId: 'dev-test-user',
    email: testEmail,
  }
}

/**
 * Make an authenticated fetch request
 */
export async function authenticatedFetch(
  url: string,
  session: AuthSession,
  options: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(options.headers || {})
  
  // In development, use x-test-mode header for middleware bypass
  headers.set('x-test-mode', 'true')
  
  // Only add Cookie header if we have one (not needed in test mode)
  if (session.cookieHeader) {
    headers.set('Cookie', session.cookieHeader)
  }

  return fetch(url, {
    ...options,
    headers,
  })
}

/**
 * Create a reusable fetch function with authentication baked in
 */
export function createAuthenticatedFetcher(session: AuthSession) {
  return (url: string, options: RequestInit = {}) => {
    return authenticatedFetch(url, session, options)
  }
}
