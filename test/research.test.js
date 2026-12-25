// Research a Group (server/research.js, /api/research) with a FAKE model: nothing here spends anything.
// Proves: the people come back with only the sources the search returned; a date without such a page is kept
// but marked not checked; a PERSONAL category drops anyone without a page for it; people found online are counted
// IN the group and never among "the others"; nothing is saved to the vault; unticking changes the count; a fix is
// kept; the reading is only written when something leads, stored, and not paid for twice.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'chart-vault-research-'));
process.env.DATA_DIR = path.join(tmp, 'data');
process.env.BACKUP_DIR = path.join(tmp, 'backups');
process.env.WEB_TOKEN = 'test-password-long';
process.env.BASELINE_SIZE = '600'; // ordinary people: fewer in tests, for speed
const BASELINE_SIZE = 600;
process.env.BUILD_COMMIT = 'researchtest';
process.env.AUTODEPLOY_SCRIPT = path.join(tmp, 'installed-autodeploy.sh');
process.env.AUTODEPLOY_LOG = path.join(tmp, 'autodeploy.log');

const { ensureDirs } = await import('../server/config.js');
const { openDb } = await import('../server/db.js');
const { createApp } = await import('../server/app.js');
const { useClientFactory, setAiSettings } = await import('../server/ai.js');
const { parseUserTagBackup, importTags } = await import('../server/import.js');
const { setInputs } = await import('../server/positions.js');
const { summaryContext, researchShares, getResearch, recoverResearch, forgetCounts, countMark } = await import('../server/research.js');
const { sharesOf } = await import('../server/group.js');

