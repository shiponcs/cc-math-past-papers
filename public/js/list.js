// List screen rendering: sidebar, toolbar (title, filter pills), filter popover, grouped question rows, selection and preview.
import { SESSION_ORDER, SESSION_SHORT, code, groupQuestions, label, statusOf, viewCounts } from "./logic.js";
import { S, topicName } from "./state.js";
import { icon, esc } from "./ui.js";

const $ = s => document.querySelector(s);
const uniq = arr => [...new Set(arr)];
const subjectQuestions = () => (S.F.subject ? S.all.filter(q => q.subject === S.F.subject) : S.all);
const maxMarks = () => Math.max(...S.all.map(q => q.marks));

// [F.status value, title, icon / viewCounts key]
const VIEWS = [["", "All questions", "all"], ["todo", "To do", "todo"], ["done", "Done", "done"], ["review", "Review", "review"], ["star", "Starred", "star"]];
const STATUS_TEXT = { todo: "To do", done: "Done", review: "Review" };

const navItem = (f, v, on, lead, text, n) =>
  `<button type="button" class="nav" data-f="${f}" data-v="${esc(v)}" aria-pressed="${on}">${lead}<span class="nav-label">${esc(text)}</span><span class="nav-count">${n}</span></button>`;
const section = (title, items) => `<div class="sec" role="heading" aria-level="2">${title}</div><div class="nav-list" role="group" aria-label="${title}">${items}</div>`;
const dot = '<span class="dot" aria-hidden="true"></span>';

export function renderSidebar() {
  const base = subjectQuestions();
  const c = viewCounts(base, S.progress);
  const subjects = Object.keys(S.DB.subjects);
  const topics = uniq(base.flatMap(q => q.topics)).sort((a, b) => topicName(a).localeCompare(topicName(b)));
  const papers = uniq(base.map(q => q.paper)).sort((a, b) => a - b);
  const pct = c.all ? c.done / c.all : 0;
  const el = $("#sidebarBody"), active = document.activeElement;
  const focused = el.contains(active) ? active.dataset : null; // the innerHTML swap below drops focus
  el.innerHTML = `
    <nav class="nav-list" aria-label="Views">${VIEWS.map(([v, t, k]) => navItem("status", v, S.F.status === v, icon(k), t, c[k])).join("")}</nav>
    <div class="progress">
      <div class="progress-text"><span>Progress</span><span>${c.done} of ${c.all} done</span></div>
      <div class="progress-track" role="progressbar" aria-label="Questions done" aria-valuemin="0" aria-valuemax="${c.all}" aria-valuenow="${c.done}"><i style="transform:scaleX(${pct})"></i></div>
    </div>
    ${subjects.length > 1 ? section("Subject", subjects.map(s => navItem("subject", s, S.F.subject === s, dot, `${s} ${S.DB.subjects[s].name}`, S.all.filter(q => q.subject === s).length)).join("")) : ""}
    ${topics.length > 1 ? section("Topics", topics.map(t => navItem("topics", t, S.F.topics.includes(t), dot, topicName(t), base.filter(q => q.topics.includes(t)).length)).join("")) : ""}
    ${section("Papers", papers.map(p => navItem("papers", p, S.F.papers.includes(p), dot, `Paper ${p}`, base.filter(q => q.paper === p).length)).join(""))}`;
  if (focused) [...el.querySelectorAll("[data-f]")].find(b => b.dataset.f === focused.f && b.dataset.v === focused.v)?.focus({ preventScroll: true });
}

