import { betterAuth } from "better-auth";
import { Pool } from "pg";

// Configuration optimized for Replit environment and cross-browser compatibility
const isDevelopment = process.env.NODE_ENV !== "production";
const replitDevDomain = process.env.REPLIT_DEV_DOMAIN;
const customDomain = "smartheaddemo.agenticlabs.io";

// Dynamic trustedOrigins function - accepts Replit domains, custom domain, and localhost
const getTrustedOrigins = (request: Request): string[] => {
  const origin = request.headers.get("origin");
  
  // Log for debugging
  console.log(`[Better Auth] Request origin: ${origin}`);
  
  if (!origin) {
    console.log(`[Better Auth] No origin header, allowing request`);
    return ["*"]; // Allow requests without origin header (same-origin)
  }

  // Define allowed patterns
  const allowedPatterns = [
    /^https?:\/\/.*\.replit\.dev$/,           // All Replit domains (http or https)
    /^https?:\/\/.*\.agenticlabs\.io$/,       // Custom domain and subdomains (http or https)
    /^http:\/\/localhost:\d+$/,                // Localhost with any port
    /^http:\/\/0\.0\.0\.0:\d+$/,               // Server binding address
    /^http:\/\/127\.0\.0\.1:\d+$/,             // Loopback address
  ];

  // Check if origin matches any allowed pattern
  const isAllowed = allowedPatterns.some(pattern => pattern.test(origin));
  
  if (isAllowed) {
    console.log(`[Better Auth] ✅ Origin ALLOWED: ${origin}`);
    return [origin];
  }
  
  console.error(`[Better Auth] ❌ Origin REJECTED: ${origin}`);
  console.error(`[Better Auth] Allowed patterns: Replit domains, *.agenticlabs.io, localhost`);
  return []; // Reject origin
};

// Determine baseURL - prioritize custom domain, then Replit domain, then localhost
const getBaseURL = () => {
  // Explicitly set URL takes precedence
  if (process.env.BETTER_AUTH_URL) {
    return process.env.BETTER_AUTH_URL;
  }
  
  // Production: Use custom domain
  if (!isDevelopment) {
    return `https://${customDomain}`;
  }
  
  // Development: Use Replit domain if available, otherwise localhost
  if (replitDevDomain) {
    return `https://${replitDevDomain}`;
  }
  
  return "http://localhost:3000";
};

// Create auth instance for PostgreSQL
export const auth = betterAuth({
  secret: process.env.BETTER_AUTH_SECRET || process.env.SESSION_SECRET,
  database: new Pool({
    connectionString: process.env.DATABASE_URL,
  }),
  databaseType: "postgres",
  baseURL: getBaseURL(),
  trustedOrigins: getTrustedOrigins, // Dynamic origin validation
  advanced: {
    useSecureCookies: process.env.NODE_ENV === "production", // Secure in production, permissive in dev
    cookiePrefix: "better-auth",
    database: {
      generateId: () => crypto.randomUUID(),
    },
  },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: false,
  },
  user: {
    modelName: "user",
    additionalFields: {
      role: {
        type: "string",
        required: true,
        defaultValue: "guest",
        input: false,
      },
    },
  },
  session: {
    modelName: "session",
    expiresIn: 60 * 60 * 24 * 30, // 30 days
    updateAge: 60 * 60 * 24, // Update daily
    cookieCache: {
      enabled: true,
      maxAge: 5 * 60, // 5 minutes
    },
  },
  account: {
    modelName: "account",
  },
  verification: {
    modelName: "verification",
  },
});

export type Session = typeof auth.$Infer.Session;
