// Reader screen: top bar, question pane, optional mark-scheme pane. The shell is built on entering and kept while
// moving between questions, so content swaps instantly, focused buttons survive and the CSS entry fade runs once.
import { code, label, readerPosition, statusOf } from "./logic.js";
import { S } from "./state.js";
import { icon, esc, instantly } from "./ui.js";
import { renderSidebar } from "./list.js";

const el = document.getElementById("reader");
const stacked = matchMedia("(max-width: 899px)"); // same breakpoint as styles.css
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const part = name => el.querySelector(`[data-part=${name}]`);
const button = action => el.querySelector(`[data-action=${action}]`);
const hint = (keys, text) => `<span>${keys.map(k => `<kbd>${k}</kbd>`).join(" ")} ${text}</span>`;

const SHELL = `
  <header class="reader-bar">
    <nav class="crumb" aria-label="Breadcrumb"><a href="#/">All questions</a><span aria-hidden="true">/</span><h1 data-part="title"></h1></nav>
    <span class="chip mono" data-part="code"></span>
    <span class="chip" data-part="marks"></span>
    <span class="pos" data-part="pos"></span>
    <button type="button" class="btn icon-btn" data-action="prev" aria-label="Previous question">${icon("chevron-left")}</button>
    <button type="button" class="btn icon-btn" data-action="next" aria-label="Next question">${icon("chevron-right")}</button>
    <button type="button" class="btn" data-action="toggleMs" aria-controls="msPane"><span class="phone-only">${icon("sheet")}</span><span class="btn-label">Mark scheme</span></button>
    <button type="button" class="btn icon-btn btn-star" data-action="star" aria-label="Star">${icon("star")}</button>
    <button type="button" class="btn" data-action="review"><span class="phone-only">${icon("review")}</span><span class="btn-label">Review</span></button>
    <button type="button" class="btn" data-action="done"></button>
  </header>
  <div class="reader-body" data-part="body">
    <section class="pane" data-part="q" tabindex="-1" aria-label="Question">
      <div class="pane-inner"><h2 class="pane-label">Question <span class="pane-meta" data-part="meta"></span></h2><div class="paper" data-part="qImages"></div></div>
    </section>
    <section class="pane pane-ms" id="msPane" data-part="ms" aria-label="Mark scheme">
      <div class="pane-inner"><h2 class="pane-label">Mark scheme <span><kbd>M</kbd> to hide</span></h2><div class="paper" data-part="msImages"></div></div>
    </section>
  </div>
  <footer class="reader-foot">${[hint(["J", "K", "←", "→"], "next/prev"), hint(["M"], "mark scheme"), hint(["D"], "done"), hint(["R"], "review"), hint(["S"], "star"), hint(["Esc"], "back")].join('<span aria-hidden="true">·</span>')}</footer>`;

function syncActions() {
  const s = statusOf(S.progress, el.dataset.id), done = button("done");
  button("star").setAttribute("aria-pressed", Boolean(s.star));
  button("review").setAttribute("aria-pressed", s.status === "review");
  done.setAttribute("aria-pressed", s.status === "done");
  // Off, the tick only shows on phones, where the label is hidden.
  const tick = s.status === "done" ? icon("check") : `<span class="phone-only">${icon("check")}</span>`;
  done.innerHTML = `${tick}<span class="btn-label">Done</span>`;
}

function syncMarkScheme() {
  part("ms").hidden = !S.msOpen;
  part("body").classList.toggle("split", S.msOpen);
  button("toggleMs").setAttribute("aria-expanded", S.msOpen);
}

// The window itself does not scroll here: arrows / Space / PageDown need focus in (or on) the question pane.
export const focusQuestion = () => part("q").focus({ preventScroll: true });

export function renderReader(id) {
  const q = S.all.find(x => x.id === id);
  if (!q) { location.replace("#/"); return; } // replace: Back must not loop to the bad URL
  const entering = !el.firstElementChild;
  if (entering) el.innerHTML = SHELL;
  el.dataset.id = id;

  const pos = readerPosition(S.visible, id), name = label(q);
  if (pos.index >= 0) S.selectedId = id; // so Esc lands on this row
  part("title").textContent = name;
  part("code").textContent = code(q);
  part("marks").textContent = `${q.marks} mark${q.marks === 1 ? "" : "s"}`;
  part("meta").textContent = `${part("code").textContent} · ${part("marks").textContent}`; // stands in for the chips when stacked
  part("pos").textContent = pos.index >= 0 ? `${pos.index + 1} of ${pos.total}` : "—";
  button("prev").disabled = !pos.prev;
  button("next").disabled = !pos.next;

  const images = (list, alt) => list.map(i => `<img src="data/${esc(i)}" alt="${esc(alt)}">`).join("");
  part("qImages").innerHTML = images(q.images.q, `Question ${q.question}, ${name}`);
  part("msImages").innerHTML = images(q.images.ms, `Mark scheme, ${name}`);
  instantly(syncActions);
  syncMarkScheme();
  for (const p of ["body", "q", "ms"]) part(p).scrollTop = 0;
  // A focused prev/next that just became disabled would otherwise drop focus to <body>.
  if (entering || document.activeElement.matches(":disabled")) focusQuestion();
  document.title = `${name} · Past Paper Navigator`;
}

export function toggleMarkScheme() {
  S.msOpen = !S.msOpen;
  if (!S.msOpen && part("ms").contains(document.activeElement)) focusQuestion();
  syncMarkScheme();
  if (S.msOpen && stacked.matches) revealMarkScheme();
}

// Stacked, the pane opens below a tall question. Scrolls only the body, and only vertically: scrollIntoView would
// also shift it sideways by the pane's entry translateX.
function revealMarkScheme() {
  const body = part("body");
  body.scrollTo({ top: part("ms").offsetTop - body.offsetTop, behavior: reducedMotion.matches ? "instant" : "smooth" });
}

// After D / S / R: only the three buttons and the sidebar counts change.
export function updateReaderActions() {
  syncActions();
  renderSidebar();
}
