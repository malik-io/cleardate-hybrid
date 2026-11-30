// ClearDate Hybrid — deterministic validation & calculation engine.
// Ported to JavaScript (ES module, no DOM, no dependencies) from the original
// ClearDate Python engine in ~/workspace/slay-hacks-2026/app.py (built Nov 21,
// 2026). This layer is the ONLY layer that may assign a final date or a
// classification. AI layers (Gemini Nano on-device, Firebase AI Logic cloud)
// may only PROPOSE candidates — see validateCandidates() below.
//
// Porting notes (also in CHANGES-IN-PERIOD.md):
//  - Same rules, same classifications, same abstention behavior as the Python
//    original, verified by test/run-tests.mjs against the same sample letters.
//  - One deliberate fix: week/month relative units are now converted properly
//    (the Python prototype treated "within 2 weeks of this notice" as 2 days
//    on the receipt-anchored path). Months are calendar months.

export const CLAIMS_LIMIT =
  "Here are the deadlines and conditions detected in your document. Verify them before relying on them.";

const MONTH_NAMES = ["January","February","March","April","May","June","July","August",
  "September","October","November","December"];
export const MONTHS = {};
MONTH_NAMES.forEach((m, i) => { MONTHS[m.toLowerCase()] = i + 1; MONTHS[m.slice(0, 3).toLowerCase()] = i + 1; });
MONTHS["sept"] = 9;

const DATE_PATTERNS = [
  { re: /\b(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?\s+(\d{1,2}),?\s+(\d{4})\b/gi, kind: "mdy" },
  { re: /\b(\d{1,2})\/(\d{1,2})\/(\d{4})\b/g, kind: "slash" },
  { re: /\b(\d{4})-(\d{2})-(\d{2})\b/g, kind: "iso" },
];
const RELATIVE_RE = /\bwithin\s+(\d{1,3})\s+(business\s+days?|calendar\s+days?|days?|weeks?|months?)\b/gi;
const NON_DEADLINE_RE = /date of birth|born on|founded in|established in|member since|employed since|hired on/i;
const AMOUNT_RE = /\$\s?\d{1,3}(?:,\d{3})*(?:\.\d{2})?\b|\$\s?\d+(?:\.\d{2})?\b/g;
const PHONE_RE = /\(?\b\d{3}\)?[\s.\-]\d{3}[\s.\-]\d{4}\b/g;
const REF_RE = /\b(?:[A-Z]{2,5}-?\d{3,}(?:-?\d+)*|Case\s+(?:Number|No\.?)\s*:?\s*\S+|Account\s+Number\s*:?\s*\S+|Reference(?:\s+number)?\s*:?\s*\S+)\b/gi;
const CONSEQUENCE_WORDS = ["may be discontinued", "may be entered", "will apply",
  "may be referred", "reported to credit", "shutoff", "disconnection",
  "overpayment", "must repay", "failure to", "if you fail", "if payment is not",
  "if we do not receive", "if the balance remains", "default judgment"];
const TYPE_RULES = [
  ["Court / Hearing", ["court", "hearing", "judgment", "file a written response", "courtroom"]],
  ["Benefits Renewal", ["benefit", "renewal", "snap", "household income"]],
  ["Utility / Bill at Risk", ["shutoff", "disconnection", "past due balance", "utility", "power"]],
  ["Tax Notice", ["irs", "tax return", "internal revenue"]],
  ["Housing / Lease", ["lease", "rent", "landlord", "eviction"]],
];

// ---- date helpers (all dates are ISO yyyy-mm-dd strings internally) --------
export function toISO(d) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function fromISO(iso) { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d); }
export function addDays(iso, n) { const d = fromISO(iso); d.setDate(d.getDate() + n); return toISO(d); }
export function addMonths(iso, n) { const d = fromISO(iso); d.setMonth(d.getMonth() + n); return toISO(d); }
export function addBusinessDays(iso, n) {
  const d = fromISO(iso); let added = 0;
  while (added < n) { d.setDate(d.getDate() + 1); if (d.getDay() >= 1 && d.getDay() <= 5) added++; }
  return toISO(d);
}
function validDate(y, m, d) {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(y, m - 1, d);
  return (dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d) ? toISO(dt) : null;
}

