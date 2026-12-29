// Look Up Someone (server/lookup.js, POST /api/lookup) with a FAKE model: nothing here spends anything.
// Proves: a name already in the vault is answered free; the web answer comes back as people with only the
// sources the search returned; web searches are priced ($0.01 each); pause_turn is resumed; nothing is saved
// until Save to Vault, which keeps the public name as the chart's title.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'chart-vault-lookup-'));
process.env.DATA_DIR = path.join(tmp, 'data');
process.env.BACKUP_DIR = path.join(tmp, 'backups');
process.env.WEB_TOKEN = 'test-password-long';
process.env.BUILD_COMMIT = 'lookuptest';
process.env.AUTODEPLOY_SCRIPT = path.join(tmp, 'installed-autodeploy.sh');
process.env.AUTODEPLOY_LOG = path.join(tmp, 'autodeploy.log');

const { ensureDirs } = await import('../server/config.js');
const { openDb } = await import('../server/db.js');
const { createApp } = await import('../server/app.js');
const { useClientFactory, setAiSettings, costOf, MODELS } = await import('../server/ai.js');
const { parseUserTagBackup, importTags } = await import('../server/import.js');
const { setInputs } = await import('../server/positions.js');
const { setTitle } = await import('../server/titles.js');

let server, base, cookie, db;
const script = [];
const requests = [];
useClientFactory(() => ({ messages: { create: async (params) => { requests.push(params); const next = script.shift(); if (!next) throw new Error('no scripted answer'); return next; } } }));

const URL1 = 'https://en.wikipedia.org/wiki/50_Cent';
const searched = (urls) => [
  { type: 'server_tool_use', id: 's1', name: 'web_search', input: { query: 'x' } },
  { type: 'web_search_tool_result', tool_use_id: 's1', content: urls.map((url) => ({ type: 'web_search_result', url, title: 'Page' })) },
];
const answer = (people, note = '') => ({ type: 'tool_use', id: 'a1', name: 'give_answer', input: { note, people } });
const fifty = { known_as: '50 Cent', birth_name: 'Curtis James Jackson III', birth_date: '1975-07-06', who: 'American rapper', sure: true, note: '', sources: [URL1, 'https://made-up.example/page'] };

