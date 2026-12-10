// Rendering only: each view takes (state, ui) and returns an HTML string.
// All user-editable text is passed through esc(). Interaction lives in app.js.

import * as L from "./logic.js";
import { lineChart, barChart } from "./charts.js";
import { scene, MEAL_KIND } from "./sprites.js";

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const attrs = (o) => Object.entries(o).map(([k, v]) => `data-${k}="${esc(v)}"`).join(" ");
// data-fk lets app.js restore keyboard focus after a re-render.
export function btn(label, d, { on, cls = "", disabled, long, aria } = {}) {
  return `<button type="button" class="${cls}" ${attrs(d)} data-fk="${esc(JSON.stringify(d))}"${on !== undefined ? ` aria-pressed="${!!on}"` : ""}${disabled ? ' aria-disabled="true"' : ""}${long ? " data-long=\"1\"" : ""}${aria ? ` aria-label="${esc(aria)}"` : ""}>${label}</button>`;
}
const nf = (n) => Math.round(n).toLocaleString("en-US");
const GLYPH = { done: "✓", partial: "◐", skipped: "⊘", substituted: "⇄", none: "○" };
const SHORT_STATE = { done: "Done", partial: "Partial", skipped: "Skipped", substituted: "Swapped", none: "Not yet" };
const STATE_TEXT = { done: "Done", partial: "Partial", skipped: "Skipped", substituted: "Substituted", none: "Not logged" };
const dateLabel = (d) => L.parseYmd(d).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
const shortDate = (d) => L.parseYmd(d).toLocaleDateString(undefined, { month: "numeric", day: "numeric" });

function progress(label, value, target, unit, key) {
  const pct = target ? Math.min(100, (100 * value) / target) : 0;
  return `<div><div class="row between"><span>${label}</span><span><strong>${nf(value)}</strong> / ${nf(target)}${unit}</span></div>
  <div class="bar-track" role="progressbar" aria-label="${label}" aria-valuemin="0" aria-valuemax="${target}" aria-valuenow="${Math.round(value)}"><div class="bar-fill${value > target * 1.1 ? " over" : ""}" data-key="${esc(key)}" data-pct="${Math.round(pct)}" style="width:${pct}%"></div></div></div>`;
}
export const lastWeight = (S, date) => {
  for (let d = date, i = 0; i < 120; i++, d = L.addDays(d, -1)) { const w = L.getDay(S, d).weight; if (w) return w.lb; }
  return S.profile.startingWeight;
};

// ---------- Header / tabs ----------

export function header(S, ui, canUndo) {
  const today = L.ymd(), isToday = ui.date === today;
  const { week, phase } = L.phaseForDate(S, ui.date);
  return `<div class="row between"><h1>Gain Tracker</h1>
    <span class="row">${btn("↻", { a: "refresh" }, { aria: "Refresh: load the latest version of the app (your data is kept)" })}${btn("↶ Undo", { a: "undo" }, { disabled: !canUndo, aria: "Undo last change" })}</span></div>
  <div class="datebar">
    ${btn("◀", { a: "day", v: -1 }, { aria: "Previous day" })}
    <input type="date" value="${ui.date}" data-c="date" aria-label="Choose date" />
    ${btn("▶", { a: "day", v: 1 }, { aria: "Next day" })}
    ${isToday ? "" : btn("Today", { a: "today" })}
  </div>
  <p class="muted" style="margin:6px 0 0">${dateLabel(ui.date)}${isToday ? " · today" : " · <strong>editing another day</strong>"} ·
  ${week >= 1 ? `Week ${week}, Phase ${phase.n}: ${phase.name}` : "Before start date"} · ${esc(L.scheduleLabel(S, ui.date))}</p>`;
}
export const TABS = [["today", "☀️", "Today"], ["workout", "🏋️", "Workout"], ["recovery", "🧘", "Recovery"], ["progress", "📈", "Progress"], ["settings", "⚙️", "Settings"]];
export const tabs = (ui) => TABS.map(([id, ic, label]) => `<button type="button" data-a="tab" data-v="${id}"${ui.tab === id ? ' aria-current="page"' : ""}><span class="ic" aria-hidden="true">${ic}</span>${label}</button>`).join("");

// ---------- Today ----------

function mealCard(S, ui, slot) {
  const date = ui.date, p = L.currentPreset(S, date, slot.id), log = L.getDay(S, date).meals?.[slot.id];
  const alts = S.mealPresets.filter((x) => L.inSlot(x, slot.id));
  const cur = log ? log.multiplier : undefined;
  const chips = L.PORTIONS.map((o) => btn(o.label, { a: "meal", slot: slot.id, v: o.value }, { on: cur === o.value })).join("");
  const logged = log ? (log.multiplier > 0 ? `Logged: ${nf(log.calories * log.multiplier)} kcal · ${nf(log.protein * log.multiplier)} g protein` : "Logged: skipped (0 kcal)") : "Not logged";
  return `<section class="card" id="meal-${slot.id}" data-cele="${MEAL_KIND[slot.id]}" data-done="${log && log.multiplier > 0 ? 1 : 0}" aria-label="${esc(slot.label)}">
    <span class="slotname">${esc(slot.label)}</span>
    <div class="mealname">${esc(p.label)}</div>
    ${mealEntry(S, ui, slot, p, alts)}
    <div class="muted small" style="margin:6px 0">${nf(p.calories)} kcal · ${nf(p.protein)} g protein per full portion</div>
    <div class="chips portions" role="group" aria-label="${esc(slot.label)} portion" style="margin:8px 0">${chips}</div>
    <div class="muted">${logged}</div>
    <div class="muted small" style="margin-top:4px">${esc(p.ingredients)}</div>
    ${p.amounts ? `<details><summary class="small muted">About this estimate</summary><p class="small">${esc(p.amounts)}</p></details>` : ""}</section>`;
}

function mealEntry(S, ui, slot, cur, alts) {
  const mine = alts.filter((a) => a.source === "manual"), starters = alts.filter((a) => a.source !== "manual");
  const pick = (a) => btn(`${esc(a.label)} <span class="muted small">${nf(a.calories)} kcal · ${nf(a.protein)} g</span>`, { a: "usemeal", slot: slot.id, id: a.id }, { on: a.id === cur.id, cls: "pickrow" });
  const field = (k, label, val, extra) => `<label class="mfield"><span class="small muted">${label}</span><input id="m${k}-${slot.id}" value="${esc(val)}" ${extra} /></label>`;
  return `<div class="mealentry"><div class="mgrid">
      ${field("n", "Meal name", cur.source === "manual" ? cur.label : "", 'type="text" placeholder="What you ate" autocomplete="off" maxlength="60"')}
      ${field("k", "Calories", cur.source === "manual" ? cur.calories : "", 'type="text" inputmode="numeric" placeholder="kcal" autocomplete="off"')}
      ${field("p", "Protein g", cur.source === "manual" ? cur.protein : "", 'type="text" inputmode="decimal" placeholder="g" autocomplete="off"')}
    </div>${btn("Save &amp; log", { a: "msave", slot: slot.id }, { cls: "primary block" })}
    ${mine.length ? `<details data-dk="mine-${slot.id}"><summary class="small muted">Your meals (${mine.length})</summary><div class="pickrows">${mine.map(pick).join("")}</div></details>` : ""}
    <details data-dk="starter-${slot.id}"><summary class="small muted">Starter estimates (${starters.length})</summary><div class="pickrows">${starters.map(pick).join("")}</div></details></div>`;
}

