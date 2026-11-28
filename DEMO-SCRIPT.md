# DEMO-SCRIPT — ClearDate Hybrid (≤ 3 minutes, YouTube)

Prereqs before recording (SETUP.md): Firebase project configured
(`firebase-config.js` filled), App Check debug token registered, desktop
Chrome ≥139 with Gemini Nano `readily`, app served at http://localhost:8000.
Record at 1080p; keep the route badge visible in frame at all times — it's
the proof, not a prop.

---

**0:00–0:20 — The problem**
> "This is a benefits renewal letter. Buried in it are four different
> deadlines, a consequence for each one, and one date that isn't a deadline
> at all. Miss the wrong one and your food benefits stop. ClearDate Hybrid
> reads letters like this — and shows its work."
*(Show the benefits sample loaded, unrun.)*

**0:20–1:05 — On-device extraction**
> "I'll run it. Watch the badge: **On-device — Gemini Nano, via Firebase AI
> Logic.** The letter never left this laptop. No upload, no cloud — which
> matters, because this is exactly the kind of paperwork people don't want
> on someone else's server."
*(Click "Show me the evidence." Point at each card: explicit Dec 5 interview,
calculated Dec 10 with assumptions shown, conditional Jan 1, the unresolved
"within 10 days" item. Show the amounts/references/checklist, click .ics
download.)*
> "Every date quotes the exact sentence it came from. Every calculation
> prints its assumptions."

**1:05–1:50 — Cloud escalation**
*(Paste the long version of the court letter — append extra pages of
synthetic case text until it's over 4,000 characters; the file
`demo-long-letter.txt` if prepared, otherwise paste the court sample twice
with the second copy labeled as additional case correspondence.)*
> "Same app, longer document. The router escalates: **Cloud — Firebase AI
> Logic.** Big documents get the cloud model; the badge tells you which one
> actually ran, from the SDK's own report — we never just claim hybrid."
*(Show the court results: hearing Jan 15 2027, the calculated Jan 1
"14 days before the hearing" card.)*

**1:50–2:40 — The abstention (the moment that matters)**
*(Load the "Response Required — abstention demo" sample and run it.)*
> "This letter says: respond within 14 calendar days of *receiving* this
> notice. It never says when it was received. A normal AI would just give
> you a date. ClearDate won't."
*(Show the red unresolved card: "Needs one fact — when was it received?" Also
point at "Dates NOT treated as deadlines": the March 3, 1990 birthdate.)*
> "It asks. I received it November 21st…"
*(Enter receipt date 2026-11-21, click Calculate.)*
> "…and now it shows December 5th — labeled *illustrative*, assumptions
> printed: counting starts the next day, no holiday rules, verify before
> relying. The AI proposed; the deterministic layer disposed. That's the
> whole philosophy: an AI claim that can't be verified against the letter
> never becomes your deadline."

**2:40–3:00 — Close**
> "ClearDate Hybrid. On-device when it can be, cloud when it needs to be,
> evidence either way. Here are the deadlines detected in your document —
> verify them before relying on them. We do."
*(End card: project name, repo URL, "Built with Firebase AI Logic ·
#BuildHybridAI 2026".)*

---

Fallback if Nano won't cooperate on recording day: record the deterministic
badge honestly and narrate why ("on this machine Nano isn't available, so
you're seeing the labeled fallback — the Firebase hybrid path is in the
repo") — do NOT fake a route badge. Ever.
