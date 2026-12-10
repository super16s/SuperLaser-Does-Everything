// Pure data + calculation helpers for the fitness tracker. No DOM, no storage:
// everything here takes state in and returns values out so it can be unit-tested
// in Node (tests/tracker.test.mjs) and reused by the UI unchanged.

// ---------- Templates (never mutated by daily logging) ----------

export const SLOTS = [
  { id: "breakfast", label: "Breakfast", section: "Morning" },
  { id: "snack1", label: "Morning snack", section: "Morning" },
  { id: "lunch", label: "Lunch", section: "Midday" },
  { id: "shake", label: "Afternoon shake", section: "Afternoon / evening" },
  { id: "dinner", label: "Dinner", section: "Afternoon / evening" },
  { id: "snack", label: "Evening snack", section: "Afternoon / evening" },
];
export const PRAYERS = [
  { id: "morning", label: "Upon Awakening" },
  { id: "evening", label: "Retiring at Night" },
];

// Meal library: one portion each, calories/protein from published nutrition databases (USDA-derived
// listings, brand and recipe sites). Sources disagree a lot, so each entry uses the middle of the range
// found and says what it assumes. Use the 1.5× / 2× chips (or Settings) to match your plate.
const SNACKS = ["snack1", "shake", "snack"];
const meal = (id, slot, label, calories, protein, ingredients, amounts, extra = {}) => ({ id, slot, label, calories, protein, ingredients, amounts, isDefault: false, ...extra });
export const DEFAULT_PRESETS = [
  // Breakfast
  meal("bf-bec", "breakfast", "Bacon, egg and cheese sandwich", 500, 25, "Bacon, egg, cheese, bread", "Sources: 450–550 kcal, 20–30 g protein. Varies with the bread, cheese and bacon.", { defaultFor: ["breakfast"] }),
  meal("bf-oats", "breakfast", "Oatmeal, banana and yogurt", 385, 24, "Oatmeal, banana, Greek yogurt", "1 cup cooked oatmeal (about 150 kcal), 1 medium banana (105), 3/4 cup Greek yogurt (130)."),
  meal("bf-eggsbeef", "breakfast", "Eggs and beef", 510, 44, "Eggs, ground beef", "3 eggs (about 225 kcal) and 4 oz cooked 85% lean ground beef (about 285). Cooked-weight figures run 270–300 kcal."),
  meal("bf-taco", "breakfast", "Breakfast tacos (2)", 720, 38, "Tortilla, meat, eggs, cheese", "Sources: 320–400 kcal and 15–21 g protein per taco. Two tacos."),
  // Lunch
  meal("ln-chickrice", "lunch", "Chicken and rice", 550, 48, "Chicken, rice, vegetables", "5 oz cooked chicken breast (about 210 kcal, 42 g protein) and 1.5 cups cooked rice (about 330 kcal, 6 g).", { defaultFor: ["lunch"] }),
  meal("ln-chickpasta", "lunch", "Chicken and pasta", 630, 54, "Chicken, pasta, sauce", "5 oz cooked chicken breast, 1.5 cups cooked pasta (about 225 kcal per cup) and a little sauce or oil."),
  meal("ln-meatpasta", "lunch", "Pasta with meat sauce", 650, 34, "Pasta, ground beef, tomato sauce", "Estimated from parts: 1.5 cups cooked pasta, 3 oz ground beef, sauce. Prepared-entrée listings are much smaller (about 255 kcal)."),
  meal("ln-soup", "lunch", "Chicken soup", 250, 18, "Chicken, noodles, broth, vegetables", "One restaurant or canned bowl: 200–275 kcal, 14–23 g protein. Pair it with bread or double the portion."),
  meal("ln-turkeysand", "lunch", "Turkey sandwich", 360, 29, "Turkey, bread, cheese, lettuce, tomato", "Sources: 308–389 kcal, 28–40 g protein; the USDA-based example is 360 kcal and 29 g."),
  meal("ln-salad", "lunch", "Grilled chicken salad", 380, 35, "Grilled chicken, greens, dressing", "Sources: 220–300 kcal with light dressing, up to 580 with nuts, avocado or oil dressing. Protein 22–43 g."),
  // Snacks (the same list serves the morning, afternoon and evening snack)
  meal("sn-yogurt", "snack", "Greek yogurt", 130, 17, "Plain Greek yogurt", "3/4 cup. Nonfat is about 100 kcal and whole milk about 170; protein 13–18 g.", { slots: SNACKS, defaultFor: ["snack"] }),
  meal("sn-bpb", "snack", "Banana and peanut butter", 295, 9, "Banana, peanut butter", "1 medium banana (105 kcal) and 2 tbsp peanut butter (188 kcal, 8 g protein).", { slots: SNACKS, defaultFor: ["snack1"] }),
  meal("sn-almonds", "snack", "Almonds", 165, 6, "Almonds", "1 oz, about 23 almonds. Roasted is slightly higher (about 172 kcal).", { slots: SNACKS }),
  meal("sn-crackers", "snack", "Cheese and crackers", 230, 9, "Cheese, crackers", "1 oz cheddar (about 113 kcal) and 6 whole-wheat crackers (about 120). Protein estimated.", { slots: SNACKS }),
  meal("sn-granola", "snack", "Yogurt with no-grain granola", 280, 21, "Greek yogurt, grain-free granola", "3/4 cup Greek yogurt (130 kcal, 17 g) and 1/4 cup grain-free granola (140–160 kcal, 3–5 g).", { slots: SNACKS }),
  meal("sn-fruit", "snack", "Fruit", 80, 1, "Apple, berries or a fruit cup", "A medium apple (about 72–80 kcal) or a mixed fruit cup (about 70).", { slots: SNACKS }),
  meal("sn-veg", "snack", "Vegetables", 50, 2, "Carrots, celery, peppers", "About 1.5 cups raw. Carrots are about 50 kcal a cup, celery 14, pepper 25–30.", { slots: SNACKS }),
  { id: "shake-default", slot: "shake", label: "Plant-protein shake", calories: 530, protein: 29, defaultFor: ["shake"],
    ingredients: "Soy milk, plant protein, banana, peanut butter, oats",
    amounts: "1 cup soy milk, 1/2 scoop plant protein (pea/rice blend), 1 banana, 2 tbsp peanut butter, 1/4 cup dry oats" },
  // Dinner
  meal("dn-quesadilla", "dinner", "Chicken quesadilla", 550, 36, "Tortilla, chicken, cheese", "Home versions: 435–490 kcal, 33–45 g protein. Restaurant (Chipotle): 670 kcal, 34 g.", { defaultFor: ["dinner"] }),
  meal("dn-meatpasta", "dinner", "Pasta with meat sauce", 650, 34, "Pasta, ground beef, tomato sauce", "Estimated from parts: 1.5 cups cooked pasta, 3 oz ground beef, sauce."),
  meal("dn-salmon", "dinner", "Salmon, rice and vegetables", 560, 36, "Salmon, rice, vegetables", "5 oz cooked salmon (about 290 kcal, 30 g; sources 170–340), 1 cup rice (about 220), vegetables."),
  meal("dn-chickrice", "dinner", "Chicken and rice", 550, 48, "Chicken, rice, vegetables", "5 oz cooked chicken breast and 1.5 cups cooked rice."),
  meal("dn-chinese", "dinner", "Chinese takeout (entree and rice)", 800, 30, "Chicken entree, rice", "A restaurant entree such as General Tso's is about 300–400 kcal a piece, roughly 600 for a portion, plus 1 cup of steamed rice. Fried rice adds a lot more."),
  meal("dn-sushi", "dinner", "Sushi rolls (2 rolls)", 700, 30, "Sushi rice, fish, seaweed", "Two 8-piece rolls. California rolls run 250–420 kcal and 8–18 g protein; spicy tuna about 430 kcal and 23 g."),
  meal("dn-pizza", "dinner", "Pizza (2 slices)", 500, 22, "Pizza", "Slices run about 190–290 kcal and 8–13 g protein; two average slices."),
];

