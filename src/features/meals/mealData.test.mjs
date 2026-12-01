// node src/features/meals/mealData.test.mjs
import assert from 'node:assert/strict';
import { MEALS, MEAL_ORDER, planFor, limitsFor, tipsFor } from './mealData.js';

// Every option has both languages
for (const meal of MEAL_ORDER) for (const o of MEALS[meal]) {
  assert.ok(o.en?.name && o.en?.why && o.hi?.name && o.hi?.why, `missing text for ${o.id}`);
}

const d1 = new Date(2026, 11, 1);
const d2 = new Date(2026, 11, 2);

const both = planFor({ conditions: ['hypertension', 'diabetes'], date: d1 });
assert.deepEqual(both.map((p) => p.meal), MEAL_ORDER);
for (const p of both) {
  assert.ok(p.main, `${p.meal} has a suggestion`);
  for (const o of [p.main, ...p.others]) assert.ok(o.conditions.includes('diabetes') && o.conditions.includes('hypertension'), `${o.id} suits both`);
  assert.ok(p.others.length >= 1 && p.others.length <= 2, `${p.meal} has 1-2 other ideas`);
}
const snackIds = (plan) => [plan[2].main.id, ...plan[2].others.map((o) => o.id)];
assert.ok(!snackIds(both).includes('banana-nuts'), 'banana snack not offered with diabetes');
const bpOnlyAll = [0, 1, 2, 3, 4].flatMap((i) => snackIds(planFor({ conditions: ['hypertension'], date: new Date(2026, 11, 1 + i) })));
assert.ok(bpOnlyAll.includes('banana-nuts'), 'banana snack offered for hypertension only');

// Vegetarian
for (const p of planFor({ conditions: ['diabetes'], vegOnly: true, date: d1 })) {
  for (const o of [p.main, ...p.others]) assert.equal(o.veg, true, `${o.id} is vegetarian`);
}

// Rotates daily, stable within a day, and a pick overrides
assert.notEqual(planFor({ conditions: ['diabetes'], date: d1 })[0].main.id, planFor({ conditions: ['diabetes'], date: d2 })[0].main.id);
assert.equal(planFor({ conditions: ['diabetes'], date: d1 })[0].main.id, planFor({ conditions: ['diabetes'], date: new Date(2026, 11, 1, 20) })[0].main.id);
const picked = planFor({ conditions: ['diabetes'], date: d1, picks: { breakfast: 'egg-toast' } });
assert.equal(picked[0].main.id, 'egg-toast');
assert.ok(!picked[0].others.some((o) => o.id === 'egg-toast'));

assert.equal(limitsFor(['hypertension', 'diabetes']).length, 2);
assert.equal(tipsFor(['diabetes']).length, 2);
console.log('meals: all assertions passed');