function checklist(S, ui) {
  const items = L.checklistFor(S, ui.date);
  const sections = [...new Set(items.map((i) => i.section))];
  return sections.map((sec) => `<h3>${sec}</h3><ul class="checklist">${items.filter((i) => i.section === sec).map((i) => {
    const st = L.checklistStatus(S, ui.date, i) || "none";
    const override = L.getDay(S, ui.date).checks?.[i.id];
    const nav = i.derive.type !== "manual" && i.derive.type !== "hydration";
    return `<li><button type="button" class="item" data-a="check" data-id="${i.id}" data-long="1" data-fk="check-${i.id}" aria-label="${esc(i.label)}: ${STATE_TEXT[st]}${override ? " (manually set)" : ""}. ${nav ? "Opens the control." : "Tap to toggle; long-press for Skipped, Partial or Substituted."}"><span class="glyph s-${st}" aria-hidden="true">${GLYPH[st]}</span><span style="flex:1">${esc(i.label)}</span><span class="state s-${st}" aria-hidden="true">${SHORT_STATE[st]}${override ? "*" : ""}</span></button></li>`;
  }).join("")}</ul>`).join("") + `<p class="muted small">Tap an item to toggle or open it. Long-press for Skipped / Partial / Substituted. * = set by hand. “Not logged” never means skipped.</p>`;
}

function extrasCard(S, ui) {
  const day = L.getDay(S, ui.date), list = day.extras || [];
  const kcal = ui.customKcal ?? 200, pro = ui.customProtein ?? 10;
  const groups = L.FOOD_GROUPS.map((g) => `<details style="margin:6px 0"><summary><strong>${esc(g)}</strong></summary><div class="chips foods" style="margin-top:6px">${L.FOODS.filter((f) => f.group === g).map((f) => btn(`${esc(f.name)} <span class="muted small">${esc(f.serving)} · ${f.calories} kcal</span>`, { a: "xadd", id: f.id }, { aria: `Add ${f.name}, ${f.serving}, about ${f.calories} calories` })).join("")}</div></details>`).join("");
  const entries = list.map((x) => `<div class="row between" style="margin-top:8px"><span><strong>${esc(x.name)}</strong> <span class="muted small">${x.serving ? esc(x.serving) + " · " : ""}${nf(x.calories * x.servings)} kcal · ${nf(x.protein * x.servings)} g</span></span>
      <span class="row">${btn("−", { a: "xstep", id: x.id, v: -0.5 }, { aria: `Fewer servings of ${x.name}` })}<strong>${x.servings}×</strong>${btn("+", { a: "xstep", id: x.id, v: 0.5 }, { aria: `More servings of ${x.name}` })}${btn("Remove", { a: "xrm", id: x.id }, { cls: "link" })}</span></div>`).join("");
  return `<section class="card" id="extras" aria-label="Anything else you ate"><h2>Anything else you ate</h2>
    <p class="muted small" style="margin:0 0 6px">Tap a food to count one serving (rough estimates). Tap again for more, or use − and + for half servings.</p>
    ${groups}
    <details style="margin:6px 0"><summary><strong>Something not listed</strong></summary>
      <div class="row small" style="margin-top:6px"><strong aria-live="polite">${kcal} kcal</strong>${L.CUSTOM_KCAL_STEPS.map((v) => btn(`${v > 0 ? "+" : "−"}${Math.abs(v)}`, { a: "ckstep", v }, { aria: `${v > 0 ? "Add" : "Subtract"} ${Math.abs(v)} calories` })).join("")}</div>
      <div class="row small" style="margin-top:6px"><strong aria-live="polite">${pro} g protein</strong>${L.CUSTOM_PROTEIN_STEPS.map((v) => btn(`${v > 0 ? "+" : "−"}${Math.abs(v)}`, { a: "cpstep", v }, { aria: `${v > 0 ? "Add" : "Subtract"} ${Math.abs(v)} grams of protein` })).join("")}</div>
      <div class="row" style="margin-top:8px">${btn("Add this", { a: "xcustom" }, { cls: "primary" })}</div></details>
    ${entries ? `<h3>Added today</h3>${entries}` : ""}</section>`;
}

function prayerCard(S, ui, p) {
  const st = L.getDay(S, ui.date).prayer?.[p.id]?.status;
  const label = st === "done" ? `${p.label} ✓` : st === "skipped" ? `${p.label} (skipped)` : p.label;
  return `<section class="card prayer" id="prayer-${p.id}" data-cele="prayer" data-done="${st === "done" ? 1 : 0}" aria-label="${esc(p.label)}">
    <button type="button" class="primary giant" data-a="prayer" data-w="${p.id}" data-long="1" data-fk="prayer-${p.id}" aria-pressed="${st === "done"}" aria-label="${esc(p.label)}: ${STATE_TEXT[st || "none"]}. Tap to log; long-press for Skipped."><span>${label}</span></button></section>`;
}

export function today(S, ui) {
  const date = ui.date, tot = L.mealTotals(S, date), day = L.getDay(S, date);
  const nx = L.nextReminder(S, new Date());
  const w = day.weight, base = ui.weightDraft ?? w?.lb ?? lastWeight(S, date);
  const last = lastWeight(S, date);
  const wPresets = [-2, -1, 0, 1, 2].map((d) => { const v = Math.round((last + d) * 10) / 10; return btn(`${v.toFixed(1)}`, { a: "wset", v }, { on: base === v, aria: `Set ${v.toFixed(1)} pounds` }); }).join("");
  const boosters = S.boosters.map((b) => btn(`+${b.calories} kcal`, { a: "booster", id: b.id }, { disabled: !b.foods.trim(), aria: b.foods.trim() ? `Add ${b.calories} kcal: ${b.foods}` : `${b.calories} kcal booster, no foods assigned. Assign in Settings.` })).join("");
  const meal = (id) => mealCard(S, ui, L.SLOTS.find((x) => x.id === id));
  const weightCard = `<section class="card" id="weight" data-cele="scale" data-done="${w ? 1 : 0}" aria-label="Weight"><h2 class="center">Morning weight</h2>
      <div class="bignum" aria-live="polite">${base.toFixed(1)}<small> lb</small>${w && w.lb === base ? '<span class="tick" aria-label="logged"> ✓</span>' : ""}</div>
      <div class="muted small center">${w ? `Logged ${w.lb.toFixed(1)} lb` : "Not logged yet"}</div>
      <div class="grid-btns tight" style="--n:5;margin-top:10px" role="group" aria-label="Preset weights near last reading">${wPresets}</div>
      <div class="grid-btns" style="--n:2;margin-top:8px">${btn("−0.5", { a: "wstep", v: -0.5 }, { aria: "Minus half a pound" })}${btn("+0.5", { a: "wstep", v: 0.5 }, { aria: "Plus half a pound" })}</div>
      ${btn(w && w.lb === base ? "Weight logged ✓" : "Log weight", { a: "wlog" }, { cls: "primary block" })}${w ? `<div class="center">${btn("Clear weight", { a: "wclear" }, { cls: "link" })}</div>` : ""}</section>`;
  const sleepCard = `<section class="card" id="sleep" data-cele="moon" data-done="${day.sleepBand ? 1 : 0}"><h2>Sleep last night</h2><div class="chips nowrap" role="group" aria-label="Sleep duration">
      ${L.SLEEP_BANDS.map((b) => btn(b.label, { a: "sleep", v: b.id }, { on: day.sleepBand === b.id })).join("")}</div>
      <p class="muted small">Target 7–9 h.${day.sleepBand ? (L.SLEEP_ON_TARGET.includes(day.sleepBand) ? " On target." : " Outside the 7–9 h target.") : ""}</p></section>`;
  const totalsCard = `<section class="card" aria-label="Daily totals"><h2>Today's totals</h2><div class="stack" aria-live="polite">
      ${progress("Calories", tot.calories, S.profile.calorieTarget, " kcal", `${date}|cal`)}${progress("Protein", tot.protein, S.profile.proteinTarget, " g", `${date}|pro`)}</div>
      <p class="muted small" style="margin:8px 0 0">Totals count only meals you tapped. Targets are estimates.</p>
      ${nx ? `<p class="small" style="margin:8px 0 0">Next reminder: <strong>${esc(nx.reminder.label)}</strong> · ${nx.at.toLocaleString(undefined, { weekday: "short", hour: "numeric", minute: "2-digit" })}</p>` : ""}</section>`;
  const boosterCard = `<section class="card"><h2>Calorie boosters</h2><div class="row">${boosters}</div>
      ${(day.boosters || []).map((b) => `<div class="row between small" style="margin-top:6px"><span>+${b.calories} kcal · ${esc(b.foods)}</span>${btn("Remove", { a: "rmbooster", id: b.id }, { cls: "link" })}</div>`).join("")}
      <p class="muted small">Boosters need foods assigned in Settings; unassigned ones add nothing.</p></section>`;
  // The day, in order: upon awakening, weight, sleep, then food (breakfast, snack, lunch, snack, dinner, snack), then retiring at night.
  return `${prayerCard(S, ui, L.PRAYERS[0])}${weightCard}${sleepCard}${totalsCard}
    ${["breakfast", "snack1", "lunch", "shake", "dinner", "snack"].map(meal).join("")}
    ${extrasCard(S, ui)}${boosterCard}${prayerCard(S, ui, L.PRAYERS[1])}
    <section class="card"><h2>Daily checklist</h2>${checklist(S, ui)}</section>
    ${lists(S, ui)}`;
}

