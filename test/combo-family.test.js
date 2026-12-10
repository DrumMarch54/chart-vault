// Every Version of a pair (owner 2026-12-10): the Main Combo Guide's family, sorted by the version each point is about.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { familyVersions } from '../server/pair-course.js';

const labels = (a, b) => familyVersions(a, b).versions.map((v) => v.label);
const points = (r) => r.versions.flatMap((v) => v.places.flatMap((p) => p.points));

test('7 + 9: the three versions the guide writes, each in its place', () => {
  const r = familyVersions(16, 9);
  assert.deepEqual(labels(7, 9), ['7 + 9', '16/7 + 9', '16/7 + 18/9']);
  const v = r.versions.find((x) => x.label === '16/7 + 9');
  assert.deepEqual(v.places.map((p) => p.title), ['In the Mind Center', 'In the Emotion Center']);
  assert.match(v.places[0].points[0], /^The number 9 helps to neutralize/); // the "**16/7 + 9:**" lead is the version, not the words
});

test('every point of the family is kept, word for word, once', () => {
  for (const [a, b] of [[2, 7], [3, 6], [7, 9], [1, 9], [6, 8]]) {
    const r = familyVersions(a, b);
    const all = points(r);
    assert.equal(new Set(all).size, all.length, `${a} + ${b}: a point shown twice`);
    assert.ok(all.length >= 3, `${a} + ${b}: too few points`);
  }
});

test('a lone "**11/2 + 16/7**" line names the version of the lines after it', () => {
  const v = familyVersions(2, 7).versions.find((x) => x.label === '11/2 + 16/7');
  const g = v.places.find((p) => p.title === 'General (Psychic Disorders)');
  assert.ok(g.points.some((t) => /Potential Meaning/.test(t)));
  assert.ok(!points(familyVersions(2, 7)).includes('**11/2 + 16/7**'));
});

test('a place title naming the pair gives the version and loses the numbers', () => {
  const v = familyVersions(2, 7).versions.find((x) => x.label === '11/2 + 16/7');
  assert.ok(v.places.some((p) => p.title === 'In the Mind Center'));
});

test('no family, no answer', () => { assert.equal(familyVersions(5, 5) && familyVersions(7, 7), null); });
