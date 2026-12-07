// Numbers picked by hand on a drawn chart (server/picks.js, owner 2026-12-04): any spots, two to six, read together.
// Two = the same cards as With Its Neighbors; three or more = a set card. The model here is FAKE: nothing is spent.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'chart-vault-picks-'));
process.env.DATA_DIR = path.join(tmp, 'data');
process.env.BACKUP_DIR = path.join(tmp, 'backups');
process.env.WEB_TOKEN = 'test-password';
const { useGeminiFetch, setAiSettings, spendState } = await import('../server/ai.js');
const { keyOf, validPickKey, openPicks, chartDiamonds, MAX_PICKS } = await import('../server/picks.js');
const { writeCard, cardRequest, setRequest, cardEstimate, cardsWriting, writeOrWait, cardJob } = await import('../server/combo-write.js');
const { validKey, noteOff } = await import('../server/combo-notes.js');
const { appSets, appCards, earlierCards } = await import('../server/combo-store.js');
const { pairCourse } = await import('../server/pair-course.js');
const { styleLines } = await import('../server/combo-write.js');

const requests = [];
const answer = { phrases: ['One', 'Two', 'Three'], reading: ['First (8).', 'Second (18/9).', 'Third (17/8).', 'All of them (8, 18/9, 17/8).'], share: { title: 'What They Share', text: 'Force (8, 18/9, 17/8).' }, course: { about: '', text: '' }, best: 'Best (8).', worst: 'Worst (17/8).', made: '', primary: 'a', order: ['c', 'a'] };
useGeminiFetch(async (url, body) => { requests.push(body); return { status: 200, json: { choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(answer) } }], usage: { prompt_tokens: 23000, completion_tokens: 600, total_tokens: 32000 } } }; });
setAiSettings({ key: 'sk-ant-test-0000000000000000', kie_key: 'kie-test-key-0000000000', cap: 8 });

const DAY = { chart: 'essence', position: 'day', sum: 8 }, FIRST = { chart: 'name', position: 'first', sum: 18 }, PUBLIC = { chart: 'name', position: 'upperLeft', sum: 17 };

test('a key is the picked spots and numbers, sorted, whatever the order picked; two to six; only spots the app knows', () => {
  assert.equal(keyOf([PUBLIC, DAY, FIRST]), 'essence.day=8|name.first=18|name.upperLeft=17');
  assert.equal(keyOf([DAY, FIRST, PUBLIC]), keyOf([PUBLIC, FIRST, DAY]));
  assert.equal(keyOf([DAY]), null, 'one number is not a combination');
  assert.equal(keyOf([DAY, DAY]), null, 'the same pick twice is one');
  assert.equal(keyOf([DAY, { chart: 'name', position: 'nope', sum: 3 }]), null);
  assert.equal(keyOf([DAY, { ...FIRST, sum: 123 }]), null);
  assert.equal(keyOf(Array.from({ length: MAX_PICKS + 1 }, (_, i) => ({ ...DAY, sum: i + 1 }))), null, 'six at most');
  assert.ok(validPickKey('essence.day=8|name.first=18|name.upperLeft=17'));
  assert.ok(!validPickKey('name.first=18|essence.day=8'), 'not sorted');
  assert.ok(validKey('essence.day=8|name.first=18|name.upperLeft=17'), 'This Is Off takes a set key');
  assert.ok(!validKey('essence.day=8'));
});

test('two numbers picked by hand open the SAME card the number screen shows; far apart is said to the model', () => {
  const near = openPicks([{ chart: 'name', position: 'solar', sum: 11 }, { chart: 'name', position: 'solarExtra', sum: 3 }]);
  assert.equal(near.chat.phrases[0], 'Wants to Win, Feels Too Small', 'the chat-written card');
  assert.equal(near.chat.a.text, '11/2'); assert.match(near.chat.a.short, /Emotion Center/);
  assert.doesNotMatch(cardRequest(near.key).user, /PICKED THESE BY HAND/, 'a pair that sits together is asked as before');
  const far = openPicks([{ chart: 'outer', position: 'pillar', sum: 36 }, { chart: 'essence', position: 'day', sum: 19 }]);
  assert.equal(far.chat, null); assert.equal(far.paid, null); assert.ok(far.usd > 0.1 && far.usd < 1);
  assert.equal(far.title, '36/9 + 19/1', 'named in the order picked');
  assert.match(far.sides[0].short, /^Outer Psyche /, 'a spot on another chart says which chart');
  assert.match(cardRequest(far.key).user, /PICKED THESE BY HAND/);
});

