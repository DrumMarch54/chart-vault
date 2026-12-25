// A person's life events from three places (server/person-events.js): the researched record, the owner's own, the web's.
// Proves: an added event joins the list of every chart of that person and the vault-wide search; a wrong date is refused
// with words for the screen; the web find keeps ONLY an event whose page the search itself returned, never one for a
// private person, gives a researched event its day without rewording it, and is refused at the spending cap.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cv-pev-'));
process.env.DATA_DIR = path.join(tmp, 'data');
const { openDb } = await import('../server/db.js');
const { parseUserTagBackup, importTags } = await import('../server/import.js');
const { setInputs } = await import('../server/positions.js');
const { seedTitles } = await import('../server/titles.js');
const { seedPeople } = await import('../server/people.js');
const { useClientFactory, setAiSettings, spendState } = await import('../server/ai.js');
const { eventsFor, addEvent, removeEvent, findEvents, cleanWhen, mergeEvents } = await import('../server/person-events.js');
const { searchEvents } = await import('../server/events.js');

const NOW = { now: new Date('2026-12-25T12:00:00Z') };
const script = [], requests = [];
useClientFactory(() => ({ messages: { create: async (params) => { requests.push(params); const next = script.shift(); if (!next) throw new Error('no scripted answer'); return next; } } }));
const usage = { input_tokens: 9000, output_tokens: 500, server_tool_use: { web_search_requests: 2 } };
const answer = (events, pages) => ({ stop_reason: 'tool_use', usage, content: [
  { type: 'web_search_tool_result', content: pages.map((url) => ({ type: 'web_search_result', url, title: 'A page' })) },
  { type: 'tool_use', name: 'give_events', input: { events } }] });

let db;
before(() => {
  db = openDb(':memory:');
  const files = [1, 2, 3].map((i) => `/DCIM/Screenshots/Screenshot_2025010${i}_120000_Opera.jpg`);
  importTags(db, parseUserTagBackup(Buffer.from(JSON.stringify({ usertag: files.map((f, i) => ({ _data: f, tag: `t${i}` })) }))), { filename: 'fake' });
  const names = db.prepare('SELECT id, filename FROM images ORDER BY id').all();
  seedTitles(db, ['Ann Maker', 'Ann Maker', 'Mom'].map((title, i) => ({ filename: names[i].filename, title, source: 'known' })));
  setInputs(db, names[0].id, { name: 'Ann Maker', day: 3, month: 3, year: 1980 }, { source: 'owner' });
  setInputs(db, names[1].id, { name: 'Ann 3', day: 3, month: 3, year: 1980 }, { source: 'owner' });
  setInputs(db, names[2].id, { name: 'Jane Doe', day: 5, month: 6, year: 1955 }, { source: 'owner' });
  seedPeople(db, [{ title: 'Ann Maker', kind: 'person', summary: 'A founder.', born: '1980-03-03', events: [{ year: 2010, date: '2010-06-01', what: 'Founded Maker Works' }, { year: 2015, what: 'Arrested and charged with fraud' }] }]);
  setAiSettings({ key: 'sk-ant-api03-FAKEKEYFAKEKEYFAKEKEY-abcdef', cap: 8 });
});
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

test('a date is the year, the month or the day, and a wrong one is refused in plain words', () => {
  assert.deepEqual(cleanWhen({ date: '2019-08-03' }, NOW), { year: 2019, date: '2019-08-03' });
  assert.deepEqual(cleanWhen({ year: 2019, month: 8 }, NOW), { year: 2019, date: '2019-08' });
  assert.deepEqual(cleanWhen({ year: '2019' }, NOW), { year: 2019, date: null });
  assert.throws(() => cleanWhen({ date: '2019-02-30' }, NOW), /not a real day/);
  assert.throws(() => cleanWhen({ date: '2031' }, NOW), /cannot be right/);
  assert.throws(() => cleanWhen({ date: 'last summer' }, NOW), /Give the year/);
});