function lists(S, ui) {
  const wk = L.weekStartOf(ui.date);
  const mk = (title, key, items) => `<details class="card"><summary><strong>${title}</strong></summary><ul class="checklist">${items.map((it) => `<li>${btn(`<span class="glyph" aria-hidden="true">${S.lists[key]?.[it] ? "✓" : "○"}</span> ${esc(it)}`, { a: "list", key, item: it }, { cls: "item", on: !!S.lists[key]?.[it] })}</li>`).join("")}</ul></details>`;
  return mk("Weekly grocery checklist (goal: under $75/week incl. supplements; local prices unverified)", `grocery|${wk}`, L.GROCERIES) + mk("Sunday meal-prep checklist", `prep|${wk}`, L.MEAL_PREP);
}

// ---------- Workout ----------

function walkCard(S, ui, routine) {
  const w = L.walkMinutes(S, ui.date);
  const note = routine === "walk" ? "A 40-minute walk completes the day. 30 min is 75%, 20 min is 50%." : "The walk is the last quarter of a home workout. 40 min earns all of it, 30 min 75%, 20 min 50%.";
  return `<section class="card"><h2>Walk</h2><div class="chips nowrap" role="group" aria-label="Walk minutes">${L.WALK_MINUTES.map((m) => btn(`${m} min`, { a: "walk", v: m }, { on: w === m })).join("")}</div><p class="muted small" style="margin:8px 0 0">${note}</p></section>`;
}

function heroHtml(S, ui, label, countText, dp) {
  const pct = dp.pct, date = ui.date;
  const wkAd = L.adherence(S, L.weekStartOf(date), L.addDays(L.weekStartOf(date), 6), L.ymd());
  return `<div class="hero${pct === 100 ? " complete" : ""}"><div class="row between"><strong>${pct === 100 ? "🎉 Workout complete" : label}</strong><span>${countText} · ${pct}%</span></div>
      ${scene(pct, `${date}|wk`)}
      ${wkAd.scheduled ? `<div class="muted small">This week: ${wkAd.completed} of ${wkAd.scheduled} workouts done</div>` : ""}</div>`;
}

const mmssV = (ms) => { const t = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`; };
const fmtRest = (sec) => (sec % 60 === 0 ? `${sec / 60} min` : sec > 60 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}` : `${sec}s`);
// The rest timer lives inside each tile. In guided mode it shows on the one card; in list mode only on the tile where the last set was tapped.
function restStrip(ui, e, withAuto) {
  const run = ui.rest && (ui.guided || !ui.rest.ex || ui.rest.ex === e.id);
  if (run) {
    const left = ui.rest.endAt - Date.now(), pct = Math.max(0, Math.min(100, (100 * left) / ui.rest.total));
    return `<div class="reststrip running" role="timer" aria-label="Rest timer"><div class="rbar"><i data-rfill style="width:${pct}%"></i></div>
      <div class="grid-btns restgrid">${btn("Skip", { a: "rskip" }, { aria: "Skip rest" })}<div class="rtime" data-rtime>${mmssV(left)}</div>${btn("+30s", { a: "radd" }, { aria: "Add 30 seconds" })}</div></div>`;
  }
  const len = ui.restLen || 60;
  return `<div class="reststrip"><div class="grid-btns restgrid">${btn("−15s", { a: "rstep", v: -15 }, { aria: "Shorter rest" })}${btn(`⏱ Rest ${fmtRest(len)}`, { a: "rstart", ex: e.id }, { cls: "restgo", aria: `Start a ${fmtRest(len)} rest timer` })}${btn("+15s", { a: "rstep", v: 15 }, { aria: "Longer rest" })}</div>
    ${withAuto ? `<div class="center">${btn(ui.autoRest === false ? "Auto-rest after each set: Off" : "Auto-rest after each set: On ✓", { a: "rauto" }, { cls: "link" })}</div>` : ""}</div>`;
}