// Common foods for one-off logging on Today ("Anything else you ate"). Rough US
// estimates per the serving shown; the totals only count what you tap.
export const FOOD_GROUPS = ["Protein", "Carbs", "Fats and dairy", "Snacks and drinks", "Eating out"];
export const FOODS = [
  { id: "egg", group: "Protein", name: "Egg", serving: "1 large", calories: 70, protein: 6 },
  { id: "chicken-breast", group: "Protein", name: "Chicken breast", serving: "4 oz cooked", calories: 185, protein: 35 },
  { id: "chicken-thigh", group: "Protein", name: "Chicken thigh", serving: "4 oz cooked", calories: 210, protein: 27 },
  { id: "ground-beef", group: "Protein", name: "Ground beef", serving: "4 oz cooked", calories: 290, protein: 28 },
  { id: "steak", group: "Protein", name: "Steak", serving: "6 oz cooked", calories: 380, protein: 42 },
  { id: "salmon", group: "Protein", name: "Salmon", serving: "5 oz cooked", calories: 290, protein: 32 },
  { id: "tuna", group: "Protein", name: "Tuna", serving: "1 can", calories: 120, protein: 26 },
  { id: "turkey", group: "Protein", name: "Ground turkey", serving: "4 oz cooked", calories: 200, protein: 27 },
  { id: "rice", group: "Carbs", name: "Rice", serving: "1 cup cooked", calories: 205, protein: 4 },
  { id: "pasta", group: "Carbs", name: "Pasta", serving: "1 cup cooked", calories: 200, protein: 7 },
  { id: "potato", group: "Carbs", name: "Potato", serving: "1 medium", calories: 160, protein: 4 },
  { id: "oats", group: "Carbs", name: "Oats", serving: "1/2 cup dry", calories: 150, protein: 5 },
  { id: "bread", group: "Carbs", name: "Bread", serving: "1 slice", calories: 80, protein: 3 },
  { id: "beans", group: "Carbs", name: "Beans", serving: "1/2 cup", calories: 110, protein: 7 },
  { id: "pb", group: "Fats and dairy", name: "Peanut butter", serving: "1 tbsp", calories: 95, protein: 4 },
  { id: "olive-oil", group: "Fats and dairy", name: "Olive oil", serving: "1 tbsp", calories: 120, protein: 0 },
  { id: "avocado", group: "Fats and dairy", name: "Avocado", serving: "1/2", calories: 120, protein: 2 },
  { id: "cheese", group: "Fats and dairy", name: "Cheese", serving: "1 oz", calories: 110, protein: 7 },
  { id: "yogurt", group: "Fats and dairy", name: "Greek yogurt", serving: "3/4 cup", calories: 130, protein: 17 },
  { id: "whole-milk", group: "Fats and dairy", name: "Whole milk", serving: "1 cup", calories: 150, protein: 8 },
  { id: "soy-milk", group: "Fats and dairy", name: "Soy milk", serving: "1 cup", calories: 100, protein: 7 },
  { id: "banana", group: "Snacks and drinks", name: "Banana", serving: "1 medium", calories: 105, protein: 1 },
  { id: "apple", group: "Snacks and drinks", name: "Apple", serving: "1 medium", calories: 95, protein: 0 },
  { id: "almonds", group: "Snacks and drinks", name: "Almonds", serving: "1 oz", calories: 165, protein: 6 },
  { id: "jerky", group: "Snacks and drinks", name: "Beef jerky", serving: "1 oz", calories: 80, protein: 13 },
  { id: "protein-scoop", group: "Snacks and drinks", name: "Plant protein", serving: "1 scoop", calories: 120, protein: 24 },
  { id: "pizza", group: "Eating out", name: "Pizza", serving: "1 slice", calories: 285, protein: 12 },
  { id: "burger", group: "Eating out", name: "Burger", serving: "1 regular", calories: 500, protein: 25 },
  { id: "burrito", group: "Eating out", name: "Burrito", serving: "1 large", calories: 800, protein: 35 },
  { id: "sandwich", group: "Eating out", name: "Sandwich", serving: "1 deli", calories: 450, protein: 25 },
];
export const CUSTOM_KCAL_STEPS = [-100, -50, 50, 100];
export const CUSTOM_PROTEIN_STEPS = [-10, -5, 5, 10];

// One-tap meal ideas for the preset library. Calories/protein are rough starter
// estimates for a typical plate; edit them to match your portions.
export const MEAL_IDEAS = [
  { name: "Chicken and rice", ingredients: "Chicken, rice, vegetables", calories: 700, protein: 45 },
  { name: "Beef and eggs", ingredients: "Ground beef, eggs, toast", calories: 720, protein: 60 },
  { name: "Steak and potatoes", ingredients: "Steak, potatoes, vegetables", calories: 700, protein: 47 },
  { name: "Turkey and pasta", ingredients: "Ground turkey, pasta, tomato sauce", calories: 650, protein: 40 },
  { name: "Salmon and potatoes", ingredients: "Salmon, potatoes, olive oil, vegetables", calories: 700, protein: 38 },
  { name: "Tuna and rice", ingredients: "Tuna, rice, mayo, vegetables", calories: 600, protein: 50 },
  { name: "Burrito bowl", ingredients: "Chicken, rice, beans, cheese, salsa", calories: 750, protein: 50 },
  { name: "Eggs and oats", ingredients: "Eggs, oats, banana, peanut butter", calories: 700, protein: 33 },
  { name: "Yogurt and nuts", ingredients: "Greek yogurt, nuts, honey", calories: 300, protein: 22 },
  { name: "Peanut butter banana toast", ingredients: "Bread, peanut butter, banana", calories: 450, protein: 14 },
];

// Earlier defaults for presets that changed in later nutrition versions (v1: dairy;
// v2: full-scoop plant protein; v3: measured ingredient lists, now plain language). Used only to migrate presets the user never edited.
// Presets from before the v6 meal library; unedited copies are replaced by the library.
export const RETIRED_DEFAULTS = ["breakfast-default", "lunch-default", "dinner-default", "snack1-default", "snack-default"];
export const LEGACY_PRESETS = {
  "breakfast-default": [
    { label: "Breakfast", calories: 800, protein: 35, ingredients: "1/2 cup dry oats, 1 cup whole milk, 1 banana, 2 tbsp peanut butter, 2 eggs" },
    { label: "Breakfast", calories: 765, protein: 35, ingredients: "3/4 cup dry oats, 1 cup soy milk, 1 banana, 2 tbsp peanut butter, 2 eggs" },
    { label: "Breakfast", calories: 765, protein: 35, ingredients: "Oats, soy milk, banana, peanut butter, eggs" },
  ],
  "lunch-default": [
    { label: "Lunch", calories: 800, protein: 50, ingredients: "5 oz cooked chicken thighs, 1.5 cups cooked rice, 1/2 cup beans, vegetables" },
    { label: "Lunch", calories: 800, protein: 50, ingredients: "Chicken and rice, beans, vegetables" },
  ],
  "shake-default": [
    { label: "Weight-gain shake", calories: 530, protein: 18, ingredients: "1 cup whole milk, 1 banana, 2 tbsp peanut butter, 1/4 cup dry oats" },
    { label: "Plant-protein shake", calories: 590, protein: 41, ingredients: "1 cup soy milk, 1 scoop plant protein (pea/rice blend), 1 banana, 2 tbsp peanut butter, 1/4 cup dry oats" },
    { label: "Plant-protein shake", calories: 530, protein: 29, ingredients: "1 cup soy milk, 1/2 scoop plant protein (pea/rice blend), 1 banana, 2 tbsp peanut butter, 1/4 cup dry oats" },
  ],
  "dinner-default": [
    { label: "Dinner", calories: 650, protein: 40, ingredients: "4 oz cooked ground turkey, 2 oz dry pasta, tomato sauce, vegetables, some olive oil" },
    { label: "Dinner", calories: 650, protein: 40, ingredients: "Turkey and pasta with tomato sauce, vegetables, olive oil" },
  ],
  "snack-default": [
    { label: "Greek yogurt snack", calories: 80, protein: 12, ingredients: "1/2 cup plain Greek yogurt" },
    { label: "Greek yogurt snack", calories: 80, protein: 12, ingredients: "Plain Greek yogurt" },
  ],
  "snack1-default": [
    { label: "Morning snack", calories: 300, protein: 8, ingredients: "Banana and peanut butter" },
  ],
};

