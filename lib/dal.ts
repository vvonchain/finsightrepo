/**
 * Data Access Layer (DAL)
 * Centralizes authorization logic and data access patterns
 */

import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { auth } from "./better-auth";

export type UserRole = "admin" | "member" | "guest";

export type SessionData = {
  user: {
    id: string;
    name: string;
    email: string;
    role: UserRole;
    emailVerified: boolean;
  };
  session: {
    id: string;
    expiresAt: Date;
  };
} | null;

export type VerifiedSessionData = NonNullable<SessionData>;

/**
 * Verify and get the current session (cached per request)
 * This is a SECURE check - verifies against database
 */
export const verifySession = cache(async (): Promise<SessionData> => {
  // DEV MODE AUTO-LOGIN: Bypass session validation in development for easier testing
  if (process.env.NODE_ENV !== "production") {
    const devAdminEmail = process.env.DEV_ADMIN_EMAIL || "admin@finsight.com";
    
    try {
      // Import Database here to avoid circular dependency
      const { Database } = await import("./database");
      
      const adminUser = await Database.query(
        'SELECT id, name, email, role, "emailVerified" FROM "user" WHERE email = $1',
        [devAdminEmail]
      );
      
      if (adminUser.rows.length > 0) {
        const user = adminUser.rows[0];
        return {
          user: {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role as UserRole,
            emailVerified: user.emailVerified,
          },
          session: {
            id: "dev-session",
            expiresAt: new Date(Date.now() + 60 * 60 * 24 * 7 * 1000), // 7 days
          },
        };
      } else {
        console.warn(`[verifySession] Dev auto-login: User not found with email ${devAdminEmail}. Please ensure this user exists in the database or set DEV_ADMIN_EMAIL to an existing user.`);
      }
    } catch (devError) {
      console.error("[verifySession] Dev auto-login failed:", devError);
      // Fall through to normal auth flow
    }
  }
  
  // PRODUCTION AUTH FLOW: Normal Better Auth session validation
  try {
    const cookieStore = await cookies();
    const sessionToken =
      cookieStore.get("better-auth.session_token") ||
      cookieStore.get("__Secure-better-auth.session_token");

    if (!sessionToken) {
      return null;
    }

    const session = await auth.api.getSession({
      headers: new Headers({
        cookie: `${sessionToken.name}=${sessionToken.value}`,
      }),
    });

    if (!session?.user || !session?.session) {
      return null;
    }

    return {
      user: {
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
        role: (session.user as any).role as UserRole,
        emailVerified: session.user.emailVerified,
      },
      session: {
        id: session.session.id,
        expiresAt: new Date(session.session.expiresAt),
      },
    };
  } catch (error) {
    console.error("[verifySession] Failed to verify session:", error);
    return null;
  }
});

/**
 * Check if user has required permissions
 */
export async function hasPermission(
  requiredPermissions: string[]
): Promise<boolean> {
  const session = await verifySession();

  if (!session) {
    return false;
  }

  const rolePermissions: Record<UserRole, string[]> = {
    admin: ["read", "create", "update", "delete", "publish"],
    member: ["read"],
    guest: [],
  };

  const userPermissions = rolePermissions[session.user.role] || [];

  return requiredPermissions.some((permission) =>
    userPermissions.includes(permission)
  );
}

/**
 * Check if user is admin
 */
export async function isAdmin(): Promise<boolean> {
  const session = await verifySession();
  return session?.user.role === "admin";
}

/**
 * Check if user is verified (not a guest)
 */
export async function isVerified(): Promise<boolean> {
  const session = await verifySession();
  return session?.user.role !== "guest";
}

/**
 * Require authentication - throw if not authenticated
 */
export async function requireAuth(): Promise<VerifiedSessionData> {
  const session = await verifySession();

  if (!session) {
    throw new Error("Unauthorized - Please sign in");
  }

  return session;
}

/**
 * Require verified user - throw if guest
 */
export async function requireVerified(): Promise<VerifiedSessionData> {
  const session = await requireAuth();

  if (session.user.role === "guest") {
    throw new Error(
      "Account pending approval - Please wait for admin approval"
    );
  }

  return session;
}

/**
 * Require admin role - throw if not admin
 */
export async function requireAdmin(): Promise<VerifiedSessionData> {
  const session = await requireAuth();

  if (session.user.role !== "admin") {
    throw new Error("Forbidden - Admin access required");
  }

  return session;
}

/**
 * Require specific permission - throw if not authorized
 */
export async function requirePermission(
  permissions: string[]
): Promise<VerifiedSessionData> {
  const session = await requireAuth();

  const rolePermissions: Record<UserRole, string[]> = {
    admin: ["read", "create", "update", "delete", "publish"],
    member: ["read"],
    guest: [],
  };

  const userPermissions = rolePermissions[session.user.role] || [];
  const hasRequired = permissions.some((p) => userPermissions.includes(p));

  if (!hasRequired) {
    throw new Error(
      `Forbidden - Missing required permissions: ${permissions.join(", ")}`
    );
  }

  return session;
}