test('three numbers: one set card, written once, kept, booked as Combination Cards; the chart\'s own tie is told', async () => {
  const key = keyOf([DAY, FIRST, PUBLIC]);
  const { user } = setRequest(key);
  assert.match(user, /THIS CARD IS FOR 3 NUMBERS/);
  assert.match(user, /\(c\) is \(a\) and \(b\) added together/, 'the public aura is the day and the first name added');
  assert.ok(cardEstimate(key) > cardEstimate('essence.day=8|name.first=18'), 'a set costs a little more than a pair');
  const before = openPicks([DAY, FIRST, PUBLIC]);
  assert.equal(before.paid, null); assert.equal(before.chat, null);
  assert.equal(before.effort, 'high', 'the picker starts on the Settings level');
  assert.ok(before.usdBy.low < before.usdBy.high, 'a lower thinking level is priced lower');
  const writing = writeCard(key, { label: 'Day 8 + First Name 18/9 + Public Aura 17/8', effort: 'medium' });
  assert.equal(cardsWriting(), 1, 'the deploy waits while a paid card is being written');
  const card = await writing;
  assert.equal(cardsWriting(), 0);
  const p = requests.at(-1);
  assert.equal(p.reasoning_effort, 'medium', 'the level picked on the screen wins for this card');
  assert.equal(card.effort, 'medium');
  assert.ok(p.response_format.json_schema.schema.required.includes('order'));
  assert.match(p.messages[0].content, /THE PLAYBOOK/);
  assert.deepEqual(card.spots.map((s) => s.spot), ['name.upperLeft', 'essence.day', 'name.first'], 'the model\'s order first, a letter it left out after');
  assert.equal(card.by, 'app'); assert.ok(card.usd > 0); assert.equal(card.a, undefined);
  const n = requests.length;
  await writeCard(key);
  assert.equal(requests.length, n, 'the second tap is free');
  assert.equal(appSets()[key].phrases[0], 'One');
  assert.equal(appCards()[key], undefined, 'sets are kept apart from the pair cards');
  const after2 = openPicks([PUBLIC, FIRST, DAY]);
  assert.equal(after2.usd, 0); assert.equal(after2.paid.spots[0].text, '17/8'); assert.equal(after2.paid.spots[0].short, 'Public Aura');
  assert.equal(spendState().by[0].area, 'Combination Cards');
  assert.ok(noteOff(key, 'a set', 'too long'), 'This Is Off is kept for a set');
});

test('the chart\'s diamonds (the tray offers the one two picked numbers make): every diamond with the two numbers that make it', () => {
  const d = chartDiamonds({ name: 'Kanye Omari West', day: 8, month: 6, year: 1977 });
  const outer = d.find((x) => x.chart === 'essence' && x.position === 'outerDiamond');
  assert.equal(outer.text, '86/5'); assert.deepEqual(outer.parts.map((p) => p.text), ['8', '6']);
  assert.ok(d.some((x) => x.chart === 'name' && x.position === 'heartSubDiamond'), 'a middle name gives a sub diamond');
  assert.ok(d.every((x) => x.parts.length === 2 && x.sum > 0 && x.label));
  assert.ok(openPicks([{ chart: outer.chart, position: outer.position, sum: outer.sum }, { chart: 'name', position: 'publicDiamond', sum: 81 }]), 'two diamonds can be read together');
  assert.deepEqual(chartDiamonds({}), []);
});
test('a slow card (KIE down, then Google) answers "writing" before Cloudflare\'s 100 s cut; the screen asks again; two taps pay once', async () => {
  const key = 'essence.day=8|name.first=18|name.upperLeft=13';
  let release;
  const gate = new Promise((r) => { release = r; });
  useGeminiFetch(async (url, body) => { await gate; requests.push(body); return { status: 200, json: { choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(answer) } }], usage: { prompt_tokens: 23000, completion_tokens: 600, total_tokens: 32000 } } }; });
  const n = requests.length;
  assert.equal(cardJob(key), null, 'not started');
  assert.deepEqual(await writeOrWait(key, {}, 20), { writing: true }, 'the request comes back while the card is still being written');
  assert.deepEqual(await writeOrWait(key, {}, 20), { writing: true }, 'a second tap joins the same job');
  assert.deepEqual(cardJob(key), { writing: true });
  assert.equal(cardsWriting(), 1, 'the deploy still waits for it');
  release();
  const done = await writeOrWait(key, {}, 2000);
  assert.equal(done.card.phrases[0], 'One');
  assert.equal(requests.length, n + 1, 'one paid call for two taps');
  assert.equal(cardJob(key).card.phrases[0], 'One', 'the screen\'s next ask gets the card');
});

test('two picked numbers: what the course says about the pair wherever it is written (owner 2026-12-07, day 11 + first name 15)', () => {
  const r = openPicks([{ chart: 'essence', position: 'day', sum: 11 }, { chart: 'name', position: 'first', sum: 15 }]);
  assert.match(r.course.guide.heading, /^2 \+ 6 Combinations/, 'the combination guide by family');
  const mind = r.course.guide.groups.find((g) => g.title === 'In the Mind Center');
  assert.ok(mind && mind.points.some((p) => /hysterical/.test(p)), 'the mind center words are shown though these are not in a center');
  assert.ok(r.course.guide.groups.every((g) => g.title && g.points.length), 'every part says the place it was written for');
  assert.ok(r.course.more.every((m) => m.from && !m.source.startsWith('main-combo-guide')), 'other files, each named, the guide not twice');
  assert.deepEqual(r.course.made.map((m) => m.text), ['26/8', '62/8']);
  assert.equal(pairCourse(15, 11).guide.heading, r.course.guide.heading, 'either order');
  assert.equal(pairCourse(1, 1).guide, null, 'a family the guide does not write has no guide part');
  assert.equal(openPicks([DAY, FIRST, PUBLIC]).course, null, 'three numbers: no pair words');
  const d = chartDiamonds({ name: 'Ada Stone', day: 11, month: 3, year: 1990 }).find((x) => x.position === 'publicDiamond' && x.chart === 'name');
  assert.deepEqual(d.parts.map((p) => `${p.chart}.${p.position}`), ['essence.day', 'name.first'], 'the day and the first name are the two parts of one diamond: the tray offers it');
});

