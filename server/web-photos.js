// A picture from the web for a Look Up result Wikidata has none for (owner 2026-12-23, "Add web pictures": most small
// YouTubers and private-ish public people are not in Wikidata; the owner took the risk "sometimes the wrong face").
//
// Where from: ONLY the pages the web search itself returned for that result (its sources). Each page names its own
// share picture (`og:image`, the one a link preview shows); a profile page's share picture is the person. Free.
// Guards against a wrong or junk picture:
//   - the page's own title must carry the result's name (a page about somebody else is skipped);
//   - profile and encyclopedia sites are tried first, news last; at most MAX_PAGES pages per result;
//   - a logo, placeholder or tiny picture is skipped; the picture is re-made as a JPEG by sharp (nothing else is kept).
// Guards for the server (the addresses come from the internet): https only, never a private or local address (checked on
// every redirect), size and time caps. Nothing about the owner is sent. Every try is in the snapshot (WEB PHOTOS).
import dns from 'node:dns/promises';
import net from 'node:net';
import sharp from 'sharp';
import { registerWebPhoto } from './photos.js';
import { norm } from './lookup-photos.js';

const UA = 'Mozilla/5.0 (compatible; chart-vault-photos/1.0; link preview for a personal app)';
const MAX_PAGES = 4, PAGE_BYTES = 1_500_000, IMAGE_BYTES = 12 * 1024 * 1024, MIN_SIDE = 120;
const CALLS = [];
const note = (entry) => { CALLS.push({ at: new Date().toISOString(), ...entry }); if (CALLS.length > 20) CALLS.shift(); };

// Best first: a page that is ABOUT one person shows that person.
const HOSTS = ['wikipedia.org', 'famousbirthdays.com', 'imdb.com', 'britannica.com', 'youtube.com', 'instagram.com', 'tiktok.com', 'x.com', 'twitter.com', 'facebook.com', 'linkedin.com', 'twitch.tv', 'kick.com'];
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; } };
const rank = (u) => { const h = hostOf(u); const i = HOSTS.findIndex((x) => h === x || h.endsWith('.' + x)); return i < 0 ? HOSTS.length : i; };

export function privateAddress(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19));
  }
  const v = ip.toLowerCase();
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(v);
  if (mapped) return privateAddress(mapped[1]);
  return v === '::' || v === '::1' || /^f[cd]/.test(v) || /^fe[89ab]/.test(v) || v.startsWith('::ffff:') || v.startsWith('64:ff9b:') || v.startsWith('2001:db8:');
}
async function allowed(url, lookup) {
  let u; try { u = new URL(url); } catch { return null; }
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) return null;
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host)) return privateAddress(host) ? null : u;
  if (!host.includes('.') || /\.(local|localhost|internal|lan|home|test)$/i.test(host)) return null;
  const addrs = await lookup(host, { all: true }).catch(() => []);
  return addrs.length && !addrs.some((a) => privateAddress(a.address)) ? u : null;
}
// GET with every hop checked and the body capped. Returns { url, type, body } or throws. `cut`: a page longer than the
// cap is read up to it, not refused (a YouTube channel is over 1.5 MB; its picture is named near the top).
export async function safeGet(url, { fetchFn = fetch, lookup = dns.lookup, maxBytes, accept, signal, cut = false }) {
  let at = url;
  for (let hop = 0; hop < 5; hop++) {
    const u = await allowed(at, lookup);
    if (!u) throw new Error('address not allowed');
    const res = await fetchFn(u.href, { headers: { 'User-Agent': UA, Accept: accept }, redirect: 'manual', signal });
    if (res.status >= 300 && res.status < 400) {
      const to = res.headers.get('location');
      if (!to) throw new Error('redirect with no address');
      at = new URL(to, u).href; continue;
    }
    if (!res.ok) throw new Error(`${u.hostname} answered ${res.status}`);
    if (!cut && Number(res.headers.get('content-length')) > maxBytes) throw new Error('too big');
    const chunks = []; let size = 0;
    for await (const c of res.body) { size += c.length; if (size > maxBytes && !cut) throw new Error('too big'); chunks.push(c); if (size > maxBytes) break; }
    return { url: u.href, type: String(res.headers.get('content-type') || '').toLowerCase(), body: Buffer.concat(chunks).subarray(0, maxBytes) };
  }
  throw new Error('too many redirects');
}

