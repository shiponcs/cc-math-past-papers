# Linear-style Frontend Rework Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the Past Paper Navigator UI in a dark Linear-style look: sidebar + grouped question rows +
preview pane, a full-screen reader with a side-by-side mark scheme, and Emil Kowalski-style motion.

**Architecture:** Plain ES modules, no build. Pure logic (filter/sort/group/keyboard intent/progress) moves to
`public/js/logic.js` and is unit-tested with `node --test`. A small `state.js` owns app state and
`localStorage`; `list.js` and `reader.js` render their screens into a shell rendered once, updating regions in
place; `ui.js` holds icons, toast, popover and sheet. `app.js` stays the entry point (routing, keyboard, theme).

**Tech Stack:** HTML, CSS (custom properties, transitions), vanilla JS ES modules, Node 22 `node:test`,
headless Google Chrome for visual verification. Fonts: Inter Variable + Geist Mono Variable (woff2, OFL).

**Spec:** `docs/superpowers/specs/2026-12-24-linear-frontend-rework-design.md` — read it before any task.
Visual reference mockups (git-ignored, local only): `.superpowers/brainstorm/134818-1798115214/content/visual-direction.html`
(direction "A") and `reader.html` (option "split").

## Global Constraints

- No framework, bundler, `package.json`, or runtime dependency. No change to `public/data/`, `tools/ingest.py`,
  `.github/workflows/pages.yml`.
- All URLs relative (site is served from a GitHub Pages sub-path). `index.html` keeps loading `app.js` as a module.
- `localStorage` keys and shapes unchanged: `progress` (`{[id]: {status?: "done"|"review", star?: true}}`),
  `filters` (Filters object, saved with `q: ""`), `theme` (`"dark"|"light"`, absent = follow device).
- Theme follows `prefers-color-scheme` until toggled; keep `<meta name="color-scheme" content="light dark">` and
  the pre-paint theme script in `<head>`.
- Dark tokens (exact): bg `#08090a`, panel `#0b0c0d`, border `rgba(255,255,255,.08)`, text `#f7f8f8`,
  text-2 `#8a8f98`, text-3 `#62666d`, accent `#5e6ad2`, ok `#4cb782`, warn `#f2c94c`.
  Light tokens (chosen): bg `#ffffff`, panel `#fbfbfc`, border `rgba(0,0,0,.08)`, text `#1b1c1f`, text-2 `#6b6f76`,
  text-3 `#9a9ea6`, accent `#5e6ad2`, ok `#2f9e6a`, warn `#b98900`.
- Easing: `--ease-out: cubic-bezier(.23,1,.32,1)`, `--ease-in-out: cubic-bezier(.77,0,.175,1)`. Durations
  120–250ms, never over 300ms. Animate only `transform` and `opacity`. No animation on row selection, preview
  swap, or next/prev question. `prefers-reduced-motion: reduce` → no transforms.
- Fonts: Inter (UI; 13px dense, 14px body), Geist Mono (question codes). Self-hosted in `public/fonts/`,
  `font-display: swap`.
- Breakpoints (chosen): preview pane hidden `< 1100px`; reader split stacks `< 900px`; sidebar becomes a bottom
  sheet `< 760px`.
- Paper images: dark mode `filter: invert(.92) hue-rotate(180deg)`; light mode unfiltered.
- Icons: inline SVG strings (no emoji), `stroke="currentColor"`, 16px.
- Run tests: `node --test tests/*.test.mjs` (Node 22 does not accept a bare directory argument).
- Serve: `python3 -m http.server 8000 -d public` (run in background for verification steps).
- Screenshot helper used by verification steps (`$OUT` = scratch dir, never the repo):
  `google-chrome --headless=new --disable-gpu --hide-scrollbars --window-size=W,H --virtual-time-budget=3000 [--force-dark-mode] [--force-prefers-reduced-motion] --screenshot=$OUT/name.png "http://localhost:8000/#/..."`
  and DOM check: same flags with `--dump-dom` instead of `--screenshot`. Look at every screenshot you take.