export const PORTIONS = [
  { value: 0, label: "None" },
  { value: 0.5, label: "Half" },
  { value: 1, label: "Full" },
  { value: 1.5, label: "1.5×" },
  { value: 2, label: "2×" },
];

// Boosters ship with NO foods assigned: the spec says unassigned calories must
// never be added to totals, so the user taps a suggestion (or types their own)
// in Settings before the button becomes usable. Values are rough estimates.
export const DEFAULT_BOOSTERS = [
  { id: "boost-150", calories: 150, protein: 0, foods: "" },
  { id: "boost-200", calories: 200, protein: 0, foods: "" },
];
export const BOOSTER_SUGGESTIONS = {
  "boost-150": [
    { foods: "1 cup whole milk", protein: 8 },
    { foods: "2 large eggs", protein: 12 },
    { foods: "1.5 tbsp peanut butter", protein: 6 },
  ],
  "boost-200": [
    { foods: "2 tbsp peanut butter", protein: 7 },
    { foods: "1 banana + 1 tbsp peanut butter", protein: 4 },
    { foods: "1/4 cup almonds", protein: 7 },
  ],
};

// weekday index: 0 = Sunday … 6 = Saturday (JS Date.getDay)
export const SCHEDULE = {
  1: { routine: "A", label: "Gym: Workout A" },
  2: { routine: "H1", label: "Home workout 1 (bodyweight + pull-up bar)" },
  3: { routine: "B", label: "Gym: Workout B" },
  4: { routine: "H2", label: "Home workout 2 (bodyweight + pull-up bar)" },
  5: { routine: "A", label: "Gym: Workout A" },
  6: { routine: "walk", label: "Easy walk / gentle mobility (optional home workout)" },
  0: { routine: "rest", label: "Rest + meal prep" },
};
export const ROUTINE_LABEL = { A: "Gym A", B: "Gym B", H1: "Home 1", H2: "Home 2", walk: "Walk", rest: "Rest" };
export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function ex(id, name, sets, reps, extra = {}) {
  return { id, name, sets, reps, phase: 1, upper: false, ...extra };
}
export const WORKOUTS = {
  // Gym days (full gym). Density lifts are chosen to spare the elbow and neck.
  A: [
    ex("g-squat", "Leg press (or goblet / safety-bar squat)", 3, "8–12", { density: true }),
    ex("g-rdl", "Romanian deadlift", 3, "8–12", { cue: "Double-overhand grip or straps. Never a mixed (one palm up) grip: that is the classic way to injure the distal biceps." }),
    ex("g-legcurl", "Seated or lying leg curl", 2, "10–15"),
    ex("g-calf", "Standing or seated calf raise", 3, "10–15"),
  ],
  B: [
    ex("g-split", "Dumbbell split squat", 3, "8–12"),
    ex("g-thrust", "Hip thrust (barbell or machine)", 3, "8–12"),
    ex("g-ext", "Leg extension", 3, "10–15", { density: true }),
    ex("b-sissy", "Sissy squats (assisted, partial range)", 2, "6–10", { cue: "Hold a post lightly with your LEFT hand only; keep the right arm relaxed and your neck neutral. Start shallow, lean back, knees travel forward. Stop if the front of the knee hurts." }),
  ],
  // Home days: bodyweight legs; the upper-body part comes from UPPER_BODY (days H1/H2).
  H1: [
    ex("a-squat", "Slow bodyweight squats", 3, "12–20"),
    ex("a-lunge", "Reverse lunges", 3, "8–12 per leg"),
    ex("a-bridge", "Glute bridges", 3, "15–20"),
    ex("a-calf", "Calf raises", 3, "20"),
    ex("a-heel", "Supine heel slides", 2, "10 per leg", { noRamp: true }),
  ],
  H2: [
    ex("b-split", "Bodyweight split squats", 3, "8–12 per leg"),
    ex("b-chair", "Slow chair squats", 3, "12"),
    ex("b-sl-bridge", "Single-leg glute bridges", 3, "8 per leg"),
    ex("b-wall", "Wall sit", 3, "30–45 sec"),
    ex("b-march", "Supine marching", 2, "12", { noRamp: true }),
  ],
};
export const ALL_EXERCISES = () => [...Object.values(WORKOUTS).flat(), ...UPPER_BODY];

// ---------- Exercise library (pick any of these for today's workout) ----------
// Where an id matches a scheduled-program exercise it is reused, so logged weights and history carry over.
// ★ marks suggestions beyond your own list. `loaded` = you log a working weight for it.
export const EXERCISE_GROUPS = ["Chest", "Back", "Shoulders", "Arms", "Legs", "Core"];
const lib = (id, name, group, sets, reps, loaded, star = false, cue = "") => ({ id, name, group, sets, reps, loaded, star, cue, phase: 1, upper: group !== "Legs" && group !== "Core", lib: true });
export const LIBRARY = [
  lib("u-bench", "Flat bench press", "Chest", 3, "8–12", true),
  lib("x-incline-bench", "Incline bench press", "Chest", 3, "8–12", true),
  lib("x-decline-bench", "Decline bench press", "Chest", 3, "8–12", true),
  lib("x-db-press", "Dumbbell press", "Chest", 3, "8–12", true),
  lib("x-seated-fly", "Seated flys (pec deck)", "Chest", 3, "12–15", true),
  lib("u-fly", "Cable flys", "Chest", 3, "12–15", true),
  lib("x-db-fly", "Dumbbell flys", "Chest", 3, "10–15", true),
  lib("x-pushup", "Push-ups", "Chest", 3, "10–20", false, true),
  lib("x-dips", "Dips (assisted if needed)", "Chest", 3, "8–12", false, true),
  lib("h-pullup", "Pull ups", "Back", 3, "5–10", false),
  lib("u-pulldown", "Lat pulldown", "Back", 3, "8–12", true),
  lib("x-machine-row", "Seated machine row", "Back", 3, "8–12", true),
  lib("x-cable-row", "Seated cable row", "Back", 3, "8–12", true),
  lib("x-smith-row", "Smith row", "Back", 3, "8–12", true),
  lib("x-face-pull", "Face pulls", "Back", 3, "12–20", true),
  lib("x-db-row", "One-arm dumbbell row", "Back", 3, "8–12", true, true),
  lib("x-backext", "Back extension", "Back", 3, "10–15", false, true),
  lib("x-military", "Military press", "Shoulders", 3, "6–10", true),
  lib("u-lat-raise", "Lateral raises", "Shoulders", 3, "12–15", true),
  lib("u-rear", "Delt flys (rear delt)", "Shoulders", 3, "12–15", true),
  lib("x-db-shrug", "Dumbbell shrugs", "Shoulders", 3, "10–15", true),
  lib("u-ohp", "Dumbbell shoulder press", "Shoulders", 3, "8–10", true, true),
  lib("x-front-raise", "Front raises", "Shoulders", 2, "12–15", true, true),
  lib("x-db-curl", "Dumbbell curls", "Arms", 3, "8–12", true),
  lib("x-bb-curl", "Barbell curls", "Arms", 3, "8–12", true),
  lib("u-tri", "Tricep push downs", "Arms", 3, "10–15", true),
  lib("x-hammer", "Hammer curls", "Arms", 3, "8–12", true, true),
  lib("x-incline-curl", "Incline dumbbell curls", "Arms", 3, "10–12", true, true),
  lib("x-preacher", "Preacher curls (EZ bar)", "Arms", 3, "8–12", true, true),
  lib("x-cable-curl", "Cable curls", "Arms", 3, "10–15", true, true),
  lib("u-tri-oh", "Overhead triceps extension", "Arms", 3, "10–15", true, true),
  lib("x-skull", "Skull crushers (EZ bar)", "Arms", 3, "8–12", true, true),
  lib("x-cg-bench", "Close-grip bench press", "Arms", 3, "8–10", true, true),
  lib("x-kickback", "Triceps kickbacks", "Arms", 3, "12–15", true, true),
  lib("x-wrist-curl", "Wrist curls", "Arms", 3, "15–20", true, true),
  lib("x-reverse-curl", "Reverse curls", "Arms", 3, "10–12", true, true),
  lib("x-leg-press", "Leg press", "Legs", 3, "8–12", true),
  lib("x-squat", "Squats", "Legs", 3, "6–10", true),
  lib("b-sissy", "Sissy squats", "Legs", 2, "6–10", false, false, "Hold a post lightly; start shallow and lean back."),
  lib("g-calf", "Calf raises", "Legs", 3, "10–15", true),
  lib("g-legcurl", "Leg curl", "Legs", 3, "10–15", true, true),
  lib("g-ext", "Leg extension", "Legs", 3, "10–15", true, true),
  lib("g-rdl", "Romanian deadlift", "Legs", 3, "8–12", true, true),
  lib("g-thrust", "Hip thrust", "Legs", 3, "8–12", true, true),
  lib("x-lunge", "Walking lunges", "Legs", 3, "10 per leg", true, true),
  lib("x-hack", "Hack squat", "Legs", 3, "8–12", true, true),
  lib("x-plank", "Plank", "Core", 3, "30–60 sec", false, true),
  lib("x-side-plank", "Side plank", "Core", 2, "30 sec per side", false, true),
  lib("x-cable-crunch", "Cable crunch", "Core", 3, "12–15", true, true),
  lib("x-hang-knee", "Hanging knee raises", "Core", 3, "10–15", false, true),
  lib("x-hang-leg", "Hanging leg raises", "Core", 3, "8–12", false, true),
  lib("x-ab-wheel", "Ab wheel rollout", "Core", 3, "8–12", false, true),
  lib("x-pallof", "Pallof press", "Core", 3, "10 per side", true, true),
  lib("x-dead-bug", "Dead bugs", "Core", 3, "10 per side", false, true),
  lib("x-bird-dog", "Bird dogs", "Core", 2, "10 per side", false, true),
  lib("x-russian", "Russian twists", "Core", 3, "20", true, true),
];
export const exerciseDef = (id) => LIBRARY.find((e) => e.id === id) || ALL_EXERCISES().find((e) => e.id === id) || null;

