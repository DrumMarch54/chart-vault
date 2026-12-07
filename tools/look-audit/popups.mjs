// The chart viewer, its pop-ups, the number page and the searches, walked tap by tap in all five looks (dev app running):
// node <repo>/tools/look-audit/popups.mjs <out folder> [name filter]. A CSS filter is not seen by the measure: look at the picture.
import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
import fs from 'node:fs';
const BASE = 'http://127.0.0.1:3399';
const LOOKS = { glass: ['glass', 'dark'], blueprint: ['blueprint', 'dark'], light: ['light', 'light'], 'classic-dark': ['classic', 'dark'], 'classic-light': ['classic', 'light'] };
const src = fs.readFileSync(new URL('./contrast.js', import.meta.url), 'utf8');
const OUT = process.argv[2] || 'seq'; fs.mkdirSync(OUT, { recursive: true });
const V = '#/chart/39?sheet=1';
const T = (t) => `text="${t}"`;
const SEQS = [
  ['v_overview', V], ['v_arch', V, '.vtab >> text=Archetypes'], ['v_reading', V, '.vtab >> text=Reading'], ['v_askai', V, '.vtab >> text=Ask AI'],
  ['v_pyramid', V, '.vtool >> text=Pyramid'], ['v_yearrows', V, '.vtool >> text=Year Rows'], ['v_yearrows_cell', V, '.vtool >> text=Year Rows', '.yrows .yv.num >> nth=6'], ['v_yearrows_period', V, '.vtool >> text=Year Rows', '.period.active'],
  ['v_more', V, '.vtool >> text=More'], ['v_more_edit', V, '.vtool >> text=More', 'text=Edit Name and Date'], ['v_dots', V, '.iconbtn >> text=⋮'], ['v_life', V, '.lrow >> nth=0'], ['v_tgroup', V, '.tgroup >> nth=0'], ['v_files', V, '.tgroup >> nth=1'], ['v_addtag', V, '.addchip'], ['v_photo', V, '.pthumb'], ['v_pchart', V, '.pchart >> nth=1'],
  ['v_arch_card', V, '.vtab >> text=Archetypes', '.vsheet [class*=arch] >> nth=2'], ['v_reading_write', V, '.vtab >> text=Reading', '.vsheet .btn-primary >> nth=0'],
  ['m_spot', '#/chart/39', 'FORCE:.vstage svg text[data-pos] >> nth=8', 'FORCE:.vstage svg text[data-pos] >> nth=8'], ['m_number', '#/chart/39', 'FORCE:.vstage svg text[data-pos] >> nth=8', 'FORCE:.vstage svg text[data-pos] >> nth=8', '.ns-item >> nth=0'], ['m_dia', '#/chart/39', 'FORCE:.vstage svg text[data-pos] >> nth=8', 'FORCE:.vstage svg text[data-pos] >> nth=8', '.ns-item >> nth=-1'],
  ['m_center', '#/chart/39', 'FORCE:.vstage svg text[data-pos^="name.heart"] >> nth=0', 'FORCE:.vstage svg text[data-pos^="name.heart"] >> nth=0'], ['m_center_sub', '#/chart/39', 'FORCE:.vstage svg text[data-pos^="name.heart"] >> nth=0', 'FORCE:.vstage svg text[data-pos^="name.heart"] >> nth=0', '.ns-item >> nth=1'],
  ['q_menu', '#/quick?me=1', '.qname .iconbtn'], ['q_name', '#/quick?me=1', 'FORCE:svg.nscope text >> text=Josh'], ['q_pyr', '#/quick?me=1', '.qname .iconbtn', 'text=Pyramid'], ['q_rows', '#/quick?me=1', '.qname .iconbtn', 'text=Year Rows'],
  ['p_spot', '#/position', 'FORCE:rect.pm-pad[data-pos="name.heart"]', 'FORCE:rect.pm-pad[data-pos="name.heart"]'], ['p_list', '#/position', 'text=Pick From a List'], ['p_results', '#/?pos=essence.day&num=8'],
  ['h_search', '#/', 'fill:.searchbar input=alex'], ['h_search_num', '#/', 'fill:.searchbar input=12'], ['h_more', '#/', 'text=More Tools'],
  ['c_compare', '#/compare/38,39'], ['g_people_kind', '#/?who=field:music'], ['nf_levels', '#/numberfun', 'text=Levels'], ['nf_meaning', '#/numberfun', 'text=Meaning'], ['nf_found', '#/numberfun', 'text=Found In'], ['nf_pick', '#/numberfun', 'text=Pick'], ['nf_dia', '#/numberfun', 'FORCE:.bigd svg g.tri >> nth=5'],
  ['t_today_read', '#/today', '.reading >> nth=1'], ['t_coming_day', '#/coming', '.minis > * >> nth=1'], ['lk_search', '#/lookup', 'fill:.screen input=Elvis Presley', 'text=Search'], ['rs_search', '#/research', 'fill:.screen input=coffee chains', '.btn-primary'], ['ask_q', '#/ask', 'fill:.screen input=who has the most 9', '.btn-primary'],
  ['tag_grid', '#/?tag=work'], ['tag_group', '#/group?tag=work'], ['sim', '#/similar/39'], ['dup', '#/duplicates'],
];
const only = process.argv[3] ? new RegExp(process.argv[3]) : null;
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
const page = await ctx.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto(BASE + '/?t=dev', { waitUntil: 'networkidle' });
const res = [];
for (const [name, route, ...steps] of SEQS) {
  if (only && !only.test(name)) continue;
  await page.goto('about:blank'); await page.goto(BASE + '/' + route, { waitUntil: 'networkidle' }).catch(() => {}); await page.waitForTimeout(900);
  let ok = true;
  for (const s of steps) { try { if (s.startsWith('fill:')) { const [sel, v] = s.slice(5).split('='); await page.locator(sel).first().fill(v, { timeout: 2000 }); } else if (s.startsWith('FORCE:')) await page.locator(s.slice(6)).first().click({ timeout: 2500, force: true }); else await page.locator(s).first().click({ timeout: 2500 }); } catch (e) { ok = false; console.log('STEP FAILED', name, s); break; } await page.waitForTimeout(s.includes('btn-primary') || s.includes('Search') ? 3500 : 800); }
  await page.addScriptTag({ content: src }).catch(() => {});
  for (const [look, [st, th]] of Object.entries(LOOKS)) {
    await page.evaluate(([s, t]) => { document.documentElement.dataset.style = s; document.documentElement.dataset.theme = t; }, [st, th]); await page.waitForTimeout(80);
    const f = (await page.evaluate(() => window.__audit(3))).filter((x) => !/svg\.nscope|svg\.dia|svg\.scene|svg\.pm|disabled/.test(x.sel));
    await page.screenshot({ path: `${OUT}/${name}__${look}.png` });
    if (f.length) res.push({ name, look, ok, f });
  }
}
await browser.close();
fs.writeFileSync(`${OUT}/seq.json`, JSON.stringify(res, null, 1));
console.log('ERRS', [...new Set(errs)]);
const g = new Map(); for (const r of res) for (const f of r.f) { const k = r.look + f.sel.split(' > ').slice(-2).join('>') + f.fg + f.bg; if (!g.has(k)) g.set(k, { ...f, look: r.look, name: r.name }); }
for (const f of [...g.values()].sort((a, b) => a.ratio - b.ratio)) console.log([f.look, f.ratio, f.fg + ' on ' + f.bg, f.sel.split(' > ').slice(-3).join(' > '), JSON.stringify(f.text), f.name].join('\t'));
