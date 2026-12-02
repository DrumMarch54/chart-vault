// Search by chart position: the catalog, the stored numbers, the tag check, the seed and the API.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'chart-vault-pos-'));
process.env.DATA_DIR = path.join(tmp, 'data');
process.env.BACKUP_DIR = path.join(tmp, 'backups');
process.env.WEB_TOKEN = 'test-password';
process.env.BUILD_COMMIT = 'posbld';

const { ensureDirs } = await import('../server/config.js');
const { openDb } = await import('../server/db.js');
const { createApp } = await import('../server/app.js');
const P = await import('../server/positions.js');
const { snapshot } = await import('../server/snapshot.js');
const { tagKind } = await import('../server/tags.js');

const addImage = (db, filename, tags = []) => {
  db.prepare("INSERT INTO images (filename, kind) VALUES (?, 'chart')").run(filename);
  const id = db.prepare('SELECT id FROM images WHERE filename = ?').get(filename).id;
  for (const t of tags) {
    db.prepare('INSERT OR IGNORE INTO tags (name, kind) VALUES (?, ?)').run(t, tagKind(t));
    db.prepare("INSERT INTO image_tags (image_id, tag_id, source) VALUES (?, (SELECT id FROM tags WHERE name = ?), 'import')").run(id, t);
  }
  return id;
};
const KATRINE = { day: 19, month: 8, year: 1984, name: 'Katrine Ditte Pilmark' };
const at = (rows, chart, position, n = 0) => rows.find((r) => r.chart === chart && r.position === position && r.n === n);

test('every catalog position yields a number for a full input, and the class manual example is right', () => {
  const rows = P.computeValues(KATRINE);
  // Katrine has a middle name, so the name charts' name line diamond (first beside last) does not exist for her.
  const noDiamond = (p) => p.key === 'leDiamond' && ['name', 'vocation', 'personality'].includes(p.chart);
  for (const p of P.POSITIONS) assert.equal(!!at(rows, p.chart, p.key), !noDiamond(p), `${p.chart}.${p.key}`);
  assert.equal(at(P.computeValues({ ...KATRINE, name: 'Katrine Pilmark' }), 'name', 'leDiamond').sum, 23);
  assert.equal(at(rows, 'name', 'pillar').sum, 41);
  assert.equal(at(rows, 'name', 'heart').sum, 7); assert.equal(at(rows, 'name', 'heartExtra').sum, 16);
  assert.equal(at(rows, 'name', 'middle').sum, 18); assert.equal(at(rows, 'name', 'first').sum, 20); assert.equal(at(rows, 'name', 'last').sum, 21);
  assert.equal(at(rows, 'name', 'mindDiamond').sum, 34); assert.equal(at(rows, 'name', 'publicDiamond').sum, 12);
  assert.equal(at(rows, 'name', 'letters').sum, 19);
  assert.equal(at(rows, 'essence', 'dharmaDiamond').sum, 84); assert.equal(at(rows, 'essence', 'challengeDiamond').sum, 98);
  assert.equal(at(rows, 'outer', 'first').sum, 18); assert.equal(at(rows, 'inner', 'le').sum, 12);
  assert.equal(at(rows, 'outer', 'mentalFlow').sum, at(rows, 'outer', 'heart').ds * 10 + at(rows, 'inner', 'heart').ds);
  assert.equal(at(rows, 'outer', 'emotionalFlow').sum, at(rows, 'outer', 'solar').ds * 10 + at(rows, 'inner', 'solar').ds);
  // A name alone gives the name-line positions and nothing above the line.
  const nameOnly = P.computeValues({ name: 'Test test' });
  assert.ok(at(nameOnly, 'name', 'le') && !at(nameOnly, 'name', 'heart') && !at(nameOnly, 'essence', 'day'));
  assert.equal(P.computeValues({}).length, 0);
  // every tag code points at catalog positions that exist
  const keys = new Set(P.POSITIONS.map((p) => `${p.chart}.${p.key}`));
  for (const [code, list] of Object.entries(P.TAG_POSITIONS)) for (const [c, k] of list) assert.ok(keys.has(`${c}.${k}`), `${code} -> ${c}.${k}`);
  // every catalog position has a plain-words label with no internal words
  for (const p of P.catalog().positions) assert.doesNotMatch(p.label, /[A-Z][a-z]+[A-Z]|_|\./, p.label);
});

