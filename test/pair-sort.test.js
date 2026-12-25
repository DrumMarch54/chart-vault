// The Together card sorted by the EXACT pair (server/pair-course.js sortPair; owner 2026-12-22: "we're mixing info about
// the base digit sum combo with what's supposed to be in this example 16/7 combo 15/6"). Free: reads the knowledge store.
// Proves the owner's own example: nothing written for 15/6 + plain 7 or for 6 + 7 is shown as if it were about
// 15/6 + 16/7; the card says the course has no words on the exact pair there, shows the guide's words on the exact pair
// in other places, and keeps every other line, word for word, under its own numbers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { meaningFor } from '../server/meaning.js';
import { sortPair, pairPlace } from '../server/pair-course.js';

const sorted = (a, b, position) => { const m = meaningFor({ chart: 'name', position, sum: a, pair: [b] }); return { s: sortPair(a, b, pairPlace(position), m.pair.bits, m.pair.passages), before: m.pair.bits }; };

test('15/6 with 16/7 in the Emotion Center: no line of another version passes as this pair', () => {
  const { s, before } = sorted(15, 16, 'solar');
  assert.equal(s.own, '15/6 + 16/7'); assert.equal(s.place, 'Emotion Center');
  assert.equal(s.split, true); assert.equal(s.none, true); assert.equal(s.here, null);
  assert.deepEqual(s.others.map((o) => o.label), ['6 + 7', '15/6 + 7']);
  assert.match(s.others[0].points.join(' '), /As 6 and 7/);
  assert.match(s.others[1].points.join(' '), /uplifted and purified/);
  assert.ok(s.others[1].points.some((t) => /Amazing numbers/.test(t)), 'a point naming no numbers goes with the passage it was written from');
  // nothing is dropped or reworded: every stored point is in exactly one place
  const all = before.groups.flatMap((g) => g.points), kept = s.others.flatMap((o) => o.points);
  assert.deepEqual([...kept].sort(), [...all].sort());
  // the guide's words on the exact pair live in other places, each named
  assert.ok(s.elsewhere.some((e) => e.title === 'In the Mind Center' && /mysterious illness/.test(e.points.join(' '))));
  assert.ok(!s.elsewhere.some((e) => e.title === 'In the Emotion Center'));
  assert.ok(s.passages.length && s.passages.every((p) => !p.exact), 'the course passages are all for other versions');
});

test('the same lines ARE this pair on a chart that has 15/6 with plain 7, and the base pair stays apart', () => {
  const { s } = sorted(15, 7, 'solar');
  assert.equal(s.none, false);
  assert.match(s.here.groups.flatMap((g) => g.points).join(' '), /uplifted and purified/);
  assert.deepEqual(s.others.map((o) => o.label), ['6 + 7']);
  assert.ok(s.passages.some((p) => p.exact && p.version === '15/6 + 7') && s.passages.some((p) => !p.exact && p.version === '6 + 7'));
});

test('a pair whose lines are all its own is left as it was', () => {
  for (const [a, b, pos] of [[6, 7, 'solar'], [7, 13, 'heart'], [12, 6, 'heart']]) {
    const { s, before } = sorted(a, b, pos);
    assert.equal(s.split, false, `${a}+${b}`); assert.equal(s.others.length, 0);
    assert.deepEqual(s.here.groups.flatMap((g) => g.points), before.groups.flatMap((g) => g.points));
  }
  assert.equal(pairPlace('heartExtra'), 'Mind Center'); assert.equal(pairPlace('solar'), 'Emotion Center'); assert.equal(pairPlace('spine'), '');
});
