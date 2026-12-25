import { open, BASE } from './lib.mjs';
import { COLORS, LAYOUTS } from './variants.mjs';
const only = process.argv.slice(2);
const { b, p } = await open('blueprint', 2);
const RECENT = [1055, 1046, 1039, 1053, 1033, 1032, 1029, 1041, 1035];
for (const v of [...LAYOUTS, ...COLORS]) {
  if (only.length && !only.includes(v.id)) continue;
  await p.evaluate(([l, ids]) => { localStorage.setItem('look', JSON.stringify(l)); localStorage.setItem('recent', JSON.stringify(ids)); }, [v.base, RECENT]);
  await p.goto('about:blank'); await p.goto(BASE + '/#/', { waitUntil: 'networkidle' }); await p.waitForSelector('.recent .cell'); await p.waitForTimeout(900);
  if (v.css) await p.addStyleTag({ content: v.css });
  if (v.dial !== undefined) await p.evaluate((c) => { const r = document.documentElement; const d = getComputedStyle(r).getPropertyValue('--dial'); r.style.setProperty('--dial', c ? d.replace(/%23[0-9a-fA-F]{6}/g, '%23' + c) : 'none'); }, v.dial);
  if (v.js) await p.evaluate(v.js);
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${v.id}.png` });
  console.log(v.id, v.name);
}
await b.close();