// Set/rep numbers are placeholders for a clinician to overwrite, not prescriptions.
// Full-gym upper-body list. No curls and no underhand pulling, by design.
export const UPPER_BODY = [
  ex("u-wall-push", "Wall push-ups", 2, "8–12", { phase: 1, upper: true, days: ["H1", "H2"] }),
  ex("u-incline-push", "Incline push-ups", 2, "6–10", { phase: 1, upper: true, days: ["H1", "H2"] }),
  ex("u-push", "Standard push-ups", 3, "6–12", { phase: 1, upper: true, days: ["H1", "H2"] }),
  // Home pull-up-bar ladder. Overhand or neutral grip only: no chin-ups, no slow negatives.
  ex("h-hang", "Dead hangs (overhand or neutral grip)", 2, "20–30 sec", { phase: 1, upper: true, days: ["H1", "H2"], noRamp: true }),
  ex("h-scap", "Scapular pull-ups (shoulder blades only, elbows stay straight)", 2, "8–12", { phase: 1, upper: true, days: ["H1", "H2"] }),
  ex("h-assist", "Band-assisted pull-ups (overhand or neutral grip)", 2, "4–8", { phase: 1, upper: true, days: ["H1", "H2"] }),
  ex("h-pullup", "Pull-ups (overhand or neutral grip, no chin-ups)", 2, "3–8", { phase: 1, upper: true, days: ["H1", "H2"] }),
  // Home push accessories
  ex("h-close", "Close-grip push-ups (triceps)", 2, "6–12", { phase: 1, upper: true, days: ["H1"] }),
  ex("h-pike", "Pike push-ups (shoulders; stop if neck/traps complain)", 2, "5–10", { phase: 1, upper: true, days: ["H2"] }),
  // Workout A (Mon, Fri)
  ex("u-bench", "Bench press (barbell, or dumbbells with neutral grip)", 3, "8–12", { phase: 1, upper: true, days: ["A"] }),
  ex("u-lat-raise", "Dumbbell lateral raise", 2, "12–15", { phase: 1, upper: true, days: ["A"] }),
  // Both days
  ex("u-row", "Chest-supported row (neutral grip)", 3, "8–12", { phase: 1, upper: true, days: ["A", "B"] }),
  ex("u-tri", "Triceps pushdowns (cable or band)", 2, "10–15", { phase: 1, upper: true, days: ["A", "B"] }),
  // Workout B (Wed)
  ex("u-incdb", "Incline dumbbell press (neutral grip)", 3, "8–12", { phase: 1, upper: true, days: ["B"] }),
  ex("u-pulldown", "Lat pulldown (neutral grip, never underhand)", 3, "8–12", { phase: 1, upper: true, days: ["B"] }),
  ex("u-ohp", "Seated dumbbell shoulder press (neutral grip; stop if neck/traps complain)", 2, "8–10", { phase: 1, upper: true, days: ["B"] }),
  ex("u-fly", "Cable fly or pec-deck (light, soft elbows)", 2, "12–15", { phase: 1, upper: true, days: ["B"] }),
  ex("u-rear", "Rear-delt fly (cable or machine)", 2, "12–15", { phase: 1, upper: true, days: ["B"] }),
  ex("u-tri-oh", "Overhead cable triceps extension", 2, "10–15", { phase: 1, upper: true, days: ["B"] }),
];

// Pre-session check: pain or no pain, then where. It is the "Before activity" pain check-in.
export const PAIN_WHERE = [{ id: "upper", label: "Upper body" }, { id: "lower", label: "Lower body" }];

// Progression ladders (easier → harder variants of the same movement). The shown
// variant follows state.progression (you move up with the Progress button).
export const LADDERS = { push: ["u-wall-push", "u-incline-push", "u-push"], pull: ["h-hang", "h-scap", "h-assist", "h-pullup"] };
export const LADDER_OF = Object.fromEntries(Object.entries(LADDERS).flatMap(([k, ids]) => ids.map((id) => [id, k])));
export const MAX_LOAD_LEVEL = 10;

// Session order: 1 warm-up/rehab → 2 main leg lift → 3 main upper push/pull →
// 4 secondary → 5 accessories. A density lift is moved up to 1.5 (fresh legs).
const STAGE = {
  "a-heel": 1, "b-march": 1,
  "g-squat": 2, "g-split": 2, "a-squat": 2, "b-split": 2,
  "u-wall-push": 3, "u-incline-push": 3, "u-push": 3, "u-bench": 3, "u-incdb": 3, "u-pulldown": 3, "u-ohp": 3,
  "h-hang": 3, "h-scap": 3, "h-assist": 3, "h-pullup": 3,
  "g-rdl": 4, "g-thrust": 4, "a-lunge": 4, "a-bridge": 4, "b-chair": 4, "b-sl-bridge": 4, "u-row": 4,
  "u-tri": 5, "u-tri-oh": 5, "u-lat-raise": 5, "u-fly": 5, "u-rear": 5, "h-close": 5, "h-pike": 5,
  "g-legcurl": 5, "g-ext": 5, "g-calf": 5, "a-calf": 5, "b-sissy": 5, "b-wall": 5,
};

