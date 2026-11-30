// router.js — the hybrid routing policy. This is the hackathon thesis in code:
//
//   1. ON-DEVICE first (privacy: the letter never leaves the machine).
//   2. CLOUD escalation via Firebase AI Logic when the document is long or
//      complex, when on-device is unavailable, or when on-device output is
//      low-confidence.
//   3. DETERMINISTIC validation always runs last. AI proposes, this layer
//      disposes. The route badge the UI shows comes from `route` in the
//      returned object — i.e. from what ACTUALLY ran, never from what we
//      hoped would run.
//
// Primary path when Firebase is configured: Firebase AI Logic in
// PREFER_ON_DEVICE hybrid mode (the SDK itself routes Nano ↔ cloud Gemini
// and reports inferenceSource). When Firebase is NOT configured, the direct
// Chrome Prompt API path (nano.js) is used for on-device, and there is no
// cloud to escalate to — the badge says so.

import { analyze, validateCandidates, mergeResults } from "./engine.js";
import { nanoAvailability, nanoExtract } from "./nano.js";
import { firebaseExtract } from "./firebase-ai.js";
import { isFirebaseConfigured } from "../firebase-config.js";

export const ESCALATION_CHAR_LIMIT = 4000; // long docs go to the cloud model

// No AI attempt may hang the run forever: a stalled on-device session or a
// wedged cloud call degrades honestly to the next path (or the labeled
// deterministic fallback) instead of leaving the UI spinning.
export const AI_ATTEMPT_TIMEOUT_MS = 45000;
function withTimeout(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s — treating as unavailable.`)), ms)),
  ]);
}

function confidenceOf(validation, candidateCount) {
  if (!candidateCount) return { ok: false, why: "AI returned zero candidates." };
  const rejectedRatio = validation.rejected.length / candidateCount;
  if (rejectedRatio > 0.5) return { ok: false, why: `AI low-confidence: ${validation.rejected.length}/${candidateCount} candidates failed deterministic validation.` };
  return { ok: true, why: "" };
}

// Runs the full hybrid pipeline. Returns:
// { result, route: {kind, label, detail}, ai: {used, source, rejected} }
export async function runHybrid(text, opts = {}) {
  const det = analyze(text, opts);
  const attempts = [];
  const wantsCloud = text.length > ESCALATION_CHAR_LIMIT;

  // ---- Path A: Firebase AI Logic (hybrid or cloud-only) --------------------
  if (isFirebaseConfigured()) {
    try {
      const mode = wantsCloud ? "cloud" : "hybrid";
      const out = await withTimeout(firebaseExtract(text, mode), AI_ATTEMPT_TIMEOUT_MS, "Firebase AI Logic");
      const validation = validateCandidates(out.candidates, text, { ...opts, origin: "firebase-ai-logic" });
      const conf = confidenceOf(validation, out.candidates.length);
      if (conf.ok || mode === "cloud") {
        const onDevice = out.inferenceSource === "ON_DEVICE";
        return {
          result: mergeResults(structuredClone(det), validation),
          route: {
            kind: onDevice ? "on-device" : "cloud",
            label: onDevice ? "On-device (Gemini Nano, via Firebase AI Logic)" : "Cloud (Firebase AI Logic · Gemini)",
            detail: `Firebase AI Logic ran in ${mode} mode; SDK reported inferenceSource=${out.inferenceSource || "unknown"}. ` +
              (wantsCloud ? `Document escalated to cloud: ${text.length} chars > ${ESCALATION_CHAR_LIMIT} limit. ` : "") +
              "All AI candidates were validated by the deterministic layer before display.",
          },
          ai: { used: true, source: "firebase-ai-logic", rejected: validation.rejected },
        };
      }
      attempts.push(`Firebase hybrid attempt was low-confidence (${conf.why}) — escalating to cloud-only.`);
      const out2 = await withTimeout(firebaseExtract(text, "cloud"), AI_ATTEMPT_TIMEOUT_MS, "Firebase AI Logic (cloud)");
      const v2 = validateCandidates(out2.candidates, text, { ...opts, origin: "firebase-ai-logic" });
      return {
        result: mergeResults(structuredClone(det), v2),
        route: { kind: "cloud", label: "Cloud (Firebase AI Logic · Gemini)",
          detail: attempts.join(" ") + " All AI candidates were validated by the deterministic layer before display." },
        ai: { used: true, source: "firebase-ai-logic", rejected: v2.rejected },
      };
    } catch (e) {
      attempts.push(`Firebase AI Logic unavailable: ${e.message}`);
    }
  } else {
    attempts.push("Firebase not configured (firebase-config.js is placeholder) — no cloud route exists yet. See SETUP.md.");
  }

  // ---- Path B: direct on-device Gemini Nano (no-Firebase case) -------------
  if (!wantsCloud) {
    const avail = await nanoAvailability();
    if (avail === "readily" || avail === "available" || avail === "downloadable" || avail === "downloading") {
      try {
        const out = await withTimeout(nanoExtract(text), AI_ATTEMPT_TIMEOUT_MS, "On-device Gemini Nano");
        const validation = validateCandidates(out.candidates, text, { ...opts, origin: "gemini-nano-on-device" });
        const conf = confidenceOf(validation, out.candidates.length);
        if (conf.ok) {
          return {
            result: mergeResults(structuredClone(det), validation),
            route: { kind: "on-device", label: "On-device (Gemini Nano · Chrome Prompt API)",
              detail: "Extraction ran locally in Chrome — the letter never left this machine. " +
                "All AI candidates were validated by the deterministic layer before display. " +
                (attempts.length ? "Note: " + attempts.join(" ") : "") },
            ai: { used: true, source: "gemini-nano", rejected: validation.rejected },
          };
        }
        attempts.push(`On-device attempt was low-confidence (${conf.why})`);
      } catch (e) {
        attempts.push(`On-device attempt failed: ${e.message}`);
      }
    } else {
      attempts.push(`Gemini Nano not usable here (availability: ${avail}).`);
    }
  } else {
    attempts.push(`Document is ${text.length} chars (> ${ESCALATION_CHAR_LIMIT}) — policy says escalate to cloud, and no cloud route succeeded.`);
  }

  // ---- Path C: deterministic fallback, honestly labeled --------------------
  return {
    result: det,
    route: { kind: "deterministic", label: "Deterministic fallback (rule-based engine — NOT AI output)",
      detail: "No AI route produced validated output. " + attempts.join(" ") +
        " Results below come from ClearDate's deterministic engine only, and are labeled as such on purpose." },
    ai: { used: false, source: null, rejected: [] },
  };
}
