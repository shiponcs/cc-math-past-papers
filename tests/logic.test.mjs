import test from "node:test";
import assert from "node:assert/strict";
import * as L from "../public/js/logic.js";

const base = { subject: "9709", topics: ["algebra"], images: { q: ["a.jpg"], ms: ["b.jpg"] } };
const names = { algebra: "Algebra", functions: "Functions" };
const mk = o => { const q = { ...base, ...o }; return { ...q, _h: L.haystack(q, t => names[t] ?? t) }; };
const m24q10 = mk({ id: "9709-m24-qp32-q10", session: "Feb/March", year: 2024, paper: 32, question: 10, marks: 9 });
const m24q2  = mk({ id: "9709-m24-qp32-q2",  session: "Feb/March", year: 2024, paper: 32, question: 2,  marks: 5 });
const s24q6  = mk({ id: "9709-s24-qp22-q6",  session: "May/June",  year: 2024, paper: 22, question: 6,  marks: 8 });
const w21q7  = mk({ id: "9709-w21-qp21-q7",  session: "Oct/Nov",   year: 2021, paper: 21, question: 7,  marks: 4, topics: ["algebra", "functions"] });
const ALL = [m24q10, w21q7, s24q6, m24q2];
const ids = l => l.map(q => q.id);
const F = o => ({ ...L.emptyFilters(), ...o });

test("labels", () => {
  assert.equal(L.label(m24q10), "Feb/Mar 2024 · Paper 32 · Q10");
  assert.equal(L.code(m24q10), "m24 qp32 Q10");
  assert.equal(L.sessionTitle(s24q6), "May/Jun 2024");
});

test("sorts", () => {
  assert.deepEqual(ids(L.filterQuestions(ALL, F({}), {})), [s24q6.id, m24q2.id, m24q10.id, w21q7.id]);
  assert.deepEqual(ids(L.filterQuestions(ALL, F({ sort: "old" }), {})), [w21q7.id, m24q2.id, m24q10.id, s24q6.id]);
  assert.deepEqual(ids(L.filterQuestions(ALL, F({ sort: "marks" }), {})), [w21q7.id, m24q2.id, s24q6.id, m24q10.id]);
  assert.deepEqual(ids(L.filterQuestions(ALL, F({ sort: "marksDesc" }), {})), [m24q10.id, s24q6.id, m24q2.id, w21q7.id]);
});

test("filters", () => {
  assert.deepEqual(ids(L.filterQuestions(ALL, F({ papers: [32] }), {})), [m24q2.id, m24q10.id]);
  assert.deepEqual(ids(L.filterQuestions(ALL, F({ years: [2021] }), {})), [w21q7.id]);
  assert.deepEqual(ids(L.filterQuestions(ALL, F({ topics: ["functions"] }), {})), [w21q7.id]);
  assert.deepEqual(ids(L.filterQuestions(ALL, F({ sessions: ["May/June"] }), {})), [s24q6.id]);
  assert.deepEqual(ids(L.filterQuestions(ALL, F({ marksMin: 6, marksMax: 8 }), {})), [s24q6.id]);
  assert.deepEqual(ids(L.filterQuestions(ALL, F({ q: "s24 qp22" }), {})), [s24q6.id]);
  assert.deepEqual(ids(L.filterQuestions(ALL, F({ q: "Functions" }), {})), [w21q7.id]);
  const p = { [m24q2.id]: { status: "done" }, [w21q7.id]: { status: "review", star: true } };
  assert.deepEqual(ids(L.filterQuestions(ALL, F({ status: "todo" }), p)), [s24q6.id, m24q10.id]);
  assert.deepEqual(ids(L.filterQuestions(ALL, F({ status: "done" }), p)), [m24q2.id]);
  assert.deepEqual(ids(L.filterQuestions(ALL, F({ status: "review" }), p)), [w21q7.id]);
  assert.deepEqual(ids(L.filterQuestions(ALL, F({ status: "star" }), p)), [w21q7.id]);
});

test("groups by session for date sorts, flat for marks sorts", () => {
  const g = L.groupQuestions(L.filterQuestions(ALL, F({}), {}), "new");
  assert.deepEqual(g.map(x => [x.title, x.items.length]), [["May/Jun 2024", 1], ["Feb/Mar 2024", 2], ["Oct/Nov 2021", 1]]);
  const m = L.groupQuestions(L.filterQuestions(ALL, F({ sort: "marks" }), {}), "marks");
  assert.deepEqual(m.map(x => [x.title, x.items.length]), [[null, 4]]);
  assert.deepEqual(L.groupQuestions([], "new"), []);
});

test("view counts", () => {
  const p = { [m24q2.id]: { status: "done" }, [w21q7.id]: { status: "review", star: true } };
  assert.deepEqual(L.viewCounts(ALL, p), { all: 4, todo: 2, done: 1, review: 1, star: 1 });
});