// Exercises where you log a working weight (machines, barbells, dumbbells, cables).
export const LOADED_IDS = new Set(["g-squat", "g-rdl", "g-legcurl", "g-calf", "g-split", "g-thrust", "g-ext",
  "u-bench", "u-lat-raise", "u-row", "u-tri", "u-incdb", "u-pulldown", "u-ohp", "u-fly", "u-rear", "u-tri-oh"]);
export const LOAD_STEPS = [-25, -10, -5, -2.5, 2.5, 5, 10, 25];

export const REST_OPTIONS = [45, 60, 90, 120, 180];

export const PHASES = [
  { n: 1, name: "Protect", weeks: "1–2", plan: "Three full-body workouts per week: legs plus pushing and pulling (neutral grips, no curls). Effort stays at about 3 reps in reserve", gate: "No symptoms during or the day after training; everyday movement comfortable" },
  { n: 2, name: "Reintroduce", weeks: "3–4", plan: "Same sessions; add load in small steps (about 2 reps in reserve) and the first extra set of upper-body work", gate: "No symptoms during/next day; neck and elbow stay quiet at the new loads" },
  { n: 3, name: "Build", weeks: "5–8", plan: "Three full-body sessions; gradual incline push-ups, light rows and harder leg work", gate: "Consistent comfortable motion and loading" },
  { n: 4, name: "Progress", weeks: "9–13", plan: "Three progressive full-body sessions; optional fourth short session; add load/reps gradually", gate: "No recurrence of elbow or neck pain" },
];

export const SLEEP_BANDS = [
  { id: "lt5", label: "<5 h" }, { id: "5-6", label: "5–6 h" }, { id: "6-7", label: "6–7 h" },
  { id: "7-8", label: "7–8 h" }, { id: "8-9", label: "8–9 h" }, { id: "gt9", label: "9+ h" },
];
export const SLEEP_ON_TARGET = ["7-8", "8-9", "gt9"];

export const YOGA_STAGES = [
  { id: "constructive", label: "Constructive rest, lying on back", minutes: 2 },
  { id: "knee", label: "Gentle knee-to-chest", minutes: 2 },
  { id: "figure4", label: "Reclined figure-four stretch", minutes: 2 },
  { id: "savasana", label: "Supported savasana", minutes: 2 },
  { id: "meditation", label: "Quiet breath-focused meditation", minutes: 4 },
];

export const PAIN = {
  times: [
    { id: "morning", label: "Morning" }, { id: "evening", label: "Evening" },
    { id: "before", label: "Before activity" }, { id: "after", label: "After activity" },
  ],
};

// section → rendering group. derive tells the UI where the real control lives.
export const CHECKLIST = [
  // Morning (same order as the Today screen)
  { id: "prayer-am", section: "Morning", label: "Upon Awakening", derive: { type: "prayer", which: "morning" } },
  { id: "weigh", section: "Morning", label: "Weigh-in", derive: { type: "weight" } },
  { id: "sleep", section: "Morning", label: "Sleep", derive: { type: "sleep" } },
  { id: "m-breakfast", section: "Morning", label: "Breakfast", derive: { type: "meal", slot: "breakfast" } },
  { id: "m-snack1", section: "Morning", label: "Morning snack", derive: { type: "meal", slot: "snack1" } },
  { id: "creatine", section: "Morning", label: "Creatine (3–5 g)", derive: { type: "manual" } },
  { id: "liver", section: "Morning", label: "Liver capsules", derive: { type: "manual" } },
  { id: "pain-am", section: "Morning", label: "Morning pain check", derive: { type: "pain", tod: "morning" } },
  { id: "m-lunch", section: "Midday", label: "Lunch", derive: { type: "meal", slot: "lunch" } },
  { id: "water1", section: "Midday", label: "Water check 1", derive: { type: "hydration", n: 1 } },
  { id: "workout", section: "Midday", label: "Workout", derive: { type: "workout" }, scheduledOnly: true },
  { id: "m-shake", section: "Afternoon / evening", label: "Afternoon shake", derive: { type: "meal", slot: "shake" } },
  { id: "m-dinner", section: "Afternoon / evening", label: "Dinner", derive: { type: "meal", slot: "dinner" } },
  { id: "m-snack", section: "Afternoon / evening", label: "Evening snack", derive: { type: "meal", slot: "snack" } },
  { id: "water2", section: "Afternoon / evening", label: "Water check 2", derive: { type: "hydration", n: 2 } },
  { id: "yoga", section: "Afternoon / evening", label: "Evening yoga (8 min)", derive: { type: "yoga" } },
  { id: "meditation", section: "Afternoon / evening", label: "Meditation (4 min)", derive: { type: "meditation" } },
  { id: "pain-pm", section: "Afternoon / evening", label: "Evening pain check", derive: { type: "pain", tod: "evening" } },
  { id: "sleep-plan", section: "Afternoon / evening", label: "Sleep plan", derive: { type: "manual" } },
  { id: "prayer-pm", section: "Afternoon / evening", label: "Retiring at Night", derive: { type: "prayer", which: "evening" } },
];
export const CHECK_STATUSES = [
  { id: "done", label: "Done" }, { id: "partial", label: "Partial" },
  { id: "skipped", label: "Skipped" }, { id: "substituted", label: "Substituted" },
];

export const GROCERIES = ["Eggs", "Unsweetened soy milk", "Oats", "Bananas", "Peanut butter", "Chicken thighs",
  "Ground turkey (or lower-cost equivalent)", "Rice", "Beans", "Pasta", "Tomato sauce", "Frozen vegetables",
  "Plain Greek yogurt", "Olive oil / pantry staples", "Restock when low: plant protein, creatine, liver capsules"];
export const MEAL_PREP = ["Cook batch protein", "Cook rice / pasta", "Portion lunches",
  "Prepare shake ingredients", "Check groceries for next 3–4 days"];

export const REVIEW_CALORIE_OPTIONS = ["Keep", "+150", "+200", "-100", "-200"];
export const REVIEW_TRAINING_OPTIONS = ["Maintain", "Progress", "Deload", "Seek evaluation"];

// Illustrative only — start 159, week 13 ~174. Never framed as pass/fail.
export const MILESTONES = [[0, 159], [2, 161], [4, 163.5], [6, 165.5], [8, 168], [10, 170.5], [13, 174]];

export function defaultReminders() {
  const mk = (id, category, label, time, weekdays) => ({ id, category, label, time, weekdays, enabled: true, snoozeMinutes: 15 });
  const all = [0, 1, 2, 3, 4, 5, 6];
  return [
    mk("weigh", "weighin", "Morning weigh-in", "07:15", all),
    mk("meal-breakfast", "meal", "Breakfast", "07:30", all),
    mk("meal-snack1", "meal", "Morning snack", "10:00", all),
    mk("meal-lunch", "meal", "Lunch", "12:30", all),
    mk("meal-shake", "meal", "Weight-gain shake", "15:30", all),
    mk("meal-dinner", "meal", "Dinner", "18:30", all),
    mk("meal-snack", "meal", "Greek yogurt snack", "20:30", all),
    mk("wk-mon", "workout", "Gym: Workout A", "17:30", [1]),
    mk("wk-tue", "workout", "Home workout 1", "17:30", [2]),
    mk("wk-wed", "workout", "Gym: Workout B", "17:30", [3]),
    mk("wk-thu", "workout", "Home workout 2", "17:30", [4]),
    mk("wk-fri", "workout", "Gym: Workout A", "17:30", [5]),
    mk("wk-sat", "workout", "Easy walk / gentle mobility", "10:00", [6]),
    mk("wk-sun", "workout", "Rest + meal prep", "16:00", [0]),
    mk("evening", "evening", "Evening yoga + meditation", "21:00", all),
  ];
}
export const REMINDER_CATEGORIES = [
  { id: "weighin", label: "Weigh-in" }, { id: "meal", label: "Meals" },
  { id: "workout", label: "Workout / walk" }, { id: "evening", label: "Yoga + meditation" },
];

// ---------- Dates ----------

