# CHANGES-IN-PERIOD — what was built during the submission period

#BuildHybridAI 2026 submissions opened **Nov 11, 2026**. Existing apps are
eligible if significantly updated during the submission period, with a summary
of what was built in-period. This file is that summary — and it is written to
be pasted into the Devpost submission (see DEVPOST-DRAFT.md).

## Starting point (also in-period)

**ClearDate — Show Your Work** (`~/workspace/slay-hacks-2026/`, built
**Nov 21, 2026** — inside the submission period): a zero-dependency Python
web app whose deterministic engine extracts deadlines from official letters,
quotes the exact source sentence for every item, classifies each item
explicit / calculated / conditional / unresolved, abstains when a date can't
be supported (missing receipt date, conflicting hearing dates), and exports a
checklist + .ics calendar file. It shipped with a 40-case synthetic benchmark
(precision/recall 1.000 on those synthetic cases, abstention 5/5, conflicts
3/3 — synthetic only, not real-world performance).

## What was reused vs. what is new in ClearDate Hybrid (built Nov 21, 2026)

### Reused from ClearDate (unchanged in substance)
- The deterministic extraction rules and classification model
  (explicit / calculated / conditional / unresolved), including source-span
  citation, non-deadline-date filtering (birthdates, historical dates),
  conflict flagging, consequence/amount/phone/reference extraction, checklist
  and .ics generation.
- The 4 synthetic sample letters, verbatim.
- The claims limitation, verbatim: *"Here are the deadlines and conditions
  detected in your document. Verify them before relying on them."*

### Newly built for #BuildHybridAI (the significant update)
1. **Full JavaScript port of the engine** (`js/engine.js`) — the Python engine
   re-implemented as a dependency-free ES module so it can run in the browser
   and validate AI output client-side. Verified to reproduce the Python
   original's classifications on all 4 samples (TEST-EVIDENCE.md). One
   deliberate porting fix: week/month relative units now convert properly
   (the Python prototype mishandled weeks on the receipt-anchored path);
   months are calendar months.
2. **Hybrid inference routing** (`js/router.js`) — on-device first, cloud
   escalation for long/complex documents (>4,000 chars) or low-confidence
   on-device output, deterministic validation always last. A live **inference
   route badge** reports what actually ran, from the SDK's own
   `inferenceSource` where available.
3. **Firebase AI Logic integration** (`js/firebase-ai.js`) — Firebase Web SDK
   via CDN modular imports; `getAI` with the Gemini Developer API backend;
   `getGenerativeModel` in `InferenceMode.PREFER_ON_DEVICE` hybrid mode with
   structured JSON output (`inCloudParams.responseSchema` /
   `onDeviceParams.responseConstraint`); App Check initialization
   (reCAPTCHA Enterprise provider + debug-token dev flow). All AI inference in
   this path goes through Firebase AI Logic.
4. **Direct on-device Gemini Nano path** (`js/nano.js`) — Chrome Prompt API
   (`window.LanguageModel`) availability check + extraction, used when no
   Firebase config exists yet (local/offline development). Cleanly isolated;
   labeled in the UI when it runs.
5. **AI-candidate validation layer** (`validateCandidates()` in
   `js/engine.js`) — both AI layers may only *propose* candidates
   {phrase, source_span, date_text, relative, condition}. A candidate is
   accepted only if its source_span literally appears in the letter and the
   deterministic parser/calculator confirms the date; fabricated spans are
   rejected and shown to the user as rejections. Abstention is preserved
   end-to-end: an AI-proposed receipt-anchored deadline with no known receipt
   date still resolves to `unresolved`, never a guessed date.
6. **New browser UI** (`index.html`, `js/app.js`) — static web app (no Python
   server), route badge, environment check (Nano availability + Firebase
   configured?), AI-rejection panel, in-browser .ics download.
7. **Test harness** (`test/run-tests.mjs`) — 14 headless Node tests over the
   deterministic engine and the validation layer, including the abstention
   case both ways (no date without a receipt date; Dec 5, 2026 with receipt
   Nov 21, 2026). All passing; see TEST-EVIDENCE.md for what was and was not
   live-tested.

## Honest scope note
Browser-only paths (Gemini Nano live extraction, Firebase AI Logic live
routing, App Check token exchange) are implemented against the documented
Firebase/Chrome APIs but were **not live-tested** at build time — they require
the Firebase project setup in SETUP.md and desktop Chrome. The deterministic
path is fully tested. Nothing in this file or the submission claims a live
test that didn't happen.