function guided(S, ui, exs) {
  const date = ui.date, day = L.getDay(S, date), cur = L.nextSet(S, date), last = L.lastLoggedSet(S, date);
  const pctOf = (e) => Math.round((100 * Array.from({ length: e.sets }, (_, i) => day.sets?.[L.setKey(e.id, i)]?.status === "done").filter(Boolean).length) / e.sets);
  const strip = `<div class="strip" role="img" aria-label="Exercise progress">${exs.map((e) => { const pct = pctOf(e); return `<div class="seg${cur && cur.e.id === e.id ? " current" : ""}${pct === 100 ? " complete" : ""}${e.skipped ? " skipped" : ""}"><div class="pfill" data-key="${date}|ex-${e.id}" data-pct="${pct}" style="width:${pct}%"></div></div>`; }).join("")}</div>`;
  const nav = `<div class="grid-btns" style="--n:${cur ? 2 : 1};margin-top:10px">${btn("↶ Previous", { a: "gback" }, { disabled: !last })}${cur ? btn("⊘ Skip exercise", { a: "skipex", ex: cur.e.id }) : ""}</div>`;
  if (!cur) return `${strip}<div class="guided finish" data-gkey="${date}|done"><h2>All sets logged 🎉</h2><p class="muted">Nice work. Switch to List to review loads or fix a set.</p>${nav}</div>`;
  const { e, i, xi } = cur;
  const nextTxt = i + 1 < e.sets ? `Next: set ${i + 2} of ${e.sets}` : exs[xi + 1] ? `Next up: ${esc(exs[xi + 1].name)}` : "Last set of the workout";
  return `${strip}<div class="guided center" data-gkey="${date}|${e.id}"><div class="muted small">Exercise ${xi + 1} of ${exs.length}</div>
    <h2 style="margin:2px 0 4px">${esc(e.name)}</h2>
    <div class="muted">${e.sets} × ${esc(e.reps)}${e.isDensity ? ` · <span class="state s-partial">Density block: rest 60–90 s</span>` : ""}</div>
    ${e.cue ? `<div class="muted small" style="margin-top:4px">${esc(e.cue)}</div>` : ""}
    ${e.loaded ? loadRow(S, ui, e) : ""}
    <div class="setno">Set ${i + 1} <span>of ${e.sets}</span></div>
    <button type="button" class="primary giant" data-a="set" data-ex="${e.id}" data-i="${i}" data-g="1" data-fk="guided-go" aria-label="Complete ${esc(e.name)} set ${i + 1} of ${e.sets}">✓ Complete set</button>
    ${restStrip(ui, e, true)}
    <div class="muted small" style="margin-top:6px">${nextTxt}</div>${nav}</div>`;
}

// "Edit today's exercises": pick any library exercise from the dropdown, set the number of sets, reorder or remove.
// Visible skip control for an exercise: skipped per exercise, not per set (tap again to undo).
function skipRow(S, ui, e) {
  return `<div class="grid-btns" style="--n:1;margin-top:8px">${btn(e.skipped ? "Undo skip" : "⊘ Skip exercise", { a: "skipex", ex: e.id }, { aria: e.skipped ? `Undo skipping ${e.name}` : `Skip ${e.name} today` })}</div>`;
}

function planEditor(S, ui, exs) {
  const custom = !!L.getDay(S, ui.date).exPlan, have = new Set(exs.map((e) => e.id));
  const opts = L.EXERCISE_GROUPS.map((g) => `<optgroup label="${g}">${L.LIBRARY.filter((e) => e.group === g).map((e) => `<option value="${esc(e.id)}"${have.has(e.id) ? " disabled" : ""}>${esc(e.name)}${e.star ? " ★" : ""}</option>`).join("")}</optgroup>`).join("");
  const rows = exs.map((e, i) => `<div class="exrow"><span class="exname">${esc(e.name)}</span><span class="row nowrap">${btn("−", { a: "exsets", id: e.id, v: -1 }, { aria: `Fewer sets of ${e.name}` })}<strong>${e.sets}</strong>${btn("+", { a: "exsets", id: e.id, v: 1 }, { aria: `More sets of ${e.name}` })}${btn("↑", { a: "exmove", id: e.id, v: -1 }, { disabled: i === 0, aria: `Move ${e.name} up` })}${btn("↓", { a: "exmove", id: e.id, v: 1 }, { disabled: i === exs.length - 1, aria: `Move ${e.name} down` })}${btn("✕", { a: "exrm", id: e.id }, { cls: "danger", aria: `Remove ${e.name}` })}</span></div>`).join("");
  return `<details class="card plan" data-dk="plan"><summary><strong>Edit today's exercises</strong>${custom ? ` <span class="state s-partial">custom</span>` : ""}</summary>
    <label class="field">Add an exercise<select data-c="addex" aria-label="Add an exercise"><option value="">Choose…</option>${opts}</select></label>
    <p class="muted small" style="margin:4px 0 8px">★ = suggested extra. Weights you log carry over to the same exercise on other days.</p>
    ${rows || `<p class="muted">No exercises yet. Add one above.</p>`}
    ${custom ? `<div class="row" style="margin-top:8px">${btn("Back to the scheduled plan", { a: "explan" }, { cls: "link" })}</div>` : ""}</details>`;
}

function loadRow(S, ui, e) {
  const logged = L.getDay(S, ui.date).loads?.[e.id]?.lb, { last, best } = L.loadHistory(S, e.id, ui.date);
  const draft = ui.loadDraft[e.id] ?? logged ?? last?.lb ?? 0;
  const isLogged = logged != null && logged === draft;
  const lastTxt = last ? `Last ${last.lb} lb · ${shortDate(last.date)}${best && best.lb > last.lb ? ` · Best ${best.lb}` : ""}` : "No weight logged yet";
  const step = (v) => btn(`${v > 0 ? "+" : "−"}${Math.abs(v)}`, { a: "lstep", ex: e.id, v }, { aria: `${v > 0 ? "Add" : "Subtract"} ${Math.abs(v)} pounds for ${e.name}` });
  const minus = L.LOAD_STEPS.filter((v) => v < 0).reverse(), plus = L.LOAD_STEPS.filter((v) => v > 0);
  return `<div class="loadbox"><div class="muted small center">${lastTxt}</div>
    <div class="bignum" aria-live="polite">${draft}<small> lb</small>${isLogged ? '<span class="tick" aria-label="logged"> ✓</span>' : ""}</div>
    <div class="grid-btns" style="--n:${minus.length}">${minus.map(step).join("")}</div>
    <div class="grid-btns" style="--n:${plus.length};margin-top:8px">${plus.map(step).join("")}</div>
    ${btn(isLogged ? "Weight logged ✓" : "Log weight", { a: "llog", ex: e.id }, { cls: "primary block", aria: `Log ${draft} pounds for ${e.name}` })}${logged != null ? `<div class="center">${btn("Clear weight", { a: "lclear", ex: e.id }, { cls: "link" })}</div>` : ""}</div>`;
}