test("sanitizeFilters drops stale and legacy values", () => {
  const raw = { years: [1999, 2024], papers: [32, 99], topics: ["x", "algebra"], sessions: ["Oct/Nov", "Bogus"],
    subject: "0000", variants: [1], sort: "marks", status: "done" };
  const s = L.sanitizeFilters(raw, ALL, { "9709": {} });
  assert.deepEqual(s, F({ years: [2024], papers: [32], topics: ["algebra"], sessions: ["Oct/Nov"], sort: "marks", status: "done" }));
  assert.equal("variants" in s, false);
  assert.deepEqual(L.sanitizeFilters(null, ALL, { "9709": {} }), L.emptyFilters());
  assert.equal(L.sanitizeFilters({ sort: "zzz", status: "bogus" }, ALL, {}).sort, "new");
  assert.equal(L.sanitizeFilters({ sort: "zzz", status: "bogus" }, ALL, {}).status, "");
});

test("sanitizeFilters resets an inverted or wrong-typed marks range", () => {
  const clean = raw => L.sanitizeFilters(raw, ALL, { "9709": {} });
  assert.deepEqual(clean({ marksMin: 8, marksMax: 3 }), L.emptyFilters());
  assert.deepEqual(clean({ marksMin: 100 }), L.emptyFilters());
  assert.deepEqual(clean({ marksMin: 5, marksMax: 5 }), F({ marksMin: 5, marksMax: 5 }));
  assert.deepEqual(clean({ marksMin: "8", marksMax: null }), L.emptyFilters());
  assert.deepEqual(clean({ marksMin: NaN, marksMax: Infinity }), L.emptyFilters());
  assert.deepEqual(clean({ years: "2024", topics: {}, subject: 9709, status: 1, sort: [], q: 5 }), L.emptyFilters());
});

test("toggleValue", () => {
  assert.deepEqual(L.toggleValue([1, 2], 2), [1]);
  assert.deepEqual(L.toggleValue([1], 3), [1, 3]);
});

test("moveSelection", () => {
  const l = L.filterQuestions(ALL, F({}), {});
  assert.equal(L.moveSelection(l, l[0].id, 1), l[1].id);
  assert.equal(L.moveSelection(l, l[3].id, 1), l[3].id);
  assert.equal(L.moveSelection(l, l[0].id, -1), l[0].id);
  assert.equal(L.moveSelection(l, "nope", 1), l[0].id);
  assert.equal(L.moveSelection([], "x", 1), null);
});

test("readerPosition", () => {
  const l = L.filterQuestions(ALL, F({}), {});
  assert.deepEqual(L.readerPosition(l, l[1].id), { index: 1, total: 4, prev: l[0].id, next: l[2].id });
  assert.deepEqual(L.readerPosition(l, l[0].id), { index: 0, total: 4, prev: null, next: l[1].id });
  assert.deepEqual(L.readerPosition(l, "nope"), { index: -1, total: 4, prev: null, next: null });
});

test("applyProgress", () => {
  const before = { a: { status: "done", star: true } };
  assert.deepEqual(L.applyProgress({}, "a", { status: "done" }), { a: { status: "done" } });
  assert.deepEqual(L.applyProgress(before, "a", { star: false }), { a: { status: "done" } });
  assert.deepEqual(L.applyProgress({ a: { status: "done" } }, "a", { status: "" }), {});
  assert.deepEqual(before, { a: { status: "done", star: true } });
});

test("keyIntent", () => {
  const list = { route: "list", typing: false, overlay: false, mod: false };
  const reader = { ...list, route: "reader" };
  const k = (key, ctx) => L.keyIntent(key, ctx);
  assert.equal(k("/", list), "focusSearch");
  assert.equal(k("/", { ...list, typing: true }), null);
  assert.equal(k("Escape", { ...list, typing: true }), "blur");
  assert.equal(k("Escape", { ...reader, overlay: true }), "closeOverlay");
  assert.equal(k("Escape", reader), "back");
  assert.equal(k("Escape", list), null);
  assert.equal(k("j", list), "next");
  assert.equal(k("ArrowDown", list), "next");
  assert.equal(k("k", list), "prev");
  assert.equal(k("ArrowUp", list), "prev");
  assert.equal(k("ArrowRight", list), null);
  assert.equal(k("Enter", list), "open");
  assert.equal(k("ArrowRight", reader), "next");
  assert.equal(k("ArrowLeft", reader), "prev");
  assert.equal(k("J", reader), "next");
  assert.equal(k("ArrowDown", reader), null);
  assert.equal(k("m", reader), "toggleMs");
  assert.equal(k("m", list), null);
  assert.equal(k("D", list), "done");
  assert.equal(k("s", reader), "star");
  assert.equal(k("r", reader), "review");
  assert.equal(k("j", { ...list, typing: true }), null);
  assert.equal(k("j", { ...list, overlay: true }), null);
  assert.equal(k("d", { ...list, mod: true }), null);
});
