// The picture on a vault chart (server/chart-photo.js, owner 2026-12-23): the picture Look Up showed is kept by Save to
// Vault, a chart with none is searched once (free), "none" is remembered, a failed search is not, a friend's or a
// family member's name is never sent, and only a photo this server found can ever be kept.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'chart-vault-chart-photo-'));
process.env.DATA_DIR = path.join(tmp, 'data');
process.env.BACKUP_DIR = path.join(tmp, 'backups');
process.env.WEB_TOKEN = 'test-password';

const { openDb } = await import('../server/db.js');
const { createQuickChart } = await import('../server/storage.js');
const { getImage } = await import('../server/queries.js');
const { addLookupPhotos } = await import('../server/lookup-photos.js');
const { linkPhoto, linkedPhoto, chartPhoto, chartPhotosReport } = await import('../server/chart-photo.js');

const day = (iso) => ({ time: `+${iso}T00:00:00Z`, precision: 11 });
const claim = (v) => ({ rank: 'normal', mainsnak: { datavalue: { value: v } } });
const human = (id, label, born, image) => ({ id, labels: { en: { value: label } }, aliases: {},
  claims: { P31: [claim({ id: 'Q5' })], P569: [claim(day(born))], ...(image ? { P18: [claim(image)] } : {}) } });
// A pretend Wikidata + Commons that knows one person; counts how often it was asked.
const world = (entity) => {
  const f = async (url) => {
    f.calls++;
    if (f.down) throw new Error('network down');
    const body = /wbsearchentities/.test(url) ? { search: entity ? [{ id: entity.id }] : [] }
      : /wbgetentities/.test(url) ? { entities: entity ? { [entity.id]: entity } : {} }
      : { query: { pages: { 1: { title: `File:${entity.claims.P18[0].mainsnak.datavalue.value}`, imageinfo: [{ mime: 'image/jpeg', extmetadata: { Artist: { value: 'Someone' }, LicenseShortName: { value: 'CC BY 4.0' } } }] } } } };
    return { ok: true, status: 200, json: async () => body };
  };
  f.calls = 0; f.down = false;
  return f;
};
const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cv-chart-photo-'));
const chart = (db, name, date, title) => getImage(db, createQuickChart(db, { name, date, title }).id);

test('Save to Vault keeps the picture Look Up showed, for every chart with that name; an unknown photo is refused', async () => {
  const db = openDb(':memory:'), d = dir();
  const p = { kind: 'person', known_as: 'Zed Example', birth_name: 'Zedekiah Quill Example', birth_date: '1959-03-23' };
  assert.equal(await addLookupPhotos(d, [p], { fetchFn: world(human('Q900001', 'Zed Example', '1959-03-23', 'Zed.jpg')) }), 1);
  const id = /photos\/([\w-]+)\.jpg/.exec(p.photo.url)[1];
  const img = chart(db, 'Zedekiah Quill Example', '1959-03-23', 'Zed Example');
  assert.equal(linkPhoto(db, d, img.id, 'Q1-deadbeef'), false, 'a photo this server never found');
  assert.equal(linkedPhoto(db, d, 'Zed Example'), null);
  assert.equal(linkPhoto(db, d, img.id, id), true);
  const never = world(null);
  assert.deepEqual(await chartPhoto(db, d, img, { fetchFn: never }), p.photo);
  assert.deepEqual(await chartPhoto(db, d, chart(db, 'Zed Example', '1959-03-23', 'zed example'), { fetchFn: never }), p.photo, 'another chart of the same person');
  assert.equal(never.calls, 0, 'a kept picture is never searched for');
  assert.match(chartPhotosReport(db)[0], /kept from Look Up 1 /);
});