export function splitSentences(text) {
  const out = [];
  for (const block of text.split(/\n\s*\n/)) {
    const joined = block.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).join(" ");
    if (!joined) continue;
    const parts = joined.split(/(?<=[.!?])\s+|(?<=\d{4})\s+(?=[A-Z][A-Za-z ]{2,30}:)/);
    for (const p of parts) if (p.trim()) out.push(p.trim());
  }
  return out;
}

export function parseDatesIn(s) {
  const out = [];
  for (const { re, kind } of DATE_PATTERNS) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(s)) !== null) {
      let iso = null;
      if (kind === "mdy") iso = validDate(+m[3], MONTHS[m[1].toLowerCase().replace(".", "")], +m[2]);
      else if (kind === "slash") iso = validDate(+m[3], +m[1], +m[2]);
      else iso = validDate(+m[1], +m[2], +m[3]);
      if (iso) out.push({ iso, index: m.index, raw: m[0] });
    }
  }
  return out.sort((a, b) => a.index - b.index);
}

function findNoticeDate(sentences) {
  for (const s of sentences) {
    if (/notice date|issued|dated/i.test(s)) {
      const d = parseDatesIn(s);
      if (d.length) return d[0].iso;
    }
  }
  return null;
}

function classifyDoc(text) {
  const low = text.toLowerCase();
  let best = "Official Notice", score = 0;
  for (const [name, keys] of TYPE_RULES) {
    const s = keys.filter((k) => low.includes(k)).length;
    if (s > score) { best = name; score = s; }
  }
  return best;
}

function makeDeadline(iso, sentence, classification, opts = {}, todayISO) {
  return {
    date: iso || null,
    classification,
    explicit_date_in_letter: classification === "explicit",
    source_sentence: sentence,
    note: opts.note || "",
    assumptions: opts.assumptions || [],
    needs_fact: opts.needs_fact || null,
    question: opts.question || null,
    origin: opts.origin || "deterministic",
    urgency: !iso ? "unknown" : iso < todayISO ? "past" : (fromISO(iso) - fromISO(todayISO)) / 864e5 <= 14 ? "soon" : "upcoming",
  };
}

function applyRelative(n, unitRaw, anchorISO, business) {
  const unit = unitRaw.toLowerCase();
  if (business) return addBusinessDays(anchorISO, n);
  if (unit.startsWith("week")) return addDays(anchorISO, n * 7);
  if (unit.startsWith("month")) return addMonths(anchorISO, n);
  return addDays(anchorISO, n);
}