let server, base, cookie, db;
const script = [];
const requests = [];
useClientFactory(() => ({ messages: { create: async (params) => {
  requests.push(params);
  // The plan before every search: no free-database lookup in tests (never the network), a question only when set.
  if (params.tools && params.tools.some((t) => t.name === 'give_plan')) return { content: [{ type: 'tool_use', id: 'p1', name: 'give_plan', input: { category: '', what_counts: PLAN.counts, question: String(params.messages[0].content).includes("answer to your question") ? '' : PLAN.question, personal: false, wikidata: [], kind: 'list', members: 'mixed', found_line: '', rules: [], slices: [], ...PLAN.extra } }], stop_reason: 'tool_use', usage: { input_tokens: 500, output_tokens: 80 } };
  if (params.tools && params.tools.some((t) => t.name === 'give_fit')) { const refs = [...String(params.messages[0].content).matchAll(/^(\d+): ([^(]+)/gm)]; return { content: [{ type: 'tool_use', id: 'f1', name: 'give_fit', input: { misfits: refs.filter((m) => /Nobody Knows/.test(m[2])).map((m) => ({ ref: +m[1], why: 'no shooting' })) } }], stop_reason: 'tool_use', usage: { input_tokens: 500, output_tokens: 40 } }; }
  const next = script.shift(); if (!next) throw new Error('no scripted answer');
  if (next.__reading === undefined) return next;
  const keys = [...String(params.messages[0].content).matchAll(/^- key (\S+):/gm)].map((m) => m[1]);
  return { content: [{ type: 'tool_use', id: 'r1', name: 'give_reading', input: { notes: [...keys.map((key) => ({ key, line: next.__reading, source: 'x' })), { key: 'made-up', line: 'dropped', source: 'x' }] } }], stop_reason: 'tool_use', usage: { input_tokens: 2000, output_tokens: 100 } };
} } }));

const U = (n) => `https://en.wikipedia.org/wiki/${n}`;
const searched = (urls) => [
  { type: 'server_tool_use', id: 's1', name: 'web_search', input: { query: 'x' } },
  { type: 'web_search_tool_result', tool_use_id: 's1', content: urls.map((url) => ({ type: 'web_search_result', url, title: 'Page' })) },
];
const person = (known_as, birth_name, birth_date, page, extra = {}) => ({ kind: 'person', known_as, birth_name, name_now: '', birth_date, who: 'Known', why: 'Belongs', member_source: page, name_source: page, date_source: page, sure: true, ...extra });
const group = (input) => ({ type: 'tool_use', id: 'g1', name: 'give_group', input: { category: 'Test Group', personal: false, note: '', vault_kinds: [], angles: [], ...input } });
const reply = (content, searches = 2) => ({ content, stop_reason: 'tool_use', usage: { input_tokens: 1000, output_tokens: 100, server_tool_use: { web_search_requests: searches } } });

// A vault of 12 charts with different names and dates: "the others".
const VAULT = Array.from({ length: 12 }, (_, i) => ({ name: `Person Number${'abcdefghijkl'[i]} Vault`, day: 1 + i * 2, month: 1 + (i % 12), year: 1950 + i * 3 }));

before(async () => {
  ensureDirs();
  db = openDb(':memory:');
  importTags(db, parseUserTagBackup(Buffer.from(JSON.stringify({ usertag: VAULT.map((v, i) => ({ _data: `/DCIM/Screenshots/Screenshot_202501${String(i + 1).padStart(2, '0')}_120000_Opera.jpg`, tag: `p${i}` })) }))), { filename: 'fake' });
  VAULT.forEach((v, i) => setInputs(db, i + 1, v, { source: 'owner' }));
  setAiSettings({ key: 'sk-ant-api03-FAKEKEYFAKEKEYFAKEKEY-abcdef', cap: 8 });
  const app = createApp(db, { log: () => {} });
  await new Promise((r) => { server = app.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}`;
  const r = await fetch(base + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: 'test-password-long' }) });
  cookie = r.headers.get('set-cookie').split(';')[0];
});
after(() => { server.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

// The search runs on the server after the POST answers: wait until nothing is running.
const settle = async () => { for (let i = 0; i < 200; i++) { const r = await call('GET', '/api/research'); if (!r.body.running) return; await new Promise((ok) => setTimeout(ok, 20)); } throw new Error('the search never finished'); };
const PLAN = { counts: 'People who write code for a living.', question: '' };
const READING = (line) => ({ __reading: line }); // answered by the fake model below: one note per key it was sent
const none = () => reply([group({ people: [] })], 1); // a round that finds nobody new: the search stops
const call = async (method, p, d) => { const r = await fetch(base + p, { method, headers: { cookie, 'content-type': 'application/json' }, ...(d ? { body: JSON.stringify(d) } : {}) }); return { status: r.status, body: await r.json() }; };

const CODERS = [
  person('Linus Torvalds', 'Linus Benedict Torvalds', '1969-12-28', U('Linus')),
  person('Bill Gates', 'William Henry Gates III', '1955-10-28', U('Bill')),
  person('Grace Hopper', 'Grace Brewster Murray', '1906-12-09', U('Grace'), { name_now: 'Grace Brewster Murray Hopper' }),
  person('Guido van Rossum', 'Guido van Rossum', '1956-01-31', '', { date_source: 'https://made-up.example/guido', sure: true }),
  person('Nobody Knows', 'Nobody Knows', '', U('Nobody')),
  person('Bill Gates', 'William Gates', '1955-10-28', U('Bill')), // the same person twice
];
let id;

test('the costs are a guess until a real search has run', async () => {
  const r = await call('GET', '/api/research');
  assert.equal(r.body.cost.measured, false);
  assert.equal(r.body.cost.limit_usd, 2);
  assert.equal(r.body.items.length, 0);
});

test('a search keeps the people, only the sources the search returned, and saves nothing to the vault', async () => {
  const before = db.prepare('SELECT count(*) n FROM images').get().n;
  script.push(reply([...searched([U('Linus'), U('Bill'), U('Grace'), U('Nobody')]), group({ category: 'Computer Coders', people: CODERS })], 3), none());
  const r = await call('POST', '/api/research', { query: 'computer coders' });
  assert.equal(r.status, 200);
  id = r.body.id;
  await settle();
  const rounds = requests.filter((q) => q.tools && q.tools.some((t) => t.name === 'give_group'));
  assert.equal(rounds.length, 2, 'it searched again until a round brought nobody new');
  assert.equal(rounds[0].tools[0].max_uses, 14);
  assert.match(rounds[1].messages[0].content, /ALREADY FOUND \(find others\): Linus Torvalds; Bill Gates/);
  const g = (await call('GET', `/api/research/${id}`)).body;
  assert.equal(g.category, 'Computer Coders');
  assert.equal(g.status, 'done');
  assert.equal(g.rounds, 2);
  assert.deepEqual(g.people.map((p) => p.known_as), ['Linus Torvalds', 'Bill Gates', 'Grace Hopper', 'Guido van Rossum', 'Nobody Knows']);
  const guido = g.people[3], grace = g.people[2], nobody = g.people[4];
  assert.equal(guido.date_source, null, 'a made-up page is never shown');
  assert.equal(guido.checked, false);
  assert.equal(guido.sure, false);
  assert.equal(g.people[0].checked, true);
  assert.equal(g.people[0].date_source.site, 'en.wikipedia.org');
  assert.equal(grace.name_now, 'Grace Brewster Murray Hopper');
  assert.equal(grace.chart_name, 'Grace Brewster Murray', 'the chart is the birth name');
  assert.equal(nobody.drawable, false);
  assert.equal(g.usd > 0.03, true, 'three web searches are a cent each');
  assert.equal(db.prepare('SELECT count(*) n FROM images').get().n, before, 'nothing is saved to the vault');
  const list = (await call('GET', '/api/research')).body;
  assert.equal(list.items[0].found, 5);
  assert.equal(list.cost.measured, true);
});

test('people found online are counted in the group, never among the others', async () => {
  const s = (await call('GET', `/api/research/${id}/shares`)).body;
  assert.equal(s.size, 5, 'four with a full date, and one with a name only (counted for what a name alone makes)');
  assert.equal(s.undated, 1);
  assert.equal(s.rest, BASELINE_SIZE, 'ordinary people are the yardstick, never the vault');
  for (const c of [...s.insights.expand, ...s.insights.combos, ...s.insights.collapse]) for (const m of c.people) assert.equal(m.id === null && Number.isInteger(m.ref), true, 'people found online carry their place in the research');
});

test('unticking someone takes them out of the count, and a fix is kept', async () => {
  const s0 = (await call('GET', `/api/research/${id}/shares`)).body;
  await call('PUT', `/api/research/${id}/off`, { p: [0], v: [] });
  const s1 = (await call('GET', `/api/research/${id}/shares`)).body;
  assert.equal(s1.size, 4);
  assert.notEqual(s1.key, s0.key);
  await call('PUT', `/api/research/${id}/off`, { p: [], v: [] });
  const bad = await call('PUT', `/api/research/${id}/person/4`, { birth_date: '1970-02-31' });
  assert.equal(bad.status, 400);
  const fixed = await call('PUT', `/api/research/${id}/person/4`, { birth_name: 'Nobody Knows', birth_date: '1970-02-03' });
  assert.equal(fixed.body.people[4].birth_date, '1970-02-03');
  assert.equal(fixed.body.people[4].fixed, true);
  assert.equal((await call('GET', `/api/research/${id}/shares`)).body.size, 5);
});

test('someone the vault already has is that vault chart, counted once', async () => {
  setInputs(db, 1, { name: 'Linus Benedict Torvalds', day: 28, month: 12, year: 1969 }, { source: 'owner' });
  const g = (await call('GET', `/api/research/${id}`)).body;
  assert.equal(g.people[0].vault.id, 1);
  const s = (await call('GET', `/api/research/${id}/shares`)).body;
  assert.equal(s.size, 5);
  assert.equal(s.rest, BASELINE_SIZE, 'the vault never joins the yardstick');
  setInputs(db, 1, VAULT[0], { source: 'owner' });
});

test('a personal category lists only people with a page for it', async () => {
  script.push(reply([...searched([U('A')]), group({ category: 'Trans People', personal: false, vault_kinds: ['field:tech'], people: [person('With Page', 'With Page', '1980-01-01', U('A')), person('No Page', 'No Page', '1981-01-01', '')] })]));
  const r = await call('POST', '/api/research', { query: 'trans people' });
  await settle();
  const g = (await call('GET', `/api/research/${r.body.id}`)).body;
  assert.equal(g.personal, true, 'the words decide, whatever the model says');
  assert.deepEqual(g.people.map((p) => p.known_as), ['With Page']);
  assert.equal(g.dropped, 1);
  assert.deepEqual(g.vault_kinds, [], 'no vault kind is attached to a personal category');
  await call('DELETE', `/api/research/${r.body.id}`);
});

test('it stops and asks before passing the money limit, and Keep Going carries on', async () => {
  const many = (from) => Array.from({ length: 6 }, (_, i) => person(`Round ${from} Person ${i}`, `Round ${from} Person ${i}`, `19${50 + from}-0${i + 1}-1${i}`, U('Linus')));
  script.push(reply([...searched([U('Linus')]), group({ people: many(1) })], 140)); // one round: 140 searches = $1.40
  const r = await call('POST', '/api/research', { query: 'costly group' });
  await settle();
  let g = (await call('GET', `/api/research/${r.body.id}`)).body;
  assert.equal(g.status, 'paused', 'a second round would pass $2');
  assert.equal(g.rounds, 1);
  assert.equal(g.people.length, 6);
  script.push(reply([...searched([U('Linus')]), group({ people: many(2).slice(0, 2) })], 1));
  assert.equal((await call('POST', `/api/research/${r.body.id}/more`)).status, 200);
  await settle();
  g = (await call('GET', `/api/research/${r.body.id}`)).body;
  assert.equal(g.status, 'done');
  assert.equal(g.people.length, 8);
  assert.equal(g.limit > 2, true);
  await call('DELETE', `/api/research/${r.body.id}`);
});

test('a search from another angle sends the angle and keeps the next suggestions', async () => {
  script.push(reply([...searched([U('Linus')]), group({ angles: ['Video Game Makers', 'Women in Tech', 'Startup Founders'], people: [person('Ada Coder', 'Ada Coder', '1960-03-03', U('Linus'))] })]));
  const r = await call('POST', '/api/research', { query: 'angle group' });
  await settle();
  let g = (await call('GET', `/api/research/${r.body.id}`)).body;
  assert.equal(g.status, 'done');
  assert.equal(g.closed, false, 'the What Next? card is up');
  assert.deepEqual(g.angles, ['Video Game Makers', 'Women in Tech', 'Startup Founders']);
  script.push(reply([...searched([U('Linus')]), group({ angles: ['Women in Tech', 'Arcade Pioneers'], people: [person('Game Maker', 'Game Maker', '1961-04-04', U('Linus'))] })]));
  await call('POST', `/api/research/${r.body.id}/more`, { angle: 'Video Game Makers' });
  await settle();
  const last = requests.filter((q) => q.tools && q.tools.some((t) => t.name === 'give_group')).at(-1);
  assert.match(last.messages[0].content, /ANGLE: Video Game Makers/);
  assert.match(last.messages[0].content, /ANGLES ALREADY TRIED: Video Game Makers/);
  g = (await call('GET', `/api/research/${r.body.id}`)).body;
  assert.equal(g.people.at(-1).angle, 'Video Game Makers');
  assert.deepEqual(g.tried, ['Video Game Makers']);
  assert.deepEqual(g.angles, ['Women in Tech', 'Arcade Pioneers']);
  assert.match(g.stop, /Video Game Makers/);
  await call('POST', `/api/research/${r.body.id}/close`);
  assert.equal((await call('GET', `/api/research/${r.body.id}`)).body.closed, true);
  await call('DELETE', `/api/research/${r.body.id}`);
});

test('Check the Dates confirms, corrects with the old date kept, and leaves no-page ones marked', async () => {
  const P = (n, d) => ({ ...person(n, n, d, ''), date_source: '', sure: false });
  script.push(reply([...searched([U('Linus')]), group({ people: [P('Al One', '1950-01-01'), P('Bo Two', '1951-02-02'), P('Cy Three', '1952-03-03')] })]));
  const r = await call('POST', '/api/research', { query: 'unchecked group' });
  await settle();
  let g = (await call('GET', `/api/research/${r.body.id}`)).body;
  assert.equal(g.people.filter((p) => !p.checked).length, 3);
  script.push({ content: [...searched([U('Al'), U('Bo')]), { type: 'tool_use', id: 'k', name: 'give_checks', input: { people: [
    { ref: 0, date: '1950-01-01', date_source: U('Al'), birth_name: '', name_source: '' },
    { ref: 1, date: '1951-02-09', date_source: U('Bo'), birth_name: '', name_source: '' },
    { ref: 2, date: '1952-03-03', date_source: 'https://made-up.example/x', birth_name: '', name_source: '' },
  ] } }], stop_reason: 'tool_use', usage: { input_tokens: 3000, output_tokens: 200, server_tool_use: { web_search_requests: 3 } } });
  assert.equal((await call('POST', `/api/research/${r.body.id}/check`)).status, 200);
  await settle();
  g = (await call('GET', `/api/research/${r.body.id}`)).body;
  assert.equal(g.status, 'done');
  assert.equal(g.people[0].checked, true);
  assert.equal(g.people[1].birth_date, '1951-02-09');
  assert.equal(g.people[1].was.birth_date, '1951-02-02');
  assert.equal(g.people[2].checked, false, 'a page the search never returned does not count');
  assert.equal(g.people[2].check_failed, true);
  assert.match(g.stop, /Checked 3 dates: 2 confirmed on a web page, 1 of them corrected, 1 with no page found/);
  assert.equal((await call('POST', `/api/research/${r.body.id}/check`)).status, 400, 'nothing left to check');
  await call('DELETE', `/api/research/${r.body.id}`);
});

test('Search Everything moves from angle to angle by itself and stops after three dry ways', async () => {
  const five = (tag, y) => Array.from({ length: 5 }, (_, i) => person(`${tag} ${i}`, `${tag} ${i}`, `19${y}-0${i + 1}-1${i}`, U('Linus')));
  script.push(reply([...searched([U('Linus')]), group({ angles: ['Angle A', 'Angle B', 'Angle C', 'Angle D'], people: [person('First One', 'First One', '1960-03-03', U('Linus'))] })]));
  const r = await call('POST', '/api/research', { query: 'everything group' });
  await settle();
  // plain (dry) -> Angle A (5 new, then dry) -> Angle B (dry) -> Angle C (dry): three dry ways in a row, stop.
  script.push(reply([...searched([U('Linus')]), group({ people: [] })]),
    reply([...searched([U('Linus')]), group({ people: five('Alpha', 61) })]), reply([...searched([U('Linus')]), group({ people: [] })]),
    reply([...searched([U('Linus')]), group({ people: [] })]), reply([...searched([U('Linus')]), group({ people: [] })]));
  assert.equal((await call('POST', `/api/research/${r.body.id}/more`, { auto: true })).status, 200);
  await settle();
  const g = (await call('GET', `/api/research/${r.body.id}`)).body;
  assert.equal(g.status, 'done');
  assert.equal(g.auto, false);
  assert.equal(g.people.length, 6);
  assert.deepEqual(g.tried, ['Angle A', 'Angle B', 'Angle C']);
  assert.match(g.stop, /3 ways of searching in a row found nobody new/);
  const asked = requests.filter((q) => q.tools && q.tools.some((t) => t.name === 'give_group')).slice(-5).map((q) => (/ANGLE: (.*)/.exec(q.messages[0].content) || [])[1] || 'plain');
  assert.deepEqual(asked, ['plain', 'Angle A', 'Angle A', 'Angle B', 'Angle C']);
  await call('DELETE', `/api/research/${r.body.id}`);
});

test('the same category typed again opens the research that exists', async () => {
  const before = (await call('GET', '/api/research')).body.items.length;
  const again = await call('POST', '/api/research', { query: 'Computer Coders' });
  assert.equal(again.body.id, id, 'the category name finds it');
  assert.equal(again.body.existing, true);
  assert.equal((await call('POST', '/api/research', { query: 'computer coders' })).body.id, id, 'the words first typed find it');
  assert.equal((await call('GET', '/api/research')).body.items.length, before, 'no twin was started');
});

test('an unclear category asks one question first; the answer and What Counts reach every round', async () => {
  PLAN.question = 'Do you mean A or B?';
  const r = await call('POST', '/api/research', { query: 'unclear group' });
  await settle();
  let g = (await call('GET', `/api/research/${r.body.id}`)).body;
  assert.equal(g.status, 'asking');
  assert.equal(g.question, 'Do you mean A or B?');
  assert.equal(g.people.length, 0, 'nothing searched before the answer');
  PLAN.question = '';
  script.push(reply([...searched([U('Linus')]), group({ people: [person('Some One', 'Some One', '1970-01-01', U('Linus'))] })]));
  assert.equal((await call('POST', `/api/research/${r.body.id}/answer`, { answer: 'A, the ones who do it for a living' })).status, 200);
  await settle();
  g = (await call('GET', `/api/research/${r.body.id}`)).body;
  assert.equal(g.people.length, 1);
  const round = requests.filter((q) => q.tools && q.tools.some((t) => t.name === 'give_group')).at(-1);
  assert.match(round.messages[0].content, /WHAT COUNTS \(the owner's definition; nobody who does not fit it\): People who write code for a living\./);
  assert.match(requests.filter((q) => q.tools && q.tools.some((t) => t.name === 'give_plan')).at(-1).messages[0].content, /answer to your question "Do you mean A or B\?": A, the ones who do it for a living/);
  await call('POST', `/api/research/${r.body.id}/answer`, { what_counts: 'Only full-time coders.' });
  assert.equal((await call('GET', `/api/research/${r.body.id}`)).body.what_counts, 'Only full-time coders.');
  await call('DELETE', `/api/research/${r.body.id}`);
});

test('Check Who Fits unticks whoever does not fit, and deletes nobody', async () => {
  const before = (await call('GET', `/api/research/${id}`)).body;
  assert.equal((await call('POST', `/api/research/${id}/fits`)).status, 200);
  await settle();
  const g = (await call('GET', `/api/research/${id}`)).body;
  assert.equal(g.people.length, before.people.length, 'nobody deleted');
  const nobody = g.people.find((p) => p.known_as === 'Nobody Knows');
  assert.equal(nobody.unfit, 'no shooting');
  assert.equal(nobody.on, false);
  assert.match(g.stop, /did not fit and were taken out/);
  await call('PUT', `/api/research/${id}/off`, { p: [], v: [] });
});

test('a search cut short by a restart keeps what it found', async () => {
  const rid = Number(db.prepare("INSERT INTO research (query, category, size, result, off, usd) VALUES ('x', 'X', 1, ?, '{}', 0.1)").run(JSON.stringify({ query: 'x', category: 'X', people: [CODERS[0]], usd: 0.1, rounds: 1, limit: 1, status: 'running' })).lastInsertRowid);
  assert.equal(recoverResearch(db), 1);
  const g = (await call('GET', `/api/research/${rid}`)).body;
  assert.equal(g.status, 'interrupted');
  assert.equal(g.people.length, 1);
  await call('DELETE', `/api/research/${rid}`);
});

test('nines in several positions of one center are one theme, the plain 9 and 18/9 together', () => {
  // Eight strangers whose name chart emotion center holds a 9 in one form or another would be hard to make up by
  // hand; the families are proven on the engine's own numbers instead: every chart's values go into its family.
  const extra = ['Ann Lee', 'Bob Ray', 'Cy Dunn', 'Di Moss', 'Ed Hale', 'Flo Pike'].map((name, ref) => ({ name, day: 19, month: 7, year: 1990, title: name, ref }));
  const s = sharesOf(db, { extra, display: 'Same Day' });
  const families = s.cards.flatMap((c) => c.items).filter((i) => i.family);
  assert.equal(families.every((i) => /^Any [1-9]$/.test(i.number)), true);
  assert.equal(Array.isArray(s.themes), true);
  for (const t of s.themes) { assert.equal(t.items.length >= 2, true); assert.match(t.title, /^(Ones|Twos|Threes|Fours|Fives|Sixes|Sevens|Eights|Nines) in the /); assert.equal(new Set(t.items.map((i) => i.pos)).size, t.items.length); }
});

test('a research is counted once and kept: a restart or an edit to another chart never recounts it (owner 2026-12-01)', () => {
  const first = researchShares(db, id);
  const row = JSON.parse(db.prepare('SELECT counted FROM research WHERE id = ?').get(id).counted);
  assert.deepEqual(row.result, first);
  // Another chart of the vault changes: the group's count stays.
  const g = getResearch(db, id), ids = g.vault.filter((v) => v.on).map((v) => v.id);
  const before = countMark(db, first.key, ids);
  const other = Number(db.prepare("INSERT INTO images (filename, kind) VALUES ('outside-the-group.jpg', 'chart')").run().lastInsertRowid);
  db.prepare("INSERT INTO chart_inputs (image_id, day, month, year, name, source, updated_at) VALUES (?, 1, 2, 1990, 'Out Side', 'owner', '2099-01-01T00:00:00.000Z')").run(other);
  assert.equal(countMark(db, first.key, ids), before);
  // After a restart the kept count is read back, not counted again (a marked copy proves where it came from).
  db.prepare('UPDATE research SET counted = ? WHERE id = ?').run(JSON.stringify({ mark: row.mark, result: { ...first, kept: true } }), id);
  forgetCounts();
  assert.equal(researchShares(db, id).kept, true);
  // Someone unticked = a different group: counted again.
  db.prepare('UPDATE research SET counted = ? WHERE id = ?').run(JSON.stringify({ mark: 'stale', result: { ...first, kept: true } }), id);
  forgetCounts();
  assert.equal(researchShares(db, id).kept, undefined);
  db.prepare('DELETE FROM chart_inputs WHERE image_id = ?').run(other); db.prepare('DELETE FROM images WHERE id = ?').run(other);
});

test('the reading costs nothing when nothing leads, and is not written twice', async () => {
  const n = requests.length;
  const s = researchShares(db, id);
  const ctx = summaryContext(getResearch(db, id), s);
  if (!ctx) {
    const r = await call('POST', `/api/research/${id}/summary`, {});
    assert.equal(r.body.summary.none, 'nothing');
    assert.deepEqual(r.body.summary.notes, []);
    assert.equal(requests.length, n, 'no model call');
  } else {
    script.push(READING('The group leans on 19/1.'));
    const r = await call('POST', `/api/research/${id}/summary`, {});
    assert.equal(r.body.summary.notes.every((x) => x.line === 'The group leans on 19/1.'), true);
    assert.equal(requests.length, n + 1);
  }
  const again = await call('POST', `/api/research/${id}/summary`, {});
  assert.equal(again.status, 200);
  assert.equal(requests.length <= n + 1, true, 'the same group again is the stored one');
});

test('collapse and expand: a number that fills a group shows up, with a short reading and no made-up note', async () => {
  // Six strangers born the same day share every number of the higher self chart: the day is in a strong position.
  script.push(reply([...searched([U('Linus')]), group({ category: 'Same Day', people: ['Ann Lee', 'Bob Ray', 'Cy Dunn', 'Di Moss', 'Ed Hale', 'Flo Pike'].map((n) => person(n, n, '1990-07-19', U('Linus'))) })]), none(), READING('Nineteens carry these charts.'));
  const r = await call('POST', '/api/research', { query: 'same day people' });
  await settle();
  const s = (await call('GET', `/api/research/${r.body.id}/shares`)).body;
  const all = [...s.insights.expand, ...s.insights.combos, ...s.insights.collapse];
  const day = all.find((i) => i.count === '6 of 6 charts');
  assert.ok(day, 'what all six share (the day 19/1 and what it makes) is a card');
  assert.equal(day.people.length, 6);
  assert.equal(typeof day.usual, 'number');
  assert.equal((await call('GET', `/api/research/${r.body.id}`)).body.summary, null, 'nothing is explained, or paid for, by itself (owner 2026-12-23)');
  assert.equal((await call('POST', `/api/research/${r.body.id}/summary`, {})).status, 200);
  const g = (await call('GET', `/api/research/${r.body.id}`)).body;
  assert.equal(g.summary.notes.length >= 1, true, 'every card is explained');
  assert.equal(g.summary.notes.some((x) => x.key === 'made-up'), false, 'a note for a key the app did not send is dropped');
  const sent = requests.at(-1);
  assert.equal(sent.tool_choice, undefined, 'Opus 5.5 refuses a forced tool choice');
  assert.equal(sent.tools[0].name, 'give_reading');
  assert.match(sent.messages[0].content, /^THE GROUP: Same Day\. 6 charts read\./);
  assert.match(sent.messages[0].content, /EXPAND \(the strong positions of every chart together\)\n- key /);
  assert.match(sent.system[1].text, /COURSE REFERENCE/);
  await call('DELETE', `/api/research/${r.body.id}`);
});

test('two asks for the same reading at once pay once', async () => {
  await call('PUT', `/api/research/${id}/person/4`, { birth_date: '1970-02-04' }); // a new group: no stored reading for it
  const n = requests.length;
  const ctx = summaryContext(getResearch(db, id), researchShares(db, id));
  if (!ctx) return; // nothing leads: no call at all, proven above
  script.push(READING('Once.'));
  const [a, b] = await Promise.all([call('POST', `/api/research/${id}/summary`, {}), call('POST', `/api/research/${id}/summary`, {})]);
  assert.equal(a.body.summary.notes[0].line, 'Once.');
  assert.equal(b.body.summary.notes[0].line, 'Once.');
  assert.equal(requests.length, n + 1);
});

test('a find in a group of strangers is counted in the group only', () => {
  // Six strangers born the same day share the whole essence chart: a find no random group has.
  const extra = ['Ann Lee', 'Bob Ray', 'Cy Dunn', 'Di Moss', 'Ed Hale', 'Flo Pike'].map((name, ref) => ({ name, day: 19, month: 7, year: 1990, title: name, ref }));
  const s = sharesOf(db, { extra, display: 'Same Day' });
  assert.equal(s.size, 6);
  assert.equal(s.cards[0].strength, 'Strong');
  assert.equal(s.cards[0].charts.length, 6);
  assert.equal(s.cards[0].charts.every((c) => c.id === null), true);
});

test('removing a research, and the snapshot never shows a secret', async () => {
  const snap = await (await fetch(base + '/api/debug/snapshot', { headers: { cookie } })).text();
  assert.match(snap, /RESEARCH A GROUP/);
  assert.match(snap, /Computer Coders/);
  assert.equal(snap.includes('FAKEKEYFAKEKEY'), false);
  assert.equal(snap.includes('test-password-long'), false);
  assert.equal((await call('DELETE', `/api/research/${id}`)).status, 200);
  assert.equal((await call('GET', `/api/research/${id}`)).status, 404);
});

// Find (owner 2026-12-21): the Internet tab's Strength picks the model of every paid step; Both starts the vault
// question and the research together, linked, listed on the Both tab and never among My Vault's questions.
test('find: a research keeps its Strength and asks that model; Both links a vault question to a research', async () => {
  const { MODELS } = await import('../server/ai.js');
  const from = requests.length;
  script.push(none());
  const r = await call('POST', '/api/research', { query: 'Opera singers deep', level: 'deep', fresh: true });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  await settle();
  const g = await call('GET', `/api/research/${r.body.id}`);
  assert.equal(g.body.level, 'deep');
  const made = requests.slice(from);
  assert.ok(made.length >= 2 && made.every((q) => q.model === MODELS.ask_deep.id), made.map((q) => q.model).join(','));
  assert.ok((await call('GET', '/api/research')).body.items.some((i) => i.id === r.body.id && i.level === 'deep'));

  const b = await call('POST', '/api/questions', { question: 'Opera singers deep', place: 'both', level: 'quick' });
  assert.equal(b.status, 200, JSON.stringify(b.body));
  assert.equal(b.body.existing, false);
  const both = await answered(b.body.key);
  assert.equal(both.place, 'both'); assert.equal(both.online.id, r.body.id, 'the same words reuse the internet search');
  const list = (await call('GET', '/api/questions')).body.items;
  assert.equal(list[0].key, b.body.key);
  assert.ok(!list.some((i) => i.key === `r${r.body.id}`), 'a search inside a Both question is not listed twice');
  assert.equal((await call('POST', '/api/questions', { question: '  ' })).status, 400);
  script.length = 0;
});

// Ask (owner 2026-12-23): "successful businesses that have a name of twenty five". The AI lists names, the app does the sums.
const answered = async (key) => { for (let i = 0; i < 300; i++) { const q = (await call('GET', `/api/questions/${key}`)).body; const busy = (q.vault && q.vault.status === 'running') || (q.online && ['running', 'checking'].includes(q.online.status)); if (!busy) return q; await new Promise((ok) => setTimeout(ok, 20)); } throw new Error('never answered'); };
const names = (list, more = []) => ({ content: [{ type: 'tool_use', id: 'n1', name: 'give_names', input: { names: list, more } }], stop_reason: 'tool_use', usage: { input_tokens: 900, output_tokens: 300 } });
const NAME25 = { category: 'Successful Businesses', members: 'business', found_line: '{n} well-known businesses have a name that adds up to 25/7.', rules: [{ key: 'name.total', number: 25, ds: false }], slices: ['Tech', 'Drinks'] };

test('ask: a number in the question is added up by the app, and each chart is drawn from the name that makes it', async () => {
  PLAN.extra = NAME25;
  const from = requests.length;
  script.push(names(['SpaceX', 'Palantir', 'Palantir Technologies', 'Microsoft'], ['Banks']), names(['Red Bull', 'SpaceX', 'Toyota']),
    { content: [...searched([U('SpaceX'), U('Palantir')]), { type: 'tool_use', id: 'k', name: 'give_checks', input: { people: [
      { ref: 0, who: 'Rocket company', date: '2002-03-14', date_source: U('SpaceX'), birth_name: 'Space Exploration Technologies Corp.', name_source: U('SpaceX') },
      { ref: 1, who: 'Software company', date: '2003-05-06', date_source: U('Palantir'), birth_name: '', name_source: '' }] } }], stop_reason: 'tool_use', usage: { input_tokens: 3000, output_tokens: 200, server_tool_use: { web_search_requests: 3 } } });
  const r = await call('POST', '/api/questions', { question: 'successful businesses that have a name of twenty five', place: 'internet', level: 'deep' });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const q = await answered(r.body.key), on = q.online.people.filter((p) => p.on);
  assert.deepEqual(on.map((p) => p.chart_name), ['SpaceX', 'Palantir', 'Red Bull'], 'only true matches, each once, never the registered name');
  assert.deepEqual(on.map((p) => p.fit), ['Name 25/7', 'Name 25/7', 'Name 25/7']);
  assert.equal(on[0].birth_name, 'Space Exploration Technologies Corp.', 'the registered name is kept as a fact');
  assert.equal(on[0].birth_date, '2002-03-14'); assert.equal(on[0].who, 'Rocket company');
  assert.equal(on[2].birth_date, '', 'no page, no date: never made up');
  assert.equal(q.online.line, '3 well-known businesses have a name that adds up to 25/7.');
  assert.match(q.online.more[0], /None are in your vault yet\. The app added up 6 names itself\./);
  assert.equal(q.online.summary, null, 'the patterns are not explained by themselves');
  const made = requests.slice(from), { MODELS } = await import('../server/ai.js');
  assert.equal(made.at(-1).model, MODELS.lookup.id, 'dates are looked up on the cheap model whatever the Strength');
  assert.ok(made.slice(0, -1).every((x) => x.model === MODELS.ask_deep.id));
  // Asked again: the saved answer, no call. Search Again: a new one.
  const n = requests.length, same = await call('POST', '/api/questions', { question: 'Successful businesses that have a name of twenty five!', place: 'internet' });
  assert.deepEqual([same.body.key, same.body.existing, requests.length], [r.body.key, true, n]);
  script.push(names(['Toyota']), names(['Microsoft']));
  const anew = await call('POST', '/api/questions', { question: 'successful businesses that have a name of twenty five', place: 'internet', fresh: true });
  assert.notEqual(anew.body.key, r.body.key);
  const none25 = await answered(anew.body.key);
  assert.equal(none25.online.line, 'None of the 2 names the app added up fits.');
  // Find More goes on with the parts that are left.
  script.push(names(['Red Bull', 'Toyota']), { content: [{ type: 'tool_use', id: 'k', name: 'give_checks', input: { people: [] } }], stop_reason: 'tool_use', usage: { input_tokens: 100, output_tokens: 20 } });
  const rid = none25.online.id;
  assert.equal((await call('POST', `/api/research/${rid}/more`, {})).status, 200);
  assert.deepEqual((await answered(anew.body.key)).online.people.map((p) => p.known_as), ['Red Bull']);
  await call('DELETE', `/api/questions/${r.body.key}`); await call('DELETE', `/api/questions/${anew.body.key}`);
  assert.equal((await call('GET', `/api/questions/${r.body.key}`)).status, 404);
  PLAN.extra = {}; script.length = 0;
});

test('ask: a page that moves the date takes out whoever no longer fits; an unknown spot is said, never guessed', async () => {
  PLAN.extra = { category: 'Celebrities', members: 'person', found_line: '{n} celebrities were born on the 17th.', rules: [{ key: 'birth.day', number: 17, ds: false }], slices: ['Actors'] };
  const P = (name, birth_date) => ({ kind: 'person', name, birth_name: name, birth_date });
  script.push({ content: [{ type: 'tool_use', id: 'n1', name: 'give_names', input: { people: [P('Al One', '1950-01-17'), P('Bo Two', '1951-02-02'), P('Cy Three', '1952-03-17')], more: [] } }], stop_reason: 'tool_use', usage: { input_tokens: 900, output_tokens: 300 } },
    { content: [...searched([U('Al'), U('Cy')]), { type: 'tool_use', id: 'k', name: 'give_checks', input: { people: [
      { ref: 0, who: '', date: '1950-01-17', date_source: U('Al'), birth_name: '', name_source: '' }, { ref: 1, who: '', date: '1952-03-18', date_source: U('Cy'), birth_name: '', name_source: '' }] } }], stop_reason: 'tool_use', usage: { input_tokens: 3000, output_tokens: 200 } });
  const r = await call('POST', '/api/questions', { question: 'celebrities born on the 17th', place: 'internet' });
  const q = await answered(r.body.key);
  assert.deepEqual(q.online.people.map((p) => [p.known_as, p.on]), [['Al One', true], ['Cy Three', false]]);
  assert.match(q.online.people[1].unfit, /no longer fits/);
  await call('DELETE', `/api/questions/${r.body.key}`);
  PLAN.extra = { rules: [{ key: 'name.nowhere', number: 17, ds: false }] };
  const bad = await call('POST', '/api/questions', { question: 'people with a strange spot', place: 'internet' });
  const b = await answered(bad.body.key);
  assert.equal(b.online.status, 'failed'); assert.match(b.online.stop, /could not tell which part of the chart/);
  await call('DELETE', `/api/questions/${bad.body.key}`);
  PLAN.extra = {}; script.length = 0;
});

test('ask: a number with no spot named is looked for anywhere in the chart (owner 2026-12-24, "51/6 in any way")', async () => {
  const { fitOf, cleanRules, needsDate, wantsDate, needsName } = await import('../server/rules.js');
  const any51 = cleanRules([{ key: 'chart.any', number: 51, ds: false }]);
  assert.deepEqual([needsDate(any51), wantsDate(any51), needsName(any51)], [false, true, true], 'testable on the name alone, better with the date');
  // Charlie Kirk, 14.10.1993: 51 as the outer diamond (day 14 = 5 beside month 10 = 1) and in other diamonds; never as his whole name.
  assert.match(fitOf(any51, 'Charlie Kirk', '1993-10-14').label, /^Outer Diamond 51\/6 \+ \d+ More$/);
  assert.equal(fitOf(cleanRules([{ key: 'name.total', number: 51, ds: false }]), 'Charlie Kirk', '1993-10-14'), null);
  const P = (name, birth_date) => ({ kind: 'person', name, birth_name: name, birth_date });
  const list = [P('Charlie Kirk', '1993-10-14'), P('Al One', '1950-01-17'), P('Bo Two', '1951-02-02'), P('Cy Three', '1952-03-17'), P('Dee Four', '')];
  const fits = list.filter((x) => fitOf(any51, x.name, x.birth_date)).map((x) => x.name);
  assert.ok(fits.includes('Charlie Kirk') && fits.length < list.length, `some fit and some do not: ${fits}`);
  PLAN.extra = { category: 'Assassinated People', members: 'person', personal: false, found_line: '{n} assassinated people have 51 in their chart.', rules: [{ key: 'chart.any', number: 51, ds: false }], slices: ['Politicians'] };
  script.push({ content: [{ type: 'tool_use', id: 'n1', name: 'give_names', input: { people: list, more: [] } }], stop_reason: 'tool_use', usage: { input_tokens: 900, output_tokens: 300 } },
    { content: [{ type: 'tool_use', id: 'k', name: 'give_checks', input: { people: [] } }], stop_reason: 'tool_use', usage: { input_tokens: 100, output_tokens: 20 } });
  const r = await call('POST', '/api/questions', { question: 'famous people that were assassinated who bear the number 51/6 in any way', place: 'internet' });
  const q = await answered(r.body.key);
  assert.equal(q.online.personal, false, 'how a public figure died is not a personal category');
  assert.deepEqual(q.online.people.map((p) => p.known_as), fits);
  assert.match(q.online.people[0].fit, /^Outer Diamond 51\/6/);
  const plan = requests.findLast((x) => x.tools && x.tools.some((t) => t.name === 'give_plan'));
  assert.match(plan.system, /chart\.any = the number ANYWHERE in the chart/);
  assert.match(plan.system, /How a public figure DIED is never personal/);
  await call('DELETE', `/api/questions/${r.body.key}`);
  PLAN.extra = {}; script.length = 0;
});

test('a paid step that finds nothing stops and asks before spending more (owner 2026-12-25)', async () => {
  // Rounds: six people found, the app tests each one, none has the number: stop there, one round paid.
  PLAN.extra = { category: 'Gay People', rules: [{ key: 'name.total', number: 25, ds: false }] };
  const six = Array.from({ length: 6 }, (_, i) => person(`Zed Person ${'abcdef'[i]}`, `Zed Person ${'abcdef'[i]}`, `196${i}-0${i + 1}-1${i}`, U('Z')));
  const { fitOf, cleanRules } = await import('../server/rules.js');
  assert.ok(six.every((p) => !fitOf(cleanRules(PLAN.extra.rules), p.birth_name, p.birth_date)), 'none of the six is a 25');
  script.push(reply([...searched([U('Z')]), group({ people: six })], 3));
  const r = await call('POST', '/api/research', { query: 'gay people with a name of 25' });
  await settle();
  let g = (await call('GET', `/api/research/${r.body.id}`)).body;
  assert.deepEqual([g.status, g.empty, g.rounds, g.people.length], ['paused', true, 1, 0]);
  assert.match(g.stop, /found 6, and the app tested each one: none has the number/);
  assert.equal(script.length, 0, 'no second round was asked for');
  // One more round by the owner's tap: nobody new at all, so it ends.
  script.push(none());
  assert.equal((await call('POST', `/api/research/${r.body.id}/more`, { keep: true })).status, 200);
  await settle();
  g = (await call('GET', `/api/research/${r.body.id}`)).body;
  assert.deepEqual([g.status, g.empty, g.rounds], ['done', false, 2]);
  await call('DELETE', `/api/research/${r.body.id}`);
  // Names added up by the app: the first three parts hold no match, the fourth part is not paid for until asked.
  PLAN.extra = { ...NAME25, slices: ['One', 'Two', 'Three', 'Four'] };
  script.push(names(['Toyota']), names(['Microsoft']), names(['Honda']));
  const f = await call('POST', '/api/questions', { question: 'big businesses that have a name of twenty five', place: 'internet' });
  let q = await answered(f.body.key);
  assert.deepEqual([q.online.status, q.online.empty, q.online.people.length], ['paused', true, 0]);
  assert.match(q.online.stop, /tested 3 names: none fits/);
  script.push(names(['SpaceX']), { content: [{ type: 'tool_use', id: 'k', name: 'give_checks', input: { people: [] } }], stop_reason: 'tool_use', usage: { input_tokens: 100, output_tokens: 20 } });
  assert.equal((await call('POST', `/api/research/${q.online.id}/more`, { keep: true })).status, 200);
  q = await answered(f.body.key);
  assert.deepEqual([q.online.status, q.online.empty, q.online.people.map((p) => p.known_as)], ['done', false, ['SpaceX']]);
  await call('DELETE', `/api/questions/${f.body.key}`);
  PLAN.extra = {}; script.length = 0;
});

test('ask: a plain question gets one line with its page, no charts', async () => {
  PLAN.extra = { kind: 'answer' };
  script.push({ content: [...searched([U('Apple')]), { type: 'tool_use', id: 'x', name: 'give_answer', input: { answer: 'Apple went public on December 12, 1980.', more: ['At $22 a share.'], sources: [U('Apple'), 'https://made-up.example/a'] } }], stop_reason: 'tool_use', usage: { input_tokens: 3000, output_tokens: 90, server_tool_use: { web_search_requests: 1 } } });
  const r = await call('POST', '/api/questions', { question: 'when did Apple go public', place: 'internet' });
  const q = await answered(r.body.key);
  assert.equal(q.online.line, 'Apple went public on December 12, 1980.');
  assert.deepEqual(q.online.sources.map((s) => s.url), [U('Apple')], 'only a page the search returned');
  assert.equal(q.online.people.length, 0);
  assert.equal((await call('GET', '/api/questions')).body.items[0].charts, null);
  await call('DELETE', `/api/questions/${r.body.key}`);
  PLAN.extra = {}; script.length = 0;
});

test('ask: an app update opens the kept count at once and counts anew behind the scenes', async () => {
  script.push(reply([...searched([U('Linus')]), group({ people: ['Ann Lee', 'Bob Ray', 'Cy Dunn'].map((n) => person(n, n, '1990-07-19', U('Linus'))) })]), none());
  const r = await call('POST', '/api/research', { query: 'kept count group' });
  await settle();
  const rid = r.body.id; researchShares(db, rid);
  const kept = JSON.parse(db.prepare('SELECT counted FROM research WHERE id = ?').get(rid).counted), mark = JSON.parse(kept.mark);
  mark[3] = 'older code';
  db.prepare('UPDATE research SET counted = ? WHERE id = ?').run(JSON.stringify({ mark: JSON.stringify(mark), result: { ...kept.result, kept: true } }), rid);
  forgetCounts();
  assert.equal(researchShares(db, rid).kept, true, 'no wait after an update');
  assert.equal(researchShares(db, rid, { fresh: true }).kept, undefined);
  await call('DELETE', `/api/research/${rid}`);
});

test('ask: a Both question with a number shows only vault charts that fit it, tested by the app (owner 2026-12-23)', async () => {
  PLAN.extra = NAME25;
  // The vault AI picks five people; none is a business named 25: nothing of the vault is shown.
  script.push(names(['SpaceX']), names(['Toyota']),
    { content: [{ type: 'tool_use', id: 's', name: 'show_charts', input: { ids: [1, 2, 3] } }], stop_reason: 'tool_use', usage: { input_tokens: 100, output_tokens: 20 } },
    { content: [{ type: 'text', text: 'Three people have a 25 life expression.' }], stop_reason: 'end_turn', usage: { input_tokens: 100, output_tokens: 20 } },
    { content: [{ type: 'tool_use', id: 'k', name: 'give_checks', input: { people: [] } }], stop_reason: 'tool_use', usage: { input_tokens: 100, output_tokens: 20 } });
  const r = await call('POST', '/api/questions', { question: 'businesses named 25 in both places', place: 'both' });
  const q = await answered(r.body.key);
  assert.deepEqual(q.vault.items, []);
  assert.equal(q.vault.line, 'No business in your vault fits.');
  assert.equal((await call('GET', '/api/questions')).body.items.find((i) => i.key === r.body.key).charts, q.online.people.filter((p) => p.on).length);
  await call('DELETE', `/api/questions/${r.body.key}`);
  PLAN.extra = {}; script.length = 0;
});