- Commits: git has no global identity here; commit with
  `git -c user.name="$(git log -1 --format=%an d832327)" -c user.email="$(git log -1 --format=%ae d832327)" commit ...`
  and end messages with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Work on branch `frontend-rework`.

## Review Focus

1. **Saved state from the old version** (`filters` containing a `variants` key, stale years/papers, unknown sort)
   must load without errors and drop stale values → `sanitizeFilters` tests, Task 1.
2. **Deep link to a question outside the current filter** (`#/q/<id>` with filters excluding it) must open the
   reader with position "—", prev/next disabled → `readerPosition` tests, Task 1; manual check, Task 5.
3. **Filters that match nothing**: empty state shows, preview empty, J/K/Enter/D/S do nothing →
   `moveSelection([])` test, Task 1; DOM check, Task 3.
4. **Keys while typing or with a popover/sheet open**: shortcuts must not fire; Esc closes the overlay before it
   navigates → `keyIntent` tests, Task 1.
5. **Unknown id in the hash** (`#/q/nope`) must fall back to the list, not a blank screen → DOM check, Task 5.

---

### Task 1: Extract pure logic into `logic.js` with tests

Behaviour-preserving refactor: the old UI keeps working, now backed by tested functions.

**Files:**
- Create: `public/js/logic.js`
- Create: `tests/logic.test.mjs`
- Modify: `public/app.js` (replace inline helpers/filtering/keyboard branching with imports)

**Interfaces:**
- Produces (all named exports of `public/js/logic.js`; `Question` = an entry of `questions.json` plus `_h: string`):
  - `SESSION_SHORT`, `SESSION_ORDER` — same values as today's `app.js`
  - `label(q) -> string` — `"Feb/Mar 2024 · Paper 32 · Q10"`
  - `code(q) -> string` — `"m24 qp32 Q10"` (id without subject, `q10` → `Q10`)
  - `sessionTitle(q) -> string` — `"Feb/Mar 2024"`
  - `haystack(q, topicName: (id)=>string) -> string` — same tokens as today's `haystack`
  - `emptyFilters() -> Filters` — `{subject:"",topics:[],years:[],sessions:[],papers:[],status:"",marksMin:0,marksMax:99,q:"",sort:"new"}`
  - `sanitizeFilters(raw: object|null, questions, subjects: object) -> Filters`
  - `statusOf(progress, id) -> {status?, star?}`
  - `filterQuestions(questions, F, progress) -> Question[]` (filtered and sorted)
  - `groupQuestions(list, sort) -> {title: string|null, items: Question[]}[]`
  - `viewCounts(questions, progress) -> {all, todo, done, review, star}`
  - `toggleValue(arr, v) -> array` (new array)
  - `moveSelection(list, id, delta) -> string|null`
  - `readerPosition(list, id) -> {index, total, prev: string|null, next: string|null}`
  - `applyProgress(progress, id, patch) -> progress` (new object, input untouched)
  - `keyIntent(key, ctx) -> Intent|null`; `ctx = {route:"list"|"reader", typing:bool, overlay:bool, mod:bool}`;
    `Intent` ∈ `"focusSearch"|"blur"|"closeOverlay"|"back"|"next"|"prev"|"open"|"toggleMs"|"done"|"star"|"review"`

- [ ] **Step 1: Write the failing tests** in `tests/logic.test.mjs`

```js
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
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test tests/*.test.mjs`
Expected: FAIL — `Cannot find module .../public/js/logic.js`

- [ ] **Step 3: Implement `public/js/logic.js`** with the exports above. Move `haystack`, the filter predicate
and the four comparators from `app.js` unchanged in meaning. `sanitizeFilters` starts from `emptyFilters()`,
copies known keys whose type matches, filters array values to ones present in `questions`, clears an unknown
`subject`, resets an unknown `sort` to `"new"` and unknown `status` to `""` (valid: `"" todo done review star`),
and never copies `variants`. `applyProgress` drops `status: ""` and `star: false`, and deletes the entry when empty.

- [ ] **Step 4: Run tests to verify they pass**

Run: `node --test tests/*.test.mjs`
Expected: `# pass 11`, `# fail 0`