// Elvis Aaron Presley, 8.1.1935 (owner's screenshot, 2026-10-20): the personality chart's mind center is 8/8 with
// the extra vibration 15/6, Aaron's consonants rn are 7/7, so its sub diamond is 87; the solar plexus the same.
test('sub diamonds: a center\'s main vibration beside each middle name, in every chart with a middle name', () => {
  const rows = P.computeValues({ day: 8, month: 1, year: 1935, name: 'Elvis Aaron Presley' });
  assert.equal(at(rows, 'personality', 'heart').sum, 8); assert.equal(at(rows, 'personality', 'middle').sum, 7); assert.equal(at(rows, 'personality', 'heartExtra').sum, 15);
  assert.equal(at(rows, 'personality', 'heartSubDiamond').sum, 87); assert.equal(at(rows, 'personality', 'solarSubDiamond').sum, 87);
  assert.equal(at(rows, 'name', 'heart').sum, 16); assert.equal(at(rows, 'name', 'heartSubDiamond').sum, 77); assert.equal(at(rows, 'name', 'heartExtra').sum, 14);
  assert.equal(at(rows, 'vocation', 'heart').sum, 6); assert.equal(at(rows, 'vocation', 'heartSubDiamond').sum, 69); assert.equal(at(rows, 'vocation', 'heartExtra').sum, 15);
  // two middle names: two sub diamonds in each center, one per middle name, in order
  const two = P.computeValues({ day: 19, month: 6, year: 1964, name: 'Alexander Boris de Pfeffel Johnson' });
  assert.equal(two.filter((r) => r.chart === 'name' && r.position === 'heartSubDiamond').length, 3);
  // no middle name: none; the psyche charts never have one
  assert.ok(!at(P.computeValues({ ...KATRINE, name: 'Katrine Pilmark' }), 'name', 'heartSubDiamond'));
  assert.ok(!P.POSITIONS.some((p) => (p.chart === 'outer' || p.chart === 'inner') && p.key === 'heartSubDiamond'));
});

