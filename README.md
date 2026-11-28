# ClearDate Hybrid — Show Your Work

**An evidence-first deadline interpreter with hybrid inference.** Paste a
confusing official letter and ClearDate Hybrid shows every deadline it
detected — each one **classified** and **quoted from its exact source
sentence**. Short letters are read **on-device by Gemini Nano**, so the
paperwork never leaves the machine. Long or complex letters escalate to
**cloud Gemini through Firebase AI Logic**. And whichever AI ran, a
**deterministic validation layer** checks every proposed deadline against the
letter before it is shown: AI proposes, evidence disposes. When the letter
doesn't contain enough information to name a date, ClearDate refuses to
guess — it marks the item **unresolved** and asks for the one missing fact.

> **Here are the deadlines and conditions detected in your document. Verify them before relying on them.**
> ClearDate does not promise to catch every deadline, gives no accuracy guarantee, and is not legal advice.

Built for **#BuildHybridAI 2026** (Google/Firebase, Devpost — deadline
Nov 30, 2026, 2:00 PM PT), Web/Chrome platform. It is a significant in-period
update of ClearDate (built Nov 21, 2026); see `CHANGES-IN-PERIOD.md` for
exactly what was reused vs. newly built.

## The hybrid architecture

```
                 ┌─────────────────────────────────────────────┐
   letter text   │              js/router.js                    │
  ─────────────► │  1. length/complexity check                  │
                 │  2. route selection (in order):              │
                 └──────┬───────────────────┬──────────────┬───┘
                        ▼                   ▼              ▼
            ┌───────────────────┐ ┌──────────────────┐ ┌────────────────────┐
            │ FIREBASE AI LOGIC │ │ GEMINI NANO      │ │ (no AI available / │
            │ hybrid mode       │ │ direct, Chrome   │ │  AI failed / low   │
            │ PREFER_ON_DEVICE  │ │ Prompt API       │ │  confidence)       │
            │ Nano ⇄ cloud      │ │ (no-Firebase     │ │                    │
            │ Gemini, SDK picks │ │  dev path only)  │ │                    │
            └─────────┬─────────┘ └────────┬─────────┘ └─────────┬──────────┘
                      │  candidates        │  candidates         │ none
                      ▼                    ▼                     ▼
            ┌──────────────────────────────────────────────────────────────┐
            │  DETERMINISTIC LAYER (js/engine.js) — always runs, always last │
            │  • source-span check: the quoted sentence must be IN the letter │
            │  • date parsing + arithmetic done here, never by the AI         │
            │  • classification: explicit / calculated / conditional /        │
            │    unresolved (abstention)                                      │
            │  • fabricated AI spans are REJECTED and shown as rejections     │
            └──────────────────────────┬───────────────────────────────────┘
                                       ▼
              deadline cards + source citations + checklist + .ics export
              + a route badge that reports what ACTUALLY ran
```

### The four classifications (the whole point)
| Classification | Meaning |
|---|---|
| **explicit** | The date is printed in the letter. Source sentence quoted. |
| **calculated** | ClearDate did arithmetic (e.g. "within 30 days of this notice"). Every assumption is listed on the card. |
| **conditional** | The date applies only if the stated condition happens ("if payment is not received…"). |
| **unresolved** | Not enough information. **No date is invented.** ClearDate asks for the one missing fact. |

Dates in non-deadline contexts (birthdates, "founded in 1998") are listed
separately as **dates NOT treated as deadlines**, with the reason.

### The abstention flow (headline demo)
A letter saying *"respond within 14 calendar days of receiving this notice"*
produces **"Needs one fact — when was it received?"** and no date. Only after
the user supplies a receipt date does ClearDate show an **illustrative
calculated date** (received Nov 21, 2026 → Dec 5, 2026) with assumptions
stated. This holds even when the deadline was proposed by an AI — the
validation layer abstains on the AI's behalf.

## Run it

```bash
cd build-hybrid-ai
python3 -m http.server 8000        # any static server works
# open http://localhost:8000 in desktop Chrome
node test/run-tests.mjs            # headless deterministic tests (14 tests)
```

- **No Firebase config yet?** The app still runs: direct Gemini Nano if
  Chrome offers it, otherwise honestly-labeled deterministic mode. The route
  badge will say exactly that. To enable the full Firebase AI Logic hybrid
  path, follow **SETUP.md** (free tier, no billing, ~15 minutes) and paste
  your project's values into `firebase-config.js` (placeholder as shipped).
- **On-device inference** needs desktop Chrome ≥ 139 with the Prompt API /
  Gemini Nano enabled — SETUP.md step 6.

## Files
| File | What |
|---|---|
| `index.html`, `js/app.js` | Static web UI, route badge, rejection panel |
| `js/router.js` | Hybrid routing policy (on-device → cloud → deterministic) |
| `js/firebase-ai.js` | Firebase AI Logic (CDN SDK): hybrid model, structured output, App Check |
| `js/nano.js` | Direct Chrome Prompt API path (isolated; no-Firebase dev path) |
| `js/engine.js` | Deterministic engine + AI-candidate validation (the product's spine) |
| `js/samples.js` | The 4 synthetic sample letters (100% fictional) |
| `firebase-config.js` | **Placeholder** Firebase config — no real values |
| `SETUP.md` | The Firebase console steps Miles must do (free tier) |
| `CHANGES-IN-PERIOD.md` | Reused vs. newly built — the Devpost in-period summary |
| `DEVPOST-DRAFT.md` | Full draft submission text |
| `DEMO-SCRIPT.md` | ≤3-minute demo video script |
| `TEST-EVIDENCE.md` | What was actually run and verified — and what was not |

## How it maps to the hackathon
- **Hybrid thesis, literally:** on-device Gemini Nano for the common case
  (private, instant, offline-capable), cloud Gemini via Firebase AI Logic
  for the hard cases, one app, seamless route — with a UI badge that proves
  which route ran instead of asserting it.
- **All AI inference through Firebase AI Logic** in the submitted
  configuration: the Firebase path uses AI Logic's `PREFER_ON_DEVICE` hybrid
  mode, in which the SDK itself runs Nano on-device via the Prompt API and
  falls back to cloud Gemini, reporting `inferenceSource` per response.
- **Why paperwork is the right hybrid workload:** benefits, court and utility
  letters are exactly the documents people least want uploaded to a cloud —
  and exactly the documents where a confidently wrong date does real harm.
  On-device-first is a privacy feature; deterministic validation +
  abstention is a safety feature.
- **Free tier throughout:** Spark plan + Gemini Developer API backend; App
  Check via debug token for dev. No billing account required.

## Honest limitations
- Browser-only paths (Nano live extraction, Firebase hybrid routing, App
  Check) are implemented against the documented APIs but were **not
  live-tested** at build time — they need the SETUP.md project + desktop
  Chrome. The deterministic path is fully tested headlessly.
- Business-day math ignores public holidays/jurisdictions; conflict detection
  covers hearing-date phrasing; no OCR/PDF import (paste or .txt upload).
- The direct Nano path (js/nano.js) exists for the un-configured dev case;
  in the submitted configuration the Firebase AI Logic hybrid path is the AI
  route, keeping all inference inside AI Logic as the rules require.
