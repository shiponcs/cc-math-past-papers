// Past Paper Navigator — data-driven: everything (filters, counts, topics) is derived from data/questions.json.
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const SESSION_SHORT = { "Feb/March": "Feb/Mar", "May/June": "May/Jun", "Oct/Nov": "Oct/Nov" };
const SESSION_ORDER = { "Feb/March": 1, "May/June": 2, "Oct/Nov": 3 };

let DB, ALL = [];
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};
let progress = store.get("progress", {}); // id -> {status:'done'|'review', star:bool}
const emptyFilters = () => ({ subject: "", topics: [], years: [], sessions: [], papers: [], status: "", marksMin: 0, marksMax: 99, q: "", sort: "new" });
let F = { ...emptyFilters(), ...store.get("filters", {}) }; delete F.variants;
let visible = [];

const label = q => `${SESSION_SHORT[q.session]} ${q.year} · Paper ${q.paper} · Q${q.question}`;
const shortCode = q => q.id.split("-").slice(1).join(" ");
const topicName = id => DB.topics[id]?.name ?? id;
const state = q => progress[q.id] ?? {};

function haystack(q) {
  return [q.id, q.year, q.session, `paper ${q.paper}`, `qp${q.paper}`, `p${q.paper}`, `q${q.question}`, `question ${q.question}`,
    `${q.marks} marks`, q.subject, ...q.topics.map(topicName)].join(" ").toLowerCase().replace(/[\/_-]/g, " ");
}

function applyFilters() {
  const toks = F.q.toLowerCase().replace(/[\/_-]/g, " ").split(/\s+/).filter(Boolean);
  visible = ALL.filter(q =>
    (!F.subject || q.subject === F.subject) &&
    (!F.topics.length || q.topics.some(t => F.topics.includes(t))) &&
    (!F.years.length || F.years.includes(q.year)) &&
    (!F.sessions.length || F.sessions.includes(q.session)) &&
    (!F.papers.length || F.papers.includes(q.paper)) &&
    q.marks >= F.marksMin && q.marks <= F.marksMax &&
    (!F.status || (F.status === "todo" ? !state(q).status : F.status === "star" ? state(q).star : state(q).status === F.status)) &&
    toks.every(t => q._h.includes(t)));
  const chrono = q => q.year * 10 + SESSION_ORDER[q.session];
  const cmp = {
    new: (a, b) => chrono(b) - chrono(a) || a.paper - b.paper || a.question - b.question,
    old: (a, b) => chrono(a) - chrono(b) || a.paper - b.paper || a.question - b.question,
    marks: (a, b) => a.marks - b.marks || chrono(b) - chrono(a),
    marksDesc: (a, b) => b.marks - a.marks || chrono(b) - chrono(a),
  }[F.sort];
  visible.sort(cmp);
  store.set("filters", { ...F, q: "" });
}

/* ---------- Filters panel ---------- */
const uniq = (arr) => [...new Set(arr)];
function chips(name, values, selected, fmt = v => v, countFn) {
  return `<div class="chips">${values.map(v => `<button class="chip" data-f="${name}" data-v="${esc(v)}" aria-pressed="${selected.includes(v)}">${esc(fmt(v))}${countFn ? `<small>${countFn(v)}</small>` : ""}</button>`).join("")}</div>`;
}
function renderFilters() {
  const subjects = Object.keys(DB.subjects);
  const base = F.subject ? ALL.filter(q => q.subject === F.subject) : ALL;
  const topics = uniq(base.flatMap(q => q.topics)).sort((a, b) => topicName(a).localeCompare(topicName(b)));
  const years = uniq(base.map(q => q.year)).sort((a, b) => b - a);
  const sessions = Object.keys(SESSION_ORDER).filter(s => base.some(q => q.session === s));
  const papers = uniq(base.map(q => q.paper)).sort((a, b) => a - b);
  const maxMarks = Math.max(...ALL.map(q => q.marks));
  const done = ALL.filter(q => state(q).status === "done").length;
  const pct = ALL.length ? Math.round(done / ALL.length * 100) : 0;
  const cnt = (key, fn) => v => base.filter(q => fn(q, v)).length;
  $("#filters").innerHTML = `
    <h3>Your progress</h3>
    <div class="progress"><i style="width:${pct}%"></i></div>
    <div class="stat">${done} of ${ALL.length} done · ${ALL.filter(q => state(q).status === "review").length} to review · ${ALL.filter(q => state(q).star).length} starred</div>
    ${subjects.length > 1 ? `<h3>Subject</h3>${chips("subject", subjects, [F.subject], s => `${s} ${DB.subjects[s].name}`)}` : ""}
    ${topics.length > 1 ? `<h3>Topic</h3>${chips("topics", topics, F.topics, topicName, cnt("t", (q, v) => q.topics.includes(v)))}` : ""}
    <h3>Year</h3>${chips("years", years, F.years, v => v, cnt("y", (q, v) => q.year === v))}
    <h3>Session</h3>${chips("sessions", sessions, F.sessions, s => SESSION_SHORT[s])}
    <h3>Paper</h3>${chips("papers", papers, F.papers, v => `Paper ${v}`)}
    <h3>Marks: ${F.marksMin}–${Math.min(F.marksMax, maxMarks)}</h3>
    <div class="range"><input type="range" id="mMin" min="0" max="${maxMarks}" value="${F.marksMin}" aria-label="Minimum marks">
    <input type="range" id="mMax" min="0" max="${maxMarks}" value="${Math.min(F.marksMax, maxMarks)}" aria-label="Maximum marks"></div>
    <h3>Status</h3>
    <div class="chips">${[["", "All"], ["todo", "To do"], ["done", "Done"], ["review", "Review"], ["star", "★ Starred"]]
      .map(([v, t]) => `<button class="chip" data-f="status" data-v="${v}" aria-pressed="${F.status === v}">${t}</button>`).join("")}</div>
    <h3></h3><button class="linkbtn" id="reset">Reset all filters</button>`;
}
const SINGLE = new Set(["subject", "status"]);
$("#filters").addEventListener("click", e => {
  if (e.target.closest("#reset")) { F = { ...emptyFilters(), sort: F.sort }; $("#search").value = ""; return refresh(); }
  const b = e.target.closest(".chip"); if (!b) return;
  const k = b.dataset.f; let v = b.dataset.v;
  if (k === "years" || k === "papers") v = Number(v);
  if (SINGLE.has(k)) F[k] = F[k] === v ? "" : v;
  else F[k] = F[k].includes(v) ? F[k].filter(x => x !== v) : [...F[k], v];
  refresh();
});
$("#filters").addEventListener("input", e => {
  if (e.target.id === "mMin") F.marksMin = Math.min(+e.target.value, F.marksMax);
  if (e.target.id === "mMax") F.marksMax = Math.max(+e.target.value, F.marksMin);
  else if (e.target.id !== "mMin") return;
  applyFilters(); renderList();  // lightweight: list only while dragging
});
$("#filters").addEventListener("change", e => { if (e.target.type === "range") refresh(); });