test('store, search by position, tag check, fix and clear', () => {
  const db = openDb(':memory:');
  const k = addImage(db, 'k.jpg', ['7mc', '16mc', '8mc', '41plr', '34md', '43md', '9lp', '4combo3mc', '19day', 'katrine']);
  const other = addImage(db, 'o.jpg', ['12mc']);
  const none = addImage(db, 'n.jpg');
  P.setInputs(db, k, KATRINE, { source: 'read' });
  P.setInputs(db, other, { day: 1, name: 'Test test' }, { source: 'read' });
  assert.equal(P.getInputs(db, k).source, 'read'); assert.equal(P.getInputs(db, k).build, 'posbld');
  const ids = (q) => { const params = []; const sql = `SELECT i.id FROM images i WHERE 1=1 ${P.positionSql(q, params)}`; return db.prepare(sql).all(...params).map((r) => r.id); };
  assert.deepEqual(ids({ chart: 'name', position: 'heart', number: 7 }), [k]);
  assert.deepEqual(ids({ chart: 'name', position: 'heart', number: 16 }), [other]); // Test test: heart 16/7
  assert.deepEqual(ids({ chart: 'name', position: '*', number: 16 }), [k, other]); // Katrine's extra vibration 16/7
  assert.deepEqual(ids({ chart: '*', position: '*', number: 41 }), [k]);
  assert.deepEqual(ids({ chart: 'name', position: 'pillar', number: 5, ds: true }), [k]);
  assert.deepEqual(ids({ chart: 'name', position: 'heart', number: 99 }), []);
  // Any name on the line (owner 2026-12-01): first, a middle name or last, searchable from the picker.
  assert.ok(P.catalog().positions.some((p) => p.chart === 'name' && p.key === 'anyName'));
  const kLast = P.computeValues(KATRINE).find((r) => r.chart === 'name' && r.position === 'last').sum;
  assert.ok(ids({ chart: 'name', position: 'anyName', number: kLast }).includes(k), 'her last name counts as any name');
  assert.ok(ids({ chart: 'name', position: 'anyName', number: 16 }).includes(other), 'Test test: both names 16/7');
  // Combinations. A center's = the two numbers in its circle (main and extra vibration): Katrine's mind center is
  // 7 with 16/7 under it. A diamond's = its two parts: her upper auras 3 and 4 make the mental diamond 34.
  const combo = (a, b) => ({ combo: [{ number: a, ds: a < 10 }, { number: b, ds: b < 10 }] });
  assert.deepEqual(ids({ chart: 'name', position: 'heart', ...combo(7, 16) }), [k]);
  assert.deepEqual(ids({ chart: 'name', position: 'heart', ...combo(16, 7) }), [k]); // either way round
  assert.deepEqual(ids({ chart: 'name', position: 'heart', ...combo(4, 3) }), [], 'the auras are not the circle');
  assert.deepEqual(ids({ chart: 'name', position: 'mindDiamond', ...combo(4, 3) }), [k]);
  assert.deepEqual(ids({ chart: 'name', position: 'heart', ...combo(4, 9) }), []);
  assert.deepEqual(ids({ chart: 'name', position: '*', ...combo(4, 3) }), [k]);
  assert.deepEqual(ids({ chart: '*', position: '*', ...combo(4, 3) }), [k]);
  assert.deepEqual(ids({ chart: 'name', position: 'first', ...combo(4, 3) }), []); // not a center or diamond
  // What made a number (owner 2026-11-16: "35/8 where the 3 comes from 12/3", "a pure 3"): the diamond must BE the
  // number, and a plain part is that number only. Katrine: inner diamond 14/5 = day 19/1 beside year 22/4.
  const cond = (pos, text) => P.parseCondition(pos, text);
  assert.deepEqual(ids(cond('name.*', '34 from 3 and 4')), [k]);
  assert.deepEqual(ids(cond('name.*', '3+4@43')), [], 'her mind diamond is 34, never 43');
  assert.deepEqual(ids(cond('essence.innerDiamond', '1+4')), [k], 'one digit = any 1, so 19/1 counts');
  assert.deepEqual(ids(cond('essence.innerDiamond', '!1+4')), [], 'a plain 1 only: 19/1 does not count');
  assert.deepEqual(ids(cond('essence.*', '14 from 19')), [k]);
  assert.deepEqual(ids(cond('essence.*', '14 from 1')), [], 'from: a one-digit part is plain');
  assert.deepEqual(ids(cond('*.*', '19+22@14')), [k]);
  assert.deepEqual(ids(cond('name.*', '79 from 7 and 18')), [k], 'the sub diamond: heart 7 beside middle name 18/9');
  assert.deepEqual(ids(cond('name.heart', '7+18@79')), [], 'a center circle never makes a number');
  assert.equal(P.positionCounts(db, P.parseNumber('34 from 3')).counts['name.mindDiamond'], 1);
  assert.equal(P.positionCounts(db, P.parseNumber('34 from 3')).counts['name.heart'], 0);
  // Several conditions at once (day 19 AND mind center 7): every one must hold. Katrine: day 19, heart 7; Test: day 1, heart 16.
  const both = (list) => { const params = []; return db.prepare(`SELECT i.id FROM images i WHERE 1=1${P.conditionsSql(list, params)}`).all(...params).map((r) => r.id); };
  const day19 = P.parseCondition('essence.day', '19'), heart7 = P.parseCondition('name.heart', '7'), heart16 = P.parseCondition('name.heart', '16');
  assert.deepEqual(both([day19, heart7]), [k]);
  assert.deepEqual(both([day19, heart16]), []); // each holds on a different chart, never both on one
  assert.deepEqual(both([P.parseCondition('*.*', '16'), P.parseCondition('name.mindDiamond', '4+3')]), [k]); // a plain number and a combination mix
  assert.deepEqual(both([]), [k, other, none].filter((id) => both([]).includes(id))); // no condition narrows nothing
  assert.equal(both([]).length, 3);
  assert.equal(P.parseCondition('bogus.heart', '7'), null); assert.equal(P.parseCondition('name.heart', 'abc'), null); assert.equal(P.parseCondition('', '7'), null);
  assert.deepEqual(P.parseFixed('essence.day:19,name.heart:4+3,junk,bogus.x:1'), [day19, P.parseCondition('name.heart', '4+3')]); // parsing only
  // Counts narrowed by what is fixed: with day 19 fixed, 16 is found only on Katrine's chart (her extra vibration), not on Test's heart.
  const narrowed = P.positionCounts(db, { number: 16 }, [day19]);
  assert.equal(narrowed.fixedTotal, 1); assert.equal(narrowed.total, 1); assert.equal(narrowed.counts['name.heart'] || 0, 0); assert.equal(narrowed.counts['name.heartExtra'], 1);
  assert.equal(P.positionCounts(db, { number: 16 }).fixedTotal, null); assert.equal(P.positionCounts(db, { number: 16 }).total, 2);
  const narrowedCombo = P.positionCounts(db, combo(4, 3), [P.parseCondition('essence.day', '1')]);
  assert.equal(narrowedCombo.total, 0); assert.equal(narrowedCombo.fixedTotal, 1);
  const cc = P.positionCounts(db, combo(4, 3));
  assert.equal(cc.counts['name.heart'] || 0, 0); assert.equal(cc.counts['name.mindDiamond'], 1); assert.equal(cc.perChart.name, 1); assert.equal(cc.total, 1);
  assert.equal(P.positionCounts(db, combo(7, 16)).counts['name.heart'], 1);
  assert.ok(P.comboPositions('name').some((p) => p.key === 'heart') && !P.comboPositions('name').some((p) => p.key === 'first'));
  const c = P.positionCounts(db, { number: 16 });
  assert.equal(c.counts['name.heart'], 1); assert.equal(c.counts['name.heartExtra'], 1); assert.equal(c.perChart.name, 2); assert.equal(c.total, 2);
  // the owner's tags: 7mc, 16mc (extra), 41plr, 34md, 43md (digits the other way), 9lp (digit sum of 13/4? no: 18/9 is the outer diamond; LP is 13/4 -> disagrees), 4combo3mc (auras 3 and 4), 19day agree; 8mc disagrees
  const check = P.tagCheck(db);
  assert.equal(check.tags, 10);
  assert.deepEqual(check.disagreeing.map((d) => d.tag).sort(), ['12mc', '8mc', '9lp']);
  assert.equal(check.agree, 7);
  // fix: the owner corrects the name; values follow at once; source becomes owner
  P.setInputs(db, k, { ...KATRINE, name: 'Katrine Pilmark' });
  assert.equal(P.getInputs(db, k).source, 'owner');
  assert.deepEqual(ids({ chart: 'name', position: 'heartExtra', number: 16 }), []);
  assert.equal(P.valuesFor(db, k).find((c) => c.chart === 'name').values.find((v) => v.position === 'pillar').text, '19/1');
  assert.throws(() => P.setInputs(db, k, { name: '', day: '' }), /Type a name or a date/);
  assert.throws(() => P.setInputs(db, k, { name: 'x', day: '40' }), /day must be/);
  assert.throws(() => P.setInputs(db, k, { name: 'x', year: '84' }), /four digits/);
  P.clearInputs(db, k);
  assert.equal(P.getInputs(db, k), null); assert.deepEqual(ids({ chart: '*', position: '*', number: 16 }), [other]);
  assert.equal(P.inputStats(db).without_inputs, 2);
  assert.deepEqual(P.chartsWithoutInputs(db).map((r) => r.id).sort(), [k, none].sort());
  assert.equal(P.recomputeAll(db), 1);
});

