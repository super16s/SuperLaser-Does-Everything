// State container: one JSON document, persisted to localStorage (or any
// {getItem,setItem,removeItem} you inject — tests pass an in-memory one).
// All writes go through mutate(), which snapshots first so every change is undoable.

import {
  DEFAULT_PRESETS, DEFAULT_BOOSTERS, defaultReminders, REMINDER_CATEGORIES, YOGA_STAGES,
  ymd, localTz, stamp, getDay, currentPreset, setKey, PAIN,
  SLOTS, exercisesForDate, exerciseDef, LEGACY_PRESETS, RETIRED_DEFAULTS, inSlot, LADDERS, MAX_LOAD_LEVEL, canProgress, shownLadderVariant, progressLevel as L_progressLevel,
} from "./logic.js";

const KEY = "superlaser-tracker-v1";
const MAX_UNDO = 25;

export function defaultState(now = new Date()) {
  return {
    version: 1,
    nutritionVersion: 6,
    lastChoice: {}, // slot → last meal you picked, shown by default on new days
    profile: { startingWeight: 159, goalWeight: 174, calorieTarget: 3100, proteinTarget: 150, startDate: ymd(now), timezone: localTz() },
    mealPresets: structuredClone(DEFAULT_PRESETS),
    boosters: structuredClone(DEFAULT_BOOSTERS),
    reminders: defaultReminders(),
    reminderCategories: Object.fromEntries(REMINDER_CATEGORIES.map((c) => [c.id, true])),
    reminderState: { fired: {}, skipped: {}, snoozedUntil: {} },
    progression: {}, // key → { level, changedAt, history }
    days: {},
    pain: [],
    weeklyReviews: {},
    lists: {}, // grocery / meal-prep ticks keyed by "grocery|<weekStart>" etc.
  };
}

function normalize(s) {
  const d = defaultState();
  const migrateNutrition = s.nutritionVersion !== 6;
  const out = { ...d, ...s, nutritionVersion: 6 };
  for (const k of ["profile", "reminderCategories", "reminderState"]) out[k] = { ...d[k], ...(s[k] || {}) };
  delete out.clearance; // legacy: clinician-clearance gates were removed
  for (const k of ["fired", "skipped", "snoozedUntil"]) out.reminderState[k] ||= {};
  for (const k of ["days", "weeklyReviews", "lists", "progression", "lastChoice"]) out[k] ||= {};
  for (const k of ["mealPresets", "boosters", "reminders", "pain"]) if (!Array.isArray(out[k])) out[k] = d[k];
  if (!out.reminders.some((r) => r.id === "meal-snack1")) {
    const r = d.reminders.find((x) => x.id === "meal-snack1");
    if (r) out.reminders.push(structuredClone(r));
  }
  if (migrateNutrition) {
    // v5 adds a morning snack, so a full day is ~3,125 kcal: lift the default target only if it was never changed.
    if (s.profile?.calorieTarget === 2850) out.profile.calorieTarget = 3100;
    // Refresh presets that still match an earlier default and still exist today (e.g. the shake).
    for (const nd of d.mealPresets) {
      const legacy = LEGACY_PRESETS[nd.id], i = out.mealPresets.findIndex((p) => p.id === nd.id);
      if (!legacy || i < 0) continue;
      const cur = out.mealPresets[i];
      if (legacy.some((old) => Object.keys(old).every((k) => cur[k] === old[k]))) out.mealPresets[i] = { ...cur, ...nd };
    }
    // v6 meal library: unedited old defaults make way for it; anything you edited stays as your own meal.
    out.mealPresets = out.mealPresets.filter((cur) => !(RETIRED_DEFAULTS.includes(cur.id) && (LEGACY_PRESETS[cur.id] || []).some((old) => Object.keys(old).every((k) => cur[k] === old[k]))));
    for (const nd of d.mealPresets) if (!out.mealPresets.some((p) => p.id === nd.id)) out.mealPresets.push(structuredClone(nd));
  }
  // Every meal slot must have at least one meal to choose.
  for (const slot of SLOTS) if (!out.mealPresets.some((p) => inSlot(p, slot.id))) out.mealPresets.push(structuredClone(d.mealPresets.find((p) => inSlot(p, slot.id))));
  return out;
}

// Reading localStorage itself can throw (sandboxed frames, blocked site data); fall back to memory-only.
const safeLocalStorage = () => { try { return globalThis.localStorage; } catch { return null; } };

