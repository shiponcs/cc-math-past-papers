// App state and persistence: data, filters, progress, the visible list and selection. No DOM.
import { emptyFilters, filterQuestions, applyProgress } from "./logic.js";

const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
};

export const S = {
  DB: null,          // questions.json, set once loaded (null until then)
  all: [],           // every question, with a search haystack in _h
  F: emptyFilters(), // raw saved filters until init sanitises them against the data
  progress: {},      // id -> {status?: "done"|"review", star?: true}
  visible: [],       // filtered + sorted questions
  selectedId: null,
  msOpen: false,
};

// Call before wiring any input handler, so an early keystroke can't overwrite saved filters with defaults.
export function loadSaved() {
  S.progress = store.get("progress", {});
  S.F = { ...emptyFilters(), ...store.get("filters", {}) };
}

export const saveFilters = () => store.set("filters", { ...S.F, q: "" });
export const saveProgress = () => store.set("progress", S.progress);

export function recompute() {
  S.visible = filterQuestions(S.all, S.F, S.progress);
  if (!S.visible.some(q => q.id === S.selectedId)) S.selectedId = S.visible[0]?.id ?? null;
}

export function setProgress(id, patch) {
  S.progress = applyProgress(S.progress, id, patch);
  saveProgress();
}

export const topicName = id => S.DB?.topics[id]?.name ?? id;
