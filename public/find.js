/* Find (owner 2026-12-21; two tabs since 2026-12-23, layout A of .brain/mockups/ask-anything-sheet.html): ONE Home tile.
     Look Up     #/lookup         one person or business (lookup.js), always Haiku, no Strength
     Ask         #/ask            ANY question or search in plain words; Where to Look = My Vault, Internet or Both
     Answer      #/answer?q=KEY   one line, then only the charts that fit; everything else waits behind a tap
   Owner 2026-12-23: "I don't want to get back massive long blocks of text"; "it doesn't need to recount everything every
   time I reopen the screen unless I explicitly tell it to": a saved answer opens at once and free; Search Again pays.
   The server side is server/questions.js. A tab tap REPLACES the screen: Back from either tab goes home in one step.
   app.js hands over its plumbing through Find.install, like lookup.js. */
(function (root) {
  'use strict';
  const USAGE_LABELS = {
    'home.find': 'Home → Find', 'find.tab': 'Find: switch tab', 'screen.ask': 'Find: Ask', 'screen.answer': 'Ask: the Answer screen',
    'ask.send': 'Ask: send a question', 'ask.example': 'Ask: tap an example', 'ask.past': 'Ask: open a past question', 'ask.place': 'Ask: Where to Look', 'ask.level': 'Ask: Strength',
    'ask.again': 'Ask: Search Again', 'ask.remove': 'Ask: remove a question', 'ask.size': 'Ask: chart size', 'ask.long': 'Ask: read the long answer',
    'ask.share': 'Ask: What These Charts Share', 'ask.more': 'Ask: Find More', 'ask.who': 'Ask: Change Who Is In', 'ask.save': 'Ask: Save to Vault', 'ask.check': 'Ask: Check the Dates',
  };
  const TABS = [['person', 'Look Up', '#/lookup'], ['ask', 'Ask', '#/ask']];
  const PLACES = [['vault', 'My Vault'], ['internet', 'Internet'], ['both', 'Both']];
  const PILL = { vault: 'Vault', internet: 'Internet', both: 'Both' };
  const MAX = 400;
  const EXAMPLES = [['vault', 'Who has 16 in a center and a 1 life path?'], ['internet', 'Well-known businesses with a name of 25'], ['internet', 'Celebrities born on the 17th'], ['both', 'Musicians with a 9 life path']];

  function install(A) {
    const { routes, h, fill, api, toast, count, go, swap, render, drawnChart, holdButton, sizeControl } = A;
    const postJson = (url, body) => api(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
    const n1 = (n) => n.toLocaleString('en-US');
    const money = (usd) => { const c = Math.round(usd * 100); return usd < 0.005 ? 'Under 1 Cent' : c === 1 ? '1 Cent' : usd < 1 ? `${c} Cents` : `$${usd.toFixed(2)}`; };
    const about = (usd) => (usd < 0.005 ? 'Under 1 Cent' : `About ${money(usd)}`);
    const charts = (n) => `${n1(n)} Chart${n === 1 ? '' : 's'}`;
    const slabel = (text, hint) => h('div', { class: 'slabel' }, h('b', {}, text), hint ? h('span', {}, hint) : null);
    const go1 = () => h('span', { class: 'isx-go', 'aria-hidden': 'true' }, '›');
    const day = (iso) => { const d = new Date(iso); if (isNaN(d)) return ''; const k = (x) => x.toDateString(), y = new Date(); y.setDate(y.getDate() - 1); return k(d) === k(new Date()) ? 'Today' : k(d) === k(y) ? 'Yesterday' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) }); };
    const dmy = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? `${+m[3]}.${+m[2]}.${m[1]}` : ''; };
    const bornOf = (p) => { const d = !p.birth_date && (p.dates || []).find((x) => x.no_year); return d ? `${+d.date.slice(3)}.${+d.date.slice(0, 2)}. (No Year)` : dmy(p.birth_date) || 'No Date Found'; };
    const read = (k, def) => { try { return JSON.parse(localStorage.getItem(k)) || def; } catch { return def; } };
    const keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
    const working = (q) => (q.vault && q.vault.status === 'running') || (q.online && ['running', 'checking'].includes(q.online.status));

    // The title and the two tabs, on top of both screens. `extra` sits at the right of the title.
    function top(tab, extra) {
      return h('div', { class: 'findtop' },
        h('div', { class: 'pagetop' }, h('a', { class: 'btn iconbtn', href: '#/', 'aria-label': 'Back' }, '‹'), h('h1', {}, 'Find'), extra || null),
        h('div', { class: 'findtabs', role: 'tablist', 'aria-label': 'Find' }, ...TABS.map(([key, label, href]) => h('button', {
          type: 'button', role: 'tab', class: `findtab${key === tab ? ' on' : ''}`, 'aria-selected': String(key === tab),
          onclick: () => { if (key === tab) return; count('find.tab'); swap(href); },
        }, label))));
    }

    // Strength (owner 2026-12-07: "I may want to do something big"): one folded row saying what is picked and what it costs;
    // a tap opens the three. The same choice everywhere, remembered on this phone.
    let levels = [{ key: 'quick', label: 'Quick', model: 'Haiku 5.5', about: 'About 1 Cent' }, { key: 'deep', label: 'Deep', model: 'Opus 5.5', about: '' }, { key: 'deepest', label: 'Deepest', model: 'Fable 5.2', about: '' }];
    let cost = null;
    function strength(place, onChange) {
      let open = false;
      const $el = h('div', { class: 'askstrength' });
      const price = (l) => (place() === 'vault' ? l.about : l.key === 'quick' ? (cost && cost.round_usd ? `${about(cost.round_usd)} a Round` : 'Cheapest') : l.key === 'deep' ? 'Costs More' : 'Costs the Most');
      const get = () => { const k = read('askLevel', 'quick'); return levels.some((l) => l.key === k) ? k : 'quick'; };
      const draw = () => {
        const on = levels.find((l) => l.key === get());
        fill($el, h('button', { type: 'button', class: 'isx-row', 'aria-expanded': String(open), onclick: () => { open = !open; draw(); } },
          h('span', { class: 'isx-t' }, h('b', {}, `Strength: ${on.label}`), h('span', {}, `${price(on)} · ${open ? 'Tap to Close' : 'Tap to Change'}`)), h('span', { class: `isx-go${open ? ' down' : ''}`, 'aria-hidden': 'true' }, '›')),
          open ? h('div', { class: 'asklevels', role: 'group', 'aria-label': 'Strength' }, ...levels.map((l) => h('button', { type: 'button', class: `asklevel${l === on ? ' on' : ''}`, 'aria-pressed': String(l === on),
            onclick: () => { keep('askLevel', l.key); count('ask.level'); open = false; draw(); if (onChange) onChange(); } }, h('b', {}, l.label), h('span', {}, l.model), h('span', {}, price(l))))) : null);
      };
      draw();
      return { node: $el, get, draw, price: () => price(levels.find((l) => l.key === get())) };
    }
    const sendLabel = (place, pick, word) => (place === 'vault' ? `${word} · ${pick.price()}` : `${word} · Asks Before $2`);

    // Kept while the app is open: a list or an answer seen before is on the screen at once, then checked quietly.
    let kept = null;
    const seen = new Map();

    // ---------- Ask ----------
    routes.ask = function askView(_, query) {
      count('screen.ask');
      // Ask It Another Way hands over the question and where it looked.
      let place = (query && query.get('place')) || read('askPlace', 'vault'); if (!PILL[place]) place = 'vault';
      const draft = (v) => { try { if (v === undefined) return sessionStorage.getItem('askDraft') || ''; sessionStorage.setItem('askDraft', v); } catch {} return ''; };
      const $q = h('textarea', { class: 'askq', rows: 3, placeholder: 'Ask anything in plain words…', autocomplete: 'off', enterkeyhint: 'send', maxlength: MAX, 'aria-label': 'Your question' });
      $q.value = (query && query.get('q')) || draft();
      const $left = h('div', { class: 'askleft' });
      const grow = () => { $q.style.height = 'auto'; $q.style.height = `${Math.max($q.scrollHeight + 4, 96)}px`; const n = $q.value.length; fill($left, n >= MAX - 80 ? `${n} of ${MAX} letters` : null); };
      $q.addEventListener('input', () => { draft($q.value); grow(); });
      $q.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
      const $send = h('button', { type: 'button', class: 'btn-primary btn-block', onclick: () => send() });
      const $where = h('div', { class: 'asklevels askwhere', role: 'group', 'aria-label': 'Where to Look' });
      const label = () => { if (!$send.disabled) $send.textContent = sendLabel(place, pick, 'Ask'); };
      const pick = strength(() => place, label);
      const drawWhere = () => { fill($where, ...PLACES.map(([k, l]) => h('button', { type: 'button', class: `asklevel${k === place ? ' on' : ''}`, 'aria-pressed': String(k === place), onclick: () => { place = k; keep('askPlace', k); count('ask.place'); drawWhere(); pick.draw(); label(); } }, h('b', {}, l)))); };
      const $warn = h('div', {}), $past = h('div', {}), $spend = h('div', {});
      const $root = h('div', { class: 'screen stack askscreen' }, top('ask'), $warn,
        h('div', { class: 'askbox' }, $q, $left, slabel('Where to Look'), $where, pick.node, $send), $past, $spend);

      const STATUS = { running: 'Working on It…', asking: 'It Has a Question for You', paused: 'Stopped to Ask About the Price', nothing: 'Stopped: Nothing Found', interrupted: 'Cut Short by a Restart', failed: 'No Answer' };
      const row = (r) => h('button', { type: 'button', class: 'isx-row askrow', onclick: () => { count('ask.past'); go(`#/answer?q=${r.key}`); } },
        h('span', { class: 'askpill' }, PILL[r.place]),
        h('span', { class: 'isx-t' }, h('b', {}, r.question), h('span', { class: r.status === 'failed' ? 'askbad' : '' }, [STATUS[r.status] || (r.charts === null ? 'Answer' : charts(r.charts)), day(r.created_at)].join(' · '))), go1());
      let all = false; // eight rows, then Show All
      const drawPast = () => {
        const items = kept ? kept.items : [], shown = all ? items : items.slice(0, 8);
        fill($past, !kept ? null : items.length ? slabel('Past Questions', 'Open Free') : slabel('Try One'),
          items.length ? h('div', { class: 'stack' }, ...shown.map(row), items.length > shown.length ? h('button', { type: 'button', class: 'btn btn-block', onclick: () => { all = true; drawPast(); } }, `Show All ${n1(items.length)}`) : null)
            : kept ? h('div', { class: 'asktry' }, ...EXAMPLES.map(([p, ex]) => h('button', { type: 'button', class: 'askex', onclick: () => { count('ask.example'); place = p; drawWhere(); pick.draw(); label(); $q.value = ex; draft(ex); grow(); } }, h('span', {}, ex), go1()))) : null);
      };
      async function list() {
        try { kept = await api('/api/questions'); } catch (err) { if (!kept) fill($past, h('p', { class: 'err' }, `Past Questions could not load: ${err.message}`)); return; }
        if (kept.levels) levels = kept.levels; cost = kept.cost || cost;
        if (!$root.isConnected) return;
        pick.draw(); label(); drawPast();
        fill($spend, kept.spend ? h('div', { class: 'muted small' }, `AI spend this month: $${kept.spend.spent.toFixed(2)} of $${kept.spend.cap.toFixed(2)}`) : null);
        fill($warn, kept.warning ? h('div', { class: 'card' }, h('p', { style: 'margin:0' }, kept.warning.text)) : null);
        if (kept.items.some((x) => x.status === 'running')) setTimeout(() => { if ($root.isConnected) list(); }, 4000);
      }
      async function send() {
        const q = $q.value.trim(); if (!q) { toast('Type a question first.', true); $q.focus(); return; }
        if ($send.disabled) return;
        count('ask.send'); $send.disabled = true; $send.textContent = 'Starting…';
        try {
          const r = await postJson('/api/questions', { question: q, place, level: pick.get() });
          if (r.existing) toast('You asked this before. Here is the saved answer, free.');
          draft(''); $q.value = ''; $q.blur();
          go(`#/answer?q=${r.key}`);
        } catch (err) { toast(err instanceof TypeError ? 'The connection dropped. Look under Past Questions: if it is there, it started.' : err.message, true); list(); }
        $send.disabled = false; label();
      }
      render($root);
      drawWhere(); label(); grow(); drawPast();
      api('/api/ai/settings').then((s) => { if (!s.key_set) fill($warn, h('div', { class: 'card stack' }, h('p', { class: 'muted', style: 'margin:0' }, 'Add the AI key first.'), h('a', { class: 'btn btn-block', href: '#/ai' }, 'AI Reading Settings'))); }).catch(() => {});
      list();
    };
    routes.both = () => swap('#/ask'); // the old Both tab

    // ---------- Answer ----------
    routes.answer = function answerView(_, query) {
      count('screen.answer');
      const key = (query && query.get('q')) || '';
      const wide = window.innerWidth >= 700;
      const $body = h('div', { class: 'stack' }, h('p', { class: 'muted' }, 'Opening…'));
      let $root = null, size = null, cols = 2;
      size = sizeControl('answerCols', { min: 1, max: wide ? 7 : 4, def: wide ? 5 : 2, countName: 'ask.size', apply: (c) => { cols = c; if ($root) $root.style.setProperty('--grid-cols', c); } });
      size.node.hidden = true;
      $root = h('div', { class: 'screen stack answerscreen' }, h('div', { class: 'pagetop' }, h('a', { class: 'btn iconbtn', href: '#/ask', 'aria-label': 'Back' }, '‹'), h('h1', {}, 'Answer'), size.node), $body);
      $root.style.setProperty('--grid-cols', cols);
      let again = false, longOpen = false;
      const shownOf = { vault: 60, online: 60 };

      const cell = (href, label, inputs, sub, badge, thumb) => h('a', { class: 'cell anscell', href },
        h('div', { class: 'thumbwrap' }, inputs && inputs.name ? h('div', { class: 'thumb drawn', role: 'img', 'aria-label': label }, drawnChart(inputs)) : thumb ? h('img', { class: 'thumb', src: thumb, loading: 'lazy', alt: label }) : h('div', { class: 'nofile' }, 'no chart yet'),
          badge ? h('span', { class: `rs-badge ${badge[1]}` }, badge[0]) : null),
        h('b', {}, label), sub ? h('span', {}, sub) : null);
      const vaultCell = (img) => { const i = img.inputs; return cell(`#/chart/${img.id}`, img.title || img.filename, i, i && i.day && i.month ? `${i.day}.${i.month}.${i.year || ''}` : '', null, img.has_file ? `/thumb/${img.id}` : ''); };
      const partsOf = (p) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(p.birth_date || ''); return { name: p.chart_name, day: m ? +m[3] : '', month: m ? +m[2] : '', year: m ? +m[1] : '' }; };
      const onlineCell = (id, checking) => (p) => cell(`#/research?id=${id}&p=${p.ref}`, p.known_as, p.chart_name ? partsOf(p) : null, [p.fit, bornOf(p)].filter(Boolean).join(' · '),
        p.vault ? ['In Vault', 'ok'] : p.birth_date && !p.checked && !p.fixed && !checking ? ['Date Not Confirmed', 'warn'] : null);
      // A grid of charts, 60 at a time: every drawn chart costs the phone work.
      const gridOf = (which, cells) => {
        const n = Math.min(shownOf[which], cells.length);
        return [h('div', { class: 'grid ansgrid' }, ...cells.slice(0, n).map((f) => f())),
          cells.length > n ? h('button', { type: 'button', class: 'btn btn-block', onclick: () => { shownOf[which] += 60; draw(seen.get(key)); } }, `Show ${Math.min(60, cells.length - n)} More of ${n1(cells.length - n)}`) : null];
      };

      const line = (text, more, sources) => {
        const long = more.length > 4 || more.join(' ').length > 360;
        return [h('b', { class: 'ansbig' }, text),
          more.length && !long ? h('div', { class: 'ansmore' }, ...more.map((m) => h('p', {}, m))) : null,
          more.length && long ? h('details', { class: 'anslong', ...(longOpen ? { open: '' } : {}), ontoggle: (e) => { if (e.target.open && !longOpen) count('ask.long'); longOpen = e.target.open; } }, h('summary', {}, 'Read the Long Answer'), ...more.map((m) => h('p', {}, m))) : null,
          sources && sources.length ? h('p', { class: 'anssrc' }, 'Found on ', ...sources.flatMap((s, i) => [i ? ', ' : '', h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.site)])) : null];
      };
      const busy = (title, sub) => h('div', { class: 'askbusy' }, h('span', { class: 'askspin', 'aria-hidden': 'true' }), h('span', { class: 'isx-t' }, h('b', {}, title), sub ? h('span', {}, sub) : null));
      // The answer card's part for one place; with Both each part says where it looked.
      const part = (head, ...kids) => h('div', { class: 'anspart' }, head ? h('div', { class: 'anshead' }, head) : null, ...kids);

      async function start(level) {
        const q = seen.get(key); if (!q) return;
        try { const r = await postJson('/api/questions', { question: q.question, place: q.place, level, fresh: true }); swap(`#/answer?q=${r.key}`); } catch (err) { toast(err.message, true); }
      }
      function againPanel(q) {
        const $go = h('button', { type: 'button', class: 'btn-primary btn-block' });
        const label = () => { $go.textContent = sendLabel(q.place, pick, 'Search Again'); };
        const pick = strength(() => q.place, label); label();
        $go.onclick = () => { count('ask.again'); $go.disabled = true; $go.textContent = 'Starting…'; start(pick.get()).then(() => { $go.disabled = false; label(); }); };
        return h('div', { class: 'askbox' }, pick.node, $go, h('p', { class: 'muted small askhint' }, 'This answer stays under Past Questions.'));
      }

      function draw(q) {
        if (!q) return;
        const R = A.research ? A.research() : null, g = q.online, both = q.place === 'both';
        const live = working(q);
        const vItems = q.vault ? q.vault.items : [];
        const inAnswer = new Set(vItems.map((i) => i.id));
        // Both: someone the vault answer already shows is not shown again among the online ones.
        const on = g ? g.people.filter((p) => p.on && !(p.vault && inAnswer.has(p.vault.id))) : [];
        const onV = g ? g.vault.filter((v) => v.on && !inAnswer.has(v.id)) : [];
        const checking = g && g.status === 'checking';
        const oCells = g ? [...on.map((p) => () => onlineCell(g.id, checking)(p)), ...onV.map((v) => () => cell(`#/chart/${v.id}`, v.title, v.inputs, '', ['In Vault', 'ok'], ''))] : [];
        size.node.hidden = !(vItems.length + oCells.length);

        const answer = [];
        if (q.vault) answer.push(part(both ? 'In Your Vault' : '', q.vault.status === 'running' ? busy('Searching Your Vault…', 'About 10 to 20 seconds. You can leave: the answer is kept.')
          : q.vault.status === 'failed' ? h('p', { class: 'askerr' }, q.vault.error || 'No answer came back.') : line(q.vault.line, q.vault.more)));
        if (g) {
          const stopped = ['asking', 'paused', 'interrupted', 'failed'].includes(g.status), w = live && ['running', 'checking'].includes(g.status) && R ? R.workingText(g) : null;
          answer.push(part(both ? 'On the Internet' : '',
            g.people.length || g.says || g.status === 'done' ? line(g.line, w ? [] : g.more, g.sources) : null,
            w ? busy(w.title, w.sub) : null, stopped && !g.people.length && g.status === 'failed' ? h('p', { class: 'askerr' }, g.stop || 'The search failed.') : null));
        }
        if (q.online_gone) answer.push(part('On the Internet', h('p', { class: 'muted', style: 'margin:0' }, 'This half was removed.')));
        const shownParts = answer.filter((x) => x.childNodes.length > (both ? 1 : 0));

        const failed = (q.vault && q.vault.status === 'failed' && !g) || (g && g.status === 'failed' && !g.people.length);
        const hint = g && g.name_number && on.length ? `${n1(oCells.length)} · Drawn From the Name That Makes ${g.name_number}` : n1(oCells.length);
        const menu = (title, sub, act, name) => h('button', { type: 'button', class: 'isx-row', onclick: (e) => { count(name); act(e.currentTarget); } }, h('span', { class: 'isx-t' }, h('b', {}, title), h('span', {}, sub)), go1());
        const settled = g && g.status !== 'running' && g.status !== 'checking' && g.status !== 'asking' && !g.says;
        const canSave = g ? g.people.filter((p) => p.on && !p.vault && p.chart_name).length : 0;
        const rid = g && g.id, more = [];
        if (settled && g.people.length + g.vault.length) {
          if (on.length + onV.length >= 3) more.push(menu('What These Charts Share', `The patterns across all ${n1(g.people.filter((p) => p.on).length + g.vault.filter((v) => v.on).length)}`, () => go(`#/research?id=${rid}`), 'ask.share'));
          if (g.mode === 'fit' && g.status === 'done') more.push(menu('Find More', `${about(g.more_usd || 0.2)} · Tests More Names`, async ($b) => { $b.disabled = true; try { await postJson(`/api/research/${rid}/more`, {}); load(); } catch (err) { toast(err.message, true); $b.disabled = false; } }, 'ask.more'));
          else if (g.status === 'done') more.push(menu('Find More', 'Pick How, With Its Price', () => go(`#/research?id=${rid}&view=who`), 'ask.more'));
          const open = g.people.filter((p) => p.on && !p.checked && !p.fixed && !p.check_failed).length;
          if (open && g.status === 'done') more.push(menu('Check the Dates', `${n1(open)} Not Confirmed · ${about(open * (g.check_each || 0.012))}`, async ($b) => { $b.disabled = true; try { await postJson(`/api/research/${rid}/check`, {}); load(); } catch (err) { toast(err.message, true); $b.disabled = false; } }, 'ask.check'));
          if (canSave) more.push(menu('Save to Vault', 'Pick Which Ones', () => go(`#/research?id=${rid}&view=save`), 'ask.save'));
          more.push(menu('Change Who Is In', 'Take Out Anyone Who Does Not Belong', () => go(`#/research?id=${rid}&view=who`), 'ask.who'));
        }
        const facts = [q.level_label, `Cost ${money(q.usd)}`, day(q.at)].filter(Boolean).join(' · ');
        fill($body,
          h('p', { class: 'ansq' }, q.question),
          live || (g && g.status === 'asking') ? null : h('div', { class: 'anssaved' }, h('span', {}, failed ? 'No answer came back' : `Saved Answer From ${day(q.at)}, Free`), h('button', { type: 'button', class: 'linkbtn', 'aria-expanded': String(again), onclick: () => { again = !again; draw(q); } }, again ? 'Cancel' : 'Search Again')),
          again && !live ? againPanel(q) : null,
          shownParts.length ? h('div', { class: 'anscard' }, ...shownParts) : null,
          // Paused at the money limit, cut short, or with a question of its own: the owner decides, right here.
          g && ['asking', 'paused', 'interrupted'].includes(g.status) || (g && g.status === 'failed' && g.people.length) ? R && R.statusCard(g, g.id, () => load(), true, q.place) : null,
          vItems.length ? slabel(both ? 'In Your Vault' : 'The Charts', n1(vItems.length)) : null, ...(vItems.length ? gridOf('vault', vItems.map((i) => () => vaultCell(i))) : []),
          oCells.length ? slabel(both ? 'From the Internet' : 'The Charts', hint) : null, ...(oCells.length ? gridOf('online', oCells) : []),
          more.length ? slabel('More, Only If You Want It') : null, more.length ? h('div', { class: 'stack' }, ...more) : null,
          live ? null : h('div', { class: 'ansfoot' }, h('div', { class: 'muted small' }, facts), holdButton('Hold to Remove This Answer', async () => {
            count('ask.remove');
            try { await api(`/api/questions/${key}`, { method: 'DELETE' }); seen.delete(key); if (kept) kept.items = kept.items.filter((x) => x.key !== key); toast('Removed'); swap('#/ask'); } catch (err) { toast(err.message, true); }
          })));
      }
      // Read it once; while either half is at work, again every 3 seconds. Redrawn only when something changed.
      let turn = 0, last = '';
      async function load() {
        const mine = ++turn;
        for (;;) {
          let q;
          try { q = await api(`/api/questions/${encodeURIComponent(key)}`); }
          catch (err) {
            if (mine !== turn || !$root.isConnected) return;
            if (seen.has(key) && err instanceof TypeError) { await new Promise((ok) => setTimeout(ok, 4000)); if (mine === turn && $root.isConnected) continue; return; }
            seen.delete(key); fill($body, h('p', { class: 'err' }, err.message)); return;
          }
          if (mine !== turn || !$root.isConnected) return;
          seen.set(key, q);
          const now = JSON.stringify(q); if (now !== last) { last = now; draw(q); }
          if (!working(q)) return;
          await new Promise((ok) => setTimeout(ok, 3000));
          if (mine !== turn || !$root.isConnected) return;
        }
      }
      render($root);
      if (seen.has(key)) { last = JSON.stringify(seen.get(key)); draw(seen.get(key)); }
      load();
    };

    const homeButton = () => h('a', { class: 'act', href: '#/lookup', onclick: () => count('home.find') }, h('span', { class: 'qicon' }, '⌕'), h('span', { class: 'al' }, 'Find'));
    return { top, homeButton, USAGE_LABELS };
  }
  root.Find = { install };
})(typeof globalThis !== 'undefined' ? globalThis : this);
