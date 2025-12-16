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

  return {
    sessionToken: '',
    cookieHeader: '',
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
  
  headers.set('x-test-mode', 'true')
  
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