export function renderToolbar() {
  $("#viewTitle").textContent = VIEWS.find(([v]) => v === S.F.status)[1];
  $("#viewCount").textContent = S.visible.length;
  $("#sort").value = S.F.sort;
  const max = maxMarks();
  const pills = [
    ...S.F.years.map(v => ["years", v, String(v)]),
    ...S.F.sessions.map(v => ["sessions", v, SESSION_SHORT[v]]),
    ...S.F.papers.map(v => ["papers", v, `Paper ${v}`]),
    ...S.F.topics.map(v => ["topics", v, topicName(v)]),
  ];
  if (S.F.marksMin > 0 || S.F.marksMax < max) pills.push(["marks", "", `Marks ${S.F.marksMin}–${Math.min(S.F.marksMax, max)}`]);
  const el = $("#pills"), at = [...el.children].indexOf(document.activeElement);
  el.innerHTML = pills.map(([f, v, text]) =>
    `<button type="button" class="pill" data-f="${f}" data-v="${esc(v)}" aria-label="Remove filter ${esc(text)}">${esc(text)}${icon("close")}</button>`).join("");
  // Keep keyboard focus in the toolbar when the focused pill was just removed.
  if (at >= 0) (el.children[Math.min(at, el.children.length - 1)] ?? $("#addFilter")).focus();
}

// The + Filter popover. It sits after its trigger so Tab order follows; built on each open, then kept in step by sync.
export const filterPanel = Object.assign(document.createElement("div"), { className: "popover", id: "filterPanel", tabIndex: -1 });
filterPanel.setAttribute("role", "dialog");
filterPanel.setAttribute("aria-label", "Filters");
$("#addFilter").after(filterPanel);
$("#addFilter").setAttribute("aria-haspopup", "dialog");
$("#addFilter").setAttribute("aria-expanded", "false");
$("#addFilter").setAttribute("aria-controls", filterPanel.id);

export function renderFilterPanel() {
  const base = subjectQuestions(), max = maxMarks();
  const group = (title, f, values, text, has, cls = "") => `<fieldset data-group="${f}"><legend class="sec">${title}</legend><div class="opts ${cls}">${values.map(v =>
    `<label class="opt"><input type="checkbox" data-f="${f}" value="${esc(v)}"><span class="nav-label">${esc(text(v))}</span><span class="nav-count">${base.filter(q => has(q, v)).length}</span></label>`).join("")}</div></fieldset>`;
  const range = (f, text) => `<label class="range"><span>${text}</span><input type="range" data-f="${f}" min="0" max="${max}" step="1" aria-label="${text}imum marks"></label>`;
  const topics = uniq(base.flatMap(q => q.topics)).sort((a, b) => topicName(a).localeCompare(topicName(b)));
  filterPanel.innerHTML = [
    group("Year", "years", uniq(base.map(q => q.year)).sort((a, b) => b - a), String, (q, v) => q.year === v, "cols"),
    group("Session", "sessions", uniq(base.map(q => q.session)).sort((a, b) => SESSION_ORDER[a] - SESSION_ORDER[b]), v => SESSION_SHORT[v], (q, v) => q.session === v, "cols"),
    group("Paper", "papers", uniq(base.map(q => q.paper)).sort((a, b) => a - b), v => `Paper ${v}`, (q, v) => q.paper === v, "cols"),
    topics.length > 1 ? group("Topic", "topics", topics, topicName, (q, v) => q.topics.includes(v)) : "",
    `<fieldset><legend class="sec">Marks <output></output></legend>${range("marksMin", "Min")}${range("marksMax", "Max")}</fieldset>`,
  ].join("");
  syncFilterPanel();
}

// Checks and slider positions follow S.F in place: rebuilding would drop focus and break a drag.
export function syncFilterPanel() {
  const out = filterPanel.querySelector("output");
  if (!out) return; // never opened
  const max = maxMarks(), lo = Math.min(S.F.marksMin, max), hi = Math.min(S.F.marksMax, max);
  for (const i of filterPanel.querySelectorAll("[type=checkbox]")) i.checked = S.F[i.dataset.f].some(v => String(v) === i.value);
  filterPanel.querySelector("[data-f=marksMin]").value = lo;
  filterPanel.querySelector("[data-f=marksMax]").value = hi;
  out.textContent = `${lo}–${hi}`;
}

