// Pure logic for Past Paper Navigator: no DOM, no storage. Unit-tested in tests/logic.test.mjs.
export const SESSION_SHORT = { "Feb/March": "Feb/Mar", "May/June": "May/Jun", "Oct/Nov": "Oct/Nov" };
export const SESSION_ORDER = { "Feb/March": 1, "May/June": 2, "Oct/Nov": 3 };

const STATUSES = ["", "todo", "done", "review", "star"];
const SORTS = ["new", "old", "marks", "marksDesc"];

export const sessionTitle = q => `${SESSION_SHORT[q.session]} ${q.year}`;
export const label = q => `${sessionTitle(q)} · Paper ${q.paper} · Q${q.question}`;
export const code = q => q.id.split("-").slice(1).join(" ").replace(/q(\d+)$/, "Q$1");

export function haystack(q, topicName) {
  return [q.id, q.year, q.session, `paper ${q.paper}`, `qp${q.paper}`, `p${q.paper}`, `q${q.question}`, `question ${q.question}`,
    `${q.marks} marks`, q.subject, ...q.topics.map(topicName)].join(" ").toLowerCase().replace(/[\/_-]/g, " ");
}

export const emptyFilters = () => ({ subject: "", topics: [], years: [], sessions: [], papers: [], status: "", marksMin: 0, marksMax: 99, q: "", sort: "new" });

export function sanitizeFilters(raw, questions, subjects) {
  const F = emptyFilters();
  if (!raw || typeof raw !== "object") return F;
  const has = (k, v) => questions.some(q => (Array.isArray(q[k]) ? q[k].includes(v) : q[k] === v));
  const keep = (k, qk) => { if (Array.isArray(raw[k])) F[k] = raw[k].filter(v => has(qk, v)); };
  keep("topics", "topics"); keep("years", "year"); keep("sessions", "session"); keep("papers", "paper");
  if (typeof raw.subject === "string" && subjects[raw.subject]) F.subject = raw.subject;
  if (STATUSES.includes(raw.status)) F.status = raw.status;
  if (SORTS.includes(raw.sort)) F.sort = raw.sort;
  if (Number.isFinite(raw.marksMin)) F.marksMin = raw.marksMin;
  if (Number.isFinite(raw.marksMax)) F.marksMax = raw.marksMax;
  if (F.marksMin > F.marksMax) { const { marksMin, marksMax } = emptyFilters(); Object.assign(F, { marksMin, marksMax }); }
  if (typeof raw.q === "string") F.q = raw.q;
  return F;
}

export const statusOf = (progress, id) => progress[id] ?? {};

export function filterQuestions(questions, F, progress) {
  const toks = F.q.toLowerCase().replace(/[\/_-]/g, " ").split(/\s+/).filter(Boolean);
  const st = q => statusOf(progress, q.id);
  const out = questions.filter(q =>
    (!F.subject || q.subject === F.subject) &&
    (!F.topics.length || q.topics.some(t => F.topics.includes(t))) &&
    (!F.years.length || F.years.includes(q.year)) &&
    (!F.sessions.length || F.sessions.includes(q.session)) &&
    (!F.papers.length || F.papers.includes(q.paper)) &&
    q.marks >= F.marksMin && q.marks <= F.marksMax &&
    (!F.status || (F.status === "todo" ? !st(q).status : F.status === "star" ? st(q).star : st(q).status === F.status)) &&
    toks.every(t => q._h.includes(t)));
  const chrono = q => q.year * 10 + SESSION_ORDER[q.session];
  const cmp = {
    new: (a, b) => chrono(b) - chrono(a) || a.paper - b.paper || a.question - b.question,
    old: (a, b) => chrono(a) - chrono(b) || a.paper - b.paper || a.question - b.question,
    marks: (a, b) => a.marks - b.marks || chrono(b) - chrono(a),
    marksDesc: (a, b) => b.marks - a.marks || chrono(b) - chrono(a),
  }[F.sort];
  return out.sort(cmp);
}

export function groupQuestions(list, sort) {
  if (!list.length) return [];
  if (sort !== "new" && sort !== "old") return [{ title: null, items: list }];
  const groups = [];
  for (const q of list) {
    const title = sessionTitle(q), last = groups[groups.length - 1];
    if (last && last.title === title) last.items.push(q); else groups.push({ title, items: [q] });
  }
  return groups;
}

export function viewCounts(questions, progress) {
  const c = { all: questions.length, todo: 0, done: 0, review: 0, star: 0 };
  for (const q of questions) {
    const s = statusOf(progress, q.id);
    if (!s.status) c.todo++;
    if (s.status === "done") c.done++;
    if (s.status === "review") c.review++;
    if (s.star) c.star++;
  }
  return c;
}

export const toggleValue = (arr, v) => (arr.includes(v) ? arr.filter(x => x !== v) : [...arr, v]);

export function moveSelection(list, id, delta) {
  if (!list.length) return null;
  const i = list.findIndex(q => q.id === id);
  if (i < 0) return list[0].id;
  return list[Math.min(list.length - 1, Math.max(0, i + delta))].id;
}

export function readerPosition(list, id) {
  const index = list.findIndex(q => q.id === id);
  return {
    index, total: list.length,
    prev: index > 0 ? list[index - 1].id : null,
    next: index >= 0 && index < list.length - 1 ? list[index + 1].id : null,
  };
}

export function applyProgress(progress, id, patch) {
  const entry = { ...progress[id], ...patch };
  if (!entry.status) delete entry.status;
  if (!entry.star) delete entry.star;
  const out = { ...progress };
  if (Object.keys(entry).length) out[id] = entry; else delete out[id];
  return out;
}

export function keyIntent(key, ctx) {
  const { route, typing, overlay, mod } = ctx;
  if (mod) return null;
  if (key === "Escape") {
    if (typing) return "blur";
    if (overlay) return "closeOverlay";
    return route === "reader" ? "back" : null;
  }
  if (typing || overlay) return null;
  if (key === "/") return "focusSearch";
  const k = key.toLowerCase();
  if (route === "list") {
    if (k === "j" || k === "arrowdown") return "next";
    if (k === "k" || k === "arrowup") return "prev";
    if (k === "enter") return "open";
  } else {
    if (k === "j" || k === "arrowright") return "next";
    if (k === "k" || k === "arrowleft") return "prev";
    if (k === "m") return "toggleMs";
  }
  if (k === "d") return "done";
  if (k === "s") return "star";
  if (k === "r") return "review";
  return null;
}
