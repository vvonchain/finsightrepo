/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
  allowedDevOrigins: [
    '127.0.0.1',
    'localhost',
    '4054cdc7-bc6f-46ca-a484-034fb30d5983-00-1nmyvymbit0c4.picard.replit.dev',
  ],
  
  // Exclude server-only packages from client bundle (for both webpack and turbopack)
  webpack: (config, { isServer }) => {
    if (isServer) {
      config.externals = config.externals || []
      if (typeof config.externals === 'object' && !Array.isArray(config.externals)) {
        config.externals = [config.externals]
      }
      config.externals.push('pdf-parse', 'pg', 'pg-connection-string', 'pgpass')
    } else {
      // Prevent client-side bundling of Node.js and PostgreSQL modules
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        net: false,
        tls: false,
        dns: false,
        crypto: false,
        stream: false,
        http: false,
        https: false,
        zlib: false,
        path: false,
        os: false,
        pg: false,
        'pg-connection-string': false,
        'pgpass': false,
      }
      
      // Also configure resolve alias to replace with false
      config.resolve.alias = {
        ...config.resolve.alias,
        pg: false,
        'pg-connection-string': false,
        'pgpass': false,
      }
    }
    
    return config
  },
  async headers() {
    return [
      {
        // Apply cache control to all routes except auth
        source: '/((?!api/auth).*)',
        headers: [
          {
            key: 'Cache-Control',
            value: 'no-cache, no-store, must-revalidate, max-age=0',
          },
          {
            key: 'Pragma',
            value: 'no-cache',
          },
          {
            key: 'Expires',
            value: '0',
          },
        ],
      },
    ]
  },
}

export default nextConfig