- [ ] **Step 5: Rewire `public/app.js`** to import from `./js/logic.js`: replace `label`, `haystack`,
`applyFilters` body (`visible = filterQuestions(ALL, F, progress)`), the stale-filter block in `init`
(`F = sanitizeFilters(store.get("filters", null), ALL, DB.subjects)`), the progress `set` merge
(`applyProgress`), and the keydown branching (`keyIntent`, with `overlay: false` for now). Do not change markup or CSS.

- [ ] **Step 6: Verify the old UI still works**

Run (server in background): DOM check of `http://localhost:8000/` piped to `grep -c 'class="card"'`
Expected: `166`. DOM check of `#/q/9709-m24-qp32-q10` contains `Feb/Mar 2024 · Paper 32 · Q10`.

- [ ] **Step 7: Commit** — `git add public/js/logic.js tests/logic.test.mjs public/app.js`, message
`refactor: extract tested pure logic from app.js`.

---

### Task 2: Foundation: fonts, tokens, shell, state, sidebar, rows

After this task the list screen has the new look with sidebar and grouped rows (no preview yet). The reader is
temporarily unstyled until Task 5; that is expected.

**Files:**
- Create: `public/fonts/InterVariable.woff2`, `public/fonts/GeistMonoVariable.woff2`, `public/fonts/LICENSE-Inter.txt`, `public/fonts/LICENSE-GeistMono.txt`
- Create: `public/js/state.js`, `public/js/ui.js`, `public/js/list.js`
- Modify: `public/index.html` (new shell), `public/styles.css` (full rewrite), `public/app.js`

**Interfaces:**
- Consumes: Task 1 exports.
- Produces:
  - `state.js`: `export const S = { DB, all, F, progress, visible, selectedId, msOpen }`;
    `loadSaved()` (reads `filters`/`progress`), `saveFilters()` (stores `{...S.F, q:""}`), `saveProgress()`,
    `recompute()` (sets `S.visible`; keeps `S.selectedId` if still visible else `S.visible[0]?.id ?? null`),
    `setProgress(id, patch)` (uses `applyProgress`, saves).
  - `ui.js`: `icon(name) -> string` (SVG markup; names: `all todo done review star search filter close chevron-left chevron-right sun moon menu`), `esc(s) -> string`.
  - `list.js`: `renderSidebar()`, `renderRows()`; rows are `<div class="row" role="option" data-id aria-selected>` inside `<div id="rows" role="listbox">`.
  - Shell element ids (in `index.html`): `#sidebar`, `#toolbar`, `#rows`, `#preview`, `#reader`, `#toast`, `#scrim`, `#search`, `#themeToggle`.

- [ ] **Step 1: Download fonts and licenses** with `curl -fsSL -o` from
`https://cdn.jsdelivr.net/npm/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2`,
`https://cdn.jsdelivr.net/npm/@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2`,
and each package's `/LICENSE` to the four paths above.
Expected: woff2 files ~48 KB and ~23 KB; `file` reports `Web Open Font Format (Version 2)`.

- [ ] **Step 2: Rewrite `styles.css`**: `@font-face` (weights `100 900`), tokens from Global Constraints as
`--bg --panel --hover --selected --border --text --text-2 --text-3 --accent --accent-soft --ok --warn --paper-filter --ease-out --ease-in-out`
for light (`:root`), dark (`:root[data-theme=dark]` and `@media (prefers-color-scheme:dark){:root:not([data-theme=light])}`).
App grid: `220px` sidebar | main (toolbar 44px tall, rows | preview `340px`). Row height 38px, group header
row on `--hover` background, hairline separators. Sidebar nav items 28px, active item on `--selected`.
Focus ring: 2px `--accent`. Match mockup A's spacing and sizes.

- [ ] **Step 3: Replace `index.html` body** with the shell (sidebar, main with toolbar/rows/preview, hidden
`#reader`, toast, scrim). Keep head meta, theme pre-paint script, and module script tag.

