// A notification on the phone when a paid AI call is done (server/push.js, owner 2026-12-07). The sender and the
// model here are FAKE: nothing is sent and nothing is spent.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'chart-vault-push-'));
process.env.DATA_DIR = path.join(tmp, 'data');
process.env.BACKUP_DIR = path.join(tmp, 'backups');
process.env.WEB_TOKEN = 'test-password';
const { usePushSender, pushState, addSub, removeSub, notify, pushReport } = await import('../server/push.js');

const sent = [];
let fail = null;
usePushSender(async (sub, payload) => { if (fail && sub.endpoint.includes(fail.on)) throw fail.err; sent.push({ to: sub.endpoint, ...JSON.parse(payload) }); });
const sub = (name) => ({ endpoint: `https://push.example/${name}`, keys: { p256dh: 'p', auth: 'a' } });

test('the key pair is made once and kept; a phone subscribes once; a bad address is refused', async () => {
  const a = await pushState();
  assert.ok(a.publicKey); assert.equal(a.devices, 0);
  assert.equal(addSub({ endpoint: 'http://not-https/x', keys: { p256dh: 'p', auth: 'a' } }), false);
  assert.equal(addSub({ endpoint: 'https://push.example/x' }), false);
  assert.ok(addSub(sub('one'))); assert.ok(addSub(sub('one'))); assert.ok(addSub(sub('two')));
  const b = await pushState();
  assert.equal(b.devices, 2, 'the same phone twice is one'); assert.equal(b.publicKey, a.publicKey, 'a new pair would unsubscribe every phone');
  assert.equal(fs.statSync(path.join(process.env.DATA_DIR, 'push.json')).mode & 0o077, 0, 'the keys are readable by the app only');
});

test('a send reaches every phone; a phone that is gone is dropped; a failure never throws and is kept for the screen', async () => {
  const r = await notify({ title: 'The AI Is Done', body: 'Combination Cards is ready' });
  assert.deepEqual([r.sent, r.failed, r.gone], [2, 0, 0]);
  assert.equal(sent[0].title, 'The AI Is Done'); assert.equal(sent[0].tag, 'ai');
  fail = { on: 'one', err: Object.assign(new Error('gone'), { statusCode: 410 }) };
  assert.equal((await notify({ body: 'x' })).gone, 1);
  assert.equal((await pushState()).devices, 1, '410: deleted, not retried');
  fail = { on: 'two', err: new Error('push service down') };
  const bad = await notify({ body: 'y' });
  assert.equal(bad.failed, 1); assert.match(bad.error, /push service down/);
  assert.equal((await pushState()).devices, 1, 'a failure that is not "gone" keeps the phone');
  assert.match(pushReport(), /phones asking for a notification: 1 .*failed 1/);
  removeSub(sub('two').endpoint);
  assert.deepEqual(await notify({ body: 'z' }), { sent: 0, failed: 0, gone: 0, error: '' }, 'nobody asked: nothing sent');
});

test('a slow paid stretch is told once when it goes quiet; a quick one is not', async () => {
  const { onPaidDone, useGeminiFetch, callGemini, setAiSettings } = await import('../server/ai.js');
  setAiSettings({ key: 'sk-ant-test-0000000000000000', kie_key: 'kie-test-key-0000000000', cap: 8 });
  const heard = [];
  onPaidDone((d) => heard.push(d));
  const ok = { status: 200, json: { choices: [{ finish_reason: 'stop', message: { content: 'hi' } }], usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 } } };
  const realNow = Date.now;
  let skew = 0;
  Date.now = () => realNow() + skew;
  try {
    useGeminiFetch(async () => ok);
    await callGemini('card', { system: 's', user: 'u' }, { what: 'combo card quick' });
    await new Promise((r) => setTimeout(r, 4300));
    assert.equal(heard.length, 0, 'a quick answer: no notification');
    useGeminiFetch(async () => { skew += 60_000; return ok; });
    await callGemini('card', { system: 's', user: 'u' }, { what: 'combo card slow one' });
    await callGemini('card', { system: 's', user: 'u' }, { what: 'combo card slow two' });
    assert.equal(heard.length, 0, 'not before it has gone quiet');
    await new Promise((r) => setTimeout(r, 4300));
    assert.equal(heard.length, 1, 'two calls of one job: told once');
    assert.equal(heard[0].area, 'Combination Cards'); assert.equal(heard[0].ok, true); assert.ok(heard[0].seconds >= 120);
  } finally { Date.now = realNow; onPaidDone(null); }
});
after(() => fs.rmSync(tmp, { recursive: true, force: true }));