export function workout(S, ui) {
  const date = ui.date, routine = L.routineForDate(S, date), sched = L.SCHEDULE[L.weekdayOf(date)];
  const day = L.getDay(S, date), skipped = day.workout?.skipped;
  const ov = day.workout?.override;
  const opts = [["", "Plan"], ["A", "Gym A"], ["B", "Gym B"], ["H1", "Home 1"], ["H2", "Home 2"], ["walk", "Walk"], ["rest", "Rest"]];
  const picker = `<div class="grid-btns" style="--n:4" role="group" aria-label="Today's routine">${opts.map(([v, l]) => btn(l, { a: "override", v }, { on: (ov || "") === v })).join("")}</div>`;
  let body;
  if (!L.isLoadedRoutine(routine)) {
    const dp = L.dayProgress(S, date);
    body = routine === "walk"
      ? `${heroHtml(S, ui, "Today's walk", `<strong>${dp.walk}</strong> / ${L.WALK_TARGET} min`, dp)}${walkCard(S, ui, routine)}<p class="muted small">Recovery walk or gentle mobility. Keep arms relaxed; nothing here counts against workout adherence.</p>`
      : `<p>Rest day. Nothing here counts against workout adherence.</p>`;
  } else {
    const exs = L.exercisesForDate(S, date), prog = L.workoutProgress(S, date);
    const pre = L.painRows(S, date, "before").find((r) => !r.skipped) || {}, preP = L.rowPain(pre);
    const readiness = `<div class="alert ${preP === true ? "" : "info"}"><strong>Pre-session check</strong>
      <div class="grid-btns" style="--n:2;margin-top:6px">${btn("No pain", { a: "bpain", v: "no" }, { on: preP === false })}${btn("Pain", { a: "bpain", v: "yes" }, { on: preP === true })}</div>
      ${preP === true ? `<div class="grid-btns" style="--n:2;margin-top:8px" role="group" aria-label="Where">${L.PAIN_WHERE.map((w) => btn(w.label, { a: "bwhere", v: w.id }, { on: !!pre.where?.includes(w.id) })).join("")}</div>${pre.where?.includes("upper") ? `<p class="small" style="margin:8px 0 0">Upper-body pain: consider doing the lower-body sets only today.</p>` : ""}` : ""}</div>`;
    const w = L.waveInfo(S, date);
    const wave = `<div class="alert info"><strong>Week ${w.weekInBlock + 1} of 4${w.deload ? " — deload" : ""}</strong> · stop each set with ${w.rir}. Never to failure.
      <div class="small" style="margin-top:4px">If you add load: aim for ${w.reps} reps. When every set hits the top of the range with 2+ reps left, add the smallest increment next time. Rest 2–3 min on the big lifts.${L.isDensityWeek(S, date) ? " <strong>Density week:</strong> the marked leg lift is 8 sets with short rests. Keep it to about 2 reps in reserve, use a load where the last sets are hard but clean, and stop early if form or neck/elbow comfort slips." : ""}</div></div>`;
    const dp = L.dayProgress(S, date);
    const wkPct = dp.pct;
    const headline = heroHtml(S, ui, "Today's workout", `<strong>${prog.done}</strong> / ${prog.total} sets${L.hasWalk(routine) ? ` · walk ${dp.walk}/${L.WALK_TARGET} min` : ""}`, dp);
    const modeToggle = `<div class="chips" role="group" aria-label="Workout view" style="margin:8px 0">${btn("Guided: tap through", { a: "gmode", v: 1 }, { on: ui.guided })}${btn("List: all sets", { a: "gmode", v: 0 }, { on: !ui.guided })}</div>`;
    const skipBar = skipped
      ? `<div class="alert"><strong>⊘ Workout skipped today.</strong> It shows as a gap in Progress.<div style="margin-top:8px">${btn("Undo skip", { a: "skipworkout" })}</div></div>`
      : `<div class="row" style="margin:8px 0">${btn("⊘ Skip today's workout", { a: "skipworkout" }, { aria: "Skip today's workout; it will be marked as skipped in your progress charts" })}</div>`;
    body = `${skipBar}${wave}${readiness}${planEditor(S, ui, exs)}${modeToggle}${headline}${L.hasWalk(routine) ? walkCard(S, ui, routine) : ""}
    ${ui.guided ? guided(S, ui, exs) : exs.map((e) => {
      const exDone = Array.from({ length: e.sets }, (_, i) => day.sets?.[L.setKey(e.id, i)]?.status === "done").filter(Boolean).length, exPct = Math.round((100 * exDone) / e.sets);
      if (e.skipped) return `<div class="exblock skipped" style="margin:12px 0"><strong>${esc(e.name)}</strong> <span class="state s-skipped">⊘ Skipped</span> <span class="muted">${e.sets} × ${esc(e.reps)}</span>${skipRow(S, ui, e)}</div>`;
      return `<div class="exblock${exPct === 100 ? " complete" : ""}" style="margin:12px 0"><div class="pbar mini" aria-hidden="true"><div class="pfill" data-key="${date}|ex-${e.id}" data-pct="${exPct}" style="width:${exPct}%"></div></div><strong>${esc(e.name)}</strong>${e.skipped ? ` <span class="state s-skipped">⊘ Skipped</span>` : exPct === 100 ? ` <span class="state s-done">✓ Complete</span>` : ""} <span class="muted">${e.sets} × ${esc(e.reps)}</span>${e.isDensity ? ` <span class="state s-partial">Density block: rest 60–90 s</span>` : ""}${e.cue ? `<div class="muted small">${esc(e.cue)}</div>` : ""}
      <div class="row small" style="margin-top:4px">${e.ladder ? `<span class="muted">Step ${e.level + 1} of ${L.LADDERS[e.progKey].length}</span>` : (e.level ? `<span class="muted">Load level ${e.level}</span>` : "")}${btn("Progress ↑", { a: "prog", key: e.progKey, dir: 1 }, { cls: "link", aria: `Progress ${e.name}` })}${e.level ? btn("Back off ↓", { a: "prog", key: e.progKey, dir: -1 }, { cls: "link", aria: `Back off ${e.name}` }) : ""}</div>
      ${e.loaded ? loadRow(S, ui, e) : ""}
      <div class="setgrid" style="margin-top:6px">${Array.from({ length: e.sets }, (_, i) => {
        const st = day.sets?.[L.setKey(e.id, i)]?.status || "none";
        return `<button type="button" data-a="set" data-ex="${e.id}" data-i="${i}" data-long="1" data-fk="set-${e.id}-${i}" aria-pressed="${st === "done"}" aria-label="${esc(e.name)} set ${i + 1} of ${e.sets}: ${STATE_TEXT[st]}. Long-press for more."><span aria-hidden="true">${st === "done" ? "" : GLYPH[st]}</span> Set ${i + 1} of ${e.sets}${st !== "none" && st !== "done" ? ` (${STATE_TEXT[st]})` : ""}</button>`;
      }).join("")}</div>${skipRow(S, ui, e)}${restStrip(ui, e, false)}</div>`;
    }).join("")}
    <div class="alert">Stop if neck or elbow symptoms are provoked. Keep arms relaxed, neck neutral, and don't support weight on the injured arm.
      <div style="margin-top:8px">${btn("Symptoms provoked — stop & check in", { a: "provoked" }, { cls: "danger" })}</div></div>
    <section class="card"><h2>Export today's workout</h2>
      <p class="muted small">Save or send a summary of today's sets and loads: to Notes, Files, a spreadsheet, or a message.</p>
      <div class="row">${btn("Share / save…", { a: "wshare" }, { cls: "primary" })}${btn("Copy text", { a: "wcopy" })}${btn("Download .txt", { a: "wtxt" })}${btn("Download .csv", { a: "wcsv" })}</div></section>
`;
  }
  return `<section class="card"><h2>${esc(sched.label)}${ov ? ` → <em>${L.ROUTINE_LABEL[ov]}</em>` : ""}</h2>${picker}
    ${body}</section>
    <section class="card"><h2>Training rules</h2>
      <ul class="small" style="padding-left:18px;margin:0"><li>No bicep curls, chin-ups or other underhand pulling. Rows, pulldowns and pull-ups are overhand or neutral grip.</li>
      <li>Add load in small steps, about 2 reps from failure, and never to failure on pulling.</li>
      <li><strong>Stop that lift</strong> and get it looked at if you get a pop, bruising near the inside of the elbow, a visible bulge, weakness turning the palm up, or numbness/tingling that worsens.</li></ul></section>
    <details class="card"><summary><strong>90-day phases</strong></summary><table class="plain"><thead><tr><th>Phase</th><th>Plan</th><th>Advance only when…</th></tr></thead><tbody>
      ${L.PHASES.map((p) => `<tr><td><strong>${p.n} ${p.name}</strong><br><span class="muted">Wk ${p.weeks}</span></td><td>${p.plan}</td><td>${p.gate}</td></tr>`).join("")}</tbody></table>
      <p class="muted small">Weeks are a guide. Your symptoms, not the calendar, decide when to add load.</p></details>`;
}

