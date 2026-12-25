// Small UI helpers shared by the views: HTML escaping, inline SVG icons (16px, stroke = currentColor), the toast,
// the popover and the bottom sheet.
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const PATHS = {
  all: '<rect x="2.5" y="2.5" width="11" height="11" rx="2.5"/><path d="M2.5 9.5h3l1 1.5h3l1-1.5h3"/>',
  todo: '<circle cx="8" cy="8" r="5.5"/>',
  done: '<circle cx="8" cy="8" r="5.5"/><path d="m5.75 8.1 1.6 1.6 2.9-3.2"/>',
  review: '<circle cx="8" cy="8" r="5.5" stroke-dasharray="2.4 2"/>',
  star: '<path d="M8 2.3l1.73 3.5 3.87.56-2.8 2.73.66 3.85L8 11.12l-3.46 1.82.66-3.85-2.8-2.73 3.87-.56z"/>',
  search: '<circle cx="7.25" cy="7.25" r="4.5"/><path d="m10.6 10.6 2.9 2.9"/>',
  filter: '<path d="M2.5 4.5h11M4.5 8h7M6.5 11.5h3"/>',
  check: '<path d="m3.5 8.5 3 3 6-6.5"/>',
  plus: '<path d="M8 3.5v9M3.5 8h9"/>',
  close: '<path d="m4.5 4.5 7 7m0-7-7 7"/>',
  "chevron-left": '<path d="M9.75 3.75 5.5 8l4.25 4.25"/>',
  "chevron-right": '<path d="M6.25 3.75 10.5 8l-4.25 4.25"/>',
  sun: '<circle cx="8" cy="8" r="2.75"/><path d="M8 1.75v1.25m0 10v1.25M1.75 8H3m10 0h1.25M3.58 3.58l.88.88m7.08 7.08.88.88m-8.84 0 .88-.88m7.08-7.08.88-.88"/>',
  moon: '<path d="M13.25 9.75A5.5 5.5 0 0 1 6.25 2.75a5.5 5.5 0 1 0 7 7z"/>',
  sheet: '<path d="M4 2.5h5l3 3v8H4z"/><path d="M6.25 8.5h3.5m-3.5 2.5h3.5"/>',
  menu: '<path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11"/>',
};

export const icon = name =>
  `<svg class="icon icon-${name}" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${PATHS[name] ?? ""}</svg>`;

/* ---------- Toast: one pill; a new message replaces the text and restarts the timer. ---------- */
const TOAST_MS = 1600, FADE_MS = 200; // FADE_MS: the .toast transition in styles.css
let toastTimer; // whichever step is pending: re-announce, hide or clear

export function toast(text) {
  const el = document.getElementById("toast");
  clearTimeout(toastTimer);
  const show = () => {
    el.style.minWidth = el.style.minHeight = "";
    el.textContent = text;
    el.classList.add("show");
    toastTimer = setTimeout(() => {
      el.classList.remove("show");
      toastTimer = setTimeout(() => { el.textContent = ""; }, FADE_MS); // not before: the pill would collapse mid-fade
    }, TOAST_MS);
  };
  if (el.textContent !== text) return show();
  // A live region says nothing if its text doesn't change: empty it for a tick, holding the pill's size.
  el.style.minWidth = `${el.offsetWidth}px`;
  el.style.minHeight = `${el.offsetHeight}px`;
  el.textContent = "";
  toastTimer = setTimeout(show, 30);
}

// Applies a change with no button colour fade: the 120ms is for hovers, not for next/prev question or a theme swap.
export function instantly(change) {
  const root = document.documentElement;
  root.classList.add("instant");
  change();
  void root.offsetWidth; // recalculate styles while the fade is off
  root.classList.remove("instant");
}

/* ---------- Popover: the panel's CSS transitions on .open; this only places it and manages focus. ---------- */
let pop = null; // { trigger, panel, listeners } while open

export const isOverlayOpen = () => pop !== null || sheet !== null;

// Under the trigger, kept inside the window; it scales from the trigger's top-left corner.
function place({ trigger, panel }) {
  const t = trigger.getBoundingClientRect(), top = t.bottom + 6;
  const left = Math.max(8, Math.min(t.left, innerWidth - panel.offsetWidth - 8));
  Object.assign(panel.style, { left: `${left}px`, top: `${top}px`, maxHeight: `${innerHeight - top - 8}px`, transformOrigin: `${t.left - left}px ${t.top - top}px` });
}

// The trigger moves when the toolbar re-renders around it (filter pills); the open panel follows, without animating.
export function repositionPopover() {
  if (pop) place(pop);
}

