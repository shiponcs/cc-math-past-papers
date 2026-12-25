// List screen rendering: sidebar (views, progress, subject/topic/paper lists) and the grouped question rows.
import { code, groupQuestions, statusOf, viewCounts } from "./logic.js";
import { S, topicName } from "./state.js";
import { icon, esc } from "./ui.js";

const $ = s => document.querySelector(s);
const uniq = arr => [...new Set(arr)];

// [F.status value, title, icon / viewCounts key]
const VIEWS = [["", "All questions", "all"], ["todo", "To do", "todo"], ["done", "Done", "done"], ["review", "Review", "review"], ["star", "Starred", "star"]];
const STATUS_TEXT = { todo: "To do", done: "Done", review: "Review" };

const navItem = (f, v, on, lead, text, n) =>
  `<button type="button" class="nav" data-f="${f}" data-v="${esc(v)}" aria-pressed="${on}">${lead}<span class="nav-label">${esc(text)}</span><span class="nav-count">${n}</span></button>`;
const section = (title, items) => `<div class="sec" role="heading" aria-level="2">${title}</div><div class="nav-list" role="group" aria-label="${title}">${items}</div>`;
const dot = '<span class="dot" aria-hidden="true"></span>';

export function renderSidebar() {
  const base = S.F.subject ? S.all.filter(q => q.subject === S.F.subject) : S.all;
  const c = viewCounts(base, S.progress);
  const subjects = Object.keys(S.DB.subjects);
  const topics = uniq(base.flatMap(q => q.topics)).sort((a, b) => topicName(a).localeCompare(topicName(b)));
  const papers = uniq(base.map(q => q.paper)).sort((a, b) => a - b);
  const pct = c.all ? c.done / c.all : 0;
  $("#sidebarBody").innerHTML = `
    <nav class="nav-list" aria-label="Views">${VIEWS.map(([v, t, k]) => navItem("status", v, S.F.status === v, icon(k), t, c[k])).join("")}</nav>
    <div class="progress">
      <div class="progress-text"><span>Progress</span><span>${c.done} of ${c.all} done</span></div>
      <div class="progress-track" role="progressbar" aria-label="Questions done" aria-valuemin="0" aria-valuemax="${c.all}" aria-valuenow="${c.done}"><i style="transform:scaleX(${pct})"></i></div>
    </div>
    ${subjects.length > 1 ? section("Subject", subjects.map(s => navItem("subject", s, S.F.subject === s, dot, `${s} ${S.DB.subjects[s].name}`, S.all.filter(q => q.subject === s).length)).join("")) : ""}
    ${topics.length > 1 ? section("Topics", topics.map(t => navItem("topics", t, S.F.topics.includes(t), dot, topicName(t), base.filter(q => q.topics.includes(t)).length)).join("")) : ""}
    ${section("Papers", papers.map(p => navItem("papers", p, S.F.papers.includes(p), dot, `Paper ${p}`, base.filter(q => q.paper === p).length)).join(""))}`;
}

function row(q) {
  const s = statusOf(S.progress, q.id), st = s.status ?? "todo";
  return `<div class="row" role="option" data-id="${esc(q.id)}" aria-selected="${q.id === S.selectedId}">
    <span class="lead"><span class="status" data-status="${st}"><span class="sr">${STATUS_TEXT[st]}, </span></span><span class="star">${s.star ? `${icon("star")}<span class="sr">starred, </span>` : ""}</span></span>
    <span class="code">${esc(code(q))}</span>
    <span class="title">Paper ${q.paper} · Question ${q.question}</span>
    <span class="tags">${q.topics.map(t => `<span class="tag">${esc(topicName(t))}</span>`).join("")}</span>
    <span class="marks">${q.marks} mark${q.marks === 1 ? "" : "s"}</span>
  </div>`;
}

export function renderRows() {
  const el = $("#rows");
  // The toolbar title describes this list; Task 3's renderToolbar takes this over.
  $("#viewTitle").textContent = VIEWS.find(([v]) => v === S.F.status)[1];
  $("#viewCount").textContent = S.visible.length;
  if (!S.visible.length) {
    el.removeAttribute("role");
    el.innerHTML = `<div class="empty"><p class="empty-title">No questions match</p><p class="empty-sub">Try removing a filter or changing the search.</p><button type="button" class="btn" data-action="clear">Clear filters</button></div>`;
    return;
  }
  el.setAttribute("role", "listbox");
  el.innerHTML = groupQuestions(S.visible, S.F.sort).map(g => g.title === null ? g.items.map(row).join("") :
    `<div class="group" role="group" aria-label="${esc(g.title)}"><div class="group-head" aria-hidden="true">${esc(g.title)}<span class="group-count">${g.items.length}</span></div>${g.items.map(row).join("")}</div>`).join("");
}
