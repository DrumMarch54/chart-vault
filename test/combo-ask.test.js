// Ask About This Reading (server/combo-ask.js, owner 2026-12-05): questions and follow-ups under the reading of numbers
// picked by hand. The model here is FAKE: nothing is spent.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'chart-vault-combo-ask-'));
process.env.DATA_DIR = path.join(tmp, 'data');
process.env.BACKUP_DIR = path.join(tmp, 'backups');
process.env.WEB_TOKEN = 'test-password';
const { useGeminiFetch, setAiSettings, aiSettings, areaOf } = await import('../server/ai.js');
const { askAboutCombo, comboAskRequest, comboContext, cardText, historyOf } = await import('../server/combo-ask.js');
const { loadCards } = await import('../server/neighbors.js');

const requests = [];
useGeminiFetch(async (url, body) => { requests.push(body); return { status: 200, json: { choices: [{ finish_reason: 'stop', message: { content: 'They push at work (8, 18/9).' } }], usage: { prompt_tokens: 3000, completion_tokens: 200, total_tokens: 3200 } } }; });
setAiSettings({ key: 'sk-ant-test-0000000000000000', kie_key: 'kie-test-key-0000000000', cap: 8 });
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const KEY = 'essence.day=8|name.first=18';
const SET = 'essence.day=8|name.first=18|name.upperLeft=17';

test('the AI gets the course material for the picked numbers; a chat-written card on the screen goes with it', () => {
  const c = comboContext(KEY);
  assert.match(c.text, /EACH NUMBER IN ITS SPOT/);
  assert.match(c.text, /NO READING IS WRITTEN YET/);
  assert.equal(comboContext('nope'), null);
  assert.ok(comboContext(SET).text.includes('THE SET'), 'three or more = the set material');
  const [chatKey, card] = Object.entries(loadCards())[0];
  const withCard = comboContext(chatKey).text;
  assert.match(withCard, /THE CARD WRITTEN BEFORE/);
  assert.ok(withCard.includes(card.phrases[0]), 'the card text is in');
  assert.match(cardText({ reading: ['One (8).'], best: 'B', worst: 'W' }), /The Reading:\nOne \(8\)\.[\s\S]*At best: B[\s\S]*At worst: W/);
});

test('a follow-up carries the earlier questions and answers, the last six, cut and cleaned', () => {
  const past = Array.from({ length: 8 }, (_, i) => ({ q: `question ${i}`, a: `answer ${i}` }));
  const { user } = comboAskRequest(KEY, 'and in love?', [...past, { q: 'no answer' }, 'junk']);
  assert.match(user, /EARLIER ON THIS SCREEN/);
  assert.ok(!user.includes('question 1\n') && user.includes('Q: question 7\nA: answer 7') && user.includes('Q: question 2'));
  assert.ok(user.trim().endsWith('THE QUESTION\nand in love?'));
  assert.equal(historyOf([{ q: 'x', a: 'y'.repeat(5000) }])[0].a.length, 2500);
  assert.ok(!comboAskRequest(KEY, 'first?', []).user.includes('EARLIER'));
});

test('refusals say why: no question, too long, numbers the app does not know', () => {
  assert.throws(() => comboAskRequest(KEY, '  '), /Type a question first/);
  assert.throws(() => comboAskRequest(KEY, 'x'.repeat(501)), /under 500/);
  // one number alone is read too (owner 2026-12-26): it is asked about like any reading; a spot the app does not know is refused
  assert.match(comboAskRequest('name.first=18', 'why?').user, /ONE number in ONE position[\s\S]*THE QUESTION\nwhy\?/);
  assert.throws(() => comboAskRequest('name.nope=18', 'why?'), /one to six numbers/);
});

test('one paid call through the one door, booked under its own area', async () => {
  const before = requests.length;
  const r = await askAboutCombo(KEY, 'how does it show at work?', [{ q: 'what is it?', a: 'Drive (8).' }]);
  assert.equal(r.text, 'They push at work (8, 18/9).');
  assert.equal(requests.length, before + 1);
  assert.ok(JSON.stringify(requests.at(-1)).includes('Drive (8).'), 'the earlier answer went along');
  assert.equal(areaOf('combo question Essence Day 8 + First Name 18'), 'Ask About This Reading (Picked Numbers)');
  assert.ok(aiSettings().spent > 0);
});