test('an event added by hand joins the person, on every chart of theirs and in the search across the vault', () => {
  const r = addEvent(db, 'Ann Maker', { what: '  Moved to   Arizona ', date: '2018-04-09' }, NOW);
  assert.equal(r.existing, false);
  assert.equal(addEvent(db, 'ann maker', { what: 'Moved to Arizona', date: '2018-04-09' }, NOW).existing, true, 'the same event twice is one event');
  const list = eventsFor(db, 'Ann Maker').events;
  assert.deepEqual(list.map((e) => `${e.date || e.year} ${e.what} ${e.source}`), ['2010-06-01 Founded Maker Works record', '2015 Arrested and charged with fraud record', '2018-04-09 Moved to Arizona owner']);
  assert.ok(list[2].id && !list[0].id, 'only the added one can be removed');
  const found = searchEvents(db, { q: 'arizona', ...NOW });
  assert.equal(found.total, 1); assert.equal(found.items[0].title, 'Ann Maker'); assert.ok(found.items[0].row, 'a day has its year row');
  // someone the vault has no researched record for (a family member): the hand-added event still counts
  addEvent(db, 'Mom', { what: 'Retired from teaching', year: 2015, month: 6 }, NOW);
  assert.equal(eventsFor(db, 'Mom').known, false);
  assert.equal(searchEvents(db, { q: 'retired', ...NOW }).items[0].title, 'Mom');
  assert.throws(() => addEvent(db, '', { what: 'x y z', year: 2000 }, NOW), /no name under its picture/);
  assert.throws(() => addEvent(db, 'Mom', { what: 'a', year: 2000 }, NOW), /Say what happened/);
  assert.equal(removeEvent(db, r.id).what, 'Moved to Arizona');
  assert.equal(removeEvent(db, r.id), null);
  assert.equal(searchEvents(db, { q: 'arizona', ...NOW }).total, 0, 'the search forgets it at once');
});

test('the web find keeps only what a returned page states, and dates a researched event without rewording it', async () => {
  const page = 'https://example.org/ann-maker', spent = spendState().spent;
  script.push(answer([
    { date: '2015-09-14', what: 'Was arrested for fraud', known: 'Arrested and charged with fraud', source: page },   // gives the researched event its day
    { date: '2019-02-11', what: 'Sold Maker Works to a rival', source: page },                                          // new, with its page
    { date: '2020-05-05', what: 'Won a prize nobody wrote about', source: 'https://made-up.example/page' },             // a page the search never returned
    { date: '2021', what: 'Opened a second office', source: page },                                                     // no month: never guessed
    { date: '2010-06-01', what: 'Started Maker Works', source: page },                                                  // that day is already on the list
    { date: '2016-01-02', what: 'Something else', known: 'An event that is not on the list', source: page },
  ], [page]));
  const r = await findEvents(db, 'Ann Maker', NOW);
  assert.equal(r.added, 1); assert.equal(r.dated, 1); assert.equal(r.dropped, 3);
  assert.ok(r.usd > 0 && spendState().spent > spent, 'the cost is recorded through the one door');
  const list = r.events.map((e) => `${e.date || e.year} ${e.what} ${e.source}`);
  assert.deepEqual(list, ['2010-06-01 Founded Maker Works record', '2015-09-14 Arrested and charged with fraud record', '2019-02-11 Sold Maker Works to a rival web']);
  assert.equal(r.events[1].day_from, 'web'); assert.equal(r.events[1].url, page);
  assert.equal(r.events[2].url, page);
  assert.match(requests.at(-1).messages[0].content, /2015 \(day not known\): Arrested and charged with fraud/);
  assert.equal(requests.at(-1).tools[0].max_uses, 2, 'two searches at most');
  // a second find never adds the same again
  script.push(answer([{ date: '2019-02-11', what: 'Sold Maker Works to a rival', source: page }], [page]));
  assert.equal((await findEvents(db, 'Ann Maker', NOW)).added, 0);
});

test('no web search for a private person, and none past the spending cap', async () => {
  const before = requests.length;
  await assert.rejects(findEvents(db, 'Mom', NOW), /only for a public figure/);
  setAiSettings({ cap: 0.0001 });
  await assert.rejects(findEvents(db, 'Ann Maker', NOW), /over the monthly cap/);
  setAiSettings({ cap: 8 });
  assert.equal(requests.length, before, 'nothing was sent');
});

test('one list: a researched event keeps its own day over a shorter one', () => {
  const m = mergeEvents([{ year: 2010, date: '2010-06-01', what: 'A' }, { year: 2011, what: 'B' }], [{ id: 1, year: 2010, date: '2010-06', what: 'A', source: 'web' }, { id: 2, year: 2011, date: '2011-03', what: 'B', source: 'web', url: 'u' }]);
  assert.equal(m[0].date, '2010-06-01'); assert.equal(m[0].day_from, undefined);
  assert.equal(m[1].date, '2011-03'); assert.equal(m[1].day_from, 'web');
});
