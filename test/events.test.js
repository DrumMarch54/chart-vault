// Life events across the vault (server/events.js): free, nothing here spends anything.
// Proves: each event carries the destiny period and the year row of ITS day, the same ones the Year Rows popup draws;
// a month-only or year-only event has a period and no row; Died is the date of death, never a word match; the rows come
// from the birth-name chart; the yardstick is the same people's own years and the same year's own days.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../server/db.js';
import { parseUserTagBackup, importTags } from '../server/import.js';
import { setInputs, Numeroscope } from '../server/positions.js';
import { seedTitles } from '../server/titles.js';
import { seedPeople } from '../server/people.js';
import { searchEvents, allEvents, EVENT_KINDS } from '../server/events.js';

const NOW = { now: new Date('2026-12-25T12:00:00Z') };
function vault() {
  const db = openDb(':memory:');
  const files = [1, 2, 3, 4].map((i) => `/DCIM/Screenshots/Screenshot_2025010${i}_120000_Opera.jpg`);
  importTags(db, parseUserTagBackup(Buffer.from(JSON.stringify({ usertag: files.map((f, i) => ({ _data: f, tag: `t${i}` })) }))), { filename: 'fake' });
  const names = db.prepare('SELECT id, filename FROM images ORDER BY id').all();
  seedTitles(db, [['Charlie Kirk'], ['Charlie Kirk'], ['Ann Maker'], ['No Record']].map(([title], i) => ({ filename: names[i].filename, title, source: 'known' })));
  setInputs(db, names[0].id, { name: 'Kirk 14', day: 14, month: 10, year: 1993 }, { source: 'owner' });       // a study name: never the main chart
  setInputs(db, names[1].id, { name: 'Charlie Kirk', day: 14, month: 10, year: 1993 }, { source: 'owner' });
  setInputs(db, names[2].id, { name: 'Ann Maker', day: 3, month: 3, year: 1980 }, { source: 'owner' });
  setInputs(db, names[3].id, { name: 'No Record', day: 1, month: 1, year: 1970 }, { source: 'owner' });
  seedPeople(db, [
    { title: 'Charlie Kirk', kind: 'person', summary: 'x', born: '1993-10-14', died: '2025-09-10', death_cause: 'homicide',
      events: [{ year: 2012, what: 'Co-founded Turning Point USA at age 18' }, { year: 2021, date: '2021-05-08', what: 'Married Erika Frantzve' }, { year: 2025, date: '2025-09-10', what: 'Shot dead while speaking at a university' }, { year: 2019, date: '2019-03', what: 'His mentor died' }] },
    { title: 'Ann Maker', kind: 'person', summary: 'x', born: '1980-03-03', events: [{ year: 2010, date: '2010-06-01', what: 'Founded Maker Works' }, { year: 2015, what: 'Arrested and charged with fraud' }, { year: 1970, what: 'Before she was born' }] },
  ]);
  return { db, ids: names.map((n) => n.id) };
}

test('an event carries the period and the year row of its day, from the birth-name chart', () => {
  const { db, ids } = vault();
  const all = allEvents(db, NOW);
  assert.equal(all.length, 6, 'Kirk 4 (the death is the dated shooting, not a fifth), Maker 2 (nothing before the birth year)');
  const death = all.find((e) => e.kinds.includes('died'));
  assert.deepEqual([death.title, death.when, death.known, death.age, death.image_id], ['Charlie Kirk', 'Sep 10, 2025', 'day', 31, ids[1]]);
  assert.deepEqual(death.period, { number: 8, planet: 'Saturn', start: 2024, end: 2031, words: 'middle of the 8 period' });
  // The same row the Year Rows popup marks Event: Jul 28 - Sep 17, a sum row.
  const yr = Numeroscope.yearRows({ day: 14, month: 10, year: 1993, name: 'Charlie Kirk', augment: true }, 2025), x = yr.rows[4];
  assert.deepEqual(death.row, { label: 'Jul 28 – Sep 17', source: 'sum', human: [x.main.text, x.aura.text, x.shadow.text], psychic: [x.psyche.main.text, x.psyche.aura.text, x.psyche.shadow.text] });
  assert.deepEqual(death.row.human, ['10/1', '9/9', '8/8']);
  const mentor = all.find((e) => /mentor/.test(e.what));
  assert.deepEqual([mentor.kinds, mentor.known, mentor.row, mentor.period.number], [[], 'month', null, 2], 'someone else dying is not their death; a month has no single row');
  const founded = all.find((e) => /Turning Point/.test(e.what));
  assert.deepEqual([founded.kinds, founded.known, founded.row, founded.when, founded.age], [['founded'], 'year', null, '2012', 19]);
  assert.equal(all[0], death, 'the newest first');
});

test('the search: a kind, words, or both; counts beside what chance alone gives', () => {
  const { db } = vault();
  const f = searchEvents(db, { kind: 'founded' }, NOW);
  assert.deepEqual(f.items.map((e) => e.title), ['Charlie Kirk', 'Ann Maker']);
  assert.deepEqual([f.total, f.people, f.with_row, f.all], [2, 2, 1, 6]);
  assert.deepEqual(f.kinds.find((k) => k.key === 'died'), { key: 'died', label: 'Died', count: 1 });
  assert.equal(f.items[0]._life, undefined, 'the working numbers stay on the server');
  // Periods: every event counted once; chance adds up to the same number of events.
  const sum = (list, k) => Math.round(list.reduce((n, p) => n + p[k], 0) * 10) / 10;
  assert.equal(sum(f.patterns.periods, 'count'), 2);
  assert.ok(f.patterns.periods.every((p) => p.chance > 0 && p.chance < 2), 'by chance: a share of the same two events, never more than them');
  assert.ok(f.patterns.periods.every((p) => p.planet));
  assert.equal(f.patterns.human.length, 1); assert.equal(f.patterns.human[0].count, 1);
  // One line of the patterns narrows the list only; the counts stay those of the whole search.
  const five = searchEvents(db, { kind: 'founded', period: String(f.items[0].period.number) }, NOW);
  assert.deepEqual([five.shown, five.total, five.items.map((e) => e.title), five.patterns.periods.length], [1, 2, ['Charlie Kirk'], f.patterns.periods.length]);
  const byRow = searchEvents(db, { kind: 'founded', num: f.patterns.human[0].key }, NOW);
  assert.deepEqual([byRow.shown, byRow.items[0].title], [1, 'Ann Maker']);
  assert.ok(f.patterns.human[0].chance > 0 && f.patterns.human[0].chance <= 1);
  assert.deepEqual(searchEvents(db, { q: 'fraud' }, NOW).items.map((e) => e.what), ['Arrested and charged with fraud']);
  assert.deepEqual(searchEvents(db, { q: 'kirk married' }, NOW).items.map((e) => e.when), ['May 8, 2021'], 'the name counts as words too');
  assert.equal(searchEvents(db, { q: 'zzz' }, NOW).total, 0);
  assert.equal(searchEvents(db, { kind: 'nope' }, NOW).total, 6, 'an unknown kind is no filter');
  assert.ok(EVENT_KINDS.every((k) => k.key === 'died' || k.re));
});
