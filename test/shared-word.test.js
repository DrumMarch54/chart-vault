// A word shared from another app into the Quick Chart (owner 2026-12-27).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = (f) => fs.readFileSync(new URL('../public/' + f, import.meta.url), 'utf8');
const ctx = {};
for (const f of ['numeroscope.js', 'tag-codes.js', 'numbertools.js']) vm.runInNewContext(read(f), ctx);
const name = (...a) => ctx.NumberTools.sharedWord(...a).name;

test('the word comes out of what other apps really send', () => {
  assert.equal(name('Google'), 'Google');
  assert.equal(name('"Theo Von"\n https://example.com/a#:~:text=Theo%20Von', 'Some page'), 'Theo Von');
  assert.equal(name('“MrBeast”, '), 'MrBeast');
  assert.equal(name("Shaquille O'Neal"), "Shaquille O'Neal");
  assert.equal(name('6ix9ine 17'), '6ix9ine 17');
  assert.equal(name('https://example.com/x', 'Page Title'), 'Page Title');
  assert.equal(name('', ''), '');
  assert.equal(name(null, null), '');
});

test('a long text is cut at a word and says so', () => {
  const r = ctx.NumberTools.sharedWord('word '.repeat(40));
  assert.equal(r.cut, true); assert.ok(r.name.length <= 80 && r.name.endsWith('word'));
});

test('the manifest offers the app in the Share list with the names the page reads', () => {
  const m = JSON.parse(read('manifest.webmanifest'));
  assert.deepEqual(m.share_target, { action: '/', method: 'GET', params: { title: 'shared_title', text: 'shared', url: 'shared_url' } });
  assert.ok(m.shortcuts.some((s) => s.url === '/?paste=1'));
});
