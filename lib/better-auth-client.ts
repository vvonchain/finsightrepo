"use client";

import { createAuthClient } from "better-auth/react";

// Auto-detect the base URL based on the environment
const getBaseURL = () => {
  // If explicitly set, use it
  if (process.env.NEXT_PUBLIC_APP_URL) {
    return process.env.NEXT_PUBLIC_APP_URL;
  }

  // In browser, use the current origin
  if (typeof window !== "undefined") {
    return window.location.origin;
  }

  // Fallback for development
  return "http://localhost:3000";
};

export const authClient = createAuthClient({
  baseURL: getBaseURL(),
});

export const { signIn, signUp, signOut, useSession } = authClient;
