// Web pictures (server/web-photos.js, owner 2026-12-23): only a page the search returned, only when its title carries
// the name, profile sites first, never a logo or a tiny picture, never a private or local address (also after a
// redirect), and the picture found is kept and served like any other.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sharp from 'sharp';
import { pagePicture, pageIsAbout, pagesOf, privateAddress, safeGet, addWebPhotos, webPhotosReport } from '../server/web-photos.js';
import { photoFile, foundPhoto } from '../server/photos.js';

const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cv-web-photos-'));
const jpg = (side) => sharp({ create: { width: side, height: side, channels: 3, background: '#884422' } }).jpeg().toBuffer();
const reply = (status, type, body, headers = {}) => ({ ok: status >= 200 && status < 300, status,
  headers: { get: (k) => ({ 'content-type': type, ...headers })[k.toLowerCase()] ?? null }, body: (async function* () { yield Buffer.from(body); })() });
const publicDns = async () => [{ address: '93.184.216.34', family: 4 }];
const page = (title, image) => `<html><head><title>${title}</title>${image ? `<meta property="og:image" content="${image}">` : ''}</head></html>`;
const site = (pages) => { const f = async (url) => { f.asked.push(url); const r = pages[url]; if (!r) return reply(404, 'text/html', ''); return typeof r === 'function' ? r() : r; }; f.asked = []; return f; };

test('the page head: share picture (either attribute order, relative address, &amp;) and title', () => {
  assert.deepEqual(pagePicture('<meta content="/a.jpg?x=1&amp;y=2" property="og:image"><meta property="og:title" content="Zed Example &#39;Z&#39;">', 'https://ex.com/p/zed'),
    { image: 'https://ex.com/a.jpg?x=1&y=2', title: "Zed Example 'Z'" });
  assert.deepEqual(pagePicture(page('Plain', ''), 'https://ex.com/'), { image: '', title: 'Plain' });
  assert.equal(pagePicture("<meta name='twitter:image' content='https://cdn.ex.com/t.png'>", 'https://ex.com/').image, 'https://cdn.ex.com/t.png');
});

test('a page is about them only when its title carries the name', () => {
  assert.ok(pageIsAbout('Zed Example - Wikipedia', ['Zed Example']));
  assert.ok(pageIsAbout('Zedekiah "Zed" Q. Example (YouTuber)', ['Zedekiah Quill Example']), 'first and last word');
  assert.ok(!pageIsAbout('Zedd announces tour with Example Band', ['Zed Example']));
  assert.ok(!pageIsAbout('Ten people born on March 23', ['Zed Example']));
});

test('pages: only https sources of the result, profile sites first, four at most', () => {
  const p = { sources: [{ url: 'https://news.ex.com/a' }, { url: 'http://plain.ex.com/' }, { url: 'https://www.famousbirthdays.com/people/zed.html' }, { url: 'https://en.wikipedia.org/wiki/Zed' }],
    dates: [{ date: '1959-03-23', from: { site: 'b.ex.com', url: 'https://b.ex.com/1' } }, { date: '1959', from: { url: 'https://c.ex.com/2' } }] };
  assert.deepEqual(pagesOf(p), ['https://en.wikipedia.org/wiki/Zed', 'https://www.famousbirthdays.com/people/zed.html', 'https://news.ex.com/a', 'https://b.ex.com/1']);
});

