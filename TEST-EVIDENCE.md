# TEST-EVIDENCE — ClearDate Hybrid (actually run, not claimed)

Environment: Node v24.22.1, Python 3.12.3, on the build VM, Nov 21, 2026.
Scope honesty up front: **only the deterministic path was tested.** Gemini
Nano (Chrome Prompt API) and Firebase AI Logic are browser-only APIs — there
is no Chrome/Firebase project on this VM — so those code paths were
syntax-checked and isolated (js/nano.js, js/firebase-ai.js) but **NOT
live-tested**. Do not claim otherwise anywhere.

## 1. Syntax checks
```
$ node --check js/engine.js && node --check js/router.js && node --check js/app.js \
  && node --check js/nano.js && node --check js/firebase-ai.js && node --check js/samples.js \
  && node --check firebase-config.js
syntax OK
```

## 2. Deterministic engine + candidate-validation harness
```
$ node test/run-tests.mjs
PASS  benefits classifications
PASS  benefits doc type + refs
PASS  court classifications (incl. 14-days-before-hearing = 2027-01-01)
PASS  utility classifications
PASS  abstention: no date invented without receipt date
PASS  abstention: birthdate ignored, not a deadline
PASS  abstention resolved: receipt Nov 21, 2026 + 14 calendar days = Dec 5, 2026
PASS  conflict: both hearing dates flagged unresolved, none picked
PASS  validation: real candidate accepted, fabricated span rejected, empty span rejected
PASS  validation: AI receipt-relative candidate abstains without receipt date
PASS  validation: AI receipt-relative candidate calculates Dec 5, 2026 with receipt date
PASS  merge: duplicate AI item not double-counted
PASS  ics: contains dated events, never the unresolved item
PASS  claims limitation verbatim

14 passed, 0 failed
Scope note: deterministic engine + candidate-validation logic only.
Gemini Nano (Chrome Prompt API) and Firebase AI Logic are browser-only and
were NOT live-tested by this harness.
```

Key verified behaviors:
- The JS port reproduces the Python original's classifications on all 4
  sample letters exactly (compare ~/workspace/slay-hacks-2026/TEST-EVIDENCE.md).
- **Abstention:** the abstention sample returns `unresolved` with
  `needs_fact: receipt_date` and NO date; with receipt date 2026-11-21 it
  returns calculated **2026-12-05** with assumptions listed.
- **Validation:** a candidate whose source_span is fabricated
  ("You must pay by February 30, 2027.") is rejected; a candidate with an
  empty span is rejected; a genuine candidate is accepted and de-duplicated
  against the deterministic result on merge.

## 3. Static serving smoke test
```
$ python3 -m http.server 8899   (from ~/workspace/build-hybrid-ai)
index.html          200
js/engine.js        200
firebase-config.js  200
```

## NOT tested (needs Miles / a real browser — see SETUP.md)
- Chrome Gemini Nano availability + Prompt API extraction (js/nano.js).
- Firebase AI Logic hybrid routing, `inferenceSource` reporting, App Check
  debug-token flow (js/firebase-ai.js) — requires the Firebase project from
  SETUP.md and desktop Chrome.
- End-to-end UI in a browser (the page was served, not rendered/clicked here).