const pad = (n) => String(n).padStart(2, "0");
export const ymd = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseYmd = (s) => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d, 12); };
export function addDays(s, n) { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); }
export const weekdayOf = (s) => parseYmd(s).getDay();
export const diffDays = (a, b) => Math.round((parseYmd(a) - parseYmd(b)) / 86400000);
export function weekStartOf(s) { const wd = weekdayOf(s); return addDays(s, -((wd + 6) % 7)); } // Monday
export const localTz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch { return "UTC"; } };
export const stamp = (now = new Date()) => ({ loggedAt: now.toISOString(), tz: localTz() });

// ---------- State access ----------

const EMPTY_DAY = Object.freeze({});
export const getDay = (state, date) => state.days[date] || EMPTY_DAY;
export const presetById = (state, id) => state.mealPresets.find((p) => p.id === id);
// A preset can serve several slots (the snack list serves all three snack slots).
export const presetSlots = (p) => [...new Set([p.slot, ...(p.slots || [])])];
export const inSlot = (p, slot) => p.slot === slot || (p.slots || []).includes(slot);
// Which meal a slot shows: today's pick, else the last one you chose for that slot, else its default.
export function currentPreset(state, date, slot) {
  const pick = presetById(state, getDay(state, date).swaps?.[slot]);
  if (pick) return pick;
  const last = presetById(state, state.lastChoice?.[slot]);
  if (last && inSlot(last, slot)) return last;
  const here = state.mealPresets.filter((p) => inSlot(p, slot));
  return here.find((p) => p.defaultFor?.includes(slot)) || here.find((p) => p.isDefault !== false) || here[0];
}

// ---------- Nutrition ----------

export function mealTotals(state, date) {
  const day = getDay(state, date);
  let calories = 0, protein = 0;
  for (const m of Object.values(day.meals || {})) {
    if (!m || !(m.multiplier > 0)) continue; // skipped/None logs zero, never the preset default
    calories += m.calories * m.multiplier;
    protein += m.protein * m.multiplier;
  }
  for (const b of day.boosters || []) { calories += b.calories; protein += b.protein || 0; }
  for (const x of day.extras || []) { calories += x.calories * x.servings; protein += x.protein * x.servings; }
  return { calories: Math.round(calories), protein: Math.round(protein) };
}

// ---------- Training ----------

export function routineForDate(state, date) {
  return getDay(state, date).workout?.override || SCHEDULE[weekdayOf(date)].routine;
}
export function scheduleLabel(state, date) {
  const r = routineForDate(state, date);
  return r === "A" ? "Gym: Workout A" : r === "B" ? "Gym: Workout B" : SCHEDULE[weekdayOf(date)].label;
}
export const isLoadedRoutine = (r) => r === "A" || r === "B" || r === "H1" || r === "H2";

// Four-week wave borrowed from the strength plan: add sets for three weeks,
// then deload back to the base. Legs only: upper-body work (the injured arm/neck
// area) has no ramp and keeps its base sets every week. The wave follows the
// calendar from the start date, so it is only a set-count suggestion and never unlocks anything.
export const WAVE_LOWER = [0, 1, 2, 0];
export const BLOCK_REPS = ["12–15", "10–12", "8–10", "8–10"];
export function waveInfo(state, date) {
  const weeks = Math.max(0, Math.floor(diffDays(date, state.profile.startDate) / 7));
  const weekInBlock = weeks % 4, block = Math.floor(weeks / 4);
  const deload = weekInBlock === 3;
  return {
    weeks, weekInBlock, block, deload,
    reps: BLOCK_REPS[Math.min(block, BLOCK_REPS.length - 1)],
    rir: deload ? "3+ reps in reserve (deload: same weights, fewer sets)" : weekInBlock === 0 ? "about 3 reps in reserve" : "about 2 reps in reserve",
  };
}
// Week 3 of each block: one lower-body lift per workout becomes a density block
// (8 sets, short rest) borrowed from Gironda-style 8x8. Legs only; never upper body.
export const DENSITY_SETS = 8;
export const isDensityWeek = (state, date) => waveInfo(state, date).weekInBlock === 2;
export function setsFor(state, date, e) {
  if (e.noRamp || e.upper) return e.sets;
  if (e.density && isDensityWeek(state, date)) return DENSITY_SETS;
  return e.sets + WAVE_LOWER[waveInfo(state, date).weekInBlock];
}
// Push ladder starts at standard push-ups (you bench anyway); pull ladder starts at
// dead hangs because pull-ups are the loaded elbow-flexor movement.
export const LADDER_DEFAULT = { push: 2, pull: 0 };
export const progressLevel = (state, key) => state.progression?.[key]?.level ?? LADDER_DEFAULT[key] ?? 0;
export function shownLadderVariant(state, key) {
  const ids = LADDERS[key], i = Math.min(progressLevel(state, key), ids.length - 1);
  return { id: ids[i], i };
}
export function canProgress(state, key) {
  if (LADDERS[key]) return shownLadderVariant(state, key).i + 1 < LADDERS[key].length;
  return progressLevel(state, key) < MAX_LOAD_LEVEL;
}
// A day can carry its own plan (day.exPlan = [{ id, sets }]) built from the library; otherwise the scheduled program applies.
export function exercisesForDate(state, date) {
  const skips = getDay(state, date).exSkips || {};
  return plannedExercises(state, date).map((e) => ({ ...e, skipped: !!skips[e.id] }));
}
function plannedExercises(state, date) {
  const plan = getDay(state, date).exPlan;
  if (plan) {
    return plan.map((p) => {
      const def = exerciseDef(p.id);
      return def && { ...def, sets: p.sets ?? def.sets, loaded: typeof def.loaded === "boolean" ? def.loaded : LOADED_IDS.has(def.id), isDensity: false, progKey: def.id, level: progressLevel(state, def.id), ladder: false };
    }).filter(Boolean);
  }
  const r = routineForDate(state, date);
  if (!isLoadedRoutine(r)) return [];
  const base = WORKOUTS[r];
  const shown = new Set(Object.keys(LADDERS).map((k) => shownLadderVariant(state, k).id));
  const upper = UPPER_BODY.filter((u) => (!u.days || u.days.includes(r)) && (!LADDER_OF[u.id] || shown.has(u.id)));
  const dense = isDensityWeek(state, date);
  return [...base, ...upper]
    .map((e) => {
      const key = LADDER_OF[e.id] || e.id;
      return { ...e, loaded: LOADED_IDS.has(e.id), sets: setsFor(state, date, e), isDensity: !!(e.density && dense), progKey: key, level: LADDERS[key] ? shownLadderVariant(state, key).i : progressLevel(state, key), ladder: !!LADDERS[key] };
    })
    .map((e, i) => ({ e, i, st: e.isDensity ? 1.5 : STAGE[e.id] ?? 4 }))
    .sort((a, b) => a.st - b.st || a.i - b.i)
    .map((x) => x.e);
}
export function setKey(exId, i) { return `${exId}#${i}`; }
export function workoutProgress(state, date) {
  const exs = exercisesForDate(state, date);
  const sets = getDay(state, date).sets || {};
  let total = 0, done = 0, logged = 0;
  for (const e of exs) for (let i = 0; i < e.sets; i++) {
    total++;
    const s = sets[setKey(e.id, i)];
    if (s) logged++;
    if (s?.status === "done") done++;
  }
  return { total, done, logged };
}
// Walks (20/30/40 min) count toward the day: a walk day is just the walk (40 min =
// 100%); a home workout is 75% sets + 25% walk, so it only completes with both.
export const WALK_MINUTES = [20, 30, 40];
export const WALK_TARGET = 40;
export const HOME_WALK_SHARE = 0.25;
export const hasWalk = (routine) => routine === "walk" || routine === "H1" || routine === "H2";
export const walkMinutes = (state, date) => getDay(state, date).walk?.minutes ?? 0;
export const walkPct = (state, date) => Math.min(100, Math.round((100 * walkMinutes(state, date)) / WALK_TARGET));
export function dayProgress(state, date) {
  const r = routineForDate(state, date), p = workoutProgress(state, date);
  const walk = walkMinutes(state, date), wPct = walkPct(state, date);
  const setsPct = p.total ? (100 * p.done) / p.total : 0;
  if (r === "walk") return { pct: wPct, complete: wPct === 100, setsPct: 0, walkPct: wPct, walk };
  if (r === "H1" || r === "H2") {
    const pct = Math.round((1 - HOME_WALK_SHARE) * setsPct + HOME_WALK_SHARE * wPct);
    return { pct, complete: p.total > 0 && p.done === p.total && wPct === 100, setsPct, walkPct: wPct, walk };
  }
  return { pct: Math.round(setsPct), complete: p.total > 0 && p.done === p.total, setsPct, walkPct: 0, walk: 0 };
}
export function workoutStatus(state, date) {
  const w = getDay(state, date).workout;
  if (w?.skipped) return "skipped";
  const exs = exercisesForDate(state, date);
  if (exs.length && exs.every((e) => e.skipped)) return "skipped"; // every exercise skipped = a skipped day
  const d = dayProgress(state, date);
  if (d.complete) return "done";
  if (d.pct > 0) return "partial";
  return null;
}
// Adherence only counts scheduled loaded workouts on days that have ended (or
// today once any set is logged). Rest/walk days never lower it.
export function adherence(state, from, to, today) {
  let scheduled = 0, completed = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) {
    if (d < state.profile.startDate) continue;
    if (!isLoadedRoutine(routineForDate(state, d))) continue;
    if (d > today) continue;
    if (d === today && workoutProgress(state, d).logged === 0 && !getDay(state, d).workout?.skipped) continue;
    scheduled++;
    if (workoutStatus(state, d) === "done") completed++;
  }
  return { scheduled, completed, pct: scheduled ? Math.round((100 * completed) / scheduled) : null };
}

