"use client";

import { useSyncExternalStore } from "react";
import { getStorageRevision, subscribeStorage } from "@/lib/storage";

export function useStorageRevision(): number {
  return useSyncExternalStore(
    subscribeStorage,
    getStorageRevision,
    () => -1
  );
}
