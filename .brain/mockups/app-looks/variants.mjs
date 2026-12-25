// Each variant: the live home screen + a block of CSS (and for layouts a few DOM moves). Nothing is sent to the server.
const vars = (o) => 'html[data-style]{' + Object.entries(o).map(([k, v]) => `--${k}:${v};`).join('') + '}';
const common = (c) => `
html[data-style] .btn-primary, html[data-style] .act.primary { box-shadow: 0 8px 22px ${c.glow} !important; }
html[data-style] .rhead { color: ${c.head} !important; }
`;
export const COLORS = [
  { id: 'c1', name: 'Midnight Gold', base: 'blueprint', dial: 'e2b866',
    css: vars({ bg: '#090c18', panel: 'rgba(19,23,42,.92)', panel2: 'rgba(40,46,78,.85)', text: '#f6f1e4', muted: '#a8a7b8', accent: '#e2b866', 'accent-text': '#1a1206',
      sheet: '#10142a', line: 'rgba(226,184,102,.24)', hot: 'linear-gradient(135deg,#f3d58f,#d9a441 60%,#b97f24)', 'hot-text': '#1c1304', band: '#1b2038',
      backdrop: 'radial-gradient(ellipse 80% 30% at 50% -6%, rgba(226,184,102,.30), transparent), radial-gradient(ellipse 60% 30% at 100% 104%, rgba(74,92,190,.25), transparent), #090c18' })
      + common({ glow: 'rgba(226,184,102,.28)', head: '#e2b866' })
      + `.act .al, .rhead { font-family: "Iowan Old Style", "Palatino", "Bitstream Charter", Georgia, serif !important; }
         .act .al { font-size: 21px; font-weight: 700; letter-spacing: .2px; } html[data-style] .rhead { font-size: 13px !important; letter-spacing: .22em !important; }
         html[data-style] .tools .toolgrid .btn .qicon, html[data-style] .act:not(.primary) .qicon { color: #e2b866; }` },
  { id: 'c2', name: 'Emerald and Brass', base: 'blueprint', dial: 'd9b36a',
    css: vars({ bg: '#061c17', panel: 'rgba(12,44,37,.9)', panel2: 'rgba(27,76,64,.85)', text: '#f2f0e4', muted: '#9fbcb0', accent: '#d9b36a', 'accent-text': '#1a1206',
      sheet: '#0b2a23', line: 'rgba(217,179,106,.2)', hot: 'linear-gradient(135deg,#38dba3,#12a67a 60%,#0b7f6a)', 'hot-text': '#02221a', band: '#123a31',
      backdrop: 'radial-gradient(ellipse 75% 34% at 0% 0%, rgba(47,211,154,.38), transparent), radial-gradient(ellipse 60% 30% at 100% 6%, rgba(217,179,106,.22), transparent), radial-gradient(ellipse 60% 30% at 100% 104%, rgba(18,166,122,.25), transparent), #061c17' })
      + common({ glow: 'rgba(47,211,154,.3)', head: '#d9b36a' })
      + `html[data-style] .tools .toolgrid .btn .qicon, html[data-style] .act:not(.primary) .qicon { color: #d9b36a; }` },
  { id: 'c3', name: 'Ember', base: 'blueprint', dial: 'ffb98a',
    css: vars({ bg: '#16100d', panel: 'rgba(38,27,22,.92)', panel2: 'rgba(72,50,40,.85)', text: '#f8efe8', muted: '#bda99c', accent: '#ff8a4c', 'accent-text': '#1c0d04',
      sheet: '#211712', line: 'rgba(255,170,120,.16)', hot: 'linear-gradient(135deg,#ffb24d,#ff6a3d 55%,#e2402c)', 'hot-text': '#ffffff', band: '#33241d',
      backdrop: 'radial-gradient(ellipse 75% 34% at 6% 0%, rgba(255,106,61,.55), transparent), radial-gradient(ellipse 60% 30% at 100% 2%, rgba(255,178,77,.32), transparent), radial-gradient(ellipse 60% 28% at 0% 104%, rgba(226,64,44,.22), transparent), #16100d' })
      + common({ glow: 'rgba(255,106,61,.35)', head: '#ffb98a' })
      + `html[data-style] .tools .toolgrid .btn .qicon, html[data-style] .act:not(.primary) .qicon { color: #ffb98a; }` },
  { id: 'c4', name: 'Aurora Glass', base: 'glass', dial: 'ffffff',
    css: vars({ bg: '#06182b', sheet: '#0d2a45', 'accent-text': '#06182b', hot: 'linear-gradient(135deg,#17d1c2,#2f7bff 60%,#7a5cff)', 'hot-text': '#ffffff', toast: 'rgba(6,24,43,.94)',
      backdrop: 'linear-gradient(rgba(4,14,28,.34), rgba(4,14,28,.34)), repeating-linear-gradient(0deg, rgba(255,255,255,.05) 0 1px, transparent 1px 22px), repeating-linear-gradient(90deg, rgba(255,255,255,.05) 0 1px, transparent 1px 22px), radial-gradient(circle at 6% 4%, #12c9b8, transparent 55%), radial-gradient(circle at 96% 14%, #2f7bff, transparent 55%), radial-gradient(circle at 10% 96%, #3ddc97, transparent 55%), radial-gradient(circle at 94% 92%, #7a5cff, transparent 55%), #06182b' })
      + common({ glow: 'rgba(47,123,255,.4)', head: 'rgba(255,255,255,.8)' }) },
  { id: 'c5', name: 'Pure Black and Lime', base: 'blueprint', dial: null,
    css: vars({ bg: '#000000', panel: '#101010', panel2: '#1d1d1d', text: '#ffffff', muted: '#8f8f8f', accent: '#c8ff3d', 'accent-text': '#0a0a0a',
      sheet: '#0d0d0d', line: 'rgba(255,255,255,.16)', hot: '#c8ff3d', 'hot-text': '#0a0a0a', band: '#1a1a1a', backdrop: '#000000', radius: '8px' })
      + common({ glow: 'rgba(200,255,61,0)', head: '#c8ff3d' })
      + `html[data-style] .act, html[data-style] .tools .toolgrid .btn, html[data-style] .cell, html[data-style] input[type=search], html[data-style] .gear { border-radius: 8px !important; }
         html[data-style] .tools .toolgrid .btn .qicon, html[data-style] .act:not(.primary) .qicon { color: #c8ff3d; }
         .act .al { font-weight: 800; text-transform: uppercase; letter-spacing: .04em; font-size: 16px; }` },
  { id: 'c6', name: 'Graphite and Blue', base: 'blueprint', dial: null,
    css: vars({ bg: '#11141a', panel: '#1a1f29', panel2: '#272e3b', text: '#eef1f6', muted: '#9aa4b5', accent: '#6ea8ff', 'accent-text': '#08142a',
      sheet: '#171b24', line: 'rgba(255,255,255,.07)', hot: '#3f83f8', 'hot-text': '#ffffff', band: '#232a36',
      backdrop: 'linear-gradient(180deg, #171c26 0, #11141a 320px)' })
      + common({ glow: 'rgba(63,131,248,.28)', head: '#9aa4b5' })
      + `html[data-style] .rhead { font-family: inherit !important; font-size: 13px !important; letter-spacing: .08em !important; font-weight: 600; }
         html[data-style] .tools .toolgrid .btn .qicon, html[data-style] .act:not(.primary) .qicon { color: #6ea8ff; }` },
];
const rowActs = `.acts .act { min-height: 56px !important; flex-direction: row !important; align-items: center !important; justify-content: center !important; gap: 10px; padding: 0 14px !important; }`;
export const LAYOUTS = [
  { id: 'la', name: 'Now', base: 'blueprint', css: '' },
  { id: 'lb', name: 'Charts First', base: 'blueprint',
    css: rowActs + `.screen.home { display: flex; flex-direction: column; } .screen.home > .searchbar { order: 0; } .acts { order: 1; } .recent { order: 2; margin-top: 18px; } .tools { order: 3; }
      .recent .showall { min-height: 40px; } .tools .rhead { margin-top: 4px; } .tools .toolgrid { grid-template-columns: repeat(4, minmax(0, 1fr)); }
      html[data-style] .tools .toolgrid .btn { min-height: 78px; align-items: center !important; text-align: center !important; justify-content: center !important; font-size: 12.5px; padding: 8px 3px !important; gap: 5px; }
      .tools .sub { display: none; } .tools .toolgrid:not(.hidden) .btn:nth-child(n+9) { display: none; }` },
  { id: 'lc', name: 'List', base: 'blueprint',
    css: rowActs + `.screen.home { display: flex; flex-direction: column; } .screen.home > .searchbar { order: 0; } .acts { order: 1; } .recent { order: 2; margin-top: 18px; } .tools { order: 3; }
      .recent .gridbar { display: flex; justify-content: space-between; align-items: baseline; } .recent .gridbar .all { color: var(--muted); font-size: 14px; }
      .recent .grid { display: flex; gap: 8px; overflow: hidden; margin-right: -16px; } .recent .cell { flex: 0 0 104px; display: block !important; } .recent .showall { display: none !important; }
      .tools .rhead { margin-top: 18px; }
      .tools .toolgrid { grid-template-columns: 1fr; gap: 0; background: var(--panel); border: 1px solid var(--line); border-radius: 16px; overflow: hidden; }
      html[data-style] .tools .toolgrid .btn { flex-direction: row !important; min-height: 54px; align-items: center !important; justify-content: flex-start !important; gap: 12px; border: 0 !important; border-radius: 0 !important; background: none !important; border-bottom: 1px solid var(--line) !important; font-size: 16.5px; padding: 0 14px !important; box-shadow: none !important; }
      html[data-style] .tools .toolgrid .btn .qicon .li { margin: 0 !important; display: block; } .tools .toolgrid .btn .sub { margin-left: auto; font-size: 13.5px !important; max-width: none !important; }
      .tools .toolgrid .btn::after { content: "›"; color: var(--muted); font-size: 20px; margin-left: 6px; } .tools .toolgrid .btn:not(:has(.sub))::after { margin-left: auto; }
      .tools .toolgrid:not(.hidden) .btn:nth-child(n+7) { display: none; } .tools .toolgrid:not(.hidden) .btn:nth-child(6) { border-bottom: 0 !important; }`,
    js: () => { const g = document.querySelector('.recent .gridbar'); const a = document.createElement('span'); a.className = 'all'; a.textContent = 'Show All 9 ›'; g.append(a); } },
  { id: 'ld', name: 'Bottom Bar', base: 'blueprint',
    css: `.acts, .tools { display: none !important; } .recent { margin-top: 18px; } body { padding-bottom: 96px; }
      .mk-today { margin-top: 12px; display: flex; align-items: center; gap: 14px; padding: 14px 16px; border-radius: 18px; background: var(--panel); border: 1px solid var(--line); }
      .mk-today .num { flex: none; width: 62px; height: 62px; border-radius: 16px; background: var(--hot); color: #fff; font-weight: 800; font-size: 21px; display: flex; align-items: center; justify-content: center; }
      .mk-today .t { flex: 1; } .mk-today .t small { display: block; font: 600 11px/1.2 ui-monospace, Menlo, Consolas, monospace; letter-spacing: .16em; color: #9be7ff; text-transform: uppercase; } .mk-today .t b { font-size: 20px; } .mk-today .t span { display: block; color: var(--muted); font-size: 14px; }
      .mk-today .go { color: var(--muted); font-size: 22px; }
      .mk-bar { position: fixed; left: 0; right: 0; bottom: 0; height: 78px; padding: 0 6px 8px; display: grid; grid-template-columns: repeat(5, 1fr); align-items: center; background: var(--sheet); border-top: 1px solid var(--line); z-index: 50; }
      .mk-bar a { display: flex; flex-direction: column; align-items: center; gap: 4px; color: var(--muted); font-size: 11.5px; font-weight: 600; text-decoration: none; } .mk-bar a.on { color: var(--text); }
      .mk-bar a svg { width: 24px; height: 24px; display: block; } .mk-bar a.mid .ring { width: 58px; height: 58px; margin-top: -30px; border-radius: 50%; background: var(--hot); color: #fff; display: flex; align-items: center; justify-content: center; box-shadow: 0 8px 22px rgba(255,61,154,.4), 0 0 0 6px var(--sheet); } .mk-bar a.mid { color: var(--text); } .mk-bar a.mid svg { width: 28px; height: 28px; }`,
    js: () => {
      const icon = (sel) => { const s = document.querySelector(sel + ' svg'); return s ? s.cloneNode(true).outerHTML : ''; };
      const sub = (document.querySelector('.tools a[href="#/today"] .sub') || {}).textContent || '';
      const [d, n] = sub.split('·').map((s) => s.trim());
      const t = document.createElement('div'); t.className = 'mk-today';
      t.innerHTML = `<div class="num">${n || ''}</div><div class="t"><small>Today</small><b>${d || ''}</b><span>Coming Days · next 31</span></div><div class="go">›</div>`;
      document.querySelector('.searchbar').after(t);
      const home = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-8 9 8"/><path d="M5 10v10h14V10"/></svg>';
      const grid = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/></svg>';
      const b = document.createElement('div'); b.className = 'mk-bar';
      b.innerHTML = `<a class="on">${home}Home</a><a>${icon('.acts a[href="#/lookup"]')}Find</a><a class="mid"><span class="ring">${icon('.acts a[href="#/quick"]')}</span>Quick Chart</a><a>${grid}Tools</a><a>${icon('.tools a[href="#/quick?me=1"]')}My Chart</a>`;
      document.body.append(b);
    } },
];