// Per-day workout status for tracking gaps: done / partial / skipped (you tapped Skip) / missed (a scheduled day
// that ended with nothing logged and no skip) / pending (today, nothing yet) / null (rest, walk, future, before start).
export function workoutDayStatus(state, date, today = ymd()) {
  if (date < state.profile.startDate) return null;
  const day = getDay(state, date);
  if (day.workout?.skipped) return "skipped";
  if (!isLoadedRoutine(routineForDate(state, date)) && !day.exPlan) return null;
  const st = workoutStatus(state, date);
  if (st) return st;
  return date < today ? "missed" : date === today ? "pending" : null;
}
// Counts of each status over a date range.
export function workoutDayCounts(state, from, to, today = ymd()) {
  const c = { done: 0, partial: 0, skipped: 0, missed: 0 };
  for (let d = from; d <= to; d = addDays(d, 1)) { const st = workoutDayStatus(state, d, today); if (st in c) c[st]++; }
  return c;
}
// Which exercises keep getting dropped: planned vs done sets over finished scheduled days (today counts only if skipped).
export function exerciseGaps(state, from, to, today = ymd()) {
  const map = new Map();
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const st = workoutDayStatus(state, d, today);
    if (!st || st === "pending" || (st === "partial" && d >= today)) continue;
    const day = getDay(state, d);
    const plan = day.workout?.skipped && day.workout.plan ? day.workout.plan : exercisesForDate(state, d).map((e) => ({ id: e.id, name: e.name, sets: e.sets }));
    for (const p of plan) {
      let done = 0;
      for (let i = 0; i < p.sets; i++) if (day.sets?.[setKey(p.id, i)]?.status === "done") done++;
      const r = map.get(p.id) || { id: p.id, name: p.name, planned: 0, done: 0, sessions: 0, dropped: 0, skips: 0 };
      r.planned += p.sets; r.done += done; r.sessions++; if (!done) r.dropped++; if (day.exSkips?.[p.id]) r.skips++;
      map.set(p.id, r);
    }
  }
  return [...map.values()].map((r) => ({ ...r, gap: r.planned - r.done })).filter((r) => r.gap > 0).sort((a, b) => b.gap - a.gap || b.dropped - a.dropped);
}

export function phaseForDate(state, date) {
  const week = Math.floor(diffDays(date, state.profile.startDate) / 7) + 1;
  if (week < 1) return { week, phase: PHASES[0] };
  const n = week <= 2 ? 1 : week <= 4 ? 2 : week <= 8 ? 3 : 4;
  return { week, phase: PHASES[n - 1] };
}


// ---------- Weight ----------

export function weightPoints(state, from, to) {
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const w = getDay(state, d).weight;
    if (w) out.push({ date: d, lb: w.lb });
  }
  return out;
}
export function weightAvgSeries(state, from, to) {
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const pts = weightPoints(state, addDays(d, -6), d);
    if (pts.length) out.push({ date: d, avg: pts.reduce((s, p) => s + p.lb, 0) / pts.length });
  }
  return out;
}
// Rate of change over the trailing 14 days via least-squares slope. A raw
// difference of two weekly means is dominated by day-to-day water noise
// (±1–2 lb), so the slope over all points is steadier. Needs ≥4 weigh-ins
// spanning ≥7 days; otherwise we say "not enough data" rather than guess.
export function weightRatePerWeek(state, date) {
  const pts = weightPoints(state, addDays(date, -13), date);
  if (pts.length < 4) return null;
  const x0 = diffDays(pts[0].date, date);
  const xs = pts.map((p) => diffDays(p.date, date) - x0);
  if (xs[xs.length - 1] < 7) return null;
  const n = pts.length, mx = xs.reduce((a, b) => a + b, 0) / n, my = pts.reduce((a, p) => a + p.lb, 0) / n;
  let num = 0, den = 0;
  pts.forEach((p, i) => { num += (xs[i] - mx) * (p.lb - my); den += (xs[i] - mx) ** 2; });
  return den ? (num / den) * 7 : null;
}
export function calorieAdvice(state, date) {
  const rate = weightRatePerWeek(state, date);
  const reviews = Object.keys(state.weeklyReviews).sort();
  const waists = reviews.map((k) => state.weeklyReviews[k].waistIn).filter((v) => typeof v === "number");
  const waistUp = waists.length >= 2 && waists[waists.length - 1] > waists[waists.length - 2];
  if (rate == null) return { rate: null, action: "wait", text: "Not enough weigh-ins yet (need ≥4 over ≥7 days in the last 2 weeks). Keep current calories.", waistUp };
  const r = Math.round(rate * 100) / 100;
  if (rate < 0.5) return { rate: r, action: "increase", waistUp, text: `Trend ≈ ${r.toFixed(2)} lb/week (under ~0.5). Consider +150–200 kcal/day. Starting calories were an estimate.` };
  if (rate > 1) return { rate: r, action: "decrease", waistUp, text: `Trend ≈ ${r.toFixed(2)} lb/week (over ~1).${waistUp ? " Waist is also up." : ""} Consider −100–200 kcal/day.` };
  return { rate: r, action: "keep", waistUp, text: `Trend ≈ ${r.toFixed(2)} lb/week — within the ~0.5–1 range. Keep calories.` };
}
export function milestoneAt(state, date) {
  const wk = diffDays(date, state.profile.startDate) / 7;
  if (wk < 0 || wk > 13) return null;
  const scale = state.profile.startingWeight - MILESTONES[0][1];
  for (let i = 1; i < MILESTONES.length; i++) {
    const [w1, v1] = MILESTONES[i], [w0, v0] = MILESTONES[i - 1];
    if (wk <= w1) return v0 + ((v1 - v0) * (wk - w0)) / (w1 - w0) + scale;
  }
  return null;
}

// ---------- Pain ----------

