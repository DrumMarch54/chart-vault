// Every screen in all five looks: a full-page picture of each and every text whose contrast with its ground is under 3.
// Run the dev app first (node tools/dev-app.mjs), then from an empty folder: node <repo>/tools/look-audit/screens.mjs
// Chart numbers (svg.nscope, svg.dia) keep the paid tool colors on white and are expected in the list.
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'node:fs';
const BASE = 'http://127.0.0.1:3399';
const LOOKS = (process.env.LOOKS || 'glass,blueprint,light,classic-dark,classic-light').split(',');
const ROUTES = (process.env.ROUTES || '#/,#/?tag=work,#/settings,#/status,#/tags,#/upload,#/import,#/quick?me=1,#/today,#/coming,#/numberfun,#/numberfun/all,#/price,#/relation,#/karmic,#/mychart,#/finddate,#/planrows,#/famous,#/house,#/phone,#/words,#/position,#/lookup,#/research,#/ask,#/both,#/ai,#/archetype,#/people,#/peoplecheck,#/names,#/duplicates,#/deleted,#/similar/40,#/compare,#/group?tag=work,#/chart/40').split(',');
const src = fs.readFileSync(new URL('./contrast.js', import.meta.url), 'utf8');
const browser = await chromium.launch();
const res = {};
for (const look of LOOKS) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(e.message));
  await page.goto(BASE + '/?t=dev', { waitUntil: 'networkidle' });
  await page.evaluate((l) => localStorage.setItem('look', JSON.stringify(l)), look);
  fs.mkdirSync(look, { recursive: true });
  for (const r of ROUTES) {
    await page.goto('about:blank'); await page.goto(BASE + '/' + r, { waitUntil: 'networkidle' }).catch(() => {});
    await page.waitForTimeout(900);
    const name = r.replace(/^#\//, '').replace(/[^a-z0-9]+/gi, '_') || 'home';
    await page.screenshot({ path: `${look}/${name}.png`, fullPage: true }).catch(() => {});
    await page.addScriptTag({ content: src });
    const f = await page.evaluate(() => window.__audit(3));
    res[`${look} ${r}`] = f;
  }
  if (errs.length) res[`${look} ERRORS`] = [...new Set(errs)];
  await ctx.close();
}
await browser.close();
fs.writeFileSync('findings.json', JSON.stringify(res, null, 1));
// summary: group by sel+fg+bg across looks/routes
const g = new Map();
for (const [k, list] of Object.entries(res)) for (const f of list) { if (typeof f === 'string') { console.log('ERR', k, f); continue; } const [look, route] = k.split(' '); const key = `${look}|${f.sel}|${f.fg}|${f.bg}`; if (!g.has(key)) g.set(key, { ...f, look, routes: new Set() }); g.get(key).routes.add(route); }
for (const f of [...g.values()].sort((a, b) => a.look.localeCompare(b.look) || a.ratio - b.ratio)) console.log(`${f.look}\t${f.ratio}\t${f.fg} on ${f.bg}${f.note ? '(' + f.note + ')' : ''}\t${f.sel}\t"${f.text}"\t${[...f.routes].slice(0, 4).join(' ')}`);
