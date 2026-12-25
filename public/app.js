// Past Paper Navigator — data-driven: everything (filters, counts, topics) is derived from data/questions.json.
import { emptyFilters, sanitizeFilters, haystack, readerPosition, toggleValue, keyIntent, moveSelection } from "./js/logic.js";
import { S, loadSaved, saveFilters, recompute, setProgress, topicName } from "./js/state.js";
import { icon, toast, instantly, openPopover, closePopover, repositionPopover, openSheet, closeSheet, isOverlayOpen } from "./js/ui.js";
import { renderSidebar, renderToolbar, renderRows, renderRow, renderPreview, select, filterPanel, renderFilterPanel, syncFilterPanel } from "./js/list.js";
import { renderReader, focusQuestion, toggleMarkScheme, updateReaderActions } from "./js/reader.js";

const $ = s => document.querySelector(s);

loadSaved(); // first: before any handler below can save filters
document.querySelectorAll("[data-icon]").forEach(el => { el.innerHTML = icon(el.dataset.icon); });

const ready = () => S.DB !== null;
const currentId = () => (location.hash.match(/^#\/q\/(.+)$/) || [])[1];

function render() {
  renderSidebar(); renderToolbar(); renderRows(); renderPreview(); syncFilterPanel();
  repositionPopover(); // the pills just re-rendered, which can move + Filter
}

// The filters changed: filter and sort again, save, render.
function refresh() {
  recompute(); saveFilters(); render();
}

// Toast copy per intent: [turned off, turned on].
const TOASTS = { done: ["Marked to do", "Marked done"], review: ["Removed from review", "Added to review"], star: ["Unstarred", "Starred"] };

// Every progress change (D / S / R keys, preview and reader buttons) comes through here: each toggles off when set.
function toggle(id, intent) {
  const s = S.progress[id] ?? {};
  const on = intent === "star" ? !s.star : s.status !== intent;
  setProgress(id, intent === "star" ? { star: on } : { status: on ? intent : "" });
  toast(TOASTS[intent][Number(on)]);
}

// On the list only counts, that row and the preview change; the row stays put until the filters next change.
function toggleOnList(id, intent) {
  toggle(id, intent);
  renderSidebar(); renderRow(id); renderPreview();
}

/* ---------- Reader wiring ---------- */
// Buttons (data-action) and keys share the same intent names.
function readerIntent(intent) {
  const id = currentId(), pos = readerPosition(S.visible, id);
  if (intent === "next" || intent === "prev") { if (pos[intent]) location.hash = `#/q/${pos[intent]}`; }
  else if (intent === "toggleMs") toggleMarkScheme();
  else if (intent === "done" || intent === "review" || intent === "star") { toggle(id, intent); updateReaderActions(); }
}

$("#reader").addEventListener("click", e => {
  const action = e.target.closest("[data-action]")?.dataset.action;
  if (action) readerIntent(action);
  // After a mouse click, hand focus back so arrows / Space scroll. Keyboard activation (detail 0) keeps its focus.
  if (e.detail && e.target.closest(".reader-bar button")) focusQuestion();
});

/* ---------- Routing ---------- */
function route() {
  if (!ready()) return;
  closePopover({ restoreFocus: false });
  closeSheet({ restoreFocus: false });
  const id = currentId(), leavingReader = !id && !$("#reader").hidden;
  $("#app").hidden = !!id;
  $("#reader").hidden = !id;
  if (id) return renderReader(id);
  S.msOpen = false;
  $("#reader").replaceChildren();
  document.title = "Past Paper Navigator";
  render(); // progress may have changed in the reader, but rows stay put until the filters change: no recompute
  if (leavingReader) {
    $("#rows").focus({ preventScroll: true });
    select(S.selectedId, { scroll: true });
  }
}
addEventListener("hashchange", route);

/* ---------- Phones: the sidebar is a bottom sheet, and takes the sort and filter controls in with it. ---------- */
const phone = matchMedia("(max-width: 759px)"); // same breakpoint as styles.css

function placeControls() {
  closePopover({ restoreFocus: false });
  closeSheet({ restoreFocus: false });
  $("#sidebar").style.transform = ""; // a sheet drag-closed under reduced motion keeps its offset
  filterPanel.removeAttribute("style"); // the popover's placement
  filterPanel.setAttribute("role", phone.matches ? "group" : "dialog");
  if (phone.matches) $("#sheetExtras").append($("#sort"), filterPanel);
  else $("#addFilter").after(filterPanel, $("#sort"));
}
phone.addEventListener("change", placeControls);
placeControls();

$("#menuBtn").addEventListener("click", () => {
  if (ready()) renderFilterPanel();
  openSheet($("#sidebar"));
});

/* ---------- List wiring ---------- */
$("#search").addEventListener("input", e => {
  S.F.q = e.target.value;
  if (!ready()) return; // init keeps this typed query when it sanitises the saved filters
  if (currentId()) { recompute(); location.hash = "#/"; } else refresh(); // route() only renders
});

$("#sidebar").addEventListener("click", e => {
  const b = e.target.closest(".nav[data-f]"); // the filter controls, inside the sidebar on phones, also have data-f
  if (!b || !ready()) return;
  const { f, v } = b.dataset;
  if (f === "status") S.F.status = v;
  else if (f === "subject") S.F.subject = S.F.subject === v ? "" : v;
  else if (f === "topics") S.F.topics = toggleValue(S.F.topics, v);
  else if (f === "papers") S.F.papers = toggleValue(S.F.papers, Number(v));
  refresh();
  closeSheet(); // so a phone user sees the result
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

$("#addFilter").addEventListener("click", e => {
  if (isOverlayOpen()) return closePopover();
  if (!ready()) return;
  renderFilterPanel();
  openPopover(e.currentTarget, filterPanel);
});

filterPanel.addEventListener("change", e => {
  const { type, value, dataset: { f } } = e.target;
  if (type !== "checkbox") return;
  S.F[f] = toggleValue(S.F[f], f === "years" || f === "papers" ? Number(value) : value);
  refresh();
});

// "input", not "change": the rows follow a slider drag. Neither thumb can pass the other.
filterPanel.addEventListener("input", e => {
  const { type, value, dataset: { f } } = e.target;
  if (type !== "range") return;
  S.F[f] = f === "marksMin" ? Math.min(Number(value), S.F.marksMax) : Math.max(Number(value), S.F.marksMin);
  refresh();
});

// A mouse-picked sort hands focus back to the list, so J/D/S/R work and arrows don't re-sort.
let sortByPointer = false;
$("#sort").addEventListener("pointerdown", () => { sortByPointer = true; });
$("#sort").addEventListener("keydown", () => { sortByPointer = false; });

$("#sort").addEventListener("change", e => {
  S.F.sort = e.target.value;
  if (ready()) refresh();
  if (sortByPointer) leaveControl();
});

$("#preview").addEventListener("click", e => {
  const action = e.target.closest("[data-action]")?.dataset.action;
  if (action === "open") location.hash = `#/q/${S.selectedId}`;
  else if (action) toggleOnList(S.selectedId, action);
});

// Focus must not stay parked on a mouse-clicked control, or Enter would repeat it instead of opening the row.
// Keyboard activation (detail 0) keeps its focus. Runs after the control's own handler has re-rendered.
function leaveControl() {
  if (isOverlayOpen()) return; // never push focus behind the popover or sheet
  document.activeElement.blur();
  $("#rows").focus({ preventScroll: true }); // no-op when the list is empty (not focusable)
}
document.addEventListener("click", e => {
  if (e.detail && !currentId() && document.activeElement.matches("button, a")) leaveControl();
});

$("#themeToggle").addEventListener("click", () => {
  const dark = matchMedia("(prefers-color-scheme: dark)").matches;
  const cur = document.documentElement.dataset.theme || (dark ? "dark" : "light");
  const t = cur === "dark" ? "light" : "dark";
  instantly(() => { document.documentElement.dataset.theme = t; });
  try { localStorage.setItem("theme", t); } catch {}
});

/* ---------- Keyboard ---------- */
addEventListener("keydown", e => {
  const id = currentId();
  // Checkboxes and sliders take no text, so Esc on them closes the popover rather than just blurring.
  const typing = document.activeElement.matches("input:not([type=checkbox], [type=range]), select, textarea");
  const intent = keyIntent(e.key, { route: id ? "reader" : "list", typing, overlay: isOverlayOpen(), mod: e.metaKey || e.ctrlKey || e.altKey });
  if (intent === "focusSearch") { e.preventDefault(); if (id) { location.hash = "#/"; route(); } $("#search").focus(); }
  else if (intent === "blur") document.activeElement.blur();
  else if (intent === "closeOverlay") { e.preventDefault(); closePopover(); closeSheet(); }
  else if (intent === "back") location.hash = "#/";
  else if (id) { if (ready() && intent) readerIntent(intent); }
  else if (!id && intent && S.selectedId) {
    const onControl = document.activeElement.closest("button, a");
    if (intent === "next" || intent === "prev") {
      e.preventDefault();
      if (onControl) $("#rows").focus({ preventScroll: true }); // so Enter then opens the row, not the control
      select(moveSelection(S.visible, S.selectedId, intent === "next" ? 1 : -1), { scroll: true });
    }
    else if (intent === "open") { if (!onControl) { e.preventDefault(); location.hash = `#/q/${S.selectedId}`; } }
    else if (intent === "done" || intent === "review" || intent === "star") toggleOnList(S.selectedId, intent);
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