export function openPopover(trigger, panel) {
  closePopover();
  const listeners = new AbortController(), { signal } = listeners;
  pop = { trigger, panel, listeners };
  place(pop);
  panel.classList.add("open");
  trigger.setAttribute("aria-expanded", "true");
  // Outside clicks and tabbing away close it, leaving focus wherever the user went.
  const outside = el => el && !panel.contains(el) && !trigger.contains(el);
  document.addEventListener("pointerdown", e => { if (outside(e.target)) closePopover({ restoreFocus: false }); }, { capture: true, signal });
  const leave = e => { if (outside(e.relatedTarget)) closePopover({ restoreFocus: false }); };
  for (const el of [panel, trigger]) el.addEventListener("focusout", leave, { signal });
  addEventListener("resize", () => place(pop), { signal });
  panel.scrollTop = 0;
  (panel.querySelector("input, button") ?? panel).focus({ preventScroll: true });
}

export function closePopover({ restoreFocus = true } = {}) {
  if (!pop) return;
  const { trigger, panel, listeners } = pop;
  pop = null;
  listeners.abort();
  panel.classList.remove("open");
  trigger.setAttribute("aria-expanded", "false");
  if (restoreFocus) trigger.focus({ preventScroll: true });
}

/* ---------- Bottom sheet: CSS transitions on .open, so it can be interrupted; a drag on [data-grab] moves it directly. ---------- */
let sheet = null; // { el, scrim, listeners, returnFocus } while open
const DISMISS_PX = 80;

export function openSheet(el) {
  closePopover();
  closeSheet();
  const listeners = new AbortController(), { signal } = listeners;
  const scrim = document.getElementById("scrim"), grab = el.querySelector("[data-grab]");
  sheet = { el, scrim, listeners, returnFocus: document.activeElement };
  for (const other of el.parentElement.children) other.inert = other !== el;
  el.style.transform = ""; // a drag-close under reduced motion leaves it where it was let go
  el.classList.add("open");
  scrim.classList.add("open");
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-modal", "true");
  el.tabIndex = -1;
  el.scrollTop = 0;
  el.focus({ preventScroll: true });

  let drag = null; // { pointer, y, from }
  const offset = e => Math.max(0, drag.from + e.clientY - drag.y);
  const release = () => {
    drag = null;
    el.classList.remove("dragging");
    scrim.classList.remove("dragging");
    scrim.style.opacity = "";
  };
  grab.addEventListener("pointerdown", e => {
    if (!e.isPrimary || e.button) return;
    // Start from where it is now, which may be part-way through opening.
    drag = { pointer: e.pointerId, y: e.clientY, from: new DOMMatrixReadOnly(getComputedStyle(el).transform).m42 };
    el.style.transform = `translateY(${drag.from}px)`;
    el.classList.add("dragging");
    scrim.classList.add("dragging");
    grab.setPointerCapture(e.pointerId);
  }, { signal });
  grab.addEventListener("pointermove", e => {
    if (e.pointerId !== drag?.pointer) return;
    el.style.transform = `translateY(${offset(e)}px)`;
    scrim.style.opacity = 1 - offset(e) / el.offsetHeight;
  }, { signal });
  const end = e => {
    if (e.pointerId !== drag?.pointer) return;
    if (e.type === "pointerup" && e.clientY - drag.y > DISMISS_PX) return closeSheet();
    release();
    el.style.transform = ""; // the transition takes it back to open
  };
  grab.addEventListener("pointerup", end, { signal });
  grab.addEventListener("pointercancel", end, { signal });
  // Keyboard / screen-reader activation only (detail 0): a tap on the handle does nothing.
  grab.addEventListener("click", e => { if (!e.detail) closeSheet(); }, { signal });
  scrim.addEventListener("click", () => closeSheet(), { signal });
  signal.addEventListener("abort", () => {
    release();
    // Cleared, the transition slides it out from under the finger. Reduced motion only fades, so it must not jump back.
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) el.style.transform = "";
  });
}

export function closeSheet({ restoreFocus = true } = {}) {
  if (!sheet) return;
  const { el, scrim, listeners, returnFocus } = sheet;
  sheet = null;
  listeners.abort();
  el.classList.remove("open");
  scrim.classList.remove("open");
  for (const other of el.parentElement.children) other.inert = false;
  for (const a of ["role", "aria-modal", "tabindex"]) el.removeAttribute(a);
  if (restoreFocus) returnFocus?.focus({ preventScroll: true });
}