/* ---------- List view ---------- */
function renderList() {
  const main = $("#main");
  const sortSel = `<select id="sort" aria-label="Sort">${[["new", "Newest first"], ["old", "Oldest first"], ["marks", "Marks ↑"], ["marksDesc", "Marks ↓"]]
    .map(([v, t]) => `<option value="${v}" ${F.sort === v ? "selected" : ""}>${t}</option>`).join("")}</select>`;
  main.innerHTML = `<div class="listhead"><h1>${visible.length} question${visible.length === 1 ? "" : "s"}${F.topics.length === 1 ? ` · ${esc(topicName(F.topics[0]))}` : ""}</h1>${sortSel}</div>` +
    (visible.length ? `<div class="grid">${visible.map(card).join("")}</div>` :
      `<div class="empty"><p><strong>No questions match.</strong></p><button class="btn" id="reset2">Clear filters</button></div>`);
  $("#sort")?.addEventListener("change", e => { F.sort = e.target.value; refresh(); });
  $("#reset2")?.addEventListener("click", () => $("#reset").click());
}
function card(q) {
  const s = state(q);
  return `<a class="card" href="#/q/${q.id}">
    <div class="thumb"><img loading="lazy" decoding="async" src="data/${q.images.q[0]}" alt=""></div>
    ${s.status || s.star ? `<div class="badge">${s.star ? '<span class="b-star">★</span>' : ""}${s.status === "done" ? '<span class="b-done">✓ Done</span>' : s.status === "review" ? '<span class="b-review">Review</span>' : ""}</div>` : ""}
    <div class="card-body"><div class="card-title">${esc(label(q))}</div>
    <div class="meta"><span class="tag marks">${q.marks} marks</span>${q.topics.map(t => `<span class="tag">${esc(topicName(t))}</span>`).join("")}</div></div></a>`;
}

