// Re-export DAL functions for convenience
export {
  verifySession,
  hasPermission,
  isAdmin,
  isVerified,
  requireAuth,
  requireVerified,
  requireAdmin,
  requirePermission,
  type UserRole,
  type SessionData,
  type VerifiedSessionData,
} from "./dal";

// Legacy function for backwards compatibility
export async function requireUser() {
  const { requireAuth } = await import("./dal");
  return await requireAuth();
}
