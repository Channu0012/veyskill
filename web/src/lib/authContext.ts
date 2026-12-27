"use client";

import { createContext, useContext } from "react";
import type {
  ActiveAffiliationSummary,
  CompanionChoice,
  CompanionPrefs,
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
  cloudBundleLoaded: boolean;
  syncError: string | null;
  serverCompanionPrefs: CompanionPrefs | null;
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
  saveAccountPreferences: (patch: {
    displayName?: string;
    userGender?: "male" | "female";
    companionChoice?: CompanionChoice;
  }) => Promise<{ ok: boolean; error?: string }>;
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
      cloudBundleLoaded: false,
      syncError: null,
      serverCompanionPrefs: null,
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
      saveAccountPreferences: async () => ({ ok: false }),
      refreshAccountSync: async () => {},
      refreshAffiliations: async () => {},
      toggleAnonymousRank: async () => {},
      signOut: async () => {},
    };
  }
  return ctx;
}