/* ---------- Reader view ---------- */
let showMS = false;
function renderReader(id) {
  const q = ALL.find(x => x.id === id);
  if (!q) return location.hash = "#/";
  const idx = visible.findIndex(x => x.id === id);
  const prev = visible[idx - 1], next = visible[idx + 1];
  const s = state(q);
  const nav = (t, o, txt) => `<a class="btn" ${o ? `href="#/q/${o.id}"` : 'aria-disabled="true"'} aria-label="${t} question">${txt}</a>`;
  $("#main").innerHTML = `<div class="reader">
    <div class="crumbs"><a href="#/">← All questions</a>${idx >= 0 ? ` · ${idx + 1} of ${visible.length} in current filter` : ""}</div>
    <div class="reader-bar"><h1>${esc(label(q))} <span class="tag marks">${q.marks} marks</span></h1>
      <button class="btn ${s.star ? "on-warn" : ""}" id="star" aria-pressed="${!!s.star}">${s.star ? "★" : "☆"}</button>
      <button class="btn ${s.status === "review" ? "on-warn" : ""}" id="review">Review later</button>
      <button class="btn ${s.status === "done" ? "on-ok" : ""}" id="done">${s.status === "done" ? "✓ Done" : "Mark done"}</button>
      ${nav("Previous", prev, "←")}${nav("Next", next, "→")}</div>
    <div class="sheet">${q.images.q.map(i => `<img src="data/${i}" alt="Question ${q.question}, ${label(q)}">`).join("")}</div>
    <button class="btn primary" id="msToggle" aria-expanded="${showMS}">${showMS ? "Hide mark scheme" : "Show mark scheme"}</button>
    <div id="ms">${showMS ? msHtml(q) : ""}</div>
    <p class="hint"><kbd>←</kbd> <kbd>→</kbd> navigate · <kbd>M</kbd> mark scheme · <kbd>D</kbd> done · <kbd>S</kbd> star · <kbd>Esc</kbd> back to list</p></div>`;
  window.scrollTo(0, 0);
  const set = patch => { progress[q.id] = { ...state(q), ...patch }; if (!progress[q.id].status) delete progress[q.id].status; store.set("progress", progress); renderFilters(); renderReader(id); };
  $("#star").onclick = () => set({ star: !s.star });
  $("#done").onclick = () => set({ status: s.status === "done" ? "" : "done" });
  $("#review").onclick = () => set({ status: s.status === "review" ? "" : "review" });
  $("#msToggle").onclick = toggleMS;
  document.title = `${label(q)} · Past Paper Navigator`;
}
const msHtml = q => `<p class="sheet-label">Mark scheme</p><div class="sheet ms">${q.images.ms.map(i => `<img src="data/${i}" alt="Mark scheme, ${label(q)}">`).join("")}</div>`;
function toggleMS() {
  const q = ALL.find(x => x.id === currentId()); if (!q) return;
  showMS = !showMS;
  $("#ms").innerHTML = showMS ? msHtml(q) : "";
  const b = $("#msToggle"); b.textContent = showMS ? "Hide mark scheme" : "Show mark scheme"; b.setAttribute("aria-expanded", showMS);
  if (showMS) $("#ms").scrollIntoView({ behavior: "smooth", block: "start" });
}

/* ---------- Routing & wiring ---------- */
const currentId = () => (location.hash.match(/^#\/q\/(.+)$/) || [])[1];
function route() {
  document.title = "Past Paper Navigator";
  const id = currentId();
  if (id) { showMS = false; renderReader(id); } else { renderList(); }
}
function refresh() { applyFilters(); renderFilters(); if (!currentId()) renderList(); }
function toast(t) { const el = $("#toast"); el.textContent = t; el.classList.add("show"); setTimeout(() => el.classList.remove("show"), 1400); }

addEventListener("hashchange", () => { document.body.classList.remove("filters-open"); route(); });
$("#search").addEventListener("input", e => { F.q = e.target.value; if (currentId()) location.hash = "#/"; refresh(); });
$("#filterToggle").onclick = () => document.body.classList.toggle("filters-open");
$("#scrim").onclick = () => document.body.classList.remove("filters-open");
$("#themeToggle").onclick = () => {
  const dark = matchMedia("(prefers-color-scheme: dark)").matches;
  const cur = document.documentElement.dataset.theme || (dark ? "dark" : "light");
  const t = cur === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = t; try { localStorage.setItem("theme", t); } catch {}
};
addEventListener("keydown", e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const typing = /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName);
  if (e.key === "/" && !typing) { e.preventDefault(); $("#search").focus(); return; }
  if (e.key === "Escape") { if (typing) document.activeElement.blur(); else location.hash = "#/"; return; }
  const id = currentId(); if (!id || typing) return;
  const i = visible.findIndex(x => x.id === id), k = e.key.toLowerCase();
  if ((k === "arrowright" || k === "j") && visible[i + 1]) location.hash = `#/q/${visible[i + 1].id}`;
  else if ((k === "arrowleft" || k === "k") && visible[i - 1]) location.hash = `#/q/${visible[i - 1].id}`;
  else if (k === "m") toggleMS();
  else if (k === "d") $("#done").click();
  else if (k === "s") $("#star").click();
});

async function init() {
  try {
    DB = await (await fetch("data/questions.json", { cache: "no-cache" })).json();
  } catch {
    $("#main").innerHTML = `<div class="empty"><p><strong>Couldn't load data/questions.json.</strong></p><p>Serve this folder over HTTP (e.g. <code>python3 -m http.server</code>) rather than opening the file directly.</p></div>`;
    return;
  }
  ALL = Object.values(DB.questions).map(q => ({ ...q, _h: haystack({ ...q }) }));
  // drop stale filter values (e.g. after data changes)
  const has = (k, v) => ALL.some(q => (Array.isArray(q[k]) ? q[k].includes(v) : q[k] === v));
  F.topics = F.topics.filter(t => has("topics", t)); F.years = F.years.filter(y => has("year", y));
  F.sessions = F.sessions.filter(s => has("session", s)); F.papers = F.papers.filter(p => has("paper", p));
  if (F.subject && !DB.subjects[F.subject]) F.subject = "";
  applyFilters(); renderFilters(); route();
}
init();
