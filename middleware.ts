import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

// Define public routes that don't require authentication
const publicRoutes = [
  '/auth',
  '/chat',
  '/eval',
  '/api/health',
  '/api/export/tables',
  '/api/agent',
  '/api/chat/analyst',
  '/api/chat/network',
  '/api/chat/insights',
  '/api/chat',
  '/api/insights',
  '/api/eval'
]

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl

  // Allow internal requests (for sample response generation)
  if (request.headers.get('X-Internal-Request') === 'true') {
    return NextResponse.next()
  }

  // Allow API auth routes (no caching)
  if (pathname.startsWith('/api/auth')) {
    const response = NextResponse.next()
    response.headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, private')
    return response
  }

  // Allow health check
  if (pathname === '/api/health') {
    return NextResponse.next()
  }

  // Check for session cookie (secure in production, non-secure in dev)
  const sessionToken =
    request.cookies.get('better-auth.session_token') ||
    request.cookies.get('__Secure-better-auth.session_token')

  // If on auth page and already logged in, redirect to dashboard
  if (pathname.startsWith('/auth') && sessionToken) {
    const response = NextResponse.redirect(new URL('/dashboard', request.url))
    response.headers.set('Cache-Control', 'no-store')
    return response
  }

  // Allow public routes
  if (publicRoutes.some((route) => pathname.startsWith(route))) {
    return NextResponse.next()
  }

  // If no session token and trying to access protected route, redirect to auth
  if (!sessionToken) {
    const authUrl = new URL('/auth', request.url)
    if (pathname !== '/') {
      authUrl.searchParams.set('callbackUrl', pathname)
    }
    const response = NextResponse.redirect(authUrl)
    response.headers.set('Cache-Control', 'no-store')
    return response
  }

  // Redirect root to dashboard if authenticated
  if (pathname === '/') {
    const response = NextResponse.redirect(new URL('/dashboard', request.url))
    response.headers.set('Cache-Control', 'no-store')
    return response
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    '/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)',
    '/(api|trpc)(.*)',
  ],
}