test('a chart with no picture is searched once: found = kept; none = remembered 30 days, then asked again', async () => {
  const db = openDb(':memory:'), d = dir();
  const w = world(human('Q900002', 'Ann Sample', '1970-01-02', 'Ann.jpg'));
  const img = chart(db, 'Ann Marie Sample', '1970-01-02', 'Ann Sample');
  const ph = await chartPhoto(db, d, img, { fetchFn: w });
  assert.match(ph.url, /^\/api\/photos\/Q900002-[0-9a-f]{8}\.jpg$/);
  const n = w.calls;
  assert.deepEqual(await chartPhoto(db, d, img, { fetchFn: w }), ph);
  assert.equal(w.calls, n, 'not searched twice');

  const none = world(null), other = chart(db, 'Bob Nobody', '1980-05-06', '');
  assert.equal(await chartPhoto(db, d, other, { fetchFn: none }), null);
  const m = none.calls; assert.ok(m > 0);
  assert.equal(await chartPhoto(db, d, other, { fetchFn: none }), null);
  assert.equal(none.calls, m, '"none" is remembered');
  assert.equal(await chartPhoto(db, d, other, { fetchFn: none, now: Date.now() + 31 * 24 * 3600 * 1000 }), null);
  assert.ok(none.calls > m, 'asked again after 30 days');
});

test('a search that could not be made is not remembered; no date, a family or friend tag = never searched', async () => {
  const db = openDb(':memory:'), d = dir();
  const w = world(human('Q900003', 'Cal Test', '1990-09-09', 'Cal.jpg'));
  const img = chart(db, 'Cal Test', '1990-09-09', '');
  w.down = true;
  await assert.rejects(chartPhoto(db, d, img, { fetchFn: w }), /network down/);
  w.down = false;
  assert.ok(await chartPhoto(db, d, img, { fetchFn: w }), 'found on the next try');

  const quiet = world(null);
  assert.equal(await chartPhoto(db, d, chart(db, 'Dee Nodate', '', ''), { fetchFn: quiet }), null);
  const mom = chart(db, 'Eve Private', '1955-04-04', '');
  db.prepare("INSERT INTO tags (name, kind) VALUES ('Family', 'other')").run();
  db.prepare("INSERT INTO image_tags (image_id, tag_id, source) SELECT ?, id, 'app' FROM tags WHERE name = 'Family'").run(mom.id);
  assert.equal(await chartPhoto(db, d, getImage(db, mom.id), { fetchFn: quiet }), null);
  assert.equal(quiet.calls, 0);
});

test('a chart Wikidata has nothing for takes a web picture from the pages of the Look Up search that found the person', async () => {
  const sharp = (await import('sharp')).default;
  const { storeLookup } = await import('../server/lookup.js');
  const db = openDb(':memory:'), d = dir();
  const pic = await sharp({ create: { width: 300, height: 300, channels: 3, background: '#224488' } }).jpeg().toBuffer();
  storeLookup(db, { query: 'fay webonly', people: [{ kind: 'person', known_as: 'Fay Webonly', birth_name: 'Fay Ann Webonly', birth_date: '1991-02-03', sources: [{ url: 'https://fan.ex.com/fay' }] }], usd: 0 }, 'test');
  const reply = (type, body) => ({ ok: true, status: 200, headers: { get: (k) => (k.toLowerCase() === 'content-type' ? type : null) }, body: (async function* () { yield Buffer.from(body); })(), json: async () => ({ search: [], entities: {} }) });
  let asked = 0;
  const f = async (url) => { asked++; return /wikidata/.test(url) ? reply('application/json', '{}') : /\.jpg$/.test(url) ? reply('image/jpeg', pic) : reply('text/html', '<title>Fay Webonly</title><meta property="og:image" content="https://cdn.ex.com/fay.jpg">'); };
  const lookup = async () => [{ address: '93.184.216.34', family: 4 }];
  const img = chart(db, 'Fay Ann Webonly', '1991-02-03', 'Fay Webonly');
  const ph = await chartPhoto(db, d, img, { fetchFn: f, lookup });
  assert.equal(ph.web, true); assert.equal(ph.site, 'fan.ex.com');
  const n = asked;
  assert.deepEqual(await chartPhoto(db, d, img, { fetchFn: f, lookup }), ph);
  assert.equal(asked, n, 'kept, not searched again');
  // "None" written before web pictures existed (source "search") is asked again at once.
  const old = chart(db, 'Gus Early', '1985-05-05', '');
  db.prepare("INSERT INTO person_photos (key, photo_id, source) VALUES ('gus early', NULL, 'search')").run();
  const before = asked;
  assert.equal(await chartPhoto(db, d, old, { fetchFn: f, lookup }), null);
  assert.ok(asked > before);
});
