// Past Paper Navigator — data-driven: everything (filters, counts, topics) is derived from data/questions.json.
import { emptyFilters, sanitizeFilters, haystack, label, readerPosition, toggleValue, keyIntent, moveSelection } from "./js/logic.js";
import { S, loadSaved, saveFilters, recompute, setProgress, topicName } from "./js/state.js";
import { icon, esc } from "./js/ui.js";
import { renderSidebar, renderToolbar, renderRows, renderRow, renderPreview, select } from "./js/list.js";

const $ = s => document.querySelector(s);

loadSaved(); // first: before any handler below can save filters
document.querySelectorAll("[data-icon]").forEach(el => { el.innerHTML = icon(el.dataset.icon); });

const ready = () => S.DB !== null;
const currentId = () => (location.hash.match(/^#\/q\/(.+)$/) || [])[1];

function refresh() {
  recompute(); saveFilters();
  renderSidebar(); renderToolbar(); renderRows(); renderPreview();
}

// D / S / R and the preview buttons: each toggles off when already set.
function toggle(id, intent) {
  const s = S.progress[id] ?? {};
  setProgress(id, intent === "star" ? { star: !s.star } : { status: s.status === intent ? "" : intent });
}

// On the list only counts, that row and the preview change; the row stays put until the filters next change.
function toggleOnList(id, intent) {
  toggle(id, intent);
  renderSidebar(); renderRow(id); renderPreview();
}

/* ---------- Reader (bare placeholder until Task 5) ---------- */
function renderReader(id) {
  const q = S.all.find(x => x.id === id);
  if (!q) { location.hash = "#/"; return; }
  const pos = readerPosition(S.visible, id), s = S.progress[id] ?? {};
  const imgs = (list, alt) => list.map(i => `<img src="data/${esc(i)}" alt="${esc(alt)}">`).join("");
  $("#reader").innerHTML = `
    <p><a href="#/">${icon("chevron-left")} All questions</a> · ${pos.index >= 0 ? `${pos.index + 1} of ${pos.total}` : "—"}</p>
    <h1>${esc(label(q))} · ${q.marks} marks</h1>
    <p>${s.status === "done" ? "Done" : s.status === "review" ? "Review" : "To do"}${s.star ? " · Starred" : ""} — keys: J/K next/prev, M mark scheme, D done, S star, R review, Esc back</p>
    ${imgs(q.images.q, `Question ${q.question}, ${label(q)}`)}
    ${S.msOpen ? `<h2>Mark scheme</h2>${imgs(q.images.ms, `Mark scheme, ${label(q)}`)}` : ""}`;
  document.title = `${label(q)} · Past Paper Navigator`;
}

/* ---------- Routing ---------- */
function route() {
  if (!ready()) return;
  const id = currentId();
  $("#app").hidden = !!id;
  $("#reader").hidden = !id;
  if (id) { S.msOpen = false; renderReader(id); window.scrollTo(0, 0); return; }
  document.title = "Past Paper Navigator";
  refresh(); // progress may have changed in the reader
}
addEventListener("hashchange", route);

/* ---------- List wiring ---------- */
$("#search").addEventListener("input", e => {
  S.F.q = e.target.value;
  if (!ready()) return; // init keeps this typed query when it sanitises the saved filters
  if (currentId()) location.hash = "#/"; else refresh();
});

$("#sidebar").addEventListener("click", e => {
  const b = e.target.closest("[data-f]");
  if (!b || !ready()) return;
  const { f, v } = b.dataset;
  if (f === "status") S.F.status = v;
  else if (f === "subject") S.F.subject = S.F.subject === v ? "" : v;
  else if (f === "topics") S.F.topics = toggleValue(S.F.topics, v);
  else if (f === "papers") S.F.papers = toggleValue(S.F.papers, Number(v));
  refresh();
});

$("#rows").addEventListener("click", e => {
  if (e.target.closest("[data-action=clear]")) {
    S.F = { ...emptyFilters(), sort: S.F.sort };
    $("#search").value = "";
    refresh();
    return $("#rows").focus(); // the button that had focus is gone
  }
  const r = e.target.closest(".row");
  if (r) location.hash = `#/q/${r.dataset.id}`;
});

// mousemove, not mouseover: rows scrolling under a resting pointer must not steal the keyboard selection.
$("#rows").addEventListener("mousemove", e => {
  const r = e.target.closest(".row");
  if (r) select(r.dataset.id, { scroll: false });
});

$("#pills").addEventListener("click", e => {
  const b = e.target.closest(".pill");
  if (!b) return;
  const { f, v } = b.dataset;
  if (f === "marks") { const { marksMin, marksMax } = emptyFilters(); Object.assign(S.F, { marksMin, marksMax }); }
  else S.F[f] = S.F[f].filter(x => String(x) !== v);
  refresh();
});

$("#sort").addEventListener("change", e => {
  S.F.sort = e.target.value;
  if (ready()) refresh();
});

$("#preview").addEventListener("click", e => {
  const action = e.target.closest("[data-action]")?.dataset.action;
  if (action === "open") location.hash = `#/q/${S.selectedId}`;
  else if (action) toggleOnList(S.selectedId, action);
});

$("#themeToggle").addEventListener("click", () => {
  const dark = matchMedia("(prefers-color-scheme: dark)").matches;
  const cur = document.documentElement.dataset.theme || (dark ? "dark" : "light");
  const t = cur === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem("theme", t); } catch {}
});

/* ---------- Keyboard ---------- */
addEventListener("keydown", e => {
  const id = currentId();
  const typing = /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName);
  const intent = keyIntent(e.key, { route: id ? "reader" : "list", typing, overlay: false, mod: e.metaKey || e.ctrlKey || e.altKey });
  if (intent === "focusSearch") { e.preventDefault(); if (id) { location.hash = "#/"; route(); } $("#search").focus(); }
  else if (intent === "blur") document.activeElement.blur();
  else if (intent === "back") location.hash = "#/";
  else if (id && ready()) {
    const pos = readerPosition(S.visible, id);
    if (intent === "next" && pos.next) location.hash = `#/q/${pos.next}`;
    else if (intent === "prev" && pos.prev) location.hash = `#/q/${pos.prev}`;
    else if (intent === "toggleMs") { S.msOpen = !S.msOpen; renderReader(id); }
    else if (intent === "done" || intent === "review" || intent === "star") { toggle(id, intent); renderReader(id); }
  }
  else if (!id && intent && S.selectedId) {
    const onControl = document.activeElement.closest("button, a");
    if (intent === "next" || intent === "prev") {
      e.preventDefault();
      if (onControl) $("#rows").focus({ preventScroll: true }); // so Enter then opens the row, not the control
      select(moveSelection(S.visible, S.selectedId, intent === "next" ? 1 : -1), { scroll: true });
    }
    else if (intent === "open") { if (!onControl) { e.preventDefault(); location.hash = `#/q/${S.selectedId}`; } }
    else toggleOnList(S.selectedId, intent);
  }
});

/* ---------- Init ---------- */
async function init() {
  let db;
  try {
    db = await (await fetch("data/questions.json", { cache: "no-cache" })).json();
  } catch {
    $("#rows").removeAttribute("role");
    $("#rows").innerHTML = `<div class="empty"><p class="empty-title">Couldn't load data/questions.json</p><p class="empty-sub">Serve this folder over HTTP (e.g. <code>python3 -m http.server</code>) rather than opening the file directly.</p></div>`;
    return;
  }
  S.DB = db;
  S.all = Object.values(db.questions).map(q => ({ ...q, _h: haystack(q, topicName) }));
  S.F = sanitizeFilters(S.F, S.all, db.subjects); // drops stale saved values; keeps a query typed while loading
  recompute(); // a deep link to the reader needs the visible list for its position
  route();
}
init();
