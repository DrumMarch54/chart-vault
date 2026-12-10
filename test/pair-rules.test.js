// The owner's approved list of hard pairs, sets, illness, addiction and good signs (server/pair-rules.js, 2026-12-10):
// a line counts only when its numbers sit together or are tied by the chart's math, and a more exact line wins.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pairRulesFor, RULES } from '../server/pair-rules.js';
import { computeValues, normalizeInputs } from '../server/positions.js';

const rowsOf = (inputs) => computeValues(normalizeInputs(inputs)).map((v) => ({ chart: v.chart, position: v.position, n: v.n, sum: v.sum, ds: v.ds }));
const r = (chart, position, sum, n = 0) => { let ds = sum; while (ds > 9) ds = String(ds).split('').reduce((a, d) => a + Number(d), 0); return { chart, position, n, sum, ds }; };
const has = (list, kind, words) => list.some((x) => x.kind === kind && x.words === words);

test('the list holds every kind the owner approved', () => {
  const kinds = new Set(RULES.map((x) => x.kind));
  for (const k of ['hard', 'set', 'illness', 'addiction', 'good']) assert.ok(kinds.has(k), k);
  assert.ok(RULES.some((x) => x.words === '"Cancer combination"'));
});

test('two numbers side by side count; the same two far apart do not', () => {
  const near = pairRulesFor([r('name', 'heart', 12), r('name', 'heartExtra', 5)]);
  assert.ok(has(near, 'hard', "used in someone else's message"));
  const far = pairRulesFor([r('name', 'heart', 12), r('inner', 'pillar', 5)]);
  assert.equal(far.length, 0);
});

test('a set of three needs one linked group: month 8 and year 23/5 make the dharma line 13/4 (World Conqueror)', () => {
  const out = pairRulesFor([r('essence', 'month', 8), r('essence', 'year', 23), r('essence', 'topAura', 13)]);
  assert.ok(has(out, 'good', '"World Conqueror"'));
});

test('a more exact line wins: 13/4 beside 17/8 is genius, not 4 with 8; 12/3 beside 9 is not "3 with 9"', () => {
  const g = pairRulesFor([r('name', 'heart', 13), r('name', 'heartExtra', 17)]);
  assert.ok(has(g, 'good', 'genius, refined beauty'));
  assert.ok(!has(g, 'hard', 'inner war: speed up, then brake'));
  const v = pairRulesFor([r('name', 'heart', 12), r('name', 'heartExtra', 9)]);
  assert.ok(has(v, 'hard', 'loud, clumsy, then rejected'));
  assert.ok(!has(v, 'hard', 'harsh, bossy'));
});

test('illness lines stand beside the hard ones: 15/6 with 18/9 is both "The Player" family and the cancer line', () => {
  const out = pairRulesFor([r('name', 'solar', 15), r('name', 'solarExtra', 18)]);
  assert.ok(has(out, 'illness', '"Cancer combination"'));
});

test('infidelity (4 with 4 or 13/4) only in the love life aura beside the emotion center', () => {
  assert.ok(has(pairRulesFor([r('name', 'lowerRight', 4), r('name', 'solar', 13)]), 'hard', 'infidelity'));
  assert.ok(!has(pairRulesFor([r('name', 'heart', 4), r('name', 'heartExtra', 13)]), 'hard', 'infidelity'));
});

test("Michael Jackson's mind center 12/3 with 5 is the guide's own example", () => {
  const out = pairRulesFor(rowsOf({ day: 29, month: 8, year: 1958, name: 'Michael Joseph Jackson' }));
  const hit = out.find((x) => x.words === "used in someone else's message");
  assert.ok(hit);
  assert.deepEqual(hit.positions.map((p) => `${p.chart}.${p.position}`).sort(), ['name.heart', 'name.heartExtra']);
  assert.ok(hit.positions.every((p) => p.label && p.chartLabel));
});