// ---- main deterministic analysis (port of Python analyze()) -----------------
export function analyze(text, opts = {}) {
  const todayISO = opts.today || toISO(new Date());
  let receiptISO = null;
  if (opts.receiptDate) {
    const d = parseDatesIn(String(opts.receiptDate));
    receiptISO = /^\d{4}-\d{2}-\d{2}$/.test(opts.receiptDate) ? opts.receiptDate : (d.length ? d[0].iso : null);
  }
  const sentences = splitSentences(text);
  const noticeISO = findNoticeDate(sentences) || todayISO;
  const deadlines = [], seen = new Set(), ignored = [];

  for (const s of sentences) {
    const nd = s.match(NON_DEADLINE_RE);
    for (const hit of parseDatesIn(s)) {
      if (nd && hit.index > nd.index) {
        ignored.push({ date: hit.iso, source_sentence: s,
          why: "This date appears in a non-deadline context (e.g. a birthdate or historical date), so ClearDate did NOT treat it as a deadline." });
        continue;
      }
      const key = hit.iso + "|" + s;
      if (!seen.has(key)) {
        seen.add(key);
        const conditional = /\bif\b/i.test(s);
        deadlines.push(makeDeadline(hit.iso, s, conditional ? "conditional" : "explicit",
          { note: conditional ? "This date is conditional — it applies only if the condition in the sentence happens." : "" }, todayISO));
      }
    }
    RELATIVE_RE.lastIndex = 0;
    let m;
    while ((m = RELATIVE_RE.exec(s)) !== null) {
      const n = parseInt(m[1], 10), unit = m[2].toLowerCase().replace(/\s+/g, " ");
      const business = unit.startsWith("business");
      const low = s.toLowerCase();
      if (/receiving this|received this|receipt of|upon receipt|after receipt|days of receiving/.test(low)) {
        if (receiptISO) {
          deadlines.push(makeDeadline(applyRelative(n, unit, receiptISO, business), s, "calculated", {
            note: "Illustrative date calculated from the receipt date YOU supplied — not a date stated in the letter.",
            assumptions: ["Counting starts the day after the receipt date you supplied.",
              "Calendar days unless the letter says business days; no holiday or jurisdiction-specific rules are applied.",
              "Illustrative only — verify before relying on it."] }, todayISO));
        } else {
          deadlines.push(makeDeadline(null, s, "unresolved", {
            note: "ClearDate will not invent this deadline: the letter counts from when you RECEIVED it, and the letter does not say when that was.",
            needs_fact: "receipt_date", question: "Needs one fact — when was it received?" }, todayISO));
        }
      } else if (low.includes("of this notice") || low.includes("from the date of this notice") || low.includes("of the notice date")) {
        deadlines.push(makeDeadline(applyRelative(n, unit, noticeISO, business), s, "calculated", {
          note: `Calculated: ${n} ${unit} after the notice date (${noticeISO}).`,
          assumptions: ["Anchor is the notice date printed in the letter.",
            ...(business ? ["Business days counted Monday–Friday; public holidays are NOT accounted for."] : [])] }, todayISO));
      } else if (business) {
        deadlines.push(makeDeadline(null, s, "unresolved", {
          note: "Business-day deadline with no clear anchor date in the letter — ClearDate will not guess the starting date.",
          needs_fact: "anchor_date", question: "Needs one fact — from what date should the business days be counted?" }, todayISO));
      } else {
        deadlines.push(makeDeadline(null, s, "unresolved", {
          note: `“Within ${n} ${unit}” — but within ${n} ${unit} of WHAT is not stated in this sentence. ClearDate will not guess the anchor.`,
          needs_fact: "anchor_date", question: `Needs one fact — within ${n} ${unit} of what date or event?` }, todayISO));
      }
    }
  }

  // "at least N days before <latest dated event>"
  const mb = text.match(/at least\s+(\d{1,3})\s+days?\s+before/i);
  const dated = deadlines.filter((d) => d.date && (d.classification === "explicit" || d.classification === "conditional"));
  if (mb && dated.length) {
    const anchor = dated.map((d) => d.date).sort().slice(-1)[0];
    const computed = addDays(anchor, -parseInt(mb[1], 10));
    const src = sentences.find((s) => s.toLowerCase().includes("days before")) || "";
    if (src && !deadlines.some((d) => d.date === computed)) {
      deadlines.push(makeDeadline(computed, src, "calculated", {
        note: `Calculated: ${mb[1]} days before ${anchor} (the latest dated event in the letter).`,
        assumptions: ["Anchor is the latest dated event in the letter, assumed to be the hearing. Verify that assumption."] }, todayISO));
    }
  }

  // Conflicting hearing dates -> unresolved, never silently pick one
  const hearing = deadlines.filter((d) => d.date && (d.classification === "explicit" || d.classification === "conditional") &&
    /hearing\s+(on|is scheduled|scheduled for|will be held)/i.test(d.source_sentence));
  if (new Set(hearing.map((d) => d.date)).size > 1) {
    for (const d of hearing) {
      d.classification = "unresolved"; d.needs_fact = "correct_date";
      d.question = "Conflicting dates — the letter gives more than one date for the hearing. Which is correct?";
      d.note = "CONFLICT: another sentence in this letter gives a different hearing date. ClearDate will not pick one — contact the issuer.";
    }
  }

  deadlines.sort((a, b) => (a.date === null) - (b.date === null) || (a.date || "9999").localeCompare(b.date || "9999"));
  const consequences = sentences.filter((s) => CONSEQUENCE_WORDS.some((w) => s.toLowerCase().includes(w)));
  const amounts = [...new Set(text.match(AMOUNT_RE) || [])].sort();
  const phones = [...new Set(text.match(PHONE_RE) || [])].sort();
  const refs = [...new Set([...text.matchAll(REF_RE)].map((r) => r[0].trim()))].slice(0, 8);
  const docType = classifyDoc(text);
  return {
    document_type: docType,
    plain_summary: plainSummary(docType, deadlines, consequences),
    notice_date: noticeISO,
    who_must_act: "You (the recipient)",
    deadlines, ignored_dates: ignored,
    consequences_if_missed: consequences,
    amounts, phone_numbers: phones, reference_numbers: refs,
    checklist: buildChecklist(deadlines, phones, refs),
    claims_limitation: CLAIMS_LIMIT,
    disclaimer: CLAIMS_LIMIT + " ClearDate is an aid, not legal advice, and does not promise to catch every deadline. Every item below quotes its exact source sentence.",
  };
}