test('seed: merge-only by filename, never over an owner fix; the shipped seed file is sound', () => {
  const db = openDb(':memory:');
  const a = addImage(db, 'a.jpg'), b = addImage(db, 'b.jpg');
  P.setInputs(db, b, { name: 'Owner Fixed', day: 2 });
  const r = P.seedInputs(db, [{ filename: 'a.jpg', ...KATRINE, source: 'ocr' }, { filename: 'b.jpg', name: 'Seed Name', day: 3 }, { filename: 'zz.jpg', name: 'Nobody' }, { filename: 'a.jpg', name: 'Again' }]);
  assert.deepEqual(r, { added: 1, skipped: 2, unknown: 1 });
  assert.equal(P.getInputs(db, a).name, 'Katrine Ditte Pilmark'); assert.equal(P.getInputs(db, a).source, 'ocr');
  assert.equal(P.getInputs(db, b).name, 'Owner Fixed');
  assert.deepEqual(P.seedInputs(db, [{ filename: 'a.jpg', ...KATRINE }]), { added: 0, skipped: 1, unknown: 0 });
  const seed = P.loadSeedFile();
  assert.ok(seed.length > 600, 'the shipped seed has the vault');
  const names = new Set();
  for (const s of seed) {
    assert.ok(s.filename && !names.has(s.filename), `duplicate or missing filename ${s.filename}`); names.add(s.filename);
    assert.ok(s.name, `${s.filename} has no name`);
    const v = P.normalizeInputs(s);
    assert.ok((s.day == null) === (v.day === null) && (s.year == null) === (v.year === null), `${s.filename} has a bad date`);
  }
});

