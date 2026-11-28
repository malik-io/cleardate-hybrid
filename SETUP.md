# SETUP — what Miles must do in the Firebase console (one time, ~15 minutes)

ClearDate Hybrid ships with a **placeholder** `firebase-config.js`. Until the
steps below are done, the app still runs — in honestly-labeled deterministic
mode, plus direct on-device Gemini Nano if Chrome offers it — but there is
**no cloud route**, and the hackathon requires all AI inference to go through
Firebase AI Logic, so these steps are required before submission.

Everything here is on the **free tier (Spark plan)**. **No billing account is
required.** Do NOT upgrade to Blaze for this.

## Step 1 — Create the Firebase project
1. Go to https://console.firebase.google.com and sign in as Miles.
2. **Add project** → name it e.g. `cleardate-hybrid` → accept terms → Create.
3. When offered Google Analytics, you can turn it **off** — AI Logic doesn't need it.

## Step 2 — Register the web app and get the config
1. In the project overview, click the **Web** icon (`</>`) to add an app.
2. App nickname: `cleardate-hybrid-web`. **Do not** check "Firebase Hosting" (not needed).
3. Register app. Firebase shows a `firebaseConfig` object — copy those six
   values into this repo's `firebase-config.js`, replacing the empty strings.
   (That config is a project identifier, not a password — but we keep it out
   of git until the repo is ready to go public for submission.)

## Step 3 — Turn on Firebase AI Logic (Gemini Developer API backend)
1. In the console's left nav, open **Build → AI Logic** (a.k.a. "Firebase AI Logic").
2. Click **Get started** and choose the **Gemini Developer API** backend
   (the free-tier option). Do **not** choose Vertex AI — that one needs billing.
3. This provisions a Gemini API key for the project automatically; there is
   nothing to paste anywhere — the Web SDK uses the config from Step 2.

## Step 4 — App Check: create the reCAPTCHA Enterprise key
Firebase AI Logic requires App Check.
1. Console → **Build → App Check** → **Apps** tab → select the web app → register **reCAPTCHA Enterprise**.
2. Firebase will show a **site key**. Put it in `firebase-config.js` as `appCheckSiteKey`.
3. Also add your domains under the provider settings if prompted
   (`localhost` is fine for local testing).

## Step 5 — App Check: register a debug token for local testing
Debug tokens are accepted for this hackathon and are the fastest local path:
1. Run the app locally (see README) in desktop Chrome and open DevTools → Console.
2. Because the app sets `FIREBASE_APPCHECK_DEBUG_TOKEN = true` in dev, the
   console prints a **debug token** (a UUID). Copy it.
3. Console → **App Check → Apps → ⋮ menu on the web app → Manage debug tokens → Add debug token** → paste it → Save.
4. **Do not enforce** App Check on AI Logic until the debug token is registered,
   or local calls will be rejected. (Enforcement can be turned on later.)

## Step 6 — Gemini Nano on this machine (for the on-device route)
1. Use **desktop Chrome, version 139 or higher** (chrome://settings/help).
2. Go to `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` → **Enabled** → Relaunch.
   (Also `#optimization-guide-on-device-model` → Enabled if Nano hasn't downloaded.)
3. Open `chrome://components`, find **Optimization Guide On Device Model**, Check for update — the model downloads in the background (can take a while).
4. Reload the app: the environment line at the top should report Nano
   availability as `readily`.

## Step 7 — Verify end-to-end
1. `python3 -m http.server 8000` in this folder → open http://localhost:8000 in Chrome.
2. Load the **abstention sample** and run it: the route badge should show a
   Firebase AI Logic route (on-device or cloud, per the SDK's own report).
3. Load the **benefits sample**, then paste a letter longer than 4,000 chars:
   the badge should show the cloud escalation route.
4. If anything fails, the badge falls back to "Deterministic fallback" and its
   detail line says why — that text is what to troubleshoot from.

## Costs / limits to know
- Spark (free) tier + Gemini Developer API free tier suffice for judging-scale demo traffic.
- No credit card, no Blaze upgrade, no paid APIs anywhere in this build.