export function createStore(storage = safeLocalStorage()) {
  let state;
  let undoStack = [];
  const listeners = new Set();
  let persistError = null;

  const read = () => { try { const raw = storage?.getItem(KEY); return raw ? normalize(JSON.parse(raw)) : null; } catch { return null; } };
  const write = () => {
    try { storage?.setItem(KEY, JSON.stringify(state)); persistError = null; }
    catch (e) { persistError = e; }
  };
  state = read() || defaultState();

  const emit = () => listeners.forEach((fn) => fn(state));
  const uid = () => (globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`);

  const api = {
    get state() { return state; },
    get persistError() { return persistError; },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    // Mutations run on a clone, so a throwing mutation can't half-apply.
    mutate(fn, label = "Change") {
      const next = structuredClone(state);
      fn(next);
      undoStack.push({ label, snapshot: state });
      if (undoStack.length > MAX_UNDO) undoStack.shift();
      state = next;
      write(); emit();
    },
    // Runtime bookkeeping (reminder fired flags) — persisted but not undoable.
    quiet(fn) { fn(state); write(); },
    canUndo: () => undoStack.length > 0,
    lastLabel: () => undoStack[undoStack.length - 1]?.label,
    undo() {
      const u = undoStack.pop();
      if (!u) return false;
      state = u.snapshot; write(); emit(); return true;
    },
    exportJson: () => JSON.stringify(state, null, 2),
    importJson(text) {
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== "object" || parsed.version !== 1 || typeof parsed.days !== "object") throw new Error("Not a SuperLaser tracker export.");
      undoStack.push({ label: "Import", snapshot: state });
      state = normalize(parsed); write(); emit();
    },
    resetAll() { undoStack = []; state = defaultState(); try { storage?.removeItem(KEY); } catch {} emit(); },
    uid,
  };
  return api;
}

// ---------- Actions (all take the mutable draft `s`) ----------

function day(s, date) {
  const d = (s.days[date] ||= {});
  d.tz ||= localTz();
  return d;
}
const prune = (s, date) => { const d = s.days[date]; if (d && Object.keys(d).every((k) => k === "tz")) delete s.days[date]; };

export const actions = {
  // Meals. Tapping the active chip again clears it back to "Not logged".
  setMeal(s, date, slot, multiplier) {
    const d = day(s, date);
    d.meals ||= {};
    const cur = d.meals[slot];
    if (cur && cur.multiplier === multiplier) { delete d.meals[slot]; if (!Object.keys(d.meals).length) delete d.meals; return prune(s, date); }
    const p = currentPreset(s, date, slot);
    d.meals[slot] = {
      presetId: p.id, multiplier, calories: p.calories, protein: p.protein,
      status: multiplier === 0 ? "skipped" : multiplier < 1 ? "partial" : "done", ...stamp(),
    };
  },
  swapMeal(s, date, slot, presetId) {
    const d = day(s, date);
    d.swaps ||= {};
    d.swaps[slot] = presetId;
    (s.lastChoice ||= {})[slot] = presetId; // new days start on your last pick
    const m = d.meals?.[slot], p = s.mealPresets.find((x) => x.id === presetId);
    if (m && p) Object.assign(m, { presetId, calories: p.calories, protein: p.protein });
  },
  // Manual entry: you type the name and numbers. Saved to the slot's library (so it's one tap next time)
  // and logged as a full portion; the portion chips can then scale it. Same name = same entry, updated.
  saveMeal(s, date, slot, { name, calories, protein }) {
    const kcal = Math.round(Number(calories)), pro = Math.round((Number(protein) || 0) * 10) / 10;
    if (!(kcal > 0) || !(pro >= 0)) return false;
    const label = String(name || "").trim().slice(0, 60) || "My meal";
    const id = `my-${slot}-${label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "meal"}`;
    const preset = { id, slot, label, calories: kcal, protein: pro, ingredients: "Entered by hand", amounts: "", isDefault: false, source: "manual" };
    const i = s.mealPresets.findIndex((x) => x.id === id);
    if (i < 0) s.mealPresets.push(preset); else s.mealPresets[i] = { ...s.mealPresets[i], ...preset };
    const mine = s.mealPresets.filter((x) => x.source === "manual");
    for (const old of mine.slice(0, Math.max(0, mine.length - 60))) if (old.id !== id && old.id !== s.lastChoice?.[slot]) s.mealPresets.splice(s.mealPresets.indexOf(old), 1);
    actions.swapMeal(s, date, slot, id);
    const d = day(s, date);
    (d.meals ||= {})[slot] = { presetId: id, multiplier: 1, calories: kcal, protein: pro, status: "done", ...stamp() };
    return true;
  },
  addBooster(s, date, boosterId) {
    const b = s.boosters.find((x) => x.id === boosterId);
    if (!b || !b.foods.trim()) return; // unassigned calories are never counted
    const d = day(s, date);
    (d.boosters ||= []).push({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, boosterId, calories: b.calories, protein: b.protein || 0, foods: b.foods, ...stamp() });
  },
  removeBooster(s, date, id) {
    const d = day(s, date);
    d.boosters = (d.boosters || []).filter((b) => b.id !== id);
    if (!d.boosters.length) delete d.boosters;
    prune(s, date);
  },
  // Generic tri-state for checklist items (manual items and overrides of derived ones).
  setCheck(s, date, id, status) {
    const d = day(s, date);
    d.checks ||= {};
    if (!status || d.checks[id]?.status === status) { delete d.checks[id]; if (!Object.keys(d.checks).length) delete d.checks; return prune(s, date); }
    d.checks[id] = { status, ...stamp() };
  },
  setSet(s, date, exId, i, status) {
    const d = day(s, date);
    d.sets ||= {};
    const k = setKey(exId, i);
    if (!status || d.sets[k]?.status === status) { delete d.sets[k]; if (!Object.keys(d.sets).length) delete d.sets; return prune(s, date); }
    d.sets[k] = { status, ...stamp() };
  },
  // Skip every set of an exercise that has nothing logged; if they are all already skipped, this clears them again.
  skipExercise(s, date, exId) {
    const e = exercisesForDate(s, date).find((x) => x.id === exId);
    if (!e) return;
    const cur = day(s, date).sets || {}, idx = Array.from({ length: e.sets }, (_, i) => i);
    if (idx.every((i) => cur[setKey(exId, i)]?.status === "skipped")) { for (const i of idx) actions.setSet(s, date, exId, i, null); return; }
    for (const i of idx) if (!cur[setKey(exId, i)]) actions.setSet(s, date, exId, i, "skipped");
  },
  setWorkoutOverride(s, date, override) {
    const d = day(s, date);
    d.workout ||= {};
    if (override) d.workout.override = override; else delete d.workout.override;
    if (!Object.keys(d.workout).length) delete d.workout;
    prune(s, date);
  },
  skipWorkout(s, date, skipped) {
    const d = day(s, date);
    d.workout ||= {};
    // The skip records what was planned, so gaps by exercise stay accurate even if the plan changes later.
    if (skipped) { d.workout.skipped = true; d.workout.plan = exercisesForDate(s, date).map((e) => ({ id: e.id, name: e.name, sets: e.sets })); }
    else { delete d.workout.skipped; delete d.workout.plan; }
    if (!Object.keys(d.workout).length) delete d.workout;
    prune(s, date);
  },
  setWeight(s, date, lb) {
    const d = day(s, date);
    if (lb == null) { delete d.weight; return prune(s, date); }
    d.weight = { lb: Math.round(lb * 10) / 10, ...stamp() };
  },
  setSleep(s, date, band) {
    const d = day(s, date);
    if (d.sleepBand === band) delete d.sleepBand; else d.sleepBand = band;
    prune(s, date);
  },
  toggleHydration(s, date, n) {
    const d = day(s, date);
    d.hydrationChecks ||= {};
    if (d.hydrationChecks[n]) delete d.hydrationChecks[n]; else d.hydrationChecks[n] = stamp();
    if (!Object.keys(d.hydrationChecks).length) delete d.hydrationChecks;
    prune(s, date);
  },
  setYogaStage(s, date, stageId, status) {
    const d = day(s, date);
    d.yogaStages ||= {};
    if (!status || d.yogaStages[stageId]?.status === status) delete d.yogaStages[stageId];
    else d.yogaStages[stageId] = { status, ...stamp() };
    if (!Object.keys(d.yogaStages).length) delete d.yogaStages;
    if (stageId === "meditation") { if (status === "done" && d.yogaStages?.meditation) d.meditationDone = true; else delete d.meditationDone; }
    prune(s, date);
  },

  // Pain: one row per (date, time-of-day) holding "pain or not" and a free-text note. An empty row is removed.
  painLog(s, date, tod, patch) {
    const id = `${date}|${tod}`;
    let row = s.pain.find((r) => r.id === id && !r.skipped);
    s.pain = s.pain.filter((r) => !(r.date === date && r.tod === tod && r.id !== id)); // replaces skips and older severity rows
    if (!row) { row = { id, date, tod, pain: null, note: "", skipped: false, ...stamp() }; s.pain.push(row); }
    Object.assign(row, patch, stamp());
    if (row.pain === null && !row.note && !row.where?.length) s.pain = s.pain.filter((r) => r !== row);
  },
  painSkip(s, date, tod) {
    s.pain = s.pain.filter((r) => !(r.date === date && r.tod === tod));
    s.pain.push({ id: `${date}|${tod}|skip`, date, tod, pain: null, note: "", skipped: true, ...stamp() });
  },
  painClear(s, date, tod) { s.pain = s.pain.filter((r) => !(r.date === date && r.tod === tod)); },

  // One-off foods. Tapping the same food again adds another serving; custom items are separate entries.
  addExtra(s, date, item) {
    const d = day(s, date);
    d.extras ||= [];
    const same = item.foodId !== "custom" && d.extras.find((x) => x.foodId === item.foodId);
    if (same) { same.servings += 1; return; }
    d.extras.push({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, foodId: item.foodId, name: item.name, serving: item.serving || "", calories: item.calories, protein: item.protein, servings: 1, ...stamp() });
  },
  stepExtra(s, date, id, delta) {
    const d = day(s, date), x = (d.extras || []).find((e) => e.id === id);
    if (!x) return;
    x.servings = Math.round((x.servings + delta) * 2) / 2;
    if (x.servings < 0.5) d.extras = d.extras.filter((e) => e.id !== id);
    if (!d.extras.length) delete d.extras;
    prune(s, date);
  },
  removeExtra(s, date, id) {
    const d = day(s, date);
    d.extras = (d.extras || []).filter((e) => e.id !== id);
    if (!d.extras.length) delete d.extras;
    prune(s, date);
  },
  setPrayer(s, date, which, status) {
    const d = day(s, date);
    d.prayer ||= {};
    if (!status || d.prayer[which]?.status === status) delete d.prayer[which]; else d.prayer[which] = { status, ...stamp() };
    if (!Object.keys(d.prayer).length) delete d.prayer;
    prune(s, date);
  },
  setWalk(s, date, minutes) {
    const d = day(s, date);
    if (!minutes || d.walk?.minutes === minutes) delete d.walk; else d.walk = { minutes, ...stamp() };
    prune(s, date);
  },
  // Today's own workout: first edit copies the scheduled list, then you add/remove/reorder library exercises.
  planEdit(s, date, fn) {
    const d = day(s, date);
    d.exPlan ||= exercisesForDate(s, date).map((e) => ({ id: e.id, sets: e.sets }));
    fn(d.exPlan);
  },
  planAdd(s, date, exId) {
    const def = exerciseDef(exId);
    if (!def) return;
    actions.planEdit(s, date, (p) => { if (!p.some((x) => x.id === exId)) p.push({ id: exId, sets: def.sets }); });
  },
  planRemove(s, date, exId) { actions.planEdit(s, date, (p) => { const i = p.findIndex((x) => x.id === exId); if (i >= 0) p.splice(i, 1); }); },
  planSets(s, date, exId, delta) { actions.planEdit(s, date, (p) => { const x = p.find((e) => e.id === exId); if (x) x.sets = Math.max(1, Math.min(10, x.sets + delta)); }); },
  planMove(s, date, exId, dir) {
    actions.planEdit(s, date, (p) => { const i = p.findIndex((x) => x.id === exId), j = i + dir; if (i >= 0 && j >= 0 && j < p.length) [p[i], p[j]] = [p[j], p[i]]; });
  },
  planReset(s, date) { const d = day(s, date); delete d.exPlan; prune(s, date); },
  setLoad(s, date, exId, lb) {
    const d = day(s, date);
    d.loads ||= {};
    if (lb == null) delete d.loads[exId]; else d.loads[exId] = { lb: Math.round(lb * 10) / 10, ...stamp() };
    if (!Object.keys(d.loads).length) delete d.loads;
    prune(s, date);
  },

  // dir +1 / -1. Ladders stop at their last step; load levels stop at MAX_LOAD_LEVEL.
  progress(s, key, dir) {
    const cur = L_progressLevel(s, key);
    let next;
    if (LADDERS[key]) {
      const v = shownLadderVariant(s, key);
      if (!v) return;
      if (dir > 0 && !canProgress(s, key)) return;
      next = Math.max(0, Math.min(LADDERS[key].length - 1, v.i + dir));
    } else {
      if (dir > 0 && !canProgress(s, key)) return;
      next = Math.max(0, Math.min(MAX_LOAD_LEVEL, cur + dir));
    }
    const p = (s.progression[key] ||= { level: 0, history: [] });
    p.history.push({ from: LADDERS[key] ? shownLadderVariant(s, key).i : cur, to: next, ...stamp() });
    p.level = next; p.changedAt = new Date().toISOString();
  },

  setList(s, key, item) {
    const l = (s.lists[key] ||= {});
    if (l[item]) delete l[item]; else l[item] = true;
  },
  setReview(s, weekStart, patch) { s.weeklyReviews[weekStart] = { ...(s.weeklyReviews[weekStart] || {}), ...patch, ...stamp() }; },
  // Fresh start from today: clears everything logged (days, pain, reviews, checklists, progressions) but keeps
  // your meals, reminders and settings. Undo restores it.
  restartToday(s) { s.days = {}; s.pain = []; s.weeklyReviews = {}; s.lists = {}; s.progression = {}; s.profile.startDate = ymd(); },
  deleteDay(s, date) { delete s.days[date]; s.pain = s.pain.filter((r) => r.date !== date); },
};
export { getDay, YOGA_STAGES };
