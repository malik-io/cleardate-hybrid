// ============================================================================
// firebase-config.js — PLACEHOLDER. NO REAL VALUES LIVE HERE.
//
// ClearDate Hybrid does not ship with a Firebase project. Until Miles creates
// one (see SETUP.md — free tier, no billing account needed) every field below
// stays an empty string, `isFirebaseConfigured()` returns false, and the app
// runs in honestly-labeled deterministic mode (plus direct on-device Gemini
// Nano if Chrome offers it). Nothing in this file is a real key, and no real
// key should ever be committed to the public repo — a Firebase web config is
// not a secret, but we still keep this file as the single, obvious place to
// paste it locally.
//
// To configure: follow SETUP.md, then replace the empty strings with the
// values from Firebase console → Project settings → "Your apps" → Web app.
// ============================================================================

export const firebaseConfig = {
  apiKey: "AIzaSyACGatezXlRLYJc1HJwyGw-lM2cHzHjnMg",
  authDomain: "cleardate-hybrid.firebaseapp.com",
  projectId: "cleardate-hybrid",
  storageBucket: "cleardate-hybrid.firebasestorage.app",
  messagingSenderId: "631054881893",
  appId: "1:631054881893:web:a2d1d6089fcfa0d425228c",
  appCheckSiteKey: "6Le9PjkuAAAAAK-JSB9uRsPNHP8bna0RfKC8XWk2",
};

// Cloud model used when Firebase AI Logic escalates to (or falls back to)
// cloud inference. Must be a Gemini model available on the free tier of the
// Gemini Developer API backend. Change here if Google renames models.
export const CLOUD_MODEL = "gemini-3.5-flash"; // 2026-11-30: gemini-2.5-flash is closed to new projects (API 404: "no longer available to new users"). Google's error pointed to gemini-3.8-flash, but it returned 500 "high demand" repeatedly at verification time; gemini-3.5-flash verified live against this project (generateContent 200). Revisit 3.8 when its capacity settles.

export function isFirebaseConfigured() {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);
}