- [ ] **Step 4: Implement `state.js`, `ui.js` (`icon`, `esc`), `list.js` (`renderSidebar`, `renderRows`)**
- Sidebar: brand "∑ Past Papers"; views All / To do / Done / Review / Starred with `viewCounts`, clicking sets
  `S.F.status` (`"" todo done review star`); progress "n of N done" + 2px bar; Subject list if >1 subject; Topics
  list if >1 topic; Papers list (always) with counts — clicking toggles `S.F.papers`/`S.F.topics` via
  `toggleValue`, active ones highlighted; theme toggle at bottom (sun/moon icon, same behaviour as today).
- Rows: `groupQuestions(S.visible, S.F.sort)`; header "Feb/Mar 2024 · 6"; row = status circle (empty / filled
  accent done / dashed warn review), star icon if starred, `<span class="code">` with `code(q)` in Geist Mono,
  title `Paper 32 · Question 10`, topic tags, `9 marks` right-aligned. Row click → `location.hash = "#/q/<id>"`.
- Empty: "No questions match" + "Clear filters" button (resets filters except sort).

- [ ] **Step 5: Rewire `app.js`** to the shell: init loads data into `S`, `recompute()`, renders sidebar + rows;
search input sets `S.F.q`; keep routing, but reader rendering can stay minimal (Task 5 replaces it).

- [ ] **Step 6: Verify**

Run: `node --test tests/*.test.mjs` → all pass.
DOM check `http://localhost:8000/` | `grep -c 'role="option"'` → `166`.
Screenshots 1440×900 dark and light → look: matches mockup A's sidebar and row density, fonts are Inter /
Geist Mono (not system), no layout overflow.

- [ ] **Step 7: Commit** — message `feat: Linear-style shell, sidebar and grouped rows`.

---

### Task 3: Selection, preview pane, toolbar (search, sort, pills)

**Files:**
- Modify: `public/js/list.js`, `public/app.js`, `public/styles.css`

**Interfaces:**
- Consumes: `S`, `recompute`, `setProgress`, `moveSelection`, `keyIntent`, `label`, `code`.
- Produces: `list.js`: `renderToolbar()`, `renderPreview()`, `select(id, {scroll: bool})`.

- [ ] **Step 1: Selection** — `select(id, {scroll})` sets `S.selectedId`, flips `aria-selected` on the old and
new row only (no re-render), calls `renderPreview()`, and when `scroll` is true calls
`scrollIntoView({block: "nearest"})`. Mouse hover over a row calls `select(id, {scroll:false})`.
No transition on the selected background.

- [ ] **Step 2: Preview** (`#preview`, hidden `< 1100px`) — title `label(q)`, `9 marks · Algebra`, first question
image in a dark "sheet" with `--paper-filter`, buttons Open (`↵` hint), Mark done / ✓ Done, star. Buttons use
`setProgress` then re-render the sidebar counts, the one row, and the preview. Empty list → preview shows nothing.

- [ ] **Step 3: Toolbar** — title of the active view ("All questions", "To do", …) + result count; one removable
pill per active year/session/paper/topic/marks-range value (`2024 ✕`, `Feb/Mar ✕`, `Paper 32 ✕`, `Marks 4–9 ✕`);
`+ Filter` button (opens nothing until Task 4); sort `<select>` with the four existing options; search input
with `/` kbd hint. Typing in search while on the reader navigates to the list (as today).

- [ ] **Step 4: Keyboard on the list** — in `app.js`, map `keyIntent` results: `next`/`prev` →
`select(moveSelection(S.visible, S.selectedId, ±1), {scroll:true})`; `open` → hash to selected; `done`/`star`/
`review` → act on selected row; all no-ops when `S.selectedId` is null.

- [ ] **Step 5: Verify**

Tests pass. DOM check of the list contains exactly one `aria-selected="true"` and the preview shows the first
row's label. Manually (search state isn't URL-addressable, so headless can't reach it): type `zzzz` in search →
empty state visible, preview empty, J/K/Enter/D do nothing, no console errors.
Manually: J/K moves selection instantly and keeps it in view; hover changes the preview; D marks the
selected row done and the sidebar count updates.
Screenshots 1440×900 dark/light and 1024×768 (preview hidden).

- [ ] **Step 6: Commit** — message `feat: row selection, preview pane and toolbar`.

---

### Task 4: `+ Filter` popover

