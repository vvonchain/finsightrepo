'use client'

import { useEffect } from 'react'

export function PerformanceProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    // Initialize performance optimizations
    const initializePerformance = async () => {
      // Enable resource hints for critical assets
      if (typeof document !== 'undefined') {
        // Preconnect to API endpoints
        const preconnectLink = document.createElement('link')
        preconnectLink.rel = 'preconnect'
        preconnectLink.href = window.location.origin
        document.head.appendChild(preconnectLink)

        // Prefetch critical routes
        const routesToPrefetch = ['/dashboard', '/insights', '/data-catalog']
        routesToPrefetch.forEach(route => {
          const link = document.createElement('link')
          link.rel = 'prefetch'
          link.href = route
          document.head.appendChild(link)
        })
      }

      // Note: API prefetching removed to avoid 404s from unauthenticated requests
      // Data is now loaded server-side on each page, eliminating need for prefetch
      // setTimeout(() => {
      //   prefetchInsights()
      //   prefetchDataCatalog()
      // }, 1000)
    }

    initializePerformance()
  }, [])

  return <>{children}</>
}
