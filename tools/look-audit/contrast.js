// runs in page: returns low-contrast text findings
window.__audit = (min = 3) => {
  const parse = (s) => { const m = s && s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const over = (f, b) => ({ r: f.r * f.a + b.r * (1 - f.a), g: f.g * f.a + b.g * (1 - f.a), b: f.b * f.a + b.b * (1 - f.a), a: 1 });
  const lum = (c) => { const f = (v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }; return .2126 * f(c.r) + .7152 * f(c.g) + .0722 * f(c.b); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  const gradAvg = (s) => { const cs = [...s.matchAll(/rgba?\([^)]+\)/g)].map((m) => parse(m[0])).filter(Boolean); if (!cs.length) return null; const a = cs.reduce((t, c) => ({ r: t.r + c.r, g: t.g + c.g, b: t.b + c.b, a: t.a + c.a }), { r: 0, g: 0, b: 0, a: 0 }); const n = cs.length; return { r: a.r / n, g: a.g / n, b: a.b / n, a: a.a / n }; };
  const rootBg = () => { const h = getComputedStyle(document.documentElement); let c = parse(h.backgroundColor); if (!c || c.a === 0) c = parse(getComputedStyle(document.body).backgroundColor); const bb = getComputedStyle(document.body, '::before'); if (bb && bb.backgroundImage && bb.backgroundImage !== 'none' && bb.display !== 'none') { const g = gradAvg(bb.backgroundImage); if (g) c = over(g, c && c.a ? { ...c, a: 1 } : { r: 0, g: 0, b: 0, a: 1 }); } return c && c.a ? { ...c, a: 1 } : { r: 255, g: 255, b: 255, a: 1 }; };
  const bgOf = (el) => { const layers = []; let note = ''; for (let e = el; e && e.nodeType === 1; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.backgroundImage && cs.backgroundImage !== 'none') { const g = gradAvg(cs.backgroundImage); if (g) { layers.push(g); note = 'grad'; } else if (/url\(/.test(cs.backgroundImage)) note = 'img'; } const c = parse(cs.backgroundColor); if (c && c.a > 0) layers.push(c); if (layers.length && layers[layers.length - 1].a >= 1) break; }
    let base = rootBg(); for (let i = layers.length - 1; i >= 0; i--) base = over(layers[i], base); return { c: base, note }; };
  const sel = (el) => { const parts = []; for (let e = el, i = 0; e && e.nodeType === 1 && i < 4; e = e.parentElement, i++) parts.unshift(e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).join('.') : (e.className && e.className.baseVal ? '.' + e.className.baseVal.trim().split(/\s+/).join('.') : ''))); return parts.join(' > '); };
  const hex = (c) => '#' + [c.r, c.g, c.b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
  const out = new Map();
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const t = n.nodeValue.trim(); if (!t) continue; const el = n.parentElement; if (!el || ['SCRIPT', 'STYLE', 'OPTION'].includes(el.tagName)) continue;
    const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
    const cs = getComputedStyle(el); if (cs.visibility === 'hidden' || cs.display === 'none') continue;
    let op = 1, hidden = false; for (let e = el; e && e.nodeType === 1; e = e.parentElement) { const c = getComputedStyle(e); op *= Number(c.opacity); if (c.display === 'none' || c.visibility === 'hidden') hidden = true; } if (hidden || op < .05) continue;
    const svg = el.ownerSVGElement || el.tagName === 'svg'; let fg = parse(svg ? cs.fill : cs.color); if (!fg || fg.a === 0) continue;
    const { c: bg, note } = bgOf(svg ? (el.ownerSVGElement || el) : el); fg = over({ ...fg, a: fg.a * op }, bg);
    const k = ratio(fg, bg); if (k >= min) continue;
    const key = sel(el) + '|' + hex(fg) + '|' + hex(bg); if (!out.has(key)) out.set(key, { sel: sel(el), fg: hex(fg), bg: hex(bg), ratio: +k.toFixed(2), text: t.slice(0, 40), note, n: 0 }); out.get(key).n++;
  }
  // inputs
  for (const el of document.querySelectorAll('input,textarea,select,button')) { const r = el.getBoundingClientRect(); if (r.width < 2) continue; const cs = getComputedStyle(el); const t = (el.value || el.placeholder || ''); if (!t || el.tagName === 'BUTTON') continue; let fg = parse(cs.color); const { c: bg } = bgOf(el); fg = over(fg, bg); const k = ratio(fg, bg); if (k < min) { const key = 'input ' + sel(el) + hex(fg) + hex(bg); out.set(key, { sel: 'INPUT ' + sel(el), fg: hex(fg), bg: hex(bg), ratio: +k.toFixed(2), text: t.slice(0, 30), n: 1 }); } }
  return [...out.values()].sort((a, b) => a.ratio - b.ratio);
};