function row(q) {
  const s = statusOf(S.progress, q.id);
  const st = s.status === "done" || s.status === "review" ? s.status : "todo"; // stored values are untrusted
  return `<div class="row" role="option" id="row-${esc(q.id)}" data-id="${esc(q.id)}" aria-selected="${q.id === S.selectedId}">
    <span class="lead"><span class="status" data-status="${st}"><span class="sr">${STATUS_TEXT[st]}, </span></span><span class="star">${s.star ? `${icon("star")}<span class="sr">starred, </span>` : ""}</span></span>
    <span class="code">${esc(code(q))}</span>
    <span class="title">Paper ${q.paper} · Question ${q.question}</span>
    <span class="tags">${q.topics.map(t => `<span class="tag">${esc(topicName(t))}</span>`).join("")}</span>
    <span class="marks">${q.marks} mark${q.marks === 1 ? "" : "s"}</span>
  </div>`;
}

const rowEl = id => document.getElementById(`row-${id}`);

// The list is a focusable listbox; aria-activedescendant tells assistive tech which row is current.
function markActive() {
  const el = $("#rows");
  if (S.selectedId) el.setAttribute("aria-activedescendant", `row-${S.selectedId}`);
  else el.removeAttribute("aria-activedescendant");
}

export function renderRows() {
  const el = $("#rows");
  markActive();
  if (!S.visible.length) {
    el.removeAttribute("role");
    el.removeAttribute("tabindex");
    el.innerHTML = `<div class="empty"><p class="empty-title">No questions match</p><p class="empty-sub">Try removing a filter or changing the search.</p><button type="button" class="btn" data-action="clear">Clear filters</button></div>`;
    return;
  }
  el.setAttribute("role", "listbox");
  el.tabIndex = 0;
  el.innerHTML = groupQuestions(S.visible, S.F.sort).map(g => g.title === null ? g.items.map(row).join("") :
    `<div class="group" role="group" aria-label="${esc(g.title)}"><div class="group-head" aria-hidden="true">${esc(g.title)}<span class="group-count">${g.items.length}</span></div>${g.items.map(row).join("")}</div>`).join("");
}

export function renderRow(id) {
  const q = S.all.find(x => x.id === id), el = rowEl(id);
  if (q && el) el.outerHTML = row(q);
}

export function select(id, { scroll = false } = {}) {
  if (id !== S.selectedId) {
    rowEl(S.selectedId)?.setAttribute("aria-selected", "false");
    S.selectedId = id;
    rowEl(id)?.setAttribute("aria-selected", "true");
    markActive();
    renderPreview();
  }
  if (scroll) rowEl(id)?.scrollIntoView({ block: "nearest" });
}

export function renderPreview() {
  const el = $("#preview"), q = S.all.find(x => x.id === S.selectedId);
  if (!q) { el.innerHTML = ""; delete el.dataset.id; return; }
  // Rebuild only for a different question, so toggling keeps button focus and doesn't reload the image.
  if (el.dataset.id !== q.id) {
    el.dataset.id = q.id;
    el.innerHTML = `
      <h2 class="preview-title">${esc(label(q))}</h2>
      <p class="preview-meta">${[`${q.marks} mark${q.marks === 1 ? "" : "s"}`, ...q.topics.map(topicName)].map(esc).join(" · ")}</p>
      <div class="sheet"><img src="data/${esc(q.images.q[0])}" alt="Question ${q.question}, ${esc(label(q))}"></div>
      <div class="preview-actions">
        <button type="button" class="btn primary" data-action="open">Open <kbd aria-hidden="true">↵</kbd></button>
        <button type="button" class="btn" data-action="done"></button>
        <button type="button" class="btn btn-star" data-action="star" aria-label="Star">${icon("star")}</button>
      </div>`;
  }
  const s = statusOf(S.progress, q.id), done = el.querySelector("[data-action=done]");
  done.setAttribute("aria-pressed", s.status === "done");
  done.innerHTML = s.status === "done" ? `${icon("check")}Done` : "Mark done";
  el.querySelector("[data-action=star]").setAttribute("aria-pressed", Boolean(s.star));
}