// ---------- Recovery ----------

function painTrend(S, ui) {
  const days = [];
  for (let i = 13; i >= 0; i--) days.push(L.addDays(ui.date, -i));
  const st = days.map((d) => L.painDay(S, d));
  const n = (k) => st.filter((v) => v === k).length;
  const word = { pain: "Pain logged", none: "No pain logged" };
  const cells = days.map((d, i) => `<li class="pcell p-${st[i] || "off"}" aria-label="${shortDate(d)}: ${word[st[i]] || "Nothing logged"}"><span class="pdot" aria-hidden="true">${st[i] === "pain" ? "●" : st[i] === "none" ? "✓" : "·"}</span><span class="small muted">${shortDate(d).replace(/^\S+\s/, "")}</span></li>`).join("");
  return `<ul class="pstrip" aria-label="Pain log, last 14 days">${cells}</ul>
    <p class="small" role="status">Last 14 days: pain logged on <strong>${n("pain")}</strong>, no pain on <strong>${n("none")}</strong>, nothing logged on ${n(null)}.</p>`;
}

export function recovery(S, ui) {
  const date = ui.date, tod = ui.painTod, rows = L.painRows(S, date, tod);
  const skipped = rows.some((r) => r.skipped), row = rows.find((r) => !r.skipped) || {};
  const cur = L.rowPain(row);
  const stages = L.YOGA_STAGES.map((s) => {
    const st = L.getDay(S, date).yogaStages?.[s.id]?.status || "none";
    return `<li>${btn(`<span class="glyph s-${st}" aria-hidden="true">${GLYPH[st]}</span><span style="flex:1">${esc(s.label)} — ${s.minutes} min</span><span class="state s-${st}">${STATE_TEXT[st]}</span>`, { a: "stage", id: s.id }, { cls: "item", long: true, aria: `${s.label}, ${s.minutes} minutes: ${STATE_TEXT[st]}` })}</li>`;
  }).join("");
  const y = ui.yoga;
  return `<section class="card"><h2>Pain check-in</h2>
    <div class="chips" role="group" aria-label="When">${L.PAIN.times.map((t) => btn(t.label, { a: "ptod", v: t.id }, { on: tod === t.id })).join("")}</div>
    ${skipped ? `<p class="muted">Skipped. Tap below to log instead.</p>` : ""}
    <div class="grid-btns" style="--n:2;margin-top:10px">${btn("No pain", { a: "pain", v: "no" }, { on: cur === false })}${btn("Pain", { a: "pain", v: "yes" }, { on: cur === true })}</div>
    <label class="field" style="margin-top:10px">Note<textarea id="pnote" data-c="pnote" rows="3" maxlength="500" placeholder="Optional: where, what you were doing…">${esc(row.note || "")}</textarea></label>
    <div class="row" style="margin-top:12px">${btn(skipped ? "Skipped ✓" : "Skip this check-in", { a: "pskip" }, { on: skipped })}${rows.length ? btn("Clear entry", { a: "pclear" }) : ""}</div>
    <p class="muted small">Logging helps you spot patterns; it is not a diagnosis. If deep pain at the front of the elbow with palm-up bending returns or worsens, stop that lift and get it assessed.</p></section>
  <section class="card"><h2>Pain trend</h2>${painTrend(S, ui)}<p class="muted small">Only whether pain was logged each day, not how much.</p></section>
  <section class="card"><h2>Evening yoga + meditation · 12 min</h2>
    ${y ? yogaRunner(ui) : `<div class="row">${btn("▶ Start 12-minute routine", { a: "yogastart" }, { cls: "primary" })}</div>`}
    <ul class="checklist" style="margin-top:10px">${stages}</ul>
    <p class="muted small"><strong>Avoid:</strong> neck circles, forceful twists, downward dog, hand-supported poses, and anything that reproduces elbow/neck symptoms. Tap a stage to mark it done; long-press for Skipped.</p></section>`;
}
function yogaRunner(ui) {
  const y = ui.yoga, st = L.YOGA_STAGES[y.idx];
  return `<div class="alert info"><div class="muted small">Stage ${y.idx + 1} of ${L.YOGA_STAGES.length}</div><strong>${esc(st.label)}</strong>
    <div class="timer" id="ytime" role="timer" aria-live="off"></div>
    <div class="row">${btn(y.paused ? "Resume" : "Pause", { a: "ypause" }, { cls: "primary" })}${btn("Skip stage", { a: "yskip" })}${btn("Done", { a: "ydone" })}${btn("End routine", { a: "yend" }, { cls: "danger" })}</div></div>`;
}

// ---------- Progress ----------

function reviewCard(S, ui) {
  const wk = L.weekStartOf(ui.date), end = L.addDays(wk, 6), r = S.weeklyReviews[wk] || {};
  const pts = L.weightPoints(S, wk, end);
  const avgW = pts.length ? pts.reduce((a, p) => a + p.lb, 0) / pts.length : null;
  let dl = 0, cal = 0, pro = 0, painDays = 0, painLoggedDays = 0;
  for (let d = wk; d <= end; d = L.addDays(d, 1)) {
    const t = L.mealTotals(S, d), logged = Object.keys(L.getDay(S, d).meals || {}).length;
    if (logged) { dl++; cal += t.calories; pro += t.protein; }
    const pd = L.painDay(S, d); if (pd) painLoggedDays++; if (pd === "pain") painDays++;
  }
  const ad = L.adherence(S, wk, end, L.ymd()), adv = L.calorieAdvice(S, ui.date);
  const prevWaist = Object.keys(S.weeklyReviews).sort().map((k) => S.weeklyReviews[k].waistIn).filter((v) => typeof v === "number").pop();
  const waist = ui.waistDraft ?? r.waistIn ?? prevWaist ?? 32;
  const chk = (k, label) => btn(label, { a: "rv", k }, { on: !!r[k] });
  return `<section class="card"><h2>Weekly review · week of ${shortDate(wk)}</h2>
    <ul class="small" style="padding-left:18px"><li>Average weight: <strong>${avgW ? avgW.toFixed(1) + " lb" : "no weigh-ins"}</strong> (${pts.length} reading${pts.length === 1 ? "" : "s"})</li>
    <li>Nutrition: ${dl ? `${dl} day(s) logged, avg ${nf(cal / dl)} kcal (${Math.round((100 * cal) / dl / S.profile.calorieTarget)}% of target), ${nf(pro / dl)} g protein` : "no meals logged"}</li>
    <li>Training: ${ad.scheduled ? `${ad.completed} of ${ad.scheduled} scheduled workouts done` : "no scheduled workouts elapsed yet"}</li>
    <li>Pain: logged on <strong>${painDays}</strong> of ${painLoggedDays} checked-in day${painLoggedDays === 1 ? "" : "s"}</li></ul>
    <div class="alert ${adv.action === "wait" || adv.action === "keep" ? "info" : ""}"><strong>Calorie guide:</strong> ${esc(adv.text)}${adv.waistUp ? " Waist measurement went up since last review." : ""}<div class="muted small">Suggestion only — you choose below. Starting calories were an estimate.</div></div>
    <div class="stack">${chk("rvWeight", "Reviewed weekly average weight")}${chk("rvNutrition", "Reviewed nutrition adherence")}${chk("rvTraining", "Reviewed training completion")}${chk("rvSymptoms", "Reviewed elbow and neck symptom trend")}</div>
    <h3>Next-week calorie target</h3><div class="chips" role="group" aria-label="Calorie adjustment">${L.REVIEW_CALORIE_OPTIONS.map((o) => btn(o === "Keep" ? o : `${o} kcal/day`, { a: "rvpick", k: "calorieAdjustment", v: o }, { on: r.calorieAdjustment === o })).join("")}</div>
    <h3>Training status</h3><div class="chips" role="group" aria-label="Training status">${L.REVIEW_TRAINING_OPTIONS.map((o) => btn(o, { a: "rvpick", k: "trainingDecision", v: o }, { on: r.trainingDecision === o })).join("")}</div>
    <h3 class="center">Waist (inches, optional)</h3><div class="bignum">${waist.toFixed(2)}<small> in</small></div>
    <div class="grid-btns" style="--n:4">${[-1, -0.25, 0.25, 1].map((v) => btn(`${v > 0 ? "+" : "−"}${Math.abs(v)}`, { a: "waist", v })).join("")}</div>
    ${btn(r.waistIn === waist ? "Waist logged ✓" : "Log waist", { a: "waistlog" }, { cls: "primary block" })}
    <p class="muted small">The starting value is a placeholder — step to your measurement.</p></section>`;
}

