// nano.js — ON-DEVICE layer: Chrome's built-in Gemini Nano via the Prompt API
// (window.LanguageModel, formerly window.ai.languageModel).
//
// Isolated on purpose: this module is the only place that touches the Prompt
// API. It never assigns dates or classifications — it returns raw candidate
// proposals in the shared candidate shape, and js/engine.js
// validateCandidates() decides what survives. If the API is missing, the
// model is still downloading, or the output isn't parseable JSON, this layer
// reports that honestly and the router escalates or falls back.
//
// NOTE on scope: in the submitted architecture the primary hybrid path is
// Firebase AI Logic (js/firebase-ai.js), whose PREFER_ON_DEVICE mode itself
// runs Gemini Nano on-device through this same Prompt API and falls back to
// cloud Gemini — so all AI inference in the Firebase path goes through
// Firebase AI Logic. This direct module exists for the no-Firebase-config
// case (local demos, offline development) and is labeled as such in the UI.

const CANDIDATE_INSTRUCTIONS = `You extract deadline candidates from an official letter.
Return ONLY a JSON array. Each item must be:
{"phrase": string, "source_span": string, "date_text": string|null,
 "relative": {"n": number, "unit": string, "anchor": "notice"|"receipt"|"unknown"}|null,
 "condition": boolean}
Rules:
- source_span MUST be copied word-for-word from the letter. Never paraphrase.
- date_text is the exact date phrase from the letter, or null if the deadline is relative.
- For "within N days of receiving this notice", use relative with anchor "receipt".
- For "within N days of this notice", use relative with anchor "notice".
- Do NOT calculate any dates yourself. Do NOT invent dates that are not in the letter.
- Ignore birthdates and historical dates.`;

function getLanguageModel() {
  if (typeof window === "undefined") return null;
  return window.LanguageModel || (window.ai && window.ai.languageModel) || null;
}

// Returns "readily" | "downloadable" | "downloading" | "no" | "unsupported"
export async function nanoAvailability() {
  const LM = getLanguageModel();
  if (!LM) return "unsupported";
  try {
    if (typeof LM.availability === "function") return await LM.availability();
    if (typeof LM.capabilities === "function") {
      const c = await LM.capabilities();
      return c && c.available ? c.available : "no";
    }
    return "no";
  } catch { return "no"; }
}

export function parseCandidateJSON(raw) {
  if (typeof raw !== "string") throw new Error("On-device model returned a non-string response.");
  const start = raw.indexOf("["), end = raw.lastIndexOf("]");
  if (start === -1 || end === -1) throw new Error("On-device model did not return a JSON array — treating as low-confidence.");
  const parsed = JSON.parse(raw.slice(start, end + 1));
  if (!Array.isArray(parsed)) throw new Error("On-device model JSON was not an array — treating as low-confidence.");
  return parsed;
}

// Run on-device extraction. Resolves { candidates, raw } or throws with a
// human-readable reason the router can show.
export async function nanoExtract(text) {
  const LM = getLanguageModel();
  if (!LM) throw new Error("Prompt API (window.LanguageModel) is not present in this browser.");
  const avail = await nanoAvailability();
  if (avail === "no" || avail === "unsupported")
    throw new Error(`Gemini Nano is not available on this device (availability: ${avail}).`);
  const session = await LM.create({
    initialPrompts: [{ role: "system", content: CANDIDATE_INSTRUCTIONS }],
  });
  try {
    const raw = await session.prompt(`Letter:\n"""\n${text}\n"""\nReturn the JSON array of deadline candidates now.`);
    return { candidates: parseCandidateJSON(raw), raw };
  } finally {
    if (session && typeof session.destroy === "function") session.destroy();
  }
}
