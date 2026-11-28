// firebase-ai.js — CLOUD + HYBRID layer: Firebase AI Logic (Web SDK, CDN).
//
// Isolated on purpose: this module is the only place that imports Firebase.
// It is loaded dynamically (import() inside functions) so the app still runs
// with zero network/CDN access in deterministic mode.
//
// Hybrid design (per Firebase AI Logic docs for web):
//   const ai = getAI(app, { backend: new GoogleAIBackend() });
//   const model = getGenerativeModel(ai, {
//     mode: InferenceMode.PREFER_ON_DEVICE,          // Nano first, cloud fallback
//     inCloudParams:  { model: CLOUD_MODEL, generationConfig: { responseMimeType: "application/json", responseSchema } },
//     onDeviceParams: { promptOptions: { responseConstraint: responseSchema } },
//   });
// The SDK itself runs Gemini Nano on-device via Chrome's Prompt API when
// available and falls back to cloud Gemini otherwise, and reports which one
// actually ran via result.response.inferenceSource (ON_DEVICE / IN_CLOUD).
// App Check is initialized with the debug provider path for local/dev use:
// set self.FIREBASE_APPCHECK_DEBUG_TOKEN before initializeAppCheck — debug
// tokens are accepted for this hackathon (see SETUP.md for the console step).
//
// Like nano.js, this layer only PROPOSES candidates in the shared shape;
// js/engine.js validateCandidates() disposes.

import { firebaseConfig, CLOUD_MODEL, isFirebaseConfigured } from "../firebase-config.js";

const SDK_VERSION = "12.5.0"; // Firebase JS SDK on the gstatic CDN; bump here only.
const CDN = (name) => `https://www.gstatic.com/firebasejs/${SDK_VERSION}/${name}`;

const CANDIDATE_INSTRUCTIONS = `You extract deadline candidates from an official letter.
Return ONLY JSON matching the provided schema: an object with a "candidates" array.
Each candidate: {"phrase": string, "source_span": string, "date_text": string|null,
 "relative": {"n": number, "unit": string, "anchor": "notice"|"receipt"|"unknown"}|null,
 "condition": boolean}
Rules:
- source_span MUST be copied word-for-word from the letter. Never paraphrase.
- date_text is the exact date phrase from the letter, or null if the deadline is relative.
- For "within N days of receiving this notice", use relative with anchor "receipt".
- For "within N days of this notice", use relative with anchor "notice".
- Do NOT calculate any dates yourself. Do NOT invent dates that are not in the letter.
- Ignore birthdates and historical dates.`;

let _app = null, _ai = null, _sdk = null;

async function loadSDK() {
  if (_sdk) return _sdk;
  const [appMod, aiMod, checkMod] = await Promise.all([
    import(/* @vite-ignore */ CDN("firebase-app.js")),
    import(/* @vite-ignore */ CDN("firebase-ai.js")),
    import(/* @vite-ignore */ CDN("firebase-app-check.js")),
  ]);
  _sdk = { appMod, aiMod, checkMod };
  return _sdk;
}

export async function initFirebaseAI() {
  if (!isFirebaseConfigured())
    throw new Error("Firebase is not configured — firebase-config.js still has placeholder (empty) values. See SETUP.md.");
  const { appMod, aiMod, checkMod } = await loadSDK();
  if (!_app) {
    _app = appMod.initializeApp(firebaseConfig);
    // App Check (required by Firebase AI Logic). Provider: reCAPTCHA
    // Enterprise. For local/dev, setting self.FIREBASE_APPCHECK_DEBUG_TOKEN =
    // true before initializeAppCheck makes the SDK print a debug token in the
    // browser console; Miles registers that token once in the Firebase console
    // (App Check → Apps → Manage debug tokens) — debug tokens are accepted for
    // this hackathon. If no site key is configured yet, App Check init is
    // skipped with a warning instead of failing the whole app (SETUP.md step 5
    // explains; AI Logic calls will be rejected if the project enforces App
    // Check before this is done).
    const siteKey = firebaseConfig.appCheckSiteKey;
    if (siteKey) {
      if (typeof self !== "undefined" && self.FIREBASE_APPCHECK_DEBUG_TOKEN === undefined)
        self.FIREBASE_APPCHECK_DEBUG_TOKEN = true; // dev/debug-token flow
      checkMod.initializeAppCheck(_app, {
        provider: new checkMod.ReCaptchaEnterpriseProvider(siteKey),
        isTokenAutoRefreshEnabled: true,
      });
    } else {
      console.warn("[ClearDate Hybrid] No appCheckSiteKey in firebase-config.js — App Check not initialized. See SETUP.md step 5.");
    }
    _ai = aiMod.getAI(_app, { backend: new aiMod.GoogleAIBackend() });
  }
  return { ai: _ai, sdk: aiMod };
}

function candidateSchema(Schema) {
  const relative = Schema.object({
    properties: {
      n: Schema.number(),
      unit: Schema.string(),
      anchor: Schema.enumeration({ values: ["notice", "receipt", "unknown"] }),
    },
    optionalProperties: ["n", "unit", "anchor"],
  });
  const candidate = Schema.object({
    properties: {
      phrase: Schema.string(),
      source_span: Schema.string(),
      date_text: Schema.string({ nullable: true }),
      relative: Schema.object({
        properties: relative.properties, optionalProperties: ["n", "unit", "anchor"], nullable: true,
      }),
      condition: Schema.boolean(),
    },
    optionalProperties: ["date_text", "relative", "condition"],
  });
  return Schema.object({ properties: { candidates: Schema.array({ items: candidate }) } });
}

// mode: "hybrid" (PREFER_ON_DEVICE) | "cloud" (ONLY_IN_CLOUD)
// Resolves { candidates, raw, inferenceSource } — inferenceSource is the
// SDK's own report of where inference ran ("ON_DEVICE" | "IN_CLOUD" | null).
export async function firebaseExtract(text, mode = "hybrid") {
  const { ai, sdk } = await initFirebaseAI();
  const { getGenerativeModel, InferenceMode, Schema } = sdk;
  const schema = candidateSchema(Schema);
  const model = getGenerativeModel(ai, {
    mode: mode === "cloud" ? InferenceMode.ONLY_IN_CLOUD : InferenceMode.PREFER_ON_DEVICE,
    inCloudParams: {
      model: CLOUD_MODEL,
      generationConfig: { responseMimeType: "application/json", responseSchema: schema },
    },
    onDeviceParams: { promptOptions: { responseConstraint: schema } },
  });
  const prompt = `${CANDIDATE_INSTRUCTIONS}\n\nLetter:\n"""\n${text}\n"""`;
  const result = await model.generateContent(prompt);
  const raw = result.response.text();
  let parsed;
  try { parsed = JSON.parse(raw); }
  catch { throw new Error("Firebase AI Logic returned non-JSON output — treating as low-confidence."); }
  const candidates = Array.isArray(parsed) ? parsed : parsed.candidates;
  if (!Array.isArray(candidates)) throw new Error("Firebase AI Logic JSON had no candidates array — treating as low-confidence.");
  return { candidates, raw, inferenceSource: result.response.inferenceSource || null };
}
