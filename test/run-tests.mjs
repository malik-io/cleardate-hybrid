// Headless tests for the ClearDate Hybrid deterministic engine (js/engine.js).
// Run: node test/run-tests.mjs   (Node 18+, no dependencies)
// Browser-only layers (Gemini Nano Prompt API, Firebase AI Logic) cannot run
// here — this harness covers the deterministic core + AI-candidate validation
// logic only, and says so in its output.
import { analyze, validateCandidates, mergeResults, makeICS } from "../js/engine.js";
import { SAMPLES } from "../js/samples.js";

const TODAY = "2026-11-21";
let pass = 0, fail = 0;
function check(name, cond, detail = "") {
  if (cond) { pass++; console.log(`PASS  ${name}`); }
  else { fail++; console.log(`FAIL  ${name}  ${detail}`); }
}
const byId = Object.fromEntries(SAMPLES.map((s) => [s.id, s]));
const pairs = (r) => r.deadlines.map((d) => `${d.classification}:${d.date || "nodate"}`);

// --- the 4 sample letters ---------------------------------------------------
const benefits = analyze(byId.benefits.text, { today: TODAY });
check("benefits classifications",
  JSON.stringify(pairs(benefits)) === JSON.stringify(
    ["explicit:2026-11-10", "explicit:2026-11-28", "explicit:2026-12-05",
     "calculated:2026-12-10", "conditional:2027-01-01", "unresolved:nodate"]),
  JSON.stringify(pairs(benefits)));
check("benefits doc type + refs", benefits.document_type === "Benefits Renewal" &&
  benefits.reference_numbers.length >= 2, JSON.stringify(benefits.reference_numbers));

const court = analyze(byId.court.text, { today: TODAY });
check("court classifications (incl. 14-days-before-hearing = 2027-01-01)",
  JSON.stringify(pairs(court)) === JSON.stringify(
    ["explicit:2026-11-12", "conditional:2026-12-10", "explicit:2026-12-20",
     "calculated:2027-01-01", "explicit:2027-01-15"]),
  JSON.stringify(pairs(court)));

const utility = analyze(byId.utility.text, { today: TODAY });
check("utility classifications",
  JSON.stringify(pairs(utility)) === JSON.stringify(
    ["explicit:2026-11-18", "explicit:2026-12-02", "conditional:2026-12-09", "unresolved:nodate"]),
  JSON.stringify(pairs(utility)));

// --- THE abstention case (headline behavior) --------------------------------
const abstain = analyze(byId.abstain.text, { today: TODAY });
const un = abstain.deadlines.filter((d) => d.classification === "unresolved");
check("abstention: no date invented without receipt date",
  un.length === 1 && un[0].date === null && un[0].needs_fact === "receipt_date" &&
  !abstain.deadlines.some((d) => d.classification === "calculated"),
  JSON.stringify(pairs(abstain)));
check("abstention: birthdate ignored, not a deadline",
  abstain.ignored_dates.some((d) => d.date === "1990-03-03") &&
  !abstain.deadlines.some((d) => d.date === "1990-03-03"),
  JSON.stringify(abstain.ignored_dates));

const withReceipt = analyze(byId.abstain.text, { today: TODAY, receiptDate: "2026-11-21" });
const calc = withReceipt.deadlines.filter((d) => d.classification === "calculated");
check("abstention resolved: receipt Nov 21, 2026 + 14 calendar days = Dec 5, 2026",
  calc.length === 1 && calc[0].date === "2026-12-05" && calc[0].assumptions.length >= 3,
  JSON.stringify(calc));

// --- conflicting hearing dates ----------------------------------------------
const conflict = analyze(
  "Your hearing is scheduled for January 15, 2027. The hearing scheduled for January 22, 2027 covers the same matter.",
  { today: TODAY });
check("conflict: both hearing dates flagged unresolved, none picked",
  conflict.deadlines.filter((d) => d.classification === "unresolved").length >= 2,
  JSON.stringify(pairs(conflict)));

// --- AI candidate validation: AI proposes, deterministic disposes ------------
const v = validateCandidates([
  { phrase: "renewal interview", source_span: "You must complete your renewal interview by December 5, 2026.", date_text: "December 5, 2026" },
  { phrase: "hallucinated", source_span: "You must pay by February 30, 2027.", date_text: "February 30, 2027" },
  { phrase: "no evidence", source_span: "", date_text: "December 5, 2026" },
], byId.benefits.text, { today: TODAY, origin: "test-double" });
check("validation: real candidate accepted, fabricated span rejected, empty span rejected",
  v.accepted.length === 1 && v.accepted[0].date === "2026-12-05" && v.rejected.length === 2,
  `accepted=${v.accepted.length} rejected=${v.rejected.length}`);

const vReceipt = validateCandidates([
  { phrase: "respond", source_span: "You must respond within 14 calendar days of receiving this notice.", relative: { n: 14, unit: "calendar days", anchor: "receipt" } },
], byId.abstain.text, { today: TODAY, origin: "test-double" });
check("validation: AI receipt-relative candidate abstains without receipt date",
  vReceipt.accepted.length === 1 && vReceipt.accepted[0].classification === "unresolved" && vReceipt.accepted[0].date === null,
  JSON.stringify(vReceipt.accepted));
const vReceipt2 = validateCandidates([
  { phrase: "respond", source_span: "You must respond within 14 calendar days of receiving this notice.", relative: { n: 14, unit: "calendar days", anchor: "receipt" } },
], byId.abstain.text, { today: TODAY, receiptDate: "2026-11-21", origin: "test-double" });
check("validation: AI receipt-relative candidate calculates Dec 5, 2026 with receipt date",
  vReceipt2.accepted.length === 1 && vReceipt2.accepted[0].date === "2026-12-05",
  JSON.stringify(vReceipt2.accepted));

const merged = mergeResults(structuredClone(benefits), v);
check("merge: duplicate AI item not double-counted",
  merged.deadlines.length === benefits.deadlines.length && merged.ai_validation.accepted_duplicates === 1,
  `merged=${merged.deadlines.length} base=${benefits.deadlines.length}`);

// --- ICS: dated items only ----------------------------------------------------
const ics = makeICS(abstain);
check("ics: contains dated events, never the unresolved item",
  ics.includes("BEGIN:VEVENT") && ics.includes("20261114") && !ics.includes("Needs one fact"),
  ics.split("\r\n").slice(0, 6).join(" | "));

// --- claims limitation carried over verbatim ----------------------------------
check("claims limitation verbatim",
  benefits.claims_limitation === "Here are the deadlines and conditions detected in your document. Verify them before relying on them.",
  benefits.claims_limitation);

console.log(`\n${pass} passed, ${fail} failed`);
console.log("Scope note: deterministic engine + candidate-validation logic only. " +
  "Gemini Nano (Chrome Prompt API) and Firebase AI Logic are browser-only and were NOT live-tested by this harness.");
process.exit(fail ? 1 : 0);