function plainSummary(docType, deadlines, consequences) {
  if (!deadlines.length)
    return `This looks like a ${docType}. No deadline language was detected — read the letter carefully and contact the sender if anything is unclear.`;
  const dated = deadlines.filter((d) => d.date);
  const unresolved = deadlines.filter((d) => d.classification === "unresolved");
  let s = `This looks like a ${docType}. ${deadlines.length} deadline item(s) detected, each quoted from its source sentence. `;
  if (dated.length) s += `Earliest dated item: ${dated[0].date}. `;
  if (unresolved.length) s += `${unresolved.length} item(s) are UNRESOLVED — ClearDate needs one more fact rather than guessing. `;
  if (consequences.length) s += "Key risk if missed: " + consequences[0];
  return s;
}

function buildChecklist(deadlines, phones, refs) {
  const steps = [];
  if (refs.length) steps.push(`Write down your reference number(s): ${refs.slice(0, 3).join(", ")}. Keep them on every call and form.`);
  steps.push("Read each deadline card below and check it against the original letter, word for word.");
  for (const dl of deadlines) {
    if (dl.classification === "unresolved") steps.push(`UNRESOLVED: ${dl.question || "Get the missing fact"} — source: “${dl.source_sentence.slice(0, 100)}”`);
    else if (dl.date) steps.push(`By ${dl.date} (${dl.classification}): act on — “${dl.source_sentence.slice(0, 100)}”`);
  }
  if (phones.length) steps.push(`If anything is unclear, call ${phones[0]} during business hours and ask what exactly is required and by when.`);
  steps.push("Download the calendar file (.ics) on this page — it includes only dated items (explicit, calculated, conditional), never unresolved ones — and import it so the deadlines remind you.");
  steps.push("Keep a copy of everything you send, with the date you sent it.");
  return steps;
}