const DAYSTATE = { done: ["✓", "Workout done"], partial: ["◐", "Partly done"], skipped: ["⊘", "Skipped"], missed: ["✕", "Missed (nothing logged)"], pending: ["…", "Today, not started"] };
function workoutLog(S, ui) {
  const days = Array.from({ length: 28 }, (_, i) => L.addDays(ui.date, i - 27)), today = L.ymd();
  const st = days.map((d) => L.workoutDayStatus(S, d, today));
  const c = L.workoutDayCounts(S, days[0], ui.date, today);
  const cells = days.map((d, i) => { const [g, w] = DAYSTATE[st[i]] || ["·", "Rest or not scheduled"]; return `<li class="pcell w-${st[i] || "off"}" aria-label="${shortDate(d)}: ${w}"><span class="pdot" aria-hidden="true">${g}</span><span class="small muted">${shortDate(d).replace(/^\S+\s/, "")}</span></li>`; }).join("");
  const gaps = L.exerciseGaps(S, days[0], ui.date, today).slice(0, 8);
  const gapRows = gaps.map((r) => `<li><strong>${esc(r.name)}</strong> <span class="muted small">${r.done} of ${r.planned} sets done${r.skips ? ` · skipped ${r.skips}×` : ""}${r.dropped > r.skips ? ` · not started in ${r.dropped - r.skips} other session${r.dropped - r.skips === 1 ? "" : "s"}` : ""} · ${r.sessions} planned</span></li>`).join("");
  return `<h3>Workout log, 28 days</h3><ul class="pstrip" aria-label="Workout log, last 28 days">${cells}</ul>
    <p class="small" role="status">✓ ${c.done} done · ◐ ${c.partial} partial · ⊘ ${c.skipped} skipped · ✕ ${c.missed} missed (nothing logged)</p>
    <h3>Exercise gaps</h3>${gapRows ? `<ul class="small gaps">${gapRows}</ul><p class="muted small">Sets planned but not done over the last 28 days, most-dropped first.</p>` : `<p class="muted small">No gaps in the last 28 days.</p>`}`;
}

export function progressView(S, ui) {
  const end = ui.date;
  const wDays = Array.from({ length: 28 }, (_, i) => L.addDays(end, i - 27));
  const avgSeries = L.weightAvgSeries(S, wDays[0], end), avgMap = Object.fromEntries(avgSeries.map((p) => [p.date, p.avg]));
  const raw = wDays.map((d) => L.getDay(S, d).weight?.lb ?? null), avg = wDays.map((d) => avgMap[d] ?? null), ms = wDays.map((d) => L.milestoneAt(S, d));
  const all = [...raw, ...avg, ...ms].filter((v) => v != null);
  const weightChart = lineChart({
    title: "Body weight, 28 days (lb)", labels: wDays.map(shortDate), yMin: Math.floor(Math.min(...all, S.profile.startingWeight) - 1), yMax: Math.ceil(Math.max(...all, S.profile.startingWeight) + 1), yLabel: "lb",
    summary: avgSeries.length ? `Latest 7-day average ${avgSeries[avgSeries.length - 1].avg.toFixed(1)} lb across ${raw.filter((v) => v != null).length} readings.` : "No weigh-ins in this window.",
    series: [{ name: "Daily weigh-in", cls: "s3", marker: "circle", line: false, points: raw }, { name: "7-day average", cls: "s1", marker: "none", points: avg }, { name: "Illustrative milestone path (not a requirement)", cls: "s2", dash: true, marker: "none", points: ms }],
  });
  const d14 = Array.from({ length: 14 }, (_, i) => L.addDays(end, i - 13));
  const tots = d14.map((d) => (L.getDay(S, d).meals || L.getDay(S, d).boosters ? L.mealTotals(S, d) : null));
  const sum = (arr, k) => { const v = arr.filter(Boolean); return v.length ? `Average ${Math.round(v.reduce((a, t) => a + t[k], 0) / v.length)} over ${v.length} logged day(s).` : "Nothing logged."; };
  const calChart = barChart({ title: "Calories (14 days)", labels: d14.map(shortDate), values: tots.map((t) => t?.calories ?? null), target: S.profile.calorieTarget, summary: sum(tots, "calories"), yLabel: "kcal" });
  const proChart = barChart({ title: "Protein (14 days)", labels: d14.map(shortDate), values: tots.map((t) => t?.protein ?? null), target: S.profile.proteinTarget, summary: sum(tots, "protein"), unit: " g", yLabel: "g" });
  const weeks = Array.from({ length: 8 }, (_, i) => L.addDays(L.weekStartOf(end), (i - 7) * 7));
  const adh = weeks.map((w) => L.adherence(S, w, L.addDays(w, 6), L.ymd()));
  const adhChart = barChart({ title: "Workout adherence by week (%)", labels: weeks.map(shortDate), values: adh.map((a) => a.pct), yMax: 100, unit: "%", yLabel: "%", summary: "Counts only scheduled workout days; rest and walk days are excluded. Weeks with none scheduled are blank." });
  return `<section class="card"><h2>Weight</h2>${weightChart}<p class="muted small">A missed milestone isn't a failure — day-to-day weight swings by 1–2 lb. Watch the average.</p></section>
    <section class="card"><h2>Food</h2>${calChart}${proChart}</section>
    <section class="card"><h2>Training</h2>${adhChart}${workoutLog(S, ui)}</section>
    <section class="card"><h2>Pain trend</h2>${painTrend(S, ui)}</section>
    ${reviewCard(S, ui)}`;
}

// ---------- Settings ----------

const stepper = (label, field, val, step, unit = "") => `<div class="row between" style="margin:6px 0"><span>${label}: <strong>${val}${unit}</strong></span><span class="row">${btn("−", { a: "pstep", f: field, v: -step }, { aria: `Decrease ${label}` })}${btn("+", { a: "pstep", f: field, v: step }, { aria: `Increase ${label}` })}</span></div>`;

