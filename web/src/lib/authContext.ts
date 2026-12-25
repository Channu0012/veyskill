"use client";

import { createContext, useContext } from "react";
import type {
  ActiveAffiliationSummary,
  StreakState,
  StudentRankingEntry,
  VeyskillUser,
} from "@/lib/types";

export interface StandingsSummary {
  myRank: number | null;
  totalLearners: number;
  percentile: number | null;
  xpToNextRank: number | null;
  myEntry?: (StudentRankingEntry & { rank?: number; publicName?: string }) | null;
}

export interface AuthContextValue {
  user: VeyskillUser | null;
  authLoading: boolean;
  cloudSyncing: boolean;
  streakState: StreakState | null;
  standings: StandingsSummary | null;
  activeAffiliations: ActiveAffiliationSummary[];
  anonymousRank: boolean;
  authModalOpen: boolean;
  authError: string | null;
  openAuthModal: () => void;
  closeAuthModal: () => void;
  signInWithGoogle: (returnTo?: string) => void;
  applyAuthenticatedUser: (user: VeyskillUser) => Promise<void>;
  refreshAccountSync: () => Promise<void>;
  refreshAffiliations: () => Promise<void>;
  toggleAnonymousRank: (nextAnonymous: boolean) => Promise<void>;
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
      streakState: null,
      standings: null,
      activeAffiliations: [],
      anonymousRank: false,
      authModalOpen: false,
      authError: null,
      openAuthModal: () => {},
      closeAuthModal: () => {},
      signInWithGoogle: () => {},
      applyAuthenticatedUser: async () => {},
      refreshAccountSync: async () => {},
      refreshAffiliations: async () => {},
      toggleAnonymousRank: async () => {},
      signOut: async () => {},
    };
  }
  return ctx;
}