before(async () => {
  ensureDirs();
  db = openDb(':memory:');
  importTags(db, parseUserTagBackup(Buffer.from(JSON.stringify({ usertag: [{ _data: '/DCIM/Screenshots/Screenshot_20250101_120000_Opera.jpg', tag: 'elvispresley' }] }))), { filename: 'fake' });
  setInputs(db, 1, { day: 8, month: 1, year: 1935, name: 'Elvis Aaron Presley' }, { source: 'owner' });
  setTitle(db, 1, 'Elvis Presley');
  setAiSettings({ key: 'sk-ant-api03-FAKEKEYFAKEKEYFAKEKEY-abcdef', cap: 8 });
  const app = createApp(db, { log: () => {} });
  await new Promise((r) => { server = app.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}`;
  const r = await fetch(base + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: 'test-password-long' }) });
  cookie = r.headers.get('set-cookie').split(';')[0];
});
after(() => { server.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

const post = async (p, d) => { const r = await fetch(base + p, { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify(d) }); return { status: r.status, body: await r.json() }; };

test('a web search is priced at a cent on top of the tokens', () => {
  assert.equal(costOf({ input_tokens: 0, output_tokens: 0, server_tool_use: { web_search_requests: 3 } }, MODELS.lookup), 0.03);
});

test('a name already in the vault is answered free, without the AI', async () => {
  const r = await post('/api/lookup', { query: 'Elvis' });
  assert.equal(r.status, 200);
  assert.equal(r.body.people, null);
  assert.deepEqual(r.body.vault.map((i) => i.id), [1]);
  assert.equal(requests.length, 0);
});

test('the web answer: people, only real sources, priced, nothing saved', async () => {
  const before = db.prepare('SELECT COUNT(*) n FROM images').get().n;
  script.push({ content: [...searched([URL1]), answer([fifty])], stop_reason: 'tool_use', usage: { input_tokens: 10000, output_tokens: 400, server_tool_use: { web_search_requests: 2 } } });
  const r = await post('/api/lookup', { query: 'fifty cent' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const p = r.body.people[0];
  assert.equal(p.birth_name, 'Curtis James Jackson III');
  assert.equal(p.birth_date, '1975-07-06');
  assert.deepEqual(p.sources.map((s) => s.url), [URL1]); // the made-up link is dropped
  assert.equal(p.sure, true);
  assert.equal(r.body.searches, 2);
  assert.equal(r.body.usd, 0.0212); // 10000 in + 400 out at Haiku prices + 2 searches
  assert.equal(db.prepare('SELECT COUNT(*) n FROM images').get().n, before);
  const req = requests.at(-1);
  assert.equal(req.model, 'claude-haiku-5-5');
  assert.ok(req.tools.some((t) => t.type === 'web_search_20250305'));
});

test('a paused search turn is resumed; no source makes it unsure; a bad date is dropped', async () => {
  script.push({ content: searched([URL1]), stop_reason: 'pause_turn', usage: { input_tokens: 100, output_tokens: 10, server_tool_use: { web_search_requests: 1 } } });
  script.push({ content: [answer([{ ...fifty, birth_date: '1975-02-30', sources: [] }])], stop_reason: 'tool_use', usage: { input_tokens: 100, output_tokens: 10 } });
  // no script for the second dig: it fails, and the first answer still stands
  const r = await post('/api/lookup', { query: 'the rapper who got shot nine times', web: true });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.calls, 3);
  assert.equal(requests.at(-2).messages.at(-1).role, 'assistant'); // resumed, no extra user words
  assert.equal(r.body.people[0].birth_date, '');
  assert.equal(r.body.people[0].sure, false);
});

test('a person named only in the note is asked for once more and comes back as a card', async () => {
  const holmes = { ...fifty, known_as: 'James Holmes', birth_name: 'James Eagan Holmes', birth_date: '1987-12-13', who: 'Aurora theater shooter' };
  script.push({ content: [...searched([URL1]), answer([], 'James Eagan Holmes, born December 13, 1987, is the Aurora theater shooter.')], stop_reason: 'tool_use', usage: { input_tokens: 100, output_tokens: 10 } });
  script.push({ content: [answer([holmes])], stop_reason: 'tool_use', usage: { input_tokens: 100, output_tokens: 10 } });
  const r = await post('/api/lookup', { query: 'James holmes shooter', web: true });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.calls, 2);
  assert.equal(r.body.people[0].birth_name, 'James Eagan Holmes');
  const last = requests.at(-1).messages.at(-1);
  assert.equal(last.content[0].type, 'tool_result');
});

test('a birthday with no year is shown, after one more dig for the year; the better answer is kept', async () => {
  const FB = 'https://www.famousbirthdays.com/people/small-creator.html';
  const none = { ...fifty, known_as: 'Small Creator', birth_name: '', birth_date: '', note: 'Lists March 31 with no year.', sources: [FB] };
  const u = { input_tokens: 100, output_tokens: 10, server_tool_use: { web_search_requests: 1 } };
  script.push({ content: [...searched([FB]), answer([none], 'placeholder')], stop_reason: 'tool_use', usage: u });
  script.push({ content: [{ type: 'web_fetch_tool_result', tool_use_id: 'f1', content: { type: 'web_fetch_result', url: FB + '?full', content: { type: 'document', title: 'Bio' } } }, answer([{ ...none, birth_date: '03-31', date_what: 'Birthday, year not given', date_source: FB + '?full' }])], stop_reason: 'tool_use', usage: u });
  const r = await post('/api/lookup', { query: 'small creator', web: true });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.calls, 2); assert.equal(r.body.searches, 2); assert.equal(r.body.note, '');
  const p = r.body.people[0];
  assert.equal(p.birth_date, ''); assert.equal(p.sure, false);
  assert.deepEqual(p.dates.map((d) => [d.date, d.partial, d.no_year, d.from.site]), [['03-31', true, true, 'famousbirthdays.com']]);
  assert.match(requests.at(-1).messages[0].content, /^small creator\n\nA first search already found this:\n\{.*famousbirthdays.*Small Creator has no full birth date and full birth name yet/s);
  assert.equal(requests.at(-1).messages.length, 1); // a fresh conversation: the first pass's pages are not paid for twice
  assert.ok(requests.at(-1).tools.some((t) => t.name === 'web_fetch'));
  // the second dig comes back worse: the first answer stays
  script.push({ content: [...searched([FB]), answer([{ ...none, birth_date: '03-31' }])], stop_reason: 'tool_use', usage: u });
  script.push({ content: [answer([none])], stop_reason: 'tool_use', usage: u });
  const r2 = await post('/api/lookup', { query: 'small creator again', web: true });
  assert.equal(r2.body.people[0].dates[0].date, '03-31');
});

// The audit of the first 100 real searches (2026-12-22): each fault below was on the owner's screen.
test('audit: a date given only in the list fills the card; a bare known name; a note that says nothing is dropped', async () => {
  const obj = { ...fifty, known_as: 'Odell Beckham Jr. (OBJ)', birth_name: 'Odell Cornelious Beckham Jr.', birth_date: '', note: 'Hmm', other_dates: [{ date: '1992-11-05', what: 'Same date in Britannica and IMDb', source: URL1 }] };
  script.push({ content: [...searched([URL1]), answer([obj], 'no-op')], stop_reason: 'tool_use', usage: { input_tokens: 100, output_tokens: 10 } });
  const r = await post('/api/lookup', { query: 'odell beckham', web: true });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const p = r.body.people[0];
  assert.equal(r.body.calls, 1); // a name and a full date: no second dig
  assert.equal(p.birth_date, '1992-11-05'); assert.equal(p.sure, false);
  assert.equal(p.known_as, 'Odell Beckham Jr.');
  assert.equal(p.note, ''); assert.equal(r.body.note, '');
  assert.match(requests.at(-1).system, /Today is \d{4}-\d{2}-\d{2}\.$/);
  assert.equal(requests.at(-1).output_config.effort, 'medium');
});

test('audit: a person with a date but no birth name gets one more dig, on high; pages opened are counted', async () => {
  const caz = { ...fifty, known_as: 'Kurt Caz', birth_name: '', birth_date: '1998-04-30' };
  script.push({ content: [...searched([URL1]), answer([caz])], stop_reason: 'tool_use', usage: { input_tokens: 100, output_tokens: 10, server_tool_use: { web_search_requests: 2 } } });
  script.push({ content: [answer([{ ...caz, birth_name: 'Kurt Example Caz' }])], stop_reason: 'tool_use', usage: { input_tokens: 100, output_tokens: 10, server_tool_use: { web_search_requests: 1, web_fetch_requests: 2 } } });
  const r = await post('/api/lookup', { query: 'kurt caz youtuber', web: true });
  assert.equal(r.body.people[0].birth_name, 'Kurt Example Caz');
  assert.equal(r.body.calls, 2); assert.equal(r.body.searches, 3); assert.equal(r.body.pages, 2);
  assert.equal(requests.at(-1).output_config.effort, 'high');
  assert.match(requests.at(-1).messages[0].content, /Kurt Caz has no full birth name yet/);
  const snap = await (await fetch(base + '/api/debug/snapshot', { headers: { cookie } })).text();
  assert.match(snap, /3 searches, 2 pages opened/);
});

test('audit: an older kept search with "placeholder" as its note opens without it; the list is not cut at 100', async () => {
  const { storeLookup, pastLookup, pastLookups } = await import('../server/lookup.js');
  const id = storeLookup(db, { query: 'old one', people: [], note: 'placeholder', usd: 0 }, 'old');
  assert.equal(pastLookup(db, id).note, '');
  for (let i = 0; i < 101; i++) storeLookup(db, { query: `bulk ${i}`, people: [], note: '', usd: 0 }, 'old');
  assert.ok(pastLookups(db).length > 101);
  db.prepare("DELETE FROM lookups WHERE build = 'old'").run();
});

test('an empty answer with only "placeholder" as its note is asked for once more', async () => {
  script.push({ content: [...searched([URL1]), answer([], 'placeholder')], stop_reason: 'tool_use', usage: { input_tokens: 100, output_tokens: 10 } });
  script.push({ content: [answer([fifty])], stop_reason: 'tool_use', usage: { input_tokens: 100, output_tokens: 10 } });
  const r = await post('/api/lookup', { query: 'placeholder person', web: true });
  assert.equal(r.body.calls, 2); assert.equal(r.body.people.length, 1);
});

test('Haiku costs more past 100,000 tokens', () => {
  assert.equal(costOf({ input_tokens: 200000, output_tokens: 1000 }, MODELS.lookup), 0.1025);
});

test('same name, other person: what the owner said decides; a same-name other goes last and is never sure', async () => {
  const U2 = 'https://en.wikipedia.org/wiki/James_Holmes_(footballer)';
  const football = { ...fifty, match: 'same_name', match_why: 'A football player, not a shooter', known_as: 'James Holmes', birth_name: 'James Holmes', birth_date: '1953-11-11', sources: [U2] };
  const shooter = { ...fifty, match: 'fits', match_why: 'Aurora theater shooter', known_as: 'James Holmes', birth_name: 'James Eagan Holmes', birth_date: '1987-12-13', sources: [URL1] };
  const maybe = { ...fifty, match: 'maybe', match_why: 'Not confirmed', known_as: 'James Holmes', birth_name: 'James Q Holmes', birth_date: '1990-01-01', sources: [URL1] };
  script.push({ content: [...searched([URL1, U2]), answer([football, maybe, shooter])], stop_reason: 'tool_use', usage: { input_tokens: 100, output_tokens: 10 } });
  const r = await post('/api/lookup', { query: 'james holmes shooter', web: true, fresh: true });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body.people.map((p) => [p.birth_name, p.match, p.sure]), [['James Eagan Holmes', 'fits', true], ['James Q Holmes', 'maybe', false], ['James Holmes', 'same_name', false]]);
  assert.match(requests.at(-1).system, /Be discerning/);
  const snap = await (await fetch(base + '/api/debug/snapshot', { headers: { cookie } })).text();
  assert.match(snap, /OTHER PERSON, same name \(A football player, not a shooter\)/);
});

test('a hard-to-find date: every date says where it was found, only from pages the search returned', async () => {
  const IG = 'https://www.instagram.com/p/abc/', GRAVE = 'https://www.findagrave.com/memorial/1';
  const p0 = { ...fifty, known_as: 'Small Star', birth_name: 'Jane Ann Doe', name_source: GRAVE, birth_date: '1980-03-04', date_what: 'Find a Grave memorial', date_source: GRAVE,
    other_dates: [{ date: '1981-03-04', what: 'Day from an Instagram birthday post, year from her age in it', source: IG }, { date: '1979-03-04', what: 'a fan page', source: 'https://made-up.example/x' }], sources: [GRAVE] };
  script.push({ content: [...searched([IG, GRAVE]), answer([p0])], stop_reason: 'tool_use', usage: { input_tokens: 100, output_tokens: 10 } });
  const r = await post('/api/lookup', { query: 'small star singer', web: true });
  const p = r.body.people[0];
  assert.deepEqual(p.dates.map((d) => [d.date, d.from && d.from.site]), [['1980-03-04', 'findagrave.com'], ['1981-03-04', 'instagram.com'], ['1979-03-04', undefined]]);
  assert.equal(p.names[0].from.site, 'findagrave.com');
  assert.equal(p.sure, false); // three dates to choose from
  assert.match(requests.at(-1).system, /happy birthday/);
  assert.match(requests.at(-1).system, /Find a Grave/);
});

test('a business: the registered name without its legal ending, every name and date laid out to pick', async () => {
  const APPLE = 'https://en.wikipedia.org/wiki/Apple_Inc.';
  const apple = { kind: 'business', known_as: 'Apple', birth_name: 'Apple Inc.', birth_date: '1977-01-03', date_what: 'Incorporated in California', register: 'California Secretary of State', who: 'American maker of phones',
    other_names: [{ name: 'Apple Computer, Inc.', what: 'Registered name 1977-2007' }, { name: 'Apple, Inc', what: 'same name again' }],
    other_dates: [{ date: '1976-04-01', what: 'Founded as a partnership' }, { date: '1976', what: 'year only' }], sure: true, note: '', sources: [APPLE] };
  script.push({ content: [...searched([APPLE]), answer([apple])], stop_reason: 'tool_use', usage: { input_tokens: 100, output_tokens: 10, server_tool_use: { web_search_requests: 2 } } });
  const r = await post('/api/lookup', { query: 'apple the company', web: true });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const p = r.body.people[0];
  assert.equal(p.kind, 'business');
  // Each name with a legal ending comes both ways, without first; the same chart name twice is shown once.
  assert.deepEqual(p.names.map((n) => [n.chart, n.ending, n.with]), [['Apple', 'Inc.', false], ['Apple Inc.', 'Inc.', true], ['Apple Computer', 'Inc.', false], ['Apple Computer, Inc.', 'Inc.', true]]);
  // A year alone is listed (it cannot be drawn), never dropped.
  assert.deepEqual(p.dates.map((d) => [d.date, !!d.partial]), [['1977-01-03', false], ['1976-04-01', false], ['1976', true]]);
  assert.equal(p.register, 'California Secretary of State');
  assert.equal(p.dates[0].what, 'Incorporated in California');
  assert.equal(p.sure, false); // more than one to choose from = check it
  assert.match(requests.at(-1).system, /DATE OF INCORPORATION/);
  const snap = await (await fetch(base + '/api/debug/snapshot', { headers: { cookie } })).text();
  assert.match(snap, /\[business\] Apple = Apple Inc\. 1977-01-03 UNSURE · register: California Secretary of State · names: Apple \(Registered name, without Inc\.\), Apple Inc\. \(Registered name, with Inc\.\)/);
  assert.match(snap, /1976 \(year only, not a full date\)/);
});

test('an event: its name and the day it happened, two events asked together = two results', async () => {
  const W = 'https://en.wikipedia.org/wiki/Atomic_bombings_of_Hiroshima_and_Nagasaki';
  const ev = (name, date) => ({ ...fifty, kind: 'event', known_as: name, birth_name: name, name_source: W, birth_date: date, date_what: 'Bomb dropped', date_source: W, register: 'x', who: 'Atomic bombing in World War II', sources: [W] });
  script.push({ content: [...searched([W]), answer([ev('Atomic bombing of Hiroshima', '1945-08-06'), ev('Atomic bombing of Nagasaki', '1945-08-09')])], stop_reason: 'tool_use', usage: { input_tokens: 100, output_tokens: 10 } });
  const r = await post('/api/lookup', { query: 'date that Hiroshima and Nagasaki were bombed', web: true });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body.people.map((p) => [p.kind, p.birth_name, p.birth_date, p.register]), [['event', 'Atomic bombing of Hiroshima', '1945-08-06', ''], ['event', 'Atomic bombing of Nagasaki', '1945-08-09', '']]);
  assert.equal(r.body.people[0].names[0].what, 'Event name');
  assert.match(requests.at(-1).system, /kind "event"/);
  const snap = await (await fetch(base + '/api/debug/snapshot', { headers: { cookie } })).text();
  assert.match(snap, /\[event\] Atomic bombing of Hiroshima = Atomic bombing of Hiroshima 1945-08-06/);
});

test('a product comes first, its maker after it; the same words again are free, Search Again pays', async () => {
  const maker = { ...fifty, kind: 'business', related: 'Its maker', match: 'fits', known_as: 'Novo Nordisk', birth_name: 'Novo Nordisk A/S', birth_date: '1931-11-28' };
  const drug = { ...fifty, kind: 'product', related: '', match: 'maybe', known_as: 'Ozempic', birth_name: 'Ozempic', birth_date: '2018-02-05', date_what: '' };
  const turn = () => ({ content: [...searched([URL1]), answer([maker, drug])], stop_reason: 'tool_use', usage: { input_tokens: 100, output_tokens: 10 } });
  script.push(turn());
  const r = await post('/api/lookup', { query: 'ozempic', web: true });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual(r.body.people.map((p) => [p.known_as, p.kind, p.related]), [['Ozempic', 'product', ''], ['Novo Nordisk', 'business', 'Its maker']]);
  assert.equal(r.body.people[0].names[0].what, 'Product name'); assert.equal(r.body.people[0].dates[0].what, 'Released');
  const n = requests.length;
  const again = await post('/api/lookup', { query: ' Ozempic ', web: true });
  assert.equal(again.body.saved, true); assert.equal(again.body.id, r.body.id); assert.equal(requests.length, n);
  script.push(turn());
  const fresh = await post('/api/lookup', { query: 'ozempic', web: true, fresh: true });
  assert.ok(!fresh.body.saved); assert.notEqual(fresh.body.id, r.body.id); assert.equal(requests.length, n + 1);
});

test('a label like "Henry Ford I" and a death date are never choices; a ruler keeps the number', async () => {
  const { realChoices } = await import('../server/lookup.js');
  const p = { kind: 'person', birth_date: '1863-07-30', names: [{ chart: 'Henry Ford' }, { chart: 'Henry Ford I' }, { chart: 'Henry Ford II' }], dates: [{ date: '1863-07-30', what: 'Born' }, { date: '1947-04-07', what: 'Died (listed for reference)' }] };
  realChoices(p);
  assert.deepEqual(p.names.map((n) => n.chart), ['Henry Ford', 'Henry Ford II']); assert.deepEqual(p.dates.map((d) => d.date), ['1863-07-30']);
  assert.equal(realChoices({ kind: 'person', names: [{ chart: 'Elizabeth Tudor' }, { chart: 'Elizabeth I' }], dates: [] }).names.length, 2);
});

test('a country: its official name and every start date to pick from', async () => {
  const W = 'https://en.wikipedia.org/wiki/Japan';
  const jp = { ...fifty, kind: 'country', known_as: 'Japan', birth_name: 'Japan', name_source: W, birth_date: '1947-05-03', date_what: 'Current constitution took effect', date_source: W, register: 'x', who: 'Island country in East Asia', sources: [W],
    other_names: [{ name: 'Nihon-koku', what: 'Official name in Japanese', source: W }, { name: 'Empire of Japan', what: 'Official name 1868-1947', source: W }],
    other_dates: [{ date: '1946-11-03', what: 'Constitution signed', source: W }, { date: '1952-04-28', what: 'Sovereignty restored', source: W }, { date: '1956-12-18', what: 'Joined the United Nations', source: W }] };
  script.push({ content: [...searched([W]), answer([jp])], stop_reason: 'tool_use', usage: { input_tokens: 100, output_tokens: 10 } });
  const r = await post('/api/lookup', { query: 'Japan', web: true });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const p = r.body.people[0];
  assert.equal(p.kind, 'country'); assert.equal(p.register, '');
  assert.deepEqual(p.names.map((n) => [n.chart, n.what]), [['Japan', 'Official name'], ['Nihon-koku', 'Official name in Japanese'], ['Empire of Japan', 'Official name 1868-1947']]);
  assert.deepEqual(p.dates.map((d) => d.date), ['1947-05-03', '1946-11-03', '1952-04-28', '1956-12-18']);
  assert.equal(p.sure, false);
  assert.match(requests.at(-1).system, /kind "country"/);
  const snap = await (await fetch(base + '/api/debug/snapshot', { headers: { cookie } })).text();
  assert.match(snap, /\[country\] Japan = Japan 1947-05-03/);
});

test('the legal ending comes off a business name only; Co. and Company stay', async () => {
  const { chartName } = await import('../server/lookup.js');
  assert.equal(chartName('Tesla, Inc.', 'business'), 'Tesla');
  assert.equal(chartName('Beiersdorf AG', 'business'), 'Beiersdorf');
  assert.equal(chartName('Acme Holdings, LLC', 'business'), 'Acme Holdings');
  assert.equal(chartName('The Coca-Cola Company', 'business'), 'The Coca-Cola Company');
  assert.equal(chartName('Curtis James Jackson Inc', 'person'), 'Curtis James Jackson Inc');
});

test('nobody found (no year in the note) is not asked again', async () => {
  script.push({ content: [answer([], 'Nobody by that description.')], stop_reason: 'tool_use', usage: { input_tokens: 100, output_tokens: 10 } });
  const r = await post('/api/lookup', { query: 'zzz nobody', web: true });
  assert.equal(r.body.calls, 1);
  assert.equal(r.body.people.length, 0);
});

test('Save to Vault keeps the public name as the title and the birth name as the input', async () => {
  const png = fs.readFileSync(new URL('../public/icons/icon-192.png', import.meta.url));
  const r = await fetch(`${base}/api/quick/save?name=${encodeURIComponent('Curtis James Jackson III')}&date=1975-07-06&title=${encodeURIComponent('50 Cent')}`, { method: 'PUT', headers: { cookie, 'content-type': 'image/png' }, body: png });
  const body = await r.json();
  assert.equal(r.status, 200, JSON.stringify(body));
  assert.equal(db.prepare('SELECT title FROM images WHERE id = ?').get(body.id).title, '50 Cent');
  assert.equal(db.prepare('SELECT name FROM chart_inputs WHERE image_id = ?').get(body.id).name, 'Curtis James Jackson III');
});

test('Save to Vault with no birth date found saves the name line only', async () => {
  const png = fs.readFileSync(new URL('../public/icons/icon-192.png', import.meta.url));
  const r = await fetch(`${base}/api/quick/save?name=${encodeURIComponent('Farrell McGuire')}&date=`, { method: 'PUT', headers: { cookie, 'content-type': 'image/png' }, body: png });
  const body = await r.json();
  assert.equal(r.status, 200, JSON.stringify(body));
  const row = db.prepare('SELECT name, day, month, year FROM chart_inputs WHERE image_id = ?').get(body.id);
  assert.equal(row.name, 'Farrell McGuire');
  assert.ok(!row.day && !row.month && !row.year);
});

test('the snapshot lists the lookups', async () => {
  const r = await fetch(base + '/api/debug/snapshot', { headers: { cookie } });
  const text = await r.text();
  assert.match(text, /LOOK UP SOMEONE/);
  assert.match(text, /"fifty cent" → 50 Cent = Curtis James Jackson III 1975-07-06/);
  assert.match(text, /"zzz nobody" → nobody · note: Nobody by that description\./);
});

// A strict tool schema may not carry the keywords the API refuses ("For 'array' type, property 'maxItems' is
// not supported", the first live lookup, 2026-11-01). Every strict tool the app sends is checked here.
test('no strict tool schema uses a keyword the API refuses', async () => {
  const { ASK_TOOLS } = await import('../server/ask.js');
  const { LOOKUP_TOOLS } = await import('../server/lookup.js');
  const BANNED = ['maxItems', 'minimum', 'maximum', 'exclusiveMinimum', 'exclusiveMaximum', 'multipleOf', 'minLength', 'maxLength', 'pattern', 'format'];
  const walk = (o, at) => {
    if (!o || typeof o !== 'object') return;
    for (const [k, v] of Object.entries(o)) {
      if (k !== 'properties' && BANNED.includes(k)) assert.fail(`${at}: ${k}`);
      if (k === 'minItems' && v > 1) assert.fail(`${at}: minItems ${v}`);
      walk(v, `${at}.${k}`);
    }
  };
  const strict = [...ASK_TOOLS, ...LOOKUP_TOOLS].filter((t) => t.strict);
  assert.ok(strict.length >= 7);
  for (const t of strict) walk(t.input_schema, t.name);
});

test('Ask a Question: the AI gets what the search found, may search, shows only returned sources, and the answer is kept', async () => {
  const list = (await (await fetch(base + '/api/lookups', { headers: { cookie } })).json()).items;
  const row = list.find((x) => x.query === 'fifty cent');
  const BRIT = 'https://www.britannica.com/biography/50-Cent';
  script.push({ stop_reason: 'end_turn', usage: { input_tokens: 2000, output_tokens: 100, server_tool_use: { web_search_requests: 1 } }, content: [
    ...searched([BRIT]),
    { type: 'text', text: '1975 is right. Britannica says July 6, 1975.', citations: [{ type: 'web_search_result_location', url: BRIT }, { type: 'web_search_result_location', url: 'https://made-up.example/x' }] },
  ] });
  const r = await post(`/api/lookups/${row.id}/ask`, { question: 'Is 1975 right?' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.match(r.body.a, /1975 is right/);
  assert.deepEqual(r.body.sources.map((x) => x.site), ['britannica.com']); // the made-up link is dropped
  assert.ok(r.body.usd >= 0.01);
  const sent = requests[requests.length - 1];
  assert.match(JSON.stringify(sent.messages), /Curtis James Jackson III/); // it knows what the search found
  assert.ok(sent.tools.some((t) => t.type === 'web_search_20250305'));
  // A second question carries the first as the conversation.
  script.push({ stop_reason: 'end_turn', usage: { input_tokens: 100, output_tokens: 20 }, content: [{ type: 'text', text: 'Queens, New York.' }] });
  const r2 = await post(`/api/lookups/${row.id}/ask`, { question: 'Where was he born?' });
  assert.equal(r2.body.a, 'Queens, New York.');
  assert.equal(requests[requests.length - 1].messages.length, 3);
  const kept = await (await fetch(base + `/api/lookups/${row.id}`, { headers: { cookie } })).json();
  assert.deepEqual(kept.asks.map((a) => a.q), ['Is 1975 right?', 'Where was he born?']);
  assert.equal((await post(`/api/lookups/${row.id}/ask`, { question: '  ' })).status, 400);
  assert.equal((await post('/api/lookups/99999/ask', { question: 'x' })).status, 400);
  const snap = await (await fetch(base + '/api/debug/snapshot', { headers: { cookie } })).text();
  assert.match(snap, /QUESTION "Is 1975 right\?" → 1975 is right/);
});

test('every web search is kept: listed newest first, opened again free with today\'s vault, removable', async () => {
  const spentBefore = requests.length;
  const list = (await (await fetch(base + '/api/lookups', { headers: { cookie } })).json()).items;
  assert.ok(list.length >= 4);
  assert.ok(list.every((x, i) => !i || list[i - 1].id > x.id)); // newest first
  const fiftyRow = list.find((x) => x.query === 'fifty cent');
  assert.equal(fiftyRow.names, '50 Cent');
  assert.ok(!list.some((x) => x.query === 'Elvis')); // the free vault answer is not a web search
  const r = await (await fetch(base + `/api/lookups/${fiftyRow.id}`, { headers: { cookie } })).json();
  assert.equal(r.people[0].birth_name, 'Curtis James Jackson III');
  assert.equal(r.past.build, 'lookuptest');
  assert.ok(Array.isArray(r.people[0].vault));
  assert.equal(requests.length, spentBefore); // nothing re-searched
  const del = await fetch(base + `/api/lookups/${fiftyRow.id}`, { method: 'DELETE', headers: { cookie } });
  assert.equal(del.status, 200);
  assert.equal((await fetch(base + `/api/lookups/${fiftyRow.id}`, { headers: { cookie } })).status, 404);
  const snap = await (await fetch(base + '/api/debug/snapshot', { headers: { cookie } })).text();
  assert.match(snap, /past searches kept/);
});

// Owner 2026-12-19: a married woman shows her birth name AND her married name, how it changed, and the name she goes by,
// each one a name to tap and chart.
test('a married woman: birth name, married name with how it changed, the name she goes by', async () => {
  const URL2 = 'https://en.wikipedia.org/wiki/Michelle_Obama';
  script.push({ content: [...searched([URL2]), answer([{ kind: 'person', match: 'fits', known_as: 'Michelle Obama', birth_name: 'Michelle LaVaughn Robinson', name_source: URL2, birth_date: '1964-01-17', who: 'Former First Lady', sure: true, note: '', sources: [URL2],
    name_changes: [{ name: 'Michelle LaVaughn Robinson Obama', what: 'Married name (1992, to Barack Obama)', how: 'Kept Robinson as a middle name, took Obama', source: URL2 }],
    name_story: 'Married Barack Obama in 1992. Kept Robinson as a middle name, took Obama as her last name.' }])], stop_reason: 'tool_use', usage: { input_tokens: 100, output_tokens: 10 } });
  const r = await post('/api/lookup', { query: 'Michelle Obama' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const p = r.body.people[0];
  assert.deepEqual(p.names.map((n) => n.chart), ['Michelle LaVaughn Robinson', 'Michelle LaVaughn Robinson Obama', 'Michelle Obama']);
  assert.match(p.names[1].what, /Married name \(1992.*Kept Robinson as a middle name/);
  assert.equal(p.name_changes[0].from.site, 'en.wikipedia.org');
  assert.match(p.name_story, /Kept Robinson/);
  assert.equal(p.sure, false); // more than one name = check it
});

// Birthday posts on social media (owner 2026-12-24, server/social.js) with a FAKE reader: nothing is spent.
test('social: the account is found, Instagram and X are read, Facebook only without a full date; the date joins the choices', async () => {
  const { useReaderFetch, aiSettings } = await import('../server/ai.js');
  const { birthdayLines } = await import('../server/social.js');
  const { handleOf } = await import('../server/lookup.js');
  assert.deepEqual(['@Pepino.WillDoIt', 'https://www.instagram.com/pepino/?hl=en', 'two words', 'https://instagram.com/p/abc'].map(handleOf), ['pepino.willdoit', 'pepino', '', '']);
  script.length = 0; requests.length = 0;
  const YT = 'https://www.youtube.com/@smallfriend';
  script.push({ stop_reason: 'tool_use', usage: { input_tokens: 10, output_tokens: 10, server_tool_use: { web_search_requests: 1 } }, content: [...searched([YT]),
    answer([{ kind: 'person', match: 'fits', known_as: 'Small Friend', birth_name: 'Samuel Friend', name_source: YT, birth_date: '', other_dates: [{ date: '1994', what: 'Year from his age in 2020', source: YT }], instagram: '', who: 'A friend of Big Star', sure: false, note: '', sources: [YT] }])] });
  const first = await post('/api/lookup', { query: 'small friend youtuber', web: true });
  assert.equal(first.status, 200);
  assert.equal(first.body.people[0].ig, undefined);
  assert.equal(first.body.reader, false);
  const url = `/api/lookups/${first.body.id}/social`;
  // started, then asked how it went: the phone never holds one long connection
  const hunt = async (body = { person: 0 }) => {
    const st = await post(url, body);
    assert.equal(st.status, 202);
    for (let i = 0; i < 200; i++) { const r = await (await fetch(`${base}${url}?person=0`, { headers: { cookie } })).json(); if (!r.running) return r; await new Promise((res) => setTimeout(res, 10)); }
    throw new Error('never finished');
  };
  // no key: said in plain words, nothing read
  assert.match((await hunt()).error, /No social media reader key yet/);
  setAiSettings({ apify_key: 'apify_api_FAKEFAKEFAKEFAKE1234', reader_cap: 1 });
  assert.equal(aiSettings().reader_hint, '1234');
  const POST1 = 'https://www.instagram.com/p/AAA/', POST2 = 'https://www.instagram.com/p/BBB/', TW = 'https://x.com/bigstar/status/1', FB = 'https://www.facebook.com/aunt/posts/9';
  const ran = [];
  let withAge = false;
  useReaderFetch(async (actor, input, key) => {
    ran.push([actor, key.slice(0, 10), input]);
    if (actor === 'apify/instagram-scraper') return { status: 200, json: [{ username: 'SmallFriend', fullName: 'Small Friend', biography: 'with @bigstar', followersCount: 900 }, { username: 'bigstar', fullName: 'Big Star', biography: 'star', latestPosts: [{ ownerUsername: 'smallfriend', caption: 'on tour' }] }, { username: 'small.friend.fans', fullName: 'Small Friend fans', biography: 'fan page' }] };
    if (/tagged/.test(actor)) return { status: 200, json: [
      { url: POST1, timestamp: '2024-06-03T18:00:00.000Z', ownerUsername: 'bestie', caption: withAge ? 'Happy 30th birthday to my guy @smallfriend' : 'Happy birthday to my guy @smallfriend', latestComments: [] },
      { url: POST2, timestamp: '2023-06-03T20:00:00.000Z', ownerUsername: 'other', caption: 'hbd @smallfriend 🎂', latestComments: [{ text: 'love you both', ownerUsername: 'x' }] }] };
    if (/post-scraper/.test(actor)) return { status: 200, json: [{ url: 'https://www.instagram.com/p/CCC/', timestamp: '2024-01-01T00:00:00.000Z', ownerUsername: 'smallfriend', caption: 'new video', latestComments: [{ text: 'nice', ownerUsername: 'y' }, { text: 'happy bday mom!', ownerUsername: 'z', timestamp: '2024-01-02T00:00:00.000Z' }] }] };
    if (actor === 'altimis/scweet') return { status: 200, json: [{ handle: 'bigstar', text: 'Happy birthday Small Friend!!', created_at: 'Mon Jun 03 21:00:00 +0000 2024', tweet_url: TW }, { handle: 'x', text: 'Small Friend new video', created_at: '2024-02-02T00:00:00Z', tweet_url: 'https://x.com/x/status/2' }] };
    if (/facebook/.test(actor)) return { status: 200, json: [{ url: FB, time: '2022-06-03T15:00:00.000Z', user: { name: 'Aunt May' }, text: 'Happy 28th birthday Samuel Friend, my nephew' }] };
    return { status: 500, text: 'unknown actor' };
  });
  assert.equal(birthdayLines([{ url: POST1, timestamp: '2024-06-03T18:00:00.000Z', caption: 'a trip' }], 'own', 'x').length, 0);
  const pick = { stop_reason: 'tool_use', usage: { input_tokens: 10, output_tokens: 10 }, content: [{ type: 'tool_use', id: 'p1', name: 'account', input: { username: 'smallfriend', friends: ['bigstar', 'made_up'], why: 'Bio names Big Star' } }] };
  const bday = (input) => ({ stop_reason: 'tool_use', usage: { input_tokens: 10, output_tokens: 10 }, content: [{ type: 'tool_use', id: 'b1', name: 'birthday', input: { weak: false, note: '', ...input } }] });
  // 1. no age anywhere on Instagram or X: a month and day, so Facebook is searched too, and its age gives the year
  const seek = { stop_reason: 'tool_use', usage: { input_tokens: 10, output_tokens: 10, server_tool_use: { web_search_requests: 1 } }, content: [
    { type: 'web_search_tool_result', tool_use_id: 'w1', content: [{ type: 'web_search_result', url: 'https://www.instagram.com/SmallFriend/', title: 'Small Friend' }, { type: 'web_search_result', url: 'https://www.instagram.com/p/XYZ/', title: 'a post' }] },
    { type: 'tool_use', id: 'k1', name: 'accounts', input: { usernames: ['@smallfriend'] } }] };
  script.push(seek, pick, bday({ date: '06-03', what: 'Friends\' posts on June 3', line: 1 }), bday({ date: '1994-06-03', what: 'Birthday posts on June 3; year from "28th" in 2022', line: 1 }));
  const r = await hunt();
  assert.equal(r.error, undefined);
  assert.deepEqual(ran.map((x) => x[0]).sort(), ['altimis/scweet', 'apify/facebook-search-scraper', 'apify/instagram-post-scraper', 'apify/instagram-scraper', 'apify/instagram-tagged-scraper']);
  const by = (a) => ran.find((x) => x[0] === a)[2];
  assert.equal(by('apify/instagram-scraper').search, 'Small Friend');
  assert.equal(by('apify/instagram-post-scraper').username[0], 'smallfriend');
  assert.deepEqual(by('altimis/scweet').search_terms, ['"Small Friend" (birthday OR bday)', '"Small Friend" bigstar (birthday OR bday)', 'smallfriend (birthday OR bday)']);
  assert.deepEqual(by('apify/facebook-search-scraper').categories, ['happy birthday Small Friend', 'happy birthday Samuel Friend']);
  assert.match(requests.at(-4).messages[0].content, /The person: Small Friend \(A friend of Big Star\)\. Other names: Samuel Friend\..*The owner searched: "small friend youtuber"/);
  assert.match(requests.at(-3).messages[0].content, /1\. smallfriend · name "Small Friend" · 900 followers · bio: "with @bigstar"/);
  const said = requests.at(-1).messages[0].content;
  assert.match(said, /4\. 2024-06-03 18:00 UTC \(Jun 3, 11 AM US Pacific\) · Instagram · @bestie · caption of a post that tags @smallfriend: "Happy birthday/);
  assert.match(said, /3\. 2024-01-02 00:00 UTC \(Jan 1, 4 PM US Pacific\) · Instagram · @z · comment under @smallfriend's own post of 2024-01-01/);
  assert.match(said, /5\. 2024-06-03 21:00 UTC \(Jun 3, 2 PM US Pacific\) · X · @bigstar · post found by searching X for the name: "Happy birthday Small Friend!!"/);
  assert.match(said, /1\. 2022-06-03 15:00 UTC \(Jun 3, 8 AM US Pacific\) · Facebook · Aunt May · public post found by searching Facebook for the name/);
  assert.doesNotMatch(said, /love you both|"nice"|Small Friend new video/);
  const p = r.person;
  assert.equal(p.birth_date, '1994-06-03');
  assert.equal(p.ig, 'smallfriend');
  assert.deepEqual(p.dates[0], { date: '1994-06-03', what: 'Birthday posts on June 3; year from "28th" in 2022', from: { url: FB, site: 'facebook.com' } });
  assert.equal(p.dates[1].date, '1994');
  assert.deepEqual(p.social.read, { instagram: 1, tagged: 2, x: 2, facebook: 1, comments: 0, opened: 0 });
  assert.equal(p.social.found, true);
  assert.ok(p.social.usd >= 0.0027 * 6 + 0.0066 + 0.007);
  assert.ok(Math.abs(aiSettings().reader_spent - (0.0027 * 6 + 0.0066 + 0.007)) < 0.0002);
  assert.match(requests.at(-3).messages[0].content, /2\. bigstar .* newest posts: "by @smallfriend: on tour"/);
  // 2. the account is known now and an age is on Instagram: a full date, so Facebook is not searched
  withAge = true; ran.length = 0;
  script.push(bday({ date: '1994-06-03', what: 'Year from "30th"', line: 1 }));
  const again = await hunt();
  assert.deepEqual(ran.map((x) => x[0]).sort(), ['altimis/scweet', 'apify/instagram-post-scraper', 'apify/instagram-tagged-scraper']);
  assert.equal(again.person.social.read.facebook, null);
  assert.equal(again.person.dates.filter((d) => d.date === '1994-06-03').length, 1);
  // a run that ran out of time: the rows it had are picked up and booked; a corrected date takes the old one away
  const { callReader } = await import('../server/ai.js');
  const fake = async (actor) => (actor.startsWith('runs/') ? { status: 200, json: actor === 'runs/abc123' ? [{ id: 1 }, { id: 2 }] : [] } : { status: 400, json: { error: { message: `Actor run did not succeed (run ID: ${actor === 'a/b' ? 'abc123' : 'none1'}, status: TIMED-OUT).` } } });
  useReaderFetch(fake);
  assert.equal((await callReader('a/b', {}, { what: 'social x', maxUsd: 0.05, perItem: 0.0003, start: 0.006 })).items.length, 2);
  await assert.rejects(callReader('a/c', {}, { what: 'social x', maxUsd: 0.05 }), /did not answer/);
  useReaderFetch(async (actor) => ({ status: 200, json: /tagged/.test(actor) ? [{ url: POST2, timestamp: '2024-06-02T18:00:00.000Z', ownerUsername: 'bestie', caption: 'Happy 30th birthday', latestComments: [] }] : [] }));
  script.push(bday({ date: '1994-06-02', what: 'The first wish', line: 1 }));
  const fixed = (await hunt()).person;
  assert.equal(fixed.birth_date, '1994-06-02');
  assert.ok(!fixed.dates.some((d) => d.date === '1994-06-03' && d.from.url === again.person.social.url));
  // the birthday post's hidden comments are read in full: the first wish and the age are there
  ran.length = 0;
  useReaderFetch(async (actor, input) => { ran.push([actor, input]);
    if (/tagged/.test(actor)) return { status: 200, json: [{ url: POST2, timestamp: '2024-06-03T02:00:00.000Z', commentsCount: 31, ownerUsername: 'bestie', caption: 'handsome', latestComments: [{ text: 'Happy birthday legend', ownerUsername: 'late', timestamp: '2024-06-03T18:00:00.000Z' }] }, { url: POST1, timestamp: '2024-05-01T02:00:00.000Z', commentsCount: 9, caption: 'a trip', ownerUsername: 'q' }] };
    if (/comment-scraper/.test(actor)) return { status: 200, json: [{ postUrl: POST2, text: 'HB!!', ownerUsername: 'early', timestamp: '2024-06-03T02:16:00.000Z' }, { postUrl: POST2, text: "lol Friend's 30th", ownerUsername: 'age', timestamp: '2024-06-03T06:00:00.000Z' }, { postUrl: POST2, text: 'nice hat', ownerUsername: 'no', timestamp: '2024-06-03T06:01:00.000Z' }, { postUrl: POST2, text: 'Happy birthday legend', ownerUsername: 'late', timestamp: '2024-06-03T18:00:00.000Z' }] };
    return { status: 200, json: [] }; });
  script.push(bday({ date: '1994-06-02', what: 'First wish June 2', line: 1 }));
  await hunt();
  assert.deepEqual(ran.find((x) => /comment-scraper/.test(x[0]))[1].directUrls, [POST2]);
  const deepSaid = requests.at(-1).messages[0].content;
  assert.match(deepSaid, /1\. 2024-06-03 02:16 UTC \(Jun 2, 7 PM US Pacific\) · Instagram · @early · comment under the birthday post by @bestie/);
  assert.match(deepSaid, /2\. .*Friend's 30th/);
  assert.doesNotMatch(deepSaid, /nice hat|a trip/);
  assert.equal(deepSaid.match(/Happy birthday legend/g).length, 1);
  // the proof is counted by the app: who, how many posts, which years; an age the words do not hold is refused
  const { proofOf, sureOf, yearBefore } = await import('../server/social.js');
  const L = (iso, by, text, url = 'https://www.instagram.com/p/1/') => ({ site: 'Instagram', day: iso.slice(0, 10), ms: Date.parse(iso), by, url, kind: 'k', text });
  const ls = [L('2026-12-17T16:26:00Z', '@lena', "Don't forget to wish pep", 'https://www.instagram.com/p/2/'), L('2026-12-18T02:16:00Z', '@anissa', 'HB'), L('2026-12-18T06:23:00Z', '@tyler', 'Pepinos 41st!'), L('2026-12-19T08:00:00Z', '@rob', 'happy birthday'), L('2026-11-01T00:00:00Z', '@far', 'happy birthday')];
  const pr = proofOf('1985-12-17', ls, [1, 2, 3, 4, 5, 99], [{ line: 3, age: 41 }, { line: 3, age: 14 }, { line: 4, age: 41 }]);
  assert.equal(pr.length, 4); // the November line is no wish for December 17
  assert.deepEqual([pr[2].age, pr[2].born, pr[2].year], [41, 1985, 2026]);
  let sure = sureOf('1985-12-17', pr);
  assert.deepEqual(sure.day, { people: 4, posts: 2, years: [2026], level: 'Strong' });
  assert.equal(sure.year.level, 'Check It');
  sure = sureOf('1985-12-17', [...pr, ...proofOf('1985-12-17', [L('2025-12-17T20:00:00Z', '@me', '40 today')], [1], [{ line: 1, age: 40 }])]);
  assert.deepEqual([sure.day.level, sure.year.level, sure.year.years], ['Confirmed', 'Confirmed', [2025, 2026]]);
  assert.equal(sureOf('1985-12-17', [...pr, { ...pr[2], by: '@z', age: 40, born: 1986 }]).year.level, 'Check It');
  assert.equal(sureOf('12-17', pr).year.level, '');
  assert.equal(yearBefore({ date: '1985-12-17', sure, back: [{ year: 2024 }] }), 2023);
  assert.equal(yearBefore({ date: '12-30', sure: { day: { years: [] } } }, Date.parse('2026-12-24T00:00:00Z')), 2024);
  // one more year back, by its own button: that day's posts and comments, X in those days, everything weighed again
  const POST3 = 'https://www.instagram.com/p/DDD/', seenBack = [];
  const was = (await (await fetch(`${base}${url}?person=0`, { headers: { cookie } })).json()).person.social;
  const target = yearBefore(was);
  useReaderFetch(async (actor, input) => { seenBack.push([actor, input]);
    if (/post-scraper/.test(actor)) return { status: 200, json: [{ url: POST3, timestamp: `${target}-06-02T20:00:00.000Z`, ownerUsername: 'smallfriend', caption: `${target - 1994} today` }, { url: 'https://www.instagram.com/p/EEE/', timestamp: `${target}-09-02T20:00:00.000Z`, caption: 'later', ownerUsername: 'smallfriend' }] };
    if (/comment-scraper/.test(actor)) return { status: 200, json: [{ postUrl: POST3, text: `happy ${target - 1994}th!!`, ownerUsername: 'pal', timestamp: `${target}-06-02T22:00:00.000Z` }, { postUrl: POST3, text: 'happy birthday, years late', ownerUsername: 'old', timestamp: '2025-01-01T00:00:00.000Z' }] };
    return { status: 200, json: [] }; });
  script.push(bday({ date: '1994-06-02', what: 'Two years agree', line: 1, proof_lines: [1, 2, 3, 4], ages: [{ line: 1, age: target - 1994 }] }));
  const far = (await hunt({ person: 0, back: true })).person;
  assert.equal(seenBack.find((x) => /post-scraper/.test(x[0]))[1].onlyPostsNewerThan, `${target}-05-12`);
  assert.deepEqual(seenBack.find((x) => /comment-scraper/.test(x[0]))[1].directUrls, [POST3]);
  assert.equal(seenBack.find((x) => /scweet/.test(x[0]))[1].since, `${target}-06-01`);
  assert.doesNotMatch(requests.at(-1).messages[0].content, /years late/);
  assert.equal(far.social.sure.day.level, 'Confirmed');
  assert.equal(far.social.back[0].year, target);
  assert.ok(far.social.back[0].found >= 1 && far.social.back[0].reached);
  assert.ok(far.social.usd > was.usd);
  // nothing that year: no AI call, the proof stays, and the next tap goes one year further
  useReaderFetch(async () => ({ status: 200, json: [] }));
  const calls = requests.length, dry = (await hunt({ person: 0, back: true })).person;
  assert.equal(requests.length, calls);
  assert.deepEqual([dry.social.back.length, dry.social.back[1].year, dry.social.back[1].found, dry.birth_date], [2, target - 1, 0, '1994-06-02']);
  assert.equal(dry.social.proof.length, far.social.proof.length);
  // its own cap stops it; nothing is read
  setAiSettings({ reader_cap: 0.05 });
  ran.length = 0;
  assert.match((await hunt()).error, /social media cap of \$0\.05 a month is reached/);
  assert.equal(ran.length, 0);
  // no birthday line anywhere: no AI call, said plainly, what was found before stays
  setAiSettings({ reader_cap: 2 });
  useReaderFetch(async () => ({ status: 200, json: [{ url: POST1, timestamp: '2024-06-03T18:00:00.000Z', ownerUsername: 'a', caption: 'a trip' }] }));
  const before = requests.length;
  const none = await hunt({ person: 0, handle: 'quiet_one' });
  assert.equal(requests.length, before);
  assert.match(none.person.social.note, /none mentions their birthday/);
  assert.equal(none.person.birth_date, '1994-06-02');
  useReaderFetch(null);
});

// Stop (owner 2026-12-29). A fake call that waits until it is stopped, like the real one.
test('Stop: the search in flight is let go, no other call starts, nothing is kept, the estimate is counted', async () => {
  const { useClientFactory: use, spendState } = await import('../server/ai.js');
  let calls = 0, hearing;
  const started = new Promise((r) => { hearing = r; });
  use(() => ({ messages: { create: (params, { signal }) => new Promise((_, rej) => { calls++; signal.addEventListener('abort', () => rej(new Error('Request was aborted.'))); hearing(); }) } }));
  const kept = db.prepare('SELECT count(*) n FROM lookups').get().n, spent = spendState().spent;
  const search = post('/api/lookup', { query: 'somebody typed wrong', web: true, run: 'run-1' });
  await started;
  assert.deepEqual((await post('/api/lookup/stop', { run: 'another' })).body, { stopping: false }); // only its own search
  assert.deepEqual((await post('/api/lookup/stop', { run: 'run-1' })).body, { stopping: true });
  const r = await search;
  assert.equal(r.status, 200);
  assert.equal(r.body.stopped, true);
  assert.ok(r.body.usd > 0);
  assert.equal(calls, 1);
  assert.equal(db.prepare('SELECT count(*) n FROM lookups').get().n, kept);
  assert.ok(Math.abs(spendState().spent - spent - r.body.usd) < 0.001);
  // a Stop that overtook its own search: the search never starts and costs nothing
  await post('/api/lookup/stop', { run: 'run-2' });
  assert.deepEqual((await post('/api/lookup', { query: 'too late', web: true, run: 'run-2' })).body, { stopped: true, usd: 0 });
  assert.equal(calls, 1);
  const snap = await (await fetch(base + '/api/debug/snapshot', { headers: { cookie } })).text();
  assert.match(snap, /"somebody typed wrong" → STOPPED by the owner/);
});

test('Stop during the second dig stops too: the half answer is not passed off as the result', async () => {
  const { useClientFactory: use } = await import('../server/ai.js');
  let calls = 0, hearing;
  const second = new Promise((r) => { hearing = r; });
  use(() => ({ messages: { create: (params, { signal }) => { calls++;
    if (calls === 1) return Promise.resolve({ stop_reason: 'tool_use', usage: { input_tokens: 100000, output_tokens: 10 }, content: [...searched([URL1]), answer([{ ...fifty, birth_date: '' }])] });
    return new Promise((_, rej) => { signal.addEventListener('abort', () => rej(new Error('Request was aborted.'))); hearing(); }); } } }));
  const search = post('/api/lookup', { query: 'half found', web: true, run: 'run-3' });
  await second;
  await post('/api/lookup/stop', { run: 'run-3' });
  const r = await search;
  assert.equal(r.body.stopped, true);
  assert.equal(r.body.people, undefined);
  assert.equal(calls, 2);
});

test('Stop on a question and on the social media search; the reader run under way is still booked at its real cost', async () => {
  const { useClientFactory: use, useReaderFetch, spendState, recentCalls } = await import('../server/ai.js');
  const id = db.prepare('SELECT max(id) id FROM lookups').get().id;
  const asks = () => (JSON.parse(db.prepare('SELECT result FROM lookups WHERE id = ?').get(id).result).asks || []).length;
  const had = asks();
  let hearing, started = new Promise((r) => { hearing = r; });
  use(() => ({ messages: { create: (params, { signal }) => new Promise((_, rej) => { signal.addEventListener('abort', () => rej(new Error('Request was aborted.'))); hearing(); }) } }));
  const q = post(`/api/lookups/${id}/ask`, { question: 'is that right?', run: 'run-4' });
  await started;
  await post('/api/lookup/stop', { run: 'run-4' });
  assert.deepEqual((await q).body, { stopped: true });
  assert.equal(asks(), had);

  // social media
  setAiSettings({ apify_key: 'apify_api_FAKEFAKEFAKEFAKE1234', reader_cap: 5 });
  const readers = []; let finish;
  started = new Promise((r) => { hearing = r; });
  useReaderFetch((actor) => { readers.push(actor); hearing(); return new Promise((r) => { finish = () => r({ status: 200, json: [{ username: 'x' }] }); }); });
  const person = db.prepare('INSERT INTO lookups (query, result, names, usd) VALUES (?, ?, ?, 0)').run('small friend', JSON.stringify({ query: 'small friend', people: [{ kind: 'person', known_as: 'Small Friend', birth_name: '', names: [], dates: [] }] }), 'Small Friend').lastInsertRowid;
  assert.equal((await post(`/api/lookups/${person}/social`, { person: 0, run: 'run-5' })).body.run, 'run-5');
  await started;
  assert.equal((await post('/api/lookup/stop', { run: 'run-5' })).body.stopping, true);
  let how;
  for (let i = 0; i < 100; i++) { how = await (await fetch(`${base}/api/lookups/${person}/social?person=0`, { headers: { cookie } })).json(); if (!how.running) break; await new Promise((r) => setTimeout(r, 10)); }
  assert.deepEqual(how, { running: false, stopped: true });
  assert.equal(readers.length, 1); // nothing new was started
  const spent = spendState().spent;
  finish(); await new Promise((r) => setTimeout(r, 20));
  assert.ok(spendState().spent > spent);
  assert.equal(recentCalls(1)[0].ok, true);
  assert.equal(JSON.parse(db.prepare('SELECT result FROM lookups WHERE id = ?').get(person).result).people[0].social, undefined);
});