**Files:**
- Modify: `public/js/ui.js`, `public/js/list.js`, `public/app.js`, `public/styles.css`

**Interfaces:**
- Produces: `ui.js`: `openPopover(trigger: Element, panel: Element)`, `closePopover()`, `isOverlayOpen() -> bool`
  (true when popover or sheet is open; `app.js` passes it as `ctx.overlay`).

- [ ] **Step 1: Popover primitive** — positioned under the trigger, `transform-origin` at the trigger's
top-left; opens with opacity 0→1 and `scale(.96)`→`scale(1)` in 150ms `--ease-out`; closes in 100ms; uses CSS
transitions toggled by a class (interruptible), never keyframes; closes on outside click and Esc (via
`closeOverlay` intent); focus moves into the panel on open and back to the trigger on close.

- [ ] **Step 2: Filter panel content** — sections Year, Session, Paper, Topic (only if >1 topic), Marks
(two range inputs, same semantics as today's `mMin`/`mMax`). Each option is a checkbox-style row with its count,
toggled with `toggleValue` on the same `S.F` arrays the sidebar uses. Changing a value: `recompute()`, re-render
rows, sidebar, toolbar pills; the panel stays open. Range drag updates rows live.

- [ ] **Step 3: Verify** — tests pass. Manually: open popover → it grows from the button, not from the centre;
click Paper 32 inside → the sidebar's Paper 32 highlights and a `Paper 32 ✕` pill appears; removing the pill
unchecks it in the popover; Esc closes the popover and does not leave the reader/list; J/K do nothing while it is
open. Screenshot with the popover open (open it in a manual session; headless screenshot of closed state only).

- [ ] **Step 4: Commit** — message `feat: filter popover`.

---

### Task 5: Reader with split mark scheme

**Files:**
- Create: `public/js/reader.js`
- Modify: `public/app.js`, `public/styles.css`

**Interfaces:**
- Consumes: `S`, `readerPosition`, `label`, `code`, `setProgress`, `icon`.
- Produces: `reader.js`: `renderReader(id)`, `toggleMarkScheme()`, `updateReaderActions()`.

- [ ] **Step 1: Layout** — `#reader` replaces the main grid (sidebar hidden). Top bar 44px: breadcrumb
`All questions / {label}` (link back), `code(q)` chip in Geist Mono, `{marks} marks` chip, position
`{index+1} of {total}` or `—` when `index === -1`, prev/next icon buttons (disabled when `null`), ★, Review,
Done (`✓ Done` with ok styling when done). Footer hint bar: `J K next/prev · M mark scheme · D done · S star · Esc back`.
Body: question pane; when `S.msOpen`, a second pane "Mark scheme" side by side (`grid-template-columns: 1fr 1fr`),
each pane scrolls independently; `< 900px` they stack. Images use `--paper-filter`. Image `alt` text as today.
Mark-scheme button keeps `aria-expanded`; star/review/done keep `aria-pressed`.

- [ ] **Step 2: Behaviour** — `M`/button toggles `S.msOpen`; the mark-scheme pane enters with opacity 0→1 and
`translateX(12px)`→0 in 200ms `--ease-out`; the question pane reflows instantly (no width animation). `S.msOpen`
persists across next/prev and resets to `false` when returning to the list. Next/prev swaps content with no
animation. Entering the reader from the list fades the reader body in (opacity, 150ms). Esc → list with the same
question selected and scrolled into view. Action buttons update only themselves + sidebar counts
(`updateReaderActions`), not the whole reader. `document.title` = `{label} · Past Paper Navigator`.
Unknown id → `location.hash = "#/"`.

- [ ] **Step 3: Verify** — tests pass.
DOM check `#/q/9709-m24-qp32-q10` → contains `m24 qp32 Q10` and `of 166`.
DOM check `#/q/nope` → contains `role="listbox"` (list rendered), no reader content.
Manually: with filter Paper 22 active, open `#/q/9709-m24-qp32-q10` → reader shows, position `—`, prev/next
disabled. M opens split; next question keeps it open; Esc returns with row selected.
Screenshots 1440×900 dark/light with split open (navigate in a manual session) and 800×1000 (stacked).

- [ ] **Step 4: Commit** — message `feat: full-screen reader with split mark scheme`.

---

### Task 6: Toast, press feedback, motion pass

**Files:**
- Modify: `public/js/ui.js`, `public/app.js`, `public/js/list.js`, `public/js/reader.js`, `public/styles.css`

**Interfaces:**
- Produces: `ui.js`: `toast(text: string)`.

- [ ] **Step 1: Toast** — bottom-centre pill; enters `translateY(8px)`+opacity→0 in 200ms `--ease-out`; one at a
time (a new toast replaces the text and restarts the 1600ms timer); `role="status"`. Copy (exact): `Marked done`,
`Marked to do`, `Added to review`, `Removed from review`, `Starred`, `Unstarred` — fired from D/S/R keys and the
buttons in preview and reader.

- [ ] **Step 2: Press feedback and hovers** — `button:active, .row:active { transform: scale(.97) }` with
100ms `--ease-out` on buttons only (not rows); hover colour changes 120ms; nothing on `.row[aria-selected]`.

- [ ] **Step 3: Reduced motion** — `@media (prefers-reduced-motion: reduce)` removes all transforms in
transitions (popover, toast, mark-scheme pane, sheet) and keeps opacity only.

- [ ] **Step 4: Audit** — `grep -nE "transition|animation" public/styles.css`: every entry animates only
`transform`/`opacity`/`color`/`background-color`/`border-color`, duration ≤ 250ms, uses the token easings;
no `transition: all`.

- [ ] **Step 5: Verify** — tests pass; screenshot with `--force-prefers-reduced-motion` renders normally;
manually press D on the list → toast "Marked done" appears and leaves; pressing D twice fast shows one toast.

- [ ] **Step 6: Commit** — message `feat: toasts, press feedback and reduced-motion handling`.

---

### Task 7: Phone layout and bottom sheet

**Files:**
- Modify: `public/index.html`, `public/js/ui.js`, `public/app.js`, `public/styles.css`

**Interfaces:**
- Produces: `ui.js`: `openSheet(el)`, `closeSheet()` (included in `isOverlayOpen()`).

- [ ] **Step 1: Layout `< 760px`** — top bar: menu icon button, current view title, search. Sidebar content
moves into a bottom sheet (max-height 85vh, rounded top 12px, drag handle). Rows full width, code + marks
visible, tags hidden. Reader: stacked panes, top-bar actions collapse to icons, footer hint bar hidden.

- [ ] **Step 2: Sheet behaviour** — opens `translateY(100%)`→0 in 250ms `--ease-out` with scrim fade; closes on
scrim tap, Esc, choosing a view, or a downward drag past 80px (pointer events; follow the finger with transform
while dragging, then transition to open/closed); CSS transitions so it can be interrupted mid-way.

- [ ] **Step 3: Verify** — tests pass; screenshots 390×844 of list (dark/light) and reader; manually in Chrome
device mode: open/close sheet by tap and by drag, pick "Starred" → sheet closes and list filters.

- [ ] **Step 4: Commit** — message `feat: phone layout with bottom sheet`.

---

### Task 8: Final verification and README

**Files:**
- Modify: `README.md` (add "Test: `node --test tests/*.test.mjs`" and a one-line note on keyboard shortcuts)

- [ ] **Step 1:** Run `node --test tests/*.test.mjs` → all pass.
- [ ] **Step 2:** Screenshot matrix — list and reader at 1440×900, 1024×768, 390×844, each dark and light, plus
one with `--force-prefers-reduced-motion`. Look at each; fix overflow, contrast or alignment issues found.
- [ ] **Step 3:** Check every Review Focus line still holds (list them in the summary with the evidence).
- [ ] **Step 4:** Open the old app's saved state: in a manual session set
`localStorage.filters = '{"variants":[2],"years":[1999],"sort":"zzz"}'` and reload → no errors, defaults used.
- [ ] **Step 5:** `git diff main --stat` — only files listed in this plan changed; no debug `console.log`.
- [ ] **Step 6: Commit** — message `docs: README test command and shortcuts`.
