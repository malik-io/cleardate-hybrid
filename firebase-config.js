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
  apiKey: "",            // e.g. "AIza..." — from your Firebase web app config
  authDomain: "",        // e.g. "your-project.firebaseapp.com"
  projectId: "",         // e.g. "your-project-id"
  storageBucket: "",     // e.g. "your-project.firebasestorage.app"
  messagingSenderId: "", // e.g. "123456789012"
  appId: "",             // e.g. "1:123456789012:web:abcdef..."
  appCheckSiteKey: "",   // reCAPTCHA Enterprise site key for App Check (SETUP.md step 5)
};

// Cloud model used when Firebase AI Logic escalates to (or falls back to)
// cloud inference. Must be a Gemini model available on the free tier of the
// Gemini Developer API backend. Change here if Google renames models.
export const CLOUD_MODEL = "gemini-2.5-flash";

export function isFirebaseConfigured() {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);
}