test('never a private or local address, also behind a public name or a redirect', async () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.0.9', '172.20.0.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:10.0.0.1']) assert.ok(privateAddress(ip), ip);
  for (const ip of ['93.184.216.34', '8.8.8.8', '2606:4700::1111']) assert.ok(!privateAddress(ip), ip);
  const f = site({});
  const get = (url, lookup = publicDns) => safeGet(url, { fetchFn: f, lookup, maxBytes: 1000, accept: 'text/html' });
  for (const url of ['http://ex.com/', 'https://127.0.0.1/', 'https://localhost/', 'https://[::1]/', 'https://ex.com:8090/', 'https://user:pw@ex.com/', 'file:///etc/passwd'])
    await assert.rejects(get(url), /not allowed/, url);
  await assert.rejects(get('https://inside.ex.com/', async () => [{ address: '10.0.0.5', family: 4 }]), /not allowed/);
  assert.equal(f.asked.length, 0, 'nothing was even asked');
  const hop = site({ 'https://ex.com/a': reply(302, '', '', { location: 'https://169.254.169.254/latest/meta-data' }) });
  await assert.rejects(safeGet('https://ex.com/a', { fetchFn: hop, lookup: publicDns, maxBytes: 1000, accept: '*/*' }), /not allowed/);
  assert.deepEqual(hop.asked, ['https://ex.com/a']);
  const big = site({ 'https://ex.com/big': reply(200, 'text/html', 'x'.repeat(5000)) });
  await assert.rejects(safeGet('https://ex.com/big', { fetchFn: big, lookup: publicDns, maxBytes: 1000, accept: '*/*' }), /too big/);
  const long = site({ 'https://ex.com/big': reply(200, 'text/html', 'x'.repeat(5000), { 'content-length': '5000' }) });
  assert.equal((await safeGet('https://ex.com/big', { fetchFn: long, lookup: publicDns, maxBytes: 1000, accept: '*/*', cut: true })).body.length, 1000, 'a long page is read up to the cap');
});

test('found: the first page about them with a real picture; a wrong page, a logo and a tiny picture are passed over', async () => {
  const d = dir(), good = await jpg(300), tiny = await jpg(40);
  const f = site({
    'https://en.wikipedia.org/wiki/Other': reply(200, 'text/html', page('Somebody Else - Wikipedia', 'https://upload.ex.org/else.jpg')),
    'https://www.famousbirthdays.com/people/zed.html': reply(200, 'text/html; charset=utf-8', page('Zed Example', '/img/site-logo.png')),
    'https://tiny.ex.com/zed': reply(200, 'text/html', page('Zed Example profile', 'https://tiny.ex.com/t.jpg')),
    'https://tiny.ex.com/t.jpg': reply(200, 'image/jpeg', tiny),
    'https://fan.ex.com/zed': reply(200, 'text/html', page('About Zed Example', 'https://cdn.ex.com/zed.jpg')),
    'https://cdn.ex.com/zed.jpg': () => reply(200, 'image/jpeg', good),
  });
  const p = { kind: 'person', known_as: 'Zed Example', birth_name: 'Zedekiah Quill Example',
    sources: ['https://fan.ex.com/zed', 'https://tiny.ex.com/zed', 'https://www.famousbirthdays.com/people/zed.html', 'https://en.wikipedia.org/wiki/Other'].map((url) => ({ url })) };
  const has = { kind: 'person', known_as: 'Has One', photo: { url: '/api/photos/Q1-aaaaaaaa.jpg' }, sources: [{ url: 'https://fan.ex.com/zed' }] };
  assert.equal(await addWebPhotos(d, [p, has], { fetchFn: f, lookup: publicDns }), 1);
  assert.match(p.photo.url, /^\/api\/photos\/W-[0-9a-f]{12}\.jpg$/);
  assert.deepEqual({ web: p.photo.web, site: p.photo.site, page: p.photo.page }, { web: true, site: 'fan.ex.com', page: 'https://fan.ex.com/zed' });
  assert.ok(!f.asked.includes('https://upload.ex.org/else.jpg') && !f.asked.some((u) => /site-logo/.test(u)));
  const id = /photos\/(.+)\.jpg/.exec(p.photo.url)[1];
  const file = await photoFile(d, id);
  assert.equal((await sharp(file).metadata()).format, 'jpeg');
  assert.deepEqual(foundPhoto(d, id), p.photo);
  fs.unlinkSync(file);
  assert.equal(await photoFile(d, id), null, 'a lost web picture is never fetched again from its page');
  assert.match(webPhotosReport().join('\n'), /"Zed Example" → 1 of 1 .*fan\.ex\.com/);
});

test('nothing found, or every page failing, is only no picture', async () => {
  const p = { kind: 'person', known_as: 'Zed Example', sources: [{ url: 'https://down.ex.com/zed' }] };
  assert.equal(await addWebPhotos(dir(), [p], { fetchFn: async () => { throw new Error('network down'); }, lookup: publicDns }), 0);
  assert.equal(p.photo, undefined);
  assert.equal(await addWebPhotos(dir(), [{ known_as: 'No Pages' }], { fetchFn: site({}), lookup: publicDns }), 0);
});