test('parseNumber reads what the owner types', () => {
  assert.deepEqual(P.parseNumber('12'), { number: 12, ds: false });
  assert.deepEqual(P.parseNumber('12/3'), { number: 12, ds: false });
  assert.deepEqual(P.parseNumber('/3'), { number: 3, ds: true });
  assert.deepEqual(P.parseNumber(' 7 '), { number: 7, ds: false });
  for (const bad of ['', 'abc', '1234', '12/34', null]) assert.equal(P.parseNumber(bad), null, String(bad));
  // Two numbers = a combination in a center or diamond; a one-digit part is the digit sum, a bigger one exact.
  const c = P.parseNumber('4+9');
  assert.deepEqual(c.combo, [{ number: 4, ds: true }, { number: 9, ds: true }]); assert.equal(c.number, 4);
  assert.deepEqual(P.parseNumber('13 and 18').combo, [{ number: 13, ds: false }, { number: 18, ds: false }]);
  assert.deepEqual(P.parseNumber('4 9').combo, P.parseNumber('4, 9').combo);
  assert.equal(P.parseNumber('4+abc'), null);
  // What made it: "@35" or "35 from ..."; "!3" a plain 3. A one-digit part in the "from" wording is plain.
  assert.deepEqual(P.parseNumber('12+5@35'), { number: 12, ds: false, combo: [{ number: 12, ds: false }, { number: 5, ds: true }], made: 35 });
  assert.deepEqual(P.parseNumber('35 from 12'), P.parseNumber('12+/5@35'));
  assert.deepEqual(P.parseNumber('35/8 from 12/3').combo, [{ number: 12, ds: false }, { number: 5, ds: true }]);
  assert.deepEqual(P.parseNumber('36/9 from 12/3 and 15/6'), { number: 12, ds: false, combo: [{ number: 12, ds: false }, { number: 15, ds: false }], made: 36 });
  assert.deepEqual(P.parseNumber('35 from 3').combo, [{ number: 3, ds: false }, { number: 5, ds: true }]);
  assert.deepEqual(P.parseNumber('!3+5').combo, [{ number: 3, ds: false }, { number: 5, ds: true }]);
  assert.equal(P.parseNumber('12+5@53').made, 53, 'either side');
  for (const bad of ['35 from 4', '12+15@35', '12@35', '35 from', '!12+5']) assert.equal(P.parseNumber(bad), null, bad);
});

