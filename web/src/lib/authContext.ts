"use client";

import { createContext, useContext } from "react";
import type { VeyskillUser } from "@/lib/types";

export interface AuthContextValue {
  user: VeyskillUser | null;
  authLoading: boolean;
  cloudSyncing: boolean;
  authModalOpen: boolean;
  authError: string | null;
  openAuthModal: () => void;
  closeAuthModal: () => void;
  signInWithGoogle: (returnTo?: string) => void;
  applyAuthenticatedUser: (user: VeyskillUser) => Promise<void>;
  signOut: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function useVeyskillAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    return {
      user: null,
      authLoading: false,
      cloudSyncing: false,
      authModalOpen: false,
      authError: null,
      openAuthModal: () => {},
      closeAuthModal: () => {},
      signInWithGoogle: () => {},
      applyAuthenticatedUser: async () => {},
      signOut: async () => {},
    };
  }
  return ctx;
}