export function settings(S, ui) {
  const presets = S.mealPresets.map((p) => `<details class="card" style="margin:8px 0"><summary><strong>${esc(p.label)}</strong>&nbsp;<span class="muted">${esc(L.presetSlots(p).map((id) => L.SLOTS.find((x) => x.id === id)?.label).filter(Boolean).join(" / "))} · ${nf(p.calories)} kcal · ${nf(p.protein)} g</span></summary>
    <label class="field">Name<input type="text" data-c="preset" data-id="${esc(p.id)}" data-f="label" value="${esc(p.label)}"></label>
    <label class="field">Meal slot<select data-c="preset" data-id="${esc(p.id)}" data-f="slot">${L.SLOTS.map((s) => `<option value="${s.id}"${s.id === p.slot ? " selected" : ""}>${s.label}</option>`).join("")}</select></label>
    <label class="field">Calories<input type="number" inputmode="numeric" data-c="preset" data-id="${esc(p.id)}" data-f="calories" value="${p.calories}"></label>
    <label class="field">Protein (g)<input type="number" inputmode="numeric" data-c="preset" data-id="${esc(p.id)}" data-f="protein" value="${p.protein}"></label>
    <label class="field">What's in it (plain words)<input type="text" data-c="preset" data-id="${esc(p.id)}" data-f="ingredients" value="${esc(p.ingredients)}"></label>
    <label class="field">Amounts (optional)<input type="text" data-c="preset" data-id="${esc(p.id)}" data-f="amounts" value="${esc(p.amounts || "")}"></label>
    ${btn("Delete preset", { a: "rmpreset", id: p.id }, { cls: "danger", disabled: L.presetSlots(p).some((sl) => S.mealPresets.filter((x) => L.inSlot(x, sl)).length < 2) })}</details>`).join("");
  const boosters = S.boosters.map((b) => `<div style="margin:8px 0"><strong>+${b.calories} kcal booster</strong> ${b.foods.trim() ? "" : "· <span class=\"s-partial\">unassigned (adds nothing)</span>"}
    <div class="chips" role="group" aria-label="Suggested foods for +${b.calories}">${(L.BOOSTER_SUGGESTIONS[b.id] || []).map((s) => btn(esc(s.foods), { a: "bsuggest", id: b.id, foods: s.foods, p: s.protein }, { on: b.foods === s.foods })).join("")}</div>
    <label class="field">Foods (type your own)<input type="text" data-c="booster" data-id="${esc(b.id)}" data-f="foods" value="${esc(b.foods)}"></label>
    <label class="field">Protein (g)<input type="number" inputmode="numeric" data-c="booster" data-id="${esc(b.id)}" data-f="protein" value="${b.protein || 0}"></label></div>`).join("");
  const perm = typeof Notification === "undefined" ? "unsupported" : Notification.permission;
  const reminders = L.REMINDER_CATEGORIES.map((c) => `<h3>${c.label}</h3>${btn(S.reminderCategories[c.id] !== false ? "Category on" : "Category off", { a: "rcat", id: c.id }, { on: S.reminderCategories[c.id] !== false })}
    ${S.reminders.filter((r) => r.category === c.id).map((r) => `<div class="row" style="margin:6px 0"><label style="flex:1">${esc(r.label)} <span class="muted small">${r.weekdays.length === 7 ? "daily" : r.weekdays.map((d) => L.WEEKDAYS[d].slice(0, 3)).join(", ")}</span></label>
      <input type="time" value="${r.time}" data-c="rtime" data-id="${r.id}" aria-label="${esc(r.label)} time">
      <select data-c="rsnooze" data-id="${r.id}" aria-label="Snooze length">${[15, 30, 60].map((m) => `<option value="${m}"${r.snoozeMinutes === m ? " selected" : ""}>snooze ${m}m</option>`).join("")}</select>
      ${btn(r.enabled ? "On" : "Off", { a: "ron", id: r.id }, { on: r.enabled, aria: `${r.label} reminder` })}</div>`).join("")}`).join("");
  return `<section class="card"><h2>Targets</h2>
    ${stepper("Calories / day", "calorieTarget", S.profile.calorieTarget, 50, " kcal")}${stepper("Protein / day", "proteinTarget", S.profile.proteinTarget, 5, " g")}
    ${stepper("Starting weight", "startingWeight", S.profile.startingWeight, 0.5, " lb")}${stepper("Goal weight", "goalWeight", S.profile.goalWeight, 0.5, " lb")}
    <label class="field">Program start date<input type="date" data-c="start" value="${S.profile.startDate}"></label>
    <p class="muted small">Timezone: ${esc(S.profile.timezone)}. Start/goal weights are scale-weight targets, not lean mass. Calorie targets are estimates.</p></section>
  <section class="card"><h2>Meal library</h2><p class="muted small">Meals shown in each slot's dropdown. Estimates: edit to match your brands and portions. Changing one doesn't rewrite meals you've already logged.</p><details><summary><strong>All meals (${S.mealPresets.length})</strong></summary>${presets}</details>
    <h3>Quick add from ideas</h3><p class="muted small">Pick the meal slot, then tap an idea to add it with a rough calorie and protein estimate. Swap it in from the meal card.</p>
    <div class="chips" role="group" aria-label="Meal ideas">${L.MEAL_IDEAS.map((m, i) => btn(`${esc(m.name)} · ${m.calories} kcal`, { a: "addidea", i })).join("")}</div>
    <div class="row" style="margin-top:8px"><label class="small muted" for="newslot">New preset for</label><select id="newslot">${L.SLOTS.map((s) => `<option value="${s.id}">${s.label}</option>`).join("")}</select>${btn("Add preset", { a: "addpreset" })}</div></section>
  <section class="card"><h2>Calorie boosters</h2>${boosters}</section>
  <section class="card"><h2>Reminders</h2>
    <div class="alert info small"><strong>Heads-up:</strong> a web app can only remind you while it's open or running in the background — it can't wake a closed app. Reminders never log anything; ignoring or skipping one leaves your day untouched.</div>
    <div class="row"><span>Notifications: <strong>${perm}</strong></span>${perm === "default" ? btn("Enable notifications", { a: "notifyperm" }) : ""}</div>${reminders}</section>
  <section class="card"><h2>Your data</h2><p class="muted small">Stored only on this device (offline-first). Export a backup occasionally — clearing site data deletes it.</p>
    <div class="row">${btn("Export JSON", { a: "exportjson" })}${btn("Export CSV", { a: "exportcsv" })}<label class="row"><span class="small muted">Import JSON</span><input type="file" accept="application/json,.json" data-c="import"></label></div>
    <div class="row" style="margin-top:8px">${btn(`Delete ${dateLabel(ui.date)}`, { a: "delday" }, { cls: "danger" })}${btn("Delete ALL data", { a: "delall" }, { cls: "danger" })}</div>
    <div class="row" style="margin-top:8px">${btn("Restart from today", { a: "restart" })}</div><p class="muted small">Restart clears everything logged and sets today as day one, keeping your meals, reminders and settings. You can undo it right after.</p></section>
  <p class="muted small" style="padding:0 4px">Medical note: this tracker supports routines and symptom awareness, not diagnosis or treatment. Seek clinical assessment for persistent deep anterior elbow pain and recurrent electric/locking neck symptoms, especially before loading the elbow or returning to golf.</p>`;
}