// --- API ---
let server, base, cookie, db;
before(async () => {
  ensureDirs();
  db = openDb(':memory:');
  const app = createApp(db, { log: () => {} });
  await new Promise((r) => { server = app.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}`;
  const r = await fetch(base + '/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: 'test-password' }) });
  cookie = r.headers.get('set-cookie').split(';')[0];
});
after(() => { server.close(); fs.rmSync(tmp, { recursive: true, force: true }); });
const api = (p, opts = {}) => fetch(base + p, { ...opts, headers: { cookie, ...(opts.headers || {}) } });
const json = async (r) => ({ status: r.status, body: await r.json() });

test('API: catalog, counts, search, context, numbers, fix, recompute, status, snapshot', async () => {
  const k = addImage(db, 'Screenshot_20250101_000000_Opera.jpg', ['7mc']);
  const o = addImage(db, 'Screenshot_20250102_000000_Opera.jpg');
  P.setInputs(db, k, KATRINE, { source: 'read' });
  P.setInputs(db, o, { day: 1, name: 'Test test' }, { source: 'read' });
  assert.equal((await fetch(base + '/api/positions')).status, 401);
  const cat = (await json(await api('/api/positions'))).body;
  assert.equal(cat.charts.length, 6); assert.ok(cat.positions.some((p) => p.chart === 'name' && p.key === 'heart' && p.label === 'Mind center main vibration'));
  const counts = (await json(await api('/api/positions/counts?num=16'))).body;
  assert.equal(counts.total, 2); assert.equal(counts.counts['name.heart'], 1);
  assert.equal((await api('/api/positions/counts?num=abc')).status, 400);
  let r = (await json(await api('/api/images?pos=name.heart&num=7'))).body;
  assert.equal(r.total, 1); assert.equal(r.items[0].id, k);
  // A number anywhere lists the charts holding it the most first, each with its count (owner 2026-10-21): Test test
  // has 16/7 three times in the name chart, Katrine once. A number in one position carries no count.
  r = (await json(await api('/api/images?pos=name.*&num=16'))).body; assert.equal(r.total, 2);
  assert.deepEqual(r.items.map((i) => [i.id, i.hits]), [[o, 3], [k, 1]]);
  assert.equal((await json(await api('/api/images?pos=name.heart&num=7'))).body.items[0].hits, undefined);
  r = (await json(await api('/api/images?pos=*.*&num=%2F7'))).body; assert.equal(r.total, 2); // digit sum 7
  r = (await json(await api('/api/images?pos=name.heart&num=7&tag=7mc'))).body; assert.equal(r.total, 1);
  r = (await json(await api('/api/images?pos=bogus.heart&num=7'))).body; assert.equal(r.total, 2); // an unknown chart is ignored, not an error
  // Two positions at once, pairwise in the address: day 19 AND mind center 7 is Katrine alone; day 1 AND mind center 7 is nobody.
  r = (await json(await api('/api/images?pos=essence.day&num=19&pos=name.heart&num=7'))).body; assert.equal(r.total, 1); assert.equal(r.items[0].id, k);
  r = (await json(await api('/api/images?pos=essence.day&num=1&pos=name.heart&num=7'))).body; assert.equal(r.total, 0);
  const ctx2 = (await json(await api(`/api/images/${k}/context?pos=essence.day&num=19&pos=name.heart&num=7`))).body; assert.equal(ctx2.total, 1);
  const narrowed = (await json(await api('/api/positions/counts?num=16&fixed=' + encodeURIComponent('essence.day:19')))).body;
  assert.equal(narrowed.fixedTotal, 1); assert.equal(narrowed.total, 1);
  const ctx = (await json(await api(`/api/images/${o}/context?pos=name.*&num=16`))).body;
  assert.equal(ctx.total, 2); assert.equal(ctx.index, 1); assert.equal(ctx.next, k); // the same most-first order as the list
  let n = (await json(await api(`/api/images/${k}/numbers`))).body;
  assert.equal(n.inputs.name, 'Katrine Ditte Pilmark'); assert.ok(n.charts.find((c) => c.chart === 'name').values.some((v) => v.label === 'Pillar' && v.text === '41/5'));
  // the owner fixes the date: the name chart changes, the source is owner
  let f = await json(await api(`/api/images/${k}/inputs`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...KATRINE, day: '1' }) }));
  assert.equal(f.status, 200); assert.equal(f.body.inputs.source, 'owner'); assert.equal(f.body.inputs.day, 1);
  f = await json(await api(`/api/images/${k}/inputs`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'x', day: '99' }) }));
  assert.equal(f.status, 400); assert.match(f.body.error, /day/);
  assert.equal((await api('/api/images/999999/inputs', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: '{"name":"x"}' })).status, 404);
  f = await json(await api(`/api/images/${k}/inputs`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ clear: true }) }));
  assert.equal(f.body.inputs, null);
  n = (await json(await api(`/api/images/${k}/numbers`))).body; assert.equal(n.inputs, null); assert.deepEqual(n.charts, []);
  const rc = (await json(await api('/api/positions/recompute', { method: 'POST' }))).body;
  assert.equal(rc.recomputed, 1);
  const st = (await json(await api('/api/status'))).body;
  assert.equal(st.positions.with_inputs, 1); assert.equal(st.positions.without_inputs, 1); assert.equal(typeof st.positions.check.agree, 'number');
  const snap = snapshot(db, { scope: 'full', commit: 'x' });
  assert.match(snap, /POSITION SEARCH/); assert.match(snap, /CHARTS WITHOUT INPUTS \(1\)/); assert.doesNotMatch(snap, /test-password/);
  const one = snapshot(db, { id: String(o), commit: 'x' });
  assert.match(one, /inputs: 1\.\?\.\? "Test test"/); assert.match(one, /Name chart: .*Life expression 14\/5/);
  assert.match(snapshot(db, { id: String(k), commit: 'x' }), /inputs: none/);
});

test('similar charts name what is alike in the course words: the biggest matching structure, Title Case', async () => {
  const { namedMatches, positionName, gistOf } = await import('../server/similar.js');
  assert.deepEqual(namedMatches('outer', ['leDiamond', 'first', 'last', 'le', 'big', 'spine', 'spineDiamond']), ['Outer Psyche Life Expression Diamond', 'Outer Psyche Spine Diamond']);
  assert.deepEqual(namedMatches('essence', ['day', 'month', 'outerAura', 'outerDiamond', 'littleLp', 'nexus']), ['Outer Diamond', 'DVLP']);
  assert.deepEqual(namedMatches('name', ['upperLeft', 'upperRight', 'heart', 'mindDiamond', 'lowerLeft', 'pillar']), ['Name Mental Diamond', 'Name Pillar', 'Associates Aura']);
  assert.equal(positionName('name', 'spine'), 'Name Spine'); assert.equal(positionName('name', 'heart'), 'Name Mind Center Main Vibration'); assert.equal(positionName('name', 'le'), 'Life Expression'); assert.equal(positionName('inner', 'spine'), 'Inner Psyche Spine');
  assert.equal(positionName('vocation', 'le'), "Heart's Desire"); assert.equal(positionName('personality', 'big'), 'Big Personality Number');
  assert.equal(positionName('name', 'leDiamond'), 'Name Line Diamond'); assert.equal(positionName('vocation', 'leDiamond'), 'Vocation Line Diamond'); assert.equal(positionName('inner', 'first'), 'Inner Psyche Challenge Number'); assert.equal(positionName('outer', 'emotionalFlow'), 'Emotional Flow'); assert.equal(positionName('outer', 'first'), 'Outer Psyche Challenge Number'); assert.equal(positionName('essence', 'topAura'), 'Dharma Line');
  const of = { essence: 14, name: 20, vocation: 19, personality: 19, outer: 18, inner: 17 };
  assert.equal(gistOf({ per: { essence: 14 }, of, matches: [] }), 'Same Essence Chart');
  assert.equal(gistOf({ per: { outer: 9 }, of, matches: ['outer.leDiamond', 'outer.first', 'outer.last', 'outer.le', 'outer.big'] }, 'outer'), 'Outer Psyche Life Expression Diamond');
  assert.equal(gistOf({ per: { name: 16 }, of, matches: [] }), 'Name Chart Nearly the Same');
  assert.equal(gistOf({ per: {}, of, matches: [] }), 'A few scattered numbers');
});

// Owner 2026-11-07: the Higher Self Diamond = the day's digit sum equals the dharma diamond's digit sum
// (dharma 78 = 15/6 with a day of 6, 15 or 24), so the higher self chart reads like the diamond of one number.
test('Higher Self Diamond: the day and the dharma diamond share a digit sum (?pattern=hsd)', async () => {
  const db = openDb(':memory:');
  const { listImages, imageContext } = await import('../server/queries.js');
  const yes = addImage(db, 'yes.jpg'), yes2 = addImage(db, 'yes2.jpg'), no = addImage(db, 'no.jpg'), none = addImage(db, 'none.jpg');
  P.setInputs(db, yes, { day: 16, month: 7, year: 1980, name: '' }); // dharma diamond 7 beside 18/9 = 79, 16/7; day 16/7
  P.setInputs(db, yes2, { day: 25, month: 7, year: 1980, name: '' }); // day 25/7 counts too: only the digit sums meet
  P.setInputs(db, no, { day: 8, month: 7, year: 1980, name: '' });
  const essence = (id, pos) => db.prepare("SELECT sum, ds FROM chart_values WHERE image_id = ? AND chart = 'essence' AND position = ?").get(id, pos);
  assert.deepEqual(essence(yes, 'dharmaDiamond'), { sum: 79, ds: 7 });
  const got = listImages(db, { pattern: 'hsd' });
  assert.deepEqual(got.items.map((i) => i.id).sort(), [yes, yes2].sort()); assert.equal(got.total, 2);
  assert.equal(listImages(db, { pattern: 'nonsense' }).total, 4); // an unknown pattern filters nothing
  assert.equal(imageContext(db, yes, { pattern: 'hsd' }).total, 2);
  void none;
});

// Thumbnail rings (owner 2026-12-02): where a position search matched; a diamond rings the two numbers that make it.
test('matchedSpots: drawn numbers ringed, diamonds ring their parts', () => {
  const db = openDb(':memory:');
  const k = addImage(db, 'ks.jpg');
  P.setInputs(db, k, KATRINE, { source: 'read' });
  const spots = (c) => P.matchedSpots(db, [k], [c]).get(k);
  const heart = spots({ chart: 'name', position: 'heart', number: 7, ds: false });
  assert.deepEqual(heart.map((s) => [s.pos, s.made]), [['name.heart', false]]);
  const md = spots({ chart: 'name', position: 'mindDiamond', number: 34, ds: false });
  assert.deepEqual(md.map((s) => [s.pos, s.made]), [['name.upperLeft', true], ['name.upperRight', true]]);
  const day = spots({ chart: 'essence', position: 'day', number: 19, ds: false });
  assert.deepEqual(day.map((s) => [s.pos, s.at]), [['essence.day', 'name']]);
  assert.deepEqual(spots({ chart: 'name', position: 'heart', number: 99, ds: false }), []);
});