export function makeICS(result) {
  const esc = (t) => t.replace(/\\/g, "\\\\").replace(/,/g, "\\,").replace(/\n/g, " ");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//ClearDate Hybrid//Deadline Guardian//EN"];
  result.deadlines.filter((d) => d.date).forEach((dl, i) => {
    const d = dl.date.replace(/-/g, "");
    lines.push("BEGIN:VEVENT", `UID:cleardate-hybrid-${i}-${d}@localhost`, `DTSTART;VALUE=DATE:${d}`,
      `SUMMARY:${esc("ClearDate deadline: " + dl.source_sentence.slice(0, 80))}`,
      `DESCRIPTION:${esc("Source: " + dl.source_sentence)}`,
      "BEGIN:VALARM", "TRIGGER:-P1D", "ACTION:DISPLAY", "END:VALARM", "END:VEVENT");
  });
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

// ---- AI candidate validation: AI proposes, this layer disposes --------------
// Candidate shape (what both AI layers are asked to return):
//   { phrase, source_span, date_text?, relative?: {n, unit, anchor}, condition? }
//   anchor is one of: "notice" | "receipt" | "hearing" | "unknown"
// A candidate is accepted ONLY if its source_span literally appears in the
// letter (whitespace-normalized) and its date arithmetic checks out here.
// Accepted candidates that duplicate a deterministic item are dropped (the
// deterministic item already carries the same evidence).
export function validateCandidates(candidates, text, opts = {}) {
  const todayISO = opts.today || toISO(new Date());
  const norm = (t) => t.replace(/\s+/g, " ").trim().toLowerCase();
  const normText = norm(text);
  const sentences = splitSentences(text);
  const noticeISO = findNoticeDate(sentences) || todayISO;
  let receiptISO = null;
  if (opts.receiptDate && /^\d{4}-\d{2}-\d{2}$/.test(opts.receiptDate)) receiptISO = opts.receiptDate;
  const accepted = [], rejected = [];
  for (const c of candidates || []) {
    if (!c || typeof c.source_span !== "string" || !c.source_span.trim()) {
      rejected.push({ candidate: c, reason: "No source_span — an AI claim with no quoted evidence is never accepted." });
      continue;
    }
    if (!normText.includes(norm(c.source_span))) {
      rejected.push({ candidate: c, reason: "source_span does not appear in the letter — rejected as unverifiable (possible hallucination)." });
      continue;
    }
    const span = c.source_span.trim();
    if (c.date_text) {
      const parsed = parseDatesIn(c.date_text);
      if (!parsed.length) { rejected.push({ candidate: c, reason: `date_text “${c.date_text}” could not be parsed by the deterministic parser.` }); continue; }
      const conditional = c.condition || /\bif\b/i.test(span);
      accepted.push(makeDeadline(parsed[0].iso, span, conditional ? "conditional" : "explicit",
        { note: "Proposed by AI, verified by the deterministic layer: the quoted source sentence is in the letter and the date parses.", origin: opts.origin || "ai-verified" }, todayISO));
    } else if (c.relative && Number.isFinite(+c.relative.n)) {
      const n = +c.relative.n, unit = String(c.relative.unit || "days").toLowerCase();
      const business = unit.startsWith("business");
      if (c.relative.anchor === "notice") {
        accepted.push(makeDeadline(applyRelative(n, unit, noticeISO, business), span, "calculated",
          { note: `Proposed by AI, calculated deterministically: ${n} ${unit} after the notice date (${noticeISO}).`,
            assumptions: ["Anchor is the notice date printed in the letter."], origin: opts.origin || "ai-verified" }, todayISO));
      } else if (c.relative.anchor === "receipt") {
        if (receiptISO) {
          accepted.push(makeDeadline(applyRelative(n, unit, receiptISO, business), span, "calculated",
            { note: "Proposed by AI, calculated deterministically from the receipt date YOU supplied.",
              assumptions: ["Counting starts the day after the receipt date you supplied.", "Illustrative only — verify before relying on it."], origin: opts.origin || "ai-verified" }, todayISO));
        } else {
          accepted.push(makeDeadline(null, span, "unresolved",
            { note: "AI spotted a receipt-anchored deadline, but no receipt date is known — the deterministic layer abstains rather than inventing a date.",
              needs_fact: "receipt_date", question: "Needs one fact — when was it received?", origin: opts.origin || "ai-verified" }, todayISO));
        }
      } else {
        rejected.push({ candidate: c, reason: "Relative deadline with no resolvable anchor — deterministic layer abstains; candidate not promoted to a date." });
      }
    } else {
      rejected.push({ candidate: c, reason: "Candidate carries neither a parseable date nor a resolvable relative phrase — not promoted." });
    }
  }
  return { accepted, rejected };
}

// Merge validated AI items into a deterministic result, dropping duplicates
// (same date + same source sentence, or same unresolved question + sentence).
export function mergeResults(detResult, validation) {
  const key = (d) => (d.date || "nodate") + "|" + d.source_sentence.replace(/\s+/g, " ").trim().toLowerCase();
  const have = new Set(detResult.deadlines.map(key));
  const added = validation.accepted.filter((d) => !have.has(key(d)));
  if (added.length) {
    detResult.deadlines = [...detResult.deadlines, ...added]
      .sort((a, b) => (a.date === null) - (b.date === null) || (a.date || "9999").localeCompare(b.date || "9999"));
  }
  detResult.ai_validation = {
    accepted_new: added.length,
    accepted_duplicates: validation.accepted.length - added.length,
    rejected: validation.rejected,
  };
  return detResult;
}
