import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getFirestore, type Firestore } from "firebase/firestore";
import { getDatabase, type Database } from "firebase/database";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
  databaseURL: (
    process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL ||
    (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID
      ? `https://${process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID}-default-rtdb.asia-southeast1.firebasedatabase.app`
      : undefined)
  )?.replace(/\/+$/, ""),
};

let cachedApp: FirebaseApp | null = null;
let cachedFirestore: Firestore | null = null;
let cachedRtdb: Database | null = null;

export function hasFirebaseConfig(): boolean {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);
}

export function getFirebaseApp(): FirebaseApp | null {
  if (typeof window === "undefined" || !hasFirebaseConfig()) return null;
  if (cachedApp) return cachedApp;
  try {
    cachedApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
    return cachedApp;
  } catch {
    return null;
  }
}

export function getFirestoreDb(): Firestore | null {
  const app = getFirebaseApp();
  if (!app) return null;
  if (cachedFirestore) return cachedFirestore;
  try {
    cachedFirestore = getFirestore(app);
    return cachedFirestore;
  } catch {
    return null;
  }
}

export function getRealtimeDb(): Database | null {
  const app = getFirebaseApp();
  if (!app || !firebaseConfig.databaseURL) return null;
  if (cachedRtdb) return cachedRtdb;
  try {
    cachedRtdb = getDatabase(app);
    return cachedRtdb;
  } catch {
    return null;
  }
}

export async function initFirebaseAnalytics(): Promise<void> {
  if (typeof window === "undefined" || !firebaseConfig.measurementId) return;
  const app = getFirebaseApp();
  if (!app) return;
  try {
    const { isSupported, getAnalytics } = await import("firebase/analytics");
    if (await isSupported()) {
      getAnalytics(app);
    }
  } catch {
    // Analytics unsupported or blocked by cookie consent / browser privacy shield
  }
}
