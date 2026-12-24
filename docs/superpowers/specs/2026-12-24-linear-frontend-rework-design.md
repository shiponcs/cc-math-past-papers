# Past Paper Navigator — Linear-style frontend rework

Date: 2026-12-24 · Status: draft for approval

## Intent

The app works but "is not very good looking". The owner wants it to look and feel like linear.app / vercel.com,
following Emil Kowalski's design-engineering principles (restrained neutral palette, careful typography, motion
that is short, eased, interruptible and purposeful). This is a visual and interaction rework of the existing
static app in `public/`; the data model, ingest tool and deploy are unchanged.

Users: students working through Cambridge 9709 past-paper questions, often many in a row, frequently by keyboard.

## Goals

- Dark, Linear-style UI as the primary design (mockup "A"), with a matching light theme; theme follows the device.
- List screen: sidebar + dense grouped question rows + live preview pane (replaces filter panel + card grid).
- Reader screen: full-screen question; mark scheme opens in a **side-by-side split** (stacks on narrow screens).
- Motion that follows Emil Kowalski's rules (see Motion).
- Keep every existing capability: search, filters, sort, progress (done / review / star), keyboard shortcuts,
  persisted filters and theme, hash routing, deep links `#/q/<id>`.

## Non-goals

- No framework, bundler, package manager or new runtime dependency.
- No change to `public/data/questions.json` format, `tools/ingest.py`, or `.github/workflows/pages.yml`.
- No new product features beyond what the new layout needs (e.g. no accounts, no ⌘K command palette).

## Anti-goals (failure even if it "works")

- Animation on high-frequency actions (moving through rows with J/K, swapping the preview, next/prev question)
  that makes the app feel slower. Those must be instant.
- Bright white paper images glaring out of the dark UI.
- Regressions in keyboard flow or losing users' saved progress/filters in `localStorage`.
- Bouncy, long (>300ms) or decorative motion; animating layout properties (width/height/top/left).

## Constraints

- Static site, no build step: `index.html`, `styles.css`, `app.js` (ES module) served from `public/`.
- Deployed by uploading `public/` to GitHub Pages; must work from a sub-path (relative URLs only).
- `localStorage` keys `progress`, `filters`, `theme` and their shapes must keep working (existing users).
- Data today: 166 questions, years 2021–2026, papers 21/22/23/25/31/32/33/35, marks up to 13, 1–2 question
  images and 1–4 mark-scheme images per question (JPEG renders of white paper pages, ~1000px wide). Single subject
  and single topic today, but code must keep handling several (Subject/Topic UI appears only when >1, as now).

## Approaches considered

1. **Plain HTML/CSS/JS, no build (chosen).** Rewrite `styles.css` and the rendering in `app.js`; targeted DOM
   updates instead of full `innerHTML` re-renders where motion or focus matters; CSS transitions + Web Animations
   API; self-hosted fonts. Keeps deploy and zero dependencies; we hand-build a small toast, mobile sheet and
   filter popover.
2. React + Vite + Tailwind with Sonner / Vaul / cmdk / Radix. Emil's literal stack, but adds a build step,
   dependencies, a new deploy workflow and a full rewrite — heavy for a list and an image viewer.
3. Plain code + an animation library from a CDN (e.g. Motion). External runtime dependency for effects CSS
   already covers.

Owner picked 1: the goal is the Linear look and Emil-quality motion, not his specific libraries.

## Design

### Visual language (decided: mockup A)

- Theme follows the device (`prefers-color-scheme`) until the user picks one with the toggle (saved in the
  existing `theme` key), exactly as today *(owner decision)*. Dark is the primary design; light must be equally
  complete. Keep `<meta name="color-scheme" content="light dark">` and the pre-paint theme script. Reference tokens from the mockup: background `#08090a`, sidebar/panels `#0b0c0d`, hairline
  borders `rgba(255,255,255,.06–.08)`, text `#f7f8f8`, secondary `#8a8f98`, tertiary `#62666d`, accent indigo
  `#5e6ad2`, done green `#4cb782`, review amber `#f2c94c`. Light theme: equivalent neutral tokens (builder's call
  on exact values) using the same token names.
- Type: Inter for UI (13px base in dense areas, 14px body), Geist Mono for question codes (e.g. `m24 qp32 Q10`).
  Self-host as woff2 in `public/fonts/` with `font-display: swap`.