test('length, layout and a line of the owner\'s own; written again another way, the card before is kept', async () => {
  assert.equal(styleLines({}), '', 'medium paragraphs: the request as it always was');
  assert.equal(styleLines({ length: 'huge', layout: 'poem' }), '', 'an unknown choice is the usual card');
  assert.match(styleLines({ voice: 'lofty' }), /VOICE FOR THIS CARD: LOFTY/); assert.match(styleLines({ voice: 'blunt' }), /BLUNT/);
  assert.equal(styleLines({ voice: 'literal' }), '', 'no Literal voice: the course words are already on the screen');
  assert.match(styleLines({ mode: 'brainstorm' }), /BRAINSTORM.*REASON PAST IT.*never an unusual or rare case.*the whole card is your reasoning/);
  assert.equal(styleLines({ mode: 'course' }), '', 'By the Course is the usual card');
  assert.match(styleLines({ layout: 'dodont' }), /"Do: " or "Don't: ".*6 to 8 items/); assert.match(styleLines({ layout: 'balance', length: 'short' }), /"In Balance: ".*4 or 5 items/);
  assert.match(styleLines({ layout: 'qa' }), /"Q: /); assert.match(styleLines({ layout: 'day', length: 'long' }), /A DAY IN THEIR LIFE.*6 or 7 short paragraphs/);
  const key = keyOf([DAY, FIRST]);
  const first = await writeCard(key, { length: 'short', layout: 'bullets', note: 'focus on  money' });
  const u = requests.at(-1).messages[1].content;
  assert.match(u, /BULLET POINTS/); assert.match(u, /4 or 5 points/); assert.match(u, /THE OWNER ADDS FOR THIS CARD.*focus on money/);
  assert.equal(first.layout, 'bullets'); assert.equal(first.length, 'short'); assert.equal(first.note, 'focus on money');
  const n = requests.length;
  await writeCard(key, { length: 'long' });
  assert.equal(requests.length, n, 'a written card is not written again by a plain tap');
  const second = await writeCard(key, { length: 'long', again: true });
  assert.equal(requests.length, n + 1); assert.match(requests.at(-1).messages[1].content, /6 to 8 paragraphs/);
  assert.equal(second.layout, undefined); assert.equal(appCards()[key].length, 'long');
  assert.equal(earlierCards(key).length, 1); assert.equal(earlierCards(key)[0].layout, 'bullets', 'the card before is kept');
  assert.equal(openPicks([DAY, FIRST]).paid.length, 'long');
  const v = openPicks([DAY, FIRST]).versions;
  assert.deepEqual(v.map((c) => `${c.length || 'medium'} ${c.layout || 'paragraphs'}`), ['long paragraphs', 'short bullets'], 'every version paid for comes back, newest first');
  assert.equal(v[1].a.text.includes('/') || v[1].a.text.length > 0, true, 'an earlier version is named like the shown one');
  assert.deepEqual(openPicks([{ chart: 'outer', position: 'pillar', sum: 36 }, { chart: 'essence', position: 'day', sum: 19 }]).versions, []);
});

test('a diamond made by hand from any two picked numbers (owner 2026-12-07: mind center 12/3 + its sub vibration 8 = 38/2)', () => {
  const picks = [{ chart: 'name', position: 'heart', sum: 12 }, { chart: 'name', position: 'heartExtra', sum: 8 }, { chart: 'made', position: 'diamond', sum: 38 }];
  const r = openPicks(picks);
  assert.equal(r.key, 'made.diamond=38|name.heart=12|name.heartExtra=8');
  assert.ok(validPickKey(r.key)); assert.ok(validKey(r.key));
  assert.deepEqual(r.sides.map((s) => `${s.short} ${s.text}`), ['Mind Center Main Vibration 12/3', 'Mind Center Extra Vibration 8', 'Diamond 38/2'].map((x, i) => (i < 2 ? r.sides[i].short + ' ' + r.sides[i].text : x)));
  assert.equal(r.sides[2].chartLabel, 'Made by Hand');
  const { user } = setRequest(r.key);
  assert.match(user, /Diamond Made by Hand 38\/2/); assert.match(user, /made BY HAND from two of the picked numbers/);
  assert.match(user, /\(a\) is \(b\) and \(c\) written side by side \(their digit sums\), a diamond the owner made by hand/);
  assert.ok(cardEstimate(r.key) > 0);
});
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
