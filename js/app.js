// app.js — UI glue for ClearDate Hybrid. All analysis flows through
// router.runHybrid(); the route badge renders router's own report of what
// actually ran.
import { SAMPLES } from "./samples.js";
import { makeICS, CLAIMS_LIMIT } from "./engine.js";
import { runHybrid } from "./router.js";
import { nanoAvailability } from "./nano.js";
import { isFirebaseConfigured } from "../firebase-config.js";

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
let lastResult = null, lastText = "";

const samplesBox = document.getElementById("samples");
SAMPLES.forEach((x) => {
  const b = document.createElement("button");
  b.className = "alt"; b.textContent = x.title;
  b.onclick = () => { document.getElementById("input").value = x.text; };
  samplesBox.appendChild(b);
});
document.getElementById("file").onchange = (e) => {
  const f = e.target.files[0];
  if (f) f.text().then((t) => (document.getElementById("input").value = t));
};

async function showEnvironment() {
  const nano = await nanoAvailability().catch(() => "unsupported");
  const fb = isFirebaseConfigured();
  document.getElementById("env").innerHTML =
    `<b>Environment check:</b> Gemini Nano (Prompt API): <b>${esc(nano)}</b> · ` +
    `Firebase AI Logic: <b>${fb ? "configured" : "NOT configured (placeholder firebase-config.js — deterministic mode available, see SETUP.md)"}</b>. ` +
    `The route badge after each run reports what <i>actually</i> ran.`;
}
showEnvironment();

async function run(extra = {}) {
  const text = document.getElementById("input").value;
  lastText = text;
  const st = document.getElementById("status");
  st.textContent = "Routing: on-device first, cloud if needed, deterministic validation always…";
  try {
    const { result, route, ai } = await runHybrid(text, extra);
    lastResult = result;
    st.textContent = "Done — check the classifications before trusting any date.";
    render(result, route, ai);
  } catch (e) {
    st.textContent = "Something went wrong: " + e.message;
  }
}
document.getElementById("go").onclick = () => run();
window.supplyReceipt = () => {
  const v = document.getElementById("receipt").value;
  if (!v) { alert("Pick the date the letter was received first."); return; }
  run({ receiptDate: v });
};

function card(d) {
  const head = d.date ? `<span class="date">${esc(d.date)}</span>` : `<span class="nodate">No date — not enough information</span>`;
  let extra = "";
  if (d.classification === "unresolved") {
    extra = `<div class="abstain"><b>🛑 ${esc(d.question || "Needs one more fact.")}</b><p class="meta">${esc(d.note || "")}</p>` +
      (d.needs_fact === "receipt_date"
        ? '<label>Receipt date: <input type="date" id="receipt"></label> <button class="gold" onclick="supplyReceipt()">Calculate an illustrative date</button><p class="meta">ClearDate will show the calculation AND its assumptions. It will not present it as a date from the letter.</p>'
        : "") + "</div>";
  }
  if (d.assumptions && d.assumptions.length) extra += `<ul>${(Array.isArray(d.assumptions) ? d.assumptions : [d.assumptions]).map((a) => '<li class="assume">Assumption: ' + esc(a) + "</li>").join("")}</ul>`;
  if (d.note && d.classification !== "unresolved") extra += `<div class="meta">${esc(d.note)}</div>`;
  const origin = d.origin && d.origin !== "deterministic" ? ` <span class="pill">origin: ${esc(d.origin)} (deterministically verified)</span>` : "";
  return `<div class="deadline ${d.classification}">${head} <span class="badge ${d.classification}">${esc(d.classification)}</span>${origin}<div class="source">Source: “${esc(d.source_sentence)}”</div>${extra}</div>`;
}

function render(j, route, ai) {
  const routeClass = route.kind === "on-device" ? "route-device" : route.kind === "cloud" ? "route-cloud" : "route-det";
  const rejected = ai && ai.rejected && ai.rejected.length
    ? `<div class="card"><h2>AI candidates the deterministic layer rejected (${ai.rejected.length})</h2>` +
      ai.rejected.map((r) => `<p class="meta">✗ “${esc((r.candidate && (r.candidate.source_span || r.candidate.phrase)) || "(no span)")}" — ${esc(r.reason)}</p>`).join("") +
      `<p class="meta">Rejection is the system working: an AI claim that can't be verified against the letter never becomes a deadline.</p></div>`
    : "";
  document.getElementById("out").innerHTML = `
<div class="route ${routeClass}"><b>Inference route: ${esc(route.label)}</b><br><span class="meta">${esc(route.detail)}</span></div>
<div class="card"><h2>2 · What this is</h2><p><span class="pill">${esc(j.document_type)}</span> <span class="pill">Notice date: ${esc(j.notice_date)}</span> <span class="pill">Who must act: ${esc(j.who_must_act)}</span></p><p>${esc(j.plain_summary)}</p>
<div class="grid"><div><h3>Amounts found</h3>${j.amounts.map((a) => '<span class="pill">' + esc(a) + "</span>").join("") || '<span class="meta">None</span>'}</div>
<div><h3>Phone numbers</h3>${j.phone_numbers.map((a) => '<span class="pill">' + esc(a) + "</span>").join("") || '<span class="meta">None</span>'}</div>
<div><h3>Reference numbers</h3>${j.reference_numbers.map((a) => '<span class="pill">' + esc(a) + "</span>").join("") || '<span class="meta">None</span>'}</div></div></div>
<div class="card"><h2>3 · Deadlines &amp; conditions detected (${j.deadlines.length})</h2>
<p class="meta"><b>explicit</b> = date printed in the letter · <b>calculated</b> = ClearDate did the arithmetic, assumptions shown · <b>conditional</b> = only if the stated condition happens · <b>unresolved</b> = not enough information — no date invented.</p>
${j.deadlines.map(card).join("") || "<p>No deadline language detected.</p>"}
${j.ignored_dates && j.ignored_dates.length ? "<h3>Dates NOT treated as deadlines</h3>" + j.ignored_dates.map((x) => `<div class="deadline"><span class="meta">${esc(x.date)}</span><div class="source">“${esc(x.source_sentence)}”</div><div class="meta">${esc(x.why)}</div></div>`).join("") : ""}
<p><button class="gold" id="ics">⬇ Download calendar file (.ics) — dated items only</button></p></div>
${rejected}
<div class="card"><h2>4 · What the letter says happens if you miss it</h2>${j.consequences_if_missed.map((c) => "<p>⚠ " + esc(c) + "</p>").join("") || '<p class="meta">No consequence language detected in the text.</p>'}</div>
<div class="card"><h2>5 · Step-by-step checklist</h2><ol class="check">${j.checklist.map((c) => "<li>" + esc(c) + "</li>").join("")}</ol></div>
<div class="warn">⚠ ${esc(j.disclaimer)}</div>`;
  document.getElementById("ics").onclick = () => {
    const blob = new Blob([makeICS(lastResult)], { type: "text/calendar" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "cleardate-deadlines.ics"; a.click();
  };
}
document.getElementById("claims").textContent = CLAIMS_LIMIT;
