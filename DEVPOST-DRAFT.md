# DEVPOST-DRAFT — #BuildHybridAI 2026 submission text (draft, not submitted)

**Project name:** ClearDate Hybrid — Show Your Work
**Platform selection:** Web (Chrome) — also in contention for Best Web/Chrome app
**Tagline:** Your benefits letter never has to leave your laptop — and your AI never gets to invent a deadline.

---

## What it does

ClearDate Hybrid is an evidence-first deadline interpreter for the most
consequential paperwork in people's lives: benefits renewals, court notices,
utility shutoff warnings. Paste a letter and it returns every deadline it can
support — each one **classified** (explicit / calculated / conditional /
unresolved), **quoted from its exact source sentence**, with consequences,
amounts, reference numbers, a step-by-step checklist, and a calendar (.ics)
export containing only genuinely dated items.

Its defining behavior is **abstention**: when a letter says "respond within
14 calendar days of *receiving* this notice" and never says when it was
received, ClearDate does not hallucinate a date. It asks for the one missing
fact, then shows an *illustrative* calculated date with its assumptions
printed on the card. Conflicting dates are flagged, never silently resolved.
Birthdates and historical dates are listed as "dates NOT treated as
deadlines," with reasons.

> Here are the deadlines and conditions detected in your document. Verify them before relying on them.

## How the hybrid architecture works

ClearDate Hybrid is built on **Firebase AI Logic** with **hybrid inference**:

1. **On-device first.** Short letters are processed with the Firebase AI
   Logic Web SDK in `InferenceMode.PREFER_ON_DEVICE`: the SDK runs **Gemini
   Nano in Chrome** via the Prompt API, so the letter is classified and
   extracted locally — private, instant, offline-capable. For people
   handling benefits or court paperwork, "this never left my machine" is the
   feature.
2. **Cloud escalation.** Long or complex documents (over ~4,000 characters),
   or low-confidence on-device results, escalate to **cloud Gemini through
   Firebase AI Logic** (`ONLY_IN_CLOUD`, Gemini Developer API backend, free
   tier) for the full evidence-cited obligation map.
3. **Deterministic validation — always.** Whichever model ran, it may only
   *propose* structured candidates {phrase, source_span, date_text,
   relative, condition}. A dependency-free deterministic engine then
   disposes: a candidate is accepted only if its source_span literally
   appears in the letter and its date arithmetic checks out. Fabricated
   spans are **rejected — and the rejections are shown in the UI**, because
   an AI claim that can't be verified should never become someone's court
   date. The app's **route badge** reports where inference actually ran,
   using the SDK's own `inferenceSource`, never an assumption.
4. **Honest fallback.** If no AI route is available, the deterministic engine
   still produces the full evidence-cited analysis, labeled in plain language
   as deterministic output — never dressed up as AI success.

App Check is enabled (reCAPTCHA Enterprise provider; debug token for local
development). No accounts, no cloud storage of letters, no autonomous filing.

## What was built during the submission period

(Submissions opened Nov 11, 2026. Full detail: CHANGES-IN-PERIOD.md in the repo.)

ClearDate Hybrid significantly updates **ClearDate** (built Nov 21, 2026,
also in-period), a deterministic deadline interpreter with a 40-case
synthetic benchmark. Reused: the extraction rules/classification model, the
4 synthetic sample letters, and the claims limitation. **Newly built for this
hackathon:** the JavaScript port of the engine; the hybrid routing layer;
the Firebase AI Logic integration (hybrid `PREFER_ON_DEVICE` mode, structured
JSON output with response schemas, App Check); the direct Prompt API
on-device path for un-configured development; the AI-candidate validation
layer with visible rejections; the static browser UI with live inference
route badge; and a 14-test headless harness verifying the deterministic core
— including the abstention case in both directions (no date without a
receipt date; Dec 5, 2026 when receipt is Nov 21, 2026).

## Tech stack
Firebase AI Logic (Web SDK via CDN, Gemini Developer API backend) · Gemini
Nano (Chrome Prompt API) · vanilla JS ES modules · deterministic rule engine
(no dependencies) · static hosting anywhere.

## Try it / repo / video
- Public repo: https://github.com/malik-io/cleardate-hybrid (pushed Nov 27, 2026; firebase-config.js ships as placeholder — real values are pasted locally per SETUP.md, never committed)
- Demo video (≤3 min, YouTube): *(to be filled in — script in DEMO-SCRIPT.md)*

## Honest scope note (keep in submission)
The deterministic engine and validation layer are fully tested headlessly
(14/14 tests, synthetic sample letters). The live Firebase/Nano paths follow
the documented APIs and are demonstrated in the video on desktop Chrome with
the project configured per the repo's SETUP.md. ClearDate is an aid, not
legal advice, and does not promise to catch every deadline.