export function painRows(state, date, tod) {
  return state.pain.filter((r) => r.date === date && (!tod || r.tod === tod));
}
// A row is one check-in: { pain: true | false | null, note, skipped }. Older rows (area/severity) still read: severity > 0 = pain.
export const rowPain = (r) => (r.skipped ? null : typeof r.pain === "boolean" ? r.pain : typeof r.severity === "number" ? r.severity > 0 : null);
// The trend is only whether pain was logged: "pain", "none" (logged, no pain) or null (nothing logged).
export function painDay(state, date) {
  const v = painRows(state, date).map(rowPain).filter((x) => x !== null);
  return v.length ? (v.some(Boolean) ? "pain" : "none") : null;
}
export const painWhere = (r) => (r.where || []).map((w) => PAIN_WHERE.find((x) => x.id === w)?.label).filter(Boolean).join(" + ");
export const painNotes = (state, date) => painRows(state, date).filter((r) => !r.skipped && (r.note || r.where?.length)).map((r) => `${PAIN.times.find((t) => t.id === r.tod)?.label || r.tod}: ${[painWhere(r), r.note].filter(Boolean).join(" — ")}`);

// ---------- Checklist status ----------

export function derivedStatus(state, date, item) {
  const day = getDay(state, date);
  const d = item.derive;
  switch (d.type) {
    case "meal": { const m = day.meals?.[d.slot]; return !m ? null : m.status; }
    case "weight": return day.weight ? "done" : null;
    case "hydration": return day.hydrationChecks?.[d.n] ? "done" : null;
    case "sleep": return day.sleepBand ? "done" : null;
    case "prayer": return day.prayer?.[d.which]?.status ?? null;
    case "pain": {
      const rows = painRows(state, date, d.tod);
      if (!rows.length) return null;
      return rows.every((r) => r.skipped) ? "skipped" : "done";
    }
    case "workout": return workoutStatus(state, date);
    case "yoga": {
      const st = day.yogaStages || {};
      const first4 = YOGA_STAGES.slice(0, 4).map((s) => st[s.id]?.status);
      if (first4.every((s) => s === "done")) return "done";
      if (first4.some((s) => s === "done")) return "partial";
      return first4.every((s) => s === "skipped") ? "skipped" : null;
    }
    case "meditation": return day.meditationDone || day.yogaStages?.meditation?.status === "done" ? "done" : (day.yogaStages?.meditation?.status === "skipped" ? "skipped" : null);
    default: return null;
  }
}
export function checklistStatus(state, date, item) {
  const manual = getDay(state, date).checks?.[item.id];
  return manual?.status || derivedStatus(state, date, item);
}
export function checklistFor(state, date) {
  const r = routineForDate(state, date);
  return CHECKLIST.filter((i) => !i.scheduledOnly || isLoadedRoutine(r));
}

// ---------- Reminders ----------

const toMin = (t) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
export function reminderDate(date, time) { const d = parseYmd(date); d.setHours(0, toMin(time), 0, 0); return d; }
export function reminderActive(state, r, date) {
  return r.enabled && state.reminderCategories[r.category] !== false && r.weekdays.includes(weekdayOf(date)) && !state.reminderState.skipped[`${date}|${r.id}`];
}
export function nextReminder(state, now = new Date()) {
  let best = null;
  const today = ymd(now);
  for (let i = 0; i < 8; i++) {
    const date = addDays(today, i);
    for (const r of state.reminders) {
      if (!reminderActive(state, r, date)) continue;
      const at = reminderDate(date, r.time);
      if (at > now && (!best || at < best.at)) best = { reminder: r, at };
    }
  }
  return best;
}
export function dueReminders(state, now = new Date(), graceMin = 10) {
  const today = ymd(now);
  const due = [];
  for (const r of state.reminders) {
    if (!reminderActive(state, r, today)) continue;
    const key = `${today}|${r.id}`;
    if (state.reminderState.fired[key]) continue;
    const at = reminderDate(today, r.time);
    const age = (now - at) / 60000;
    if (age >= 0 && age <= graceMin) due.push({ key, reminder: r });
  }
  return due;
}

// ---------- Loads ----------

// Most recent logged load for an exercise strictly before `date`, and the best ever.
export function loadHistory(state, exId, date) {
  let last = null, best = null;
  for (const d of Object.keys(state.days).sort()) {
    const l = state.days[d].loads?.[exId];
    if (!l) continue;
    if (!best || l.lb > best.lb) best = { date: d, lb: l.lb };
    if (d < date) last = { date: d, lb: l.lb };
  }
  return { last, best };
}

// ---------- Guided workout ----------

// The first set (in session order) with nothing logged yet; skipped/partial count as logged.
export function nextSet(state, date) {
  const sets = getDay(state, date).sets || {};
  const exs = exercisesForDate(state, date);
  for (let xi = 0; xi < exs.length; xi++) if (!exs[xi].skipped) for (let i = 0; i < exs[xi].sets; i++) if (!sets[setKey(exs[xi].id, i)]) return { e: exs[xi], i, xi, total: exs.length };
  return null;
}
// The most recently logged set in session order (for the "Previous set" button).
export function lastLoggedSet(state, date) {
  const sets = getDay(state, date).sets || {};
  const exs = exercisesForDate(state, date);
  let last = null;
  for (const e of exs) for (let i = 0; i < e.sets; i++) if (sets[setKey(e.id, i)]) last = { e, i };
  return last;
}

// ---------- Workout export ----------

const STATUS_WORD = { done: "done", partial: "partial", skipped: "skipped" };
// Plain-text + CSV summary of one day's workout, for sharing or saving elsewhere.
export function workoutExport(state, date) {
  const routine = routineForDate(state, date);
  const day = getDay(state, date);
  const exs = exercisesForDate(state, date);
  const prog = workoutProgress(state, date);
  const { week, phase } = phaseForDate(state, date);
  const label = scheduleLabel(state, date);
  const when = parseYmd(date).toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
  const lines = [`${label} — ${when}`];
  if (isLoadedRoutine(routine)) {
    lines.push(`Week ${waveInfo(state, date).weekInBlock + 1} of 4 wave · program week ${Math.max(week, 1)} (${phase.name})`);
    lines.push(`Sets done: ${prog.done}/${prog.total}${prog.total ? ` (${Math.round((100 * prog.done) / prog.total)}%)` : ""}${day.workout?.skipped ? " · workout skipped" : ""}`);
  } else lines.push("No loaded workout scheduled.");
  const rows = [];
  if (hasWalk(routine)) {
    const wm = walkMinutes(state, date);
    lines.push(`Walk: ${wm ? `${wm} min` : "not logged"}`);
    rows.push([date, routine, "walk", `Walk (${wm || 0} min)`, 1, wm ? "done" : "not logged", "", getDay(state, date).walk?.loggedAt ?? ""]);
  }
  for (const e of exs) {
    const load = day.loads?.[e.id]?.lb;
    const marks = Array.from({ length: e.sets }, (_, i) => {
      const st = day.sets?.[setKey(e.id, i)];
      rows.push([date, routine, e.id, e.name, i + 1, st ? STATUS_WORD[st.status] || st.status : "not logged", load ?? "", st?.loggedAt ?? ""]);
      return `${i + 1}:${st ? STATUS_WORD[st.status] || st.status : "—"}`;
    });
    lines.push("", `${e.name} — ${e.sets} × ${e.reps}${load != null ? ` @ ${load} lb` : ""}${e.isDensity ? " (density block)" : ""}`, `  Sets ${marks.join("  ")}`);
  }
  const pd = painDay(state, date), pn = painNotes(state, date);
  if (pd) lines.push("", `Pain: ${pd === "pain" ? "yes" : "no"}${pn.length ? ` (${pn.join("; ")})` : ""}`);
  const q = (v) => { const t = String(v ?? ""); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const csv = [["date", "routine", "exercise_id", "exercise", "set", "status", "load_lb", "logged_at"].join(","), ...rows.map((r) => r.map(q).join(","))].join("\n");
  return { text: lines.join("\n"), csv, hasData: prog.logged > 0 || walkMinutes(state, date) > 0 || exs.some((e) => day.loads?.[e.id]) };
}