const unescape = (s) => String(s || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;|&#x27;|&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
// The page's share picture and title, from its <head>. Pure, so the tests drive it.
export function pagePicture(html, pageUrl) {
  const head = String(html).slice(0, PAGE_BYTES);
  const meta = (name) => {
    const tag = new RegExp(`<meta\\b[^>]*\\b(?:property|name)\\s*=\\s*["']${name}["'][^>]*>`, 'i').exec(head);
    const c = tag && /\bcontent\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag[0]);
    return c ? unescape(c[1] ?? c[2]) : '';
  };
  const raw = meta('og:image:secure_url') || meta('og:image') || meta('twitter:image') || meta('twitter:image:src');
  const title = meta('og:title') || unescape((/<title[^>]*>([^<]*)<\/title>/i.exec(head) || [])[1]);
  let image = '';
  try { if (raw) image = new URL(raw, pageUrl).href; } catch { /* not an address */ }
  return { image, title };
}
// Is this page about them: its title carries the whole known name, or the first and last word of a name.
export function pageIsAbout(title, names) {
  const t = ` ${norm(title)} `;
  return names.some((n) => {
    const w = norm(n).split(' ').filter(Boolean);
    if (!w.length) return false;
    if (t.includes(` ${w.join(' ')} `)) return true;
    return w.length >= 2 && t.includes(` ${w[0]} `) && t.includes(` ${w[w.length - 1]} `);
  });
}
const JUNK = /(^|[^a-z])(logo|default|placeholder|favicon|sprite|icon|avatar[-_]?default|no[-_]?image|blank)([^a-z]|$)/i;

// The pages to try for one result, best first.
export function pagesOf(p) {
  const urls = [...(p.sources || []).map((s) => s && s.url), ...(p.names || []).map((n) => n.from && n.from.url), ...(p.dates || []).map((d) => d.from && d.from.url)]
    .filter((u) => typeof u === 'string' && /^https:\/\//.test(u));
  return [...new Set(urls)].map((u, i) => ({ u, i })).sort((a, b) => rank(a.u) - rank(b.u) || a.i - b.i).map((x) => x.u).slice(0, MAX_PAGES);
}

async function one(dir, p, opts) {
  const names = [p.known_as, p.birth_name, ...(p.names || []).map((n) => n.chart)].filter(Boolean);
  for (const page of pagesOf(p)) {
    try {
      const html = await safeGet(page, { ...opts, maxBytes: PAGE_BYTES, accept: 'text/html', cut: true });
      if (!/html/.test(html.type)) continue;
      const { image, title } = pagePicture(html.body.toString('utf8'), html.url);
      if (!image || !pageIsAbout(title, names)) continue;
      if ((p.kind || 'person') === 'person' && (JUNK.test(decodeURIComponent(new URL(image).pathname)) || /\.svg$/i.test(new URL(image).pathname))) continue;
      const img = await safeGet(image, { ...opts, maxBytes: IMAGE_BYTES, accept: 'image/*' });
      if (!/^image\//.test(img.type)) continue;
      const pic = sharp(img.body, { limitInputPixels: 40_000_000 }).rotate();
      const m = await pic.metadata();
      if (!(m.width >= MIN_SIDE && m.height >= MIN_SIDE)) continue;
      const jpg = await pic.resize({ width: 480, withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: 82, mozjpeg: true }).toBuffer();
      return registerWebPhoto(dir, { src: image, page: html.url, site: hostOf(html.url), title: p.known_as || p.birth_name }, jpg);
    } catch { /* this page gave nothing: the next one */ }
  }
  return null;
}

// Fills `photo` on every result still without one. Never throws: a failure only means no picture.
export async function addWebPhotos(dir, people, { fetchFn = fetch, lookup = dns.lookup, timeoutMs = 9000 } = {}) {
  const t0 = Date.now(), signal = AbortSignal.timeout(timeoutMs);
  const want = (people || []).filter((p) => p && !p.photo && pagesOf(p).length);
  let found = 0;
  await Promise.all(want.map(async (p) => {
    const ph = await one(dir, p, { fetchFn, lookup, signal }).catch(() => null);
    if (ph) { p.photo = ph; found++; }
  }));
  if (want.length) note({ what: want.map((p) => p.known_as || p.birth_name).join(', '), found, of: want.length, seconds: (Date.now() - t0) / 1000, from: want.filter((p) => p.photo).map((p) => p.photo.site).join(', ') });
  return found;
}

export function webPhotosReport() {
  const lines = [`WEB PHOTOS (server/web-photos.js; the share picture of a page the search returned, free): last ${CALLS.length} this process`];
  for (const c of CALLS.slice().reverse()) lines.push(`  ${c.at} "${c.what}" → ${c.found} of ${c.of} ${Math.round(c.seconds * 10) / 10}s${c.from ? ` (${c.from})` : ''}`);
  if (!CALLS.length) lines.push('  none');
  return lines;
}