- Small radii (6–8px), 1px borders, almost no shadows in dark mode; elevation via slightly lighter surfaces.
- Paper images in dark mode: `filter: invert(.92) hue-rotate(180deg)` on a dark sheet so they sit in the UI; in
  light mode they render as-is. (Builder's call: a toggle to show original colours is not required.)

### List screen (decided layout; details are proposals the owner did not object to)

```
┌ sidebar ─────────┬ All questions  [2024 ✕] [+ Filter]  [sort]  ⌕ Search  / ┐
│ ∑ Past Papers    │ Feb/Mar 2024 · 6                │ Preview              │
│ All · To do      │ ○ m24 qp32 Q10   Algebra  9 mk  │ ┌──────────────────┐ │
│ Review · Starred │ ● m24 qp32 Q2    Algebra  5 mk  │ │ paper image      │ │
│ Progress bar     │ ◌ m24 qp22 Q3    Algebra  6 mk  │ └──────────────────┘ │
│ Topics / Papers  │ May/Jun 2024 · 11 …             │ Open ↵  Done  ★      │
└──────────────────┴─────────────────────────────────┴──────────────────────┘
```

- **Sidebar:** brand; views *All / To do / Done / Review / Starred* with counts. These replace the Status filter
  and map 1:1 to the existing single-valued `F.status` (`"" | todo | done | review | star`), so exactly one view
  is always highlighted and the popover has no Status section *(builder-check call)*. Progress (done of total,
  thin bar). Topics and Papers lists with counts: clicking one **toggles it in the same multi-select arrays**
  (`F.topics`, `F.papers`) the popover edits — one source of truth, so sidebar highlight, popover checkboxes and
  toolbar pills always agree *(builder-check call)*. Subject list shown only when >1 subject, Topics only when
  >1 topic, matching today's rule. Theme toggle at the bottom.
- **Toolbar:** current view title, active filters as removable pills, `+ Filter` popover containing Year,
  Session, Paper, Topic (when >1), Marks range (same multi-select semantics as today), sort select (same four sorts), search
  (`/` focuses).
- **Rows:** grouped by session when sorted by date (group header "Feb/Mar 2024 · n"); flat when sorted by marks.
  Row = status circle (empty to do, filled indigo done, dashed amber review), star if starred, mono code,
  title "Paper 32 · Question 10", topic tag(s), marks. Hover or keyboard selection highlights a row and drives
  the preview.
- **Preview pane:** title, marks/topics, first question image, actions *Open (Enter)*, *Mark done*, *★*.
  Hidden below ~1100px wide (builder's call on exact breakpoint); then Enter/click opens the reader directly.
- **Keyboard:** J/K or ↓/↑ move selection (scroll into view), Enter opens, D/S act on selected row, `/` search.
- **Empty state:** "No questions match" + clear filters.

### Reader screen (decided: split)

- Full width (sidebar hidden). Top bar: breadcrumb "All questions / Feb/Mar 2024 · Paper 32 · Q10", mono code,
  marks, "3 of 17" position in current filter, prev/next, ★, Review, Done.
- Question pane; **M** (or button) opens the mark scheme as a second pane side by side, each pane scrolling
  independently. Below ~900px the panes stack (mark scheme under the question). M again closes it.
- Footer hint bar with shortcuts: J/K or ←/→ next/prev, M mark scheme, D done, S star, Esc back.
- Mark-scheme open/closed state persists while moving between questions in one reading session (proposal;
  today it resets per question). Builder may keep today's reset if simpler — flag in summary.
- Esc returns to the list with the same question selected and scrolled into view.

### Motion (Emil Kowalski's rules, applied)

- Easing: custom strong ease-out `cubic-bezier(.23,1,.32,1)` for enter/exit; `cubic-bezier(.77,0,.175,1)` for
  on-screen movement. Durations 120–250ms; nothing over 300ms.
- **No animation** on keyboard/high-frequency actions: row selection, preview swap, next/prev question.
- Buttons: `transform: scale(.97)` on `:active`, ~100ms.
- Popover (`+ Filter`, sort if custom): fade + scale from .96 with `transform-origin` at the trigger; never from
  scale(0). Closes faster than it opens.
- Mark-scheme split: pane slides/fades in (opacity + translateX ~8–16px), question pane width change is not
  animated with layout properties (builder's call: either instant reflow with only the new pane animating, or
  a transform-based technique).
- Toast (e.g. "Marked done", "Starred", undo not required): bottom-centre, enter from y+8px with fade, stacks
  at most one at a time, auto-dismiss ~1.6s. Use the existing unused `toast()` hook.
- Mobile sheet (filters/sidebar on phones): slides up from the bottom with a scrim, swipe-down or scrim tap to
  close; transform-only; interruptible (CSS transitions, not keyframes).
- List → reader: subtle fade (opacity 0→1, ~150ms) on the reader content only; no route slide.
- `prefers-reduced-motion: reduce`: drop transforms, keep only opacity changes or none.
- Only `transform` and `opacity` are animated.

### Phones (<700px, builder may tune)

- Top bar: menu button (opens sidebar+filters as bottom sheet), title, search.
- Rows full width, no preview; tap opens reader. Reader stacks mark scheme below question; action bar stays
  reachable (sticky).

### Code shape

- Keep `app.js` as one ES module unless it grows past ~600 lines; then split into a few modules
  (e.g. `state.js` for filters/progress/storage, `list.js`, `reader.js`) — builder's call.
- Separate pure logic (filtering, sorting, grouping, haystack) from DOM so it can be unit tested with
  `node --test` (Node's built-in runner, no dependency). There are no tests today.
- Render the shell once; update regions (sidebar counts, rows, preview, reader panes) independently so that
  selection changes and toggles don't rebuild the page.
- Accessibility: rows are a listbox-like list with roving selection (`aria-selected`), buttons keep
  `aria-pressed`, visible focus rings in accent, mark-scheme toggle keeps `aria-expanded`, colour contrast ≥ 4.5:1
  for text.

## Left to the builder

Exact light-theme values, breakpoints, icon glyphs (inline SVG preferred over emoji), module split, whether
mark-scheme state persists across questions, and the split-pane transition technique — each within the rules
above. Verify visually in a browser at desktop and phone widths, in both themes, with reduced motion on.
