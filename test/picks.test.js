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
const { appSets, appCards } = await import('../server/combo-store.js');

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

test('Add a Diamond: every diamond of the chart with the two numbers that make it', () => {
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
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
