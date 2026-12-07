// A notification on the phone when a paid AI call is done (owner 2026-12-07: "I sometimes switch over to a different
// app because it takes a minute. So I would like a notification on my phone whenever it's done"). Web Push, the same
// shape as the video app's (tiktok-shop-pipeline web/push.py):
// - The VAPID key pair is made ONCE and kept in data/push.json: every phone's subscription is bound to it, so a new
//   pair silently unsubscribes every phone.
// - A subscription the push service says is gone (404 / 410) is deleted, never retried.
// - It fails quiet: a send that fails never fails the call it reports on. The last send and what came of it is kept
//   and shown on Settings -> Notify Me When the AI Is Done, so a notification that never came can be explained.
// - Free. The only outside call is to the phone maker's push service (Google's for Android, Apple's for iPhone).
// The payload is short: a title, a line, no chart, no name, nothing typed.
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

const file = () => path.join(config.dataDir, 'push.json');
const load = () => { try { const j = JSON.parse(fs.readFileSync(file(), 'utf8')); return { vapid: j.vapid || null, subs: Array.isArray(j.subs) ? j.subs : [], last: j.last || null }; } catch { return { vapid: null, subs: [], last: null }; } };
function save(o) {
  fs.mkdirSync(config.dataDir, { recursive: true });
  const tmp = file() + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(o, null, 1), { mode: 0o600 });
  fs.renameSync(tmp, file());
}

// Tests hand in a fake sender: (subscription, payload, vapid) => resolves, or throws { statusCode }.
let sender = null;
export function usePushSender(fn) { sender = fn; }
let lib = null;
async function webpush() { if (!lib) lib = (await import('web-push')).default; return lib; }

async function keys() {
  const o = load();
  if (o.vapid && o.vapid.publicKey && o.vapid.privateKey) return o.vapid;
  o.vapid = sender ? { publicKey: 'test-public-key', privateKey: 'test-private-key' } : (await webpush()).generateVAPIDKeys();
  save(o);
  return o.vapid;
}
export async function pushState() {
  const o = load();
  return { publicKey: (await keys()).publicKey, devices: o.subs.length, last: o.last };
}
const validSub = (s) => s && typeof s.endpoint === 'string' && /^https:\/\//.test(s.endpoint) && s.endpoint.length < 1000 && s.keys && typeof s.keys.p256dh === 'string' && typeof s.keys.auth === 'string';
export function addSub(sub) {
  if (!validSub(sub)) return false;
  const o = load();
  o.subs = [...o.subs.filter((s) => s.endpoint !== sub.endpoint), { endpoint: sub.endpoint, keys: { p256dh: sub.keys.p256dh, auth: sub.keys.auth }, added: new Date().toISOString() }].slice(-10);
  save(o);
  return true;
}
export function removeSub(endpoint) {
  const o = load();
  const n = o.subs.length;
  o.subs = o.subs.filter((s) => s.endpoint !== endpoint);
  if (o.subs.length !== n) save(o);
}

// Send to every phone that asked. Never throws. -> { sent, failed, gone }
export async function notify({ title = 'Chart Vault', body = '', tag = 'ai' } = {}) {
  const out = { sent: 0, failed: 0, gone: 0, error: '' };
  try {
    const o = load();
    if (!o.subs.length) return out;
    const vapid = await keys();
    const payload = JSON.stringify({ title: String(title).slice(0, 80), body: String(body).slice(0, 160), tag });
    const gone = [];
    for (const s of o.subs) {
      try {
        if (sender) await sender(s, payload, vapid);
        else await (await webpush()).sendNotification({ endpoint: s.endpoint, keys: s.keys }, payload, { TTL: 3600, urgency: 'high', vapidDetails: { subject: 'https://charts.tiktok-automation.com', ...vapid } });
        out.sent++;
      } catch (err) {
        if (err && (err.statusCode === 404 || err.statusCode === 410)) { gone.push(s.endpoint); out.gone++; }
        else { out.failed++; out.error = String((err && (err.body || err.message)) || err).slice(0, 200); }
      }
    }
    const now = load();
    now.subs = now.subs.filter((s) => !gone.includes(s.endpoint));
    now.last = { at: new Date().toISOString(), what: String(body).slice(0, 160), ...out };
    save(now);
  } catch (err) { out.error = String((err && err.message) || err).slice(0, 200); }
  return out;
}
export function pushReport() {
  const o = load();
  return `phones asking for a notification: ${o.subs.length}${o.last ? ` · last sent ${o.last.at}: "${o.last.what}" sent ${o.last.sent}, failed ${o.last.failed}, gone ${o.last.gone}${o.last.error ? ` (${o.last.error})` : ''}` : ' · none sent yet'}`;
}
