/* Find (owner 2026-12-21, layout A of .brain/mockups/find-screen.html): ONE Home tile for every AI search for people and
   charts. Four tabs under the title, each its own screen with its own past:
     One Person  #/lookup    Look Up (lookup.js): always Haiku, no Strength (owner: "we'll always want to use Haiku for that")
     My Vault    #/ask       Ask the Vault (reading.js), with its Strength
     Internet    #/research  Research a Group (research.js), with a Strength of its own
     Both        #/both      here: the vault question and the internet research started together on the same words
   A tab tap REPLACES the screen (no new Back step): Back from any tab goes home in one step.
   app.js hands over its plumbing through Find.install, like lookup.js. */
(function (root) {
  'use strict';
  const USAGE_LABELS = {
    'home.find': 'Home → Find', 'find.tab': 'Find: switch tab', 'screen.both': 'Find: Both', 'both.send': 'Find → Both: search',
    'both.past': 'Find → Both: open a past search', 'both.more': 'Find → Both: keep going past $2', 'both.open': 'Find → Both: see all and save',
    'both.level': 'Find → Both: Strength', 'both.remove': 'Find → Both: remove a past search', 'research.level': 'Research: Strength',
  };
  const TABS = [['person', 'One Person', '#/lookup'], ['vault', 'My Vault', '#/ask'], ['internet', 'Internet', '#/research'], ['both', 'Both', '#/both']];

  function install(A) {
    const { routes, h, fill, api, toast, count, go, swap, render, drawnChart, holdButton } = A;
    const postJson = (url, body) => api(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
    const money = (usd) => { const c = Math.round(usd * 100); return usd < 0.005 ? 'under a cent' : c === 1 ? '1 cent' : usd < 1 ? `${c} cents` : `$${usd.toFixed(2)}`; };
    const slabel = (text, hint) => h('div', { class: 'slabel' }, h('b', {}, text), hint ? h('span', {}, hint) : null);
    const when = (iso) => { const d = new Date(iso); if (isNaN(d)) return ''; const mins = (Date.now() - d) / 60000; return mins < 2 ? 'Just Now' : mins < 60 ? `${Math.round(mins)} Min Ago` : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };

    // The title and the four tabs, on top of each of the four screens. `extra` sits at the right of the title (a size control).
    function top(tab, extra) {
      return h('div', { class: 'findtop' },
        h('div', { class: 'pagetop' }, h('a', { class: 'btn iconbtn', href: '#/', 'aria-label': 'Back' }, '‹'), h('h1', {}, 'Find'), extra || null),
        h('div', { class: 'findtabs', role: 'tablist', 'aria-label': 'Where to find' }, ...TABS.map(([key, label, href]) => h('button', {
          type: 'button', role: 'tab', class: `findtab${key === tab ? ' on' : ''}`, 'aria-selected': String(key === tab),
          onclick: () => { if (key === tab) return; count('find.tab'); swap(href); },
        }, label))));
    }

    // Quick / Deep / Deepest, remembered on this phone under `key`. `about(level)` = its price line.
    function levelPicker(key, { countName, about, onChange } = {}) {
      let levels = [{ key: 'quick', label: 'Quick', model: 'Haiku 5.5' }, { key: 'deep', label: 'Deep', model: 'Opus 5.5' }, { key: 'deepest', label: 'Deepest', model: 'Fable 5.2' }];
      let level = 'quick';
      try { level = JSON.parse(localStorage.getItem(key)) || 'quick'; } catch {}
      const $el = h('div', { class: 'asklevels', role: 'group', 'aria-label': 'Strength' });
      const draw = () => {
        if (!levels.some((l) => l.key === level)) level = 'quick';
        fill($el, ...levels.map((l) => h('button', { type: 'button', class: `asklevel${l.key === level ? ' on' : ''}`, 'aria-pressed': String(l.key === level),
          onclick: () => { level = l.key; try { localStorage.setItem(key, JSON.stringify(level)); } catch {} if (countName) count(countName); draw(); if (onChange) onChange(level); } },
          h('b', {}, l.label), h('span', {}, l.model), h('span', {}, about ? about(l.key) : ''))));
      };
      draw();
      return { node: h('div', {}, slabel('Strength', 'Stronger Costs More'), $el), get: () => level, setLevels: (list) => { if (Array.isArray(list) && list.length) { levels = list.map((l) => ({ key: l.key, label: l.label, model: l.model })); draw(); } }, redraw: draw };
    }
    // What one Strength costs on the internet: Quick is measured (a round of 30), the others only "Costs More" until they are.
    const internetAbout = (cost) => (k) => (k === 'quick' ? (cost && cost.round_usd ? `${money(cost.round_usd).replace(/^(\w)/, (m) => m.toUpperCase()).replace('cents', 'Cents').replace('cent', 'Cent')} a Round` : 'Cheapest') : k === 'deep' ? 'Costs More' : 'Costs the Most');

    const cell = (img) => {
      const label = img.title || img.filename;
      return h('a', { class: 'cell', href: `#/chart/${img.id}` },
        img.inputs && img.inputs.name && drawnChart ? h('div', { class: 'thumb drawn', role: 'img', 'aria-label': label }, drawnChart(img.inputs)) : img.has_file ? h('img', { class: 'thumb', src: `/thumb/${img.id}`, loading: 'lazy', alt: label }) : h('div', { class: 'nofile' }, 'no file yet'),
        h('div', { class: 'label' }, label));
    };
    const RSTATUS = { running: 'Searching the internet…', checking: 'Checking dates…', asking: 'It has a question for you', paused: 'Paused at the money limit', interrupted: 'Cut short by a restart', failed: 'The internet search failed', done: 'Done', gone: 'Removed' };
    const bornOf = (p) => { const d = !p.birth_date && (p.dates || []).find((x) => x.no_year); return d ? `${+d.date.slice(3)}.${+d.date.slice(0, 2)}. (year not found)` : longDate(p.birth_date); };
    const longDate = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? `${+m[3]}.${+m[2]}.${m[1]}` : 'date not found'; };

    // ---------- Both ----------
    routes.both = function bothView(_, query) {
      count('screen.both');
      const draftKey = 'bothDraft';
      const $q = h('textarea', { class: 'askq', rows: 3, placeholder: 'A group or a question in plain words…', autocomplete: 'off', enterkeyhint: 'send', maxlength: 400, 'aria-label': 'Your question' });
      try { $q.value = (query && query.get('q')) || sessionStorage.getItem(draftKey) || ''; } catch {}
      const grow = () => { $q.style.height = 'auto'; $q.style.height = `${Math.max($q.scrollHeight + 4, 96)}px`; };
      $q.addEventListener('input', () => { try { sessionStorage.setItem(draftKey, $q.value); } catch {} grow(); });
      $q.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
      let cost = null;
      const pick = levelPicker('bothLevel', { countName: 'both.level', about: (k) => internetAbout(cost)(k) });
      const $send = h('button', { type: 'button', class: 'btn-primary btn-block', onclick: () => send() }, 'Find in Both · Asks Before $2');
      const $now = h('div', { class: 'stack' }), $past = h('div', {}), $spend = h('div', { class: 'muted small' });
      let $root = null, cols = 3;
      // Every grid of charts has the − / + size control; the vault charts here share Ask the Vault's setting.
      const size = A.sizeControl ? A.sizeControl('askCols', { min: 2, max: window.innerWidth >= 700 ? 6 : 4, def: 3, countName: 'ask.size', apply: (c) => { cols = c; if ($root) $root.style.setProperty('--grid-cols', c); } }) : null;
      $root = h('div', { class: 'screen stack askscreen' }, top('both', size ? size.node : null),
        h('div', { class: 'askbox' }, $q, pick.node, $send,
          h('p', { class: 'muted small askhint' }, 'Your charts come first, then new people from the internet. The internet search stops and asks before passing $2. Nothing new is saved until you say so.')),
        $now, $past, $spend);
      $root.style.setProperty('--grid-cols', cols);
      if (size) size.node.hidden = true;
      let open = 0, items = [];

      // The open search: the vault answer with its charts, then what the internet found (first ten, the rest one tap away).
      function draw(a, r) {
        const head = h('div', { class: 'card askcard' }, slabel(a.status === 'running' ? 'Searching' : 'Answer', when(a.created_at)), h('p', { class: 'askquestion' }, a.question),
          a.status === 'running' ? h('div', { class: 'askbusy' }, h('span', { class: 'askspin', 'aria-hidden': 'true' }), h('span', {}, 'Searching your vault. About 10 to 20 seconds.'))
            : a.status === 'failed' ? h('p', { class: 'askerr' }, a.error || 'The vault answer did not come back.') : h('div', { class: 'askanswer' }, a.answer),
          h('div', { class: 'askmeta' }, h('span', {}, a.level_label || 'Quick'), h('span', {}, `${a.items.length} Chart${a.items.length === 1 ? '' : 's'}`), r ? h('span', {}, `${r.people.filter((p) => !p.vault).length} New`) : null, h('span', {}, money((a.usd || 0) + (r ? r.usd : 0)))),
          h('div', { class: 'askacts' }, holdButton ? holdButton('Hold to Remove', async () => { count('both.remove'); try { await api(`/api/asks/${a.id}`, { method: 'DELETE' }); open = 0; fill($now); list(); } catch (err) { toast(err.message, true); } }) : null));
        const vault = a.items.length ? h('div', {}, slabel('In Your Vault', `${a.items.length} Chart${a.items.length === 1 ? '' : 's'}`), h('div', { class: 'grid askgrid' }, ...a.items.map(cell))) : null;
        let web = null;
        if (!r) web = h('div', {}, slabel('New From the Internet'), h('p', { class: 'muted' }, 'This internet search was removed.'));
        else {
          const fresh = r.people.filter((p) => !p.vault);
          const busy = r.status === 'running' || r.status === 'checking';
          web = h('div', {}, slabel('New From the Internet', `${fresh.length} ${fresh.length === 1 ? 'Person' : 'People'}`),
            h('p', { class: 'muted small', style: 'margin:0 0 8px' }, `${RSTATUS[r.status] || r.status}${r.stop ? `. ${r.stop}` : ''} · ${money(r.usd)}`),
            fresh.length ? h('div', { class: 'card bothlist' }, ...fresh.slice(0, 10).map((p) => h('a', { class: 'bothrow', href: `#/research?id=${r.id}&p=${p.ref}` },
              h('b', {}, p.known_as), h('span', { class: 'muted small' }, `${bornOf(p)}${p.who ? ` · ${p.who}` : ''}`))),
              fresh.length > 10 ? h('div', { class: 'bothmore muted small' }, `${fresh.length - 10} more`) : null) : busy ? null : h('p', { class: 'muted' }, 'Nobody new found.'),
            r.status === 'paused' ? h('button', { type: 'button', class: 'btn-primary btn-block', style: 'margin-top:8px', onclick: async () => { count('both.more'); try { await postJson(`/api/research/${r.id}/more`, { keep: true }); show(a.id); } catch (err) { toast(err.message, true); } } }, 'Keep Going · Up to $2 More') : null,
            r.status === 'asking' ? h('a', { class: 'btn-primary btn-block', style: 'margin-top:8px', href: `#/research?id=${r.id}&view=who`, onclick: () => count('both.open') }, 'Answer Its Question') : null,
            fresh.length ? h('a', { class: 'btn btn-block', style: 'margin-top:8px', href: `#/research?id=${r.id}&view=who`, onclick: () => count('both.open') }, `See All ${fresh.length} and Save to Vault`) : null);
        }
        if (size) size.node.hidden = !a.items.length;
        fill($now, head, vault, web);
      }
      // Open one search; read it again every 3 s while either half is still working.
      async function show(id, scroll) {
        open = id; drawPast();
        try { sessionStorage.setItem('bothOpen', String(id)); } catch {}
        for (;;) {
          let a, r = null;
          try { a = await api(`/api/asks/${id}`); } catch (err) { if (open === id) { open = 0; fill($now); toast(err.message, true); } return; }
          if (a.research_id) { try { r = await api(`/api/research/${a.research_id}`); } catch { r = null; } }
          if (open !== id || !$root.isConnected) return;
          draw(a, r);
          if (scroll) { $now.scrollIntoView({ block: 'start', behavior: 'smooth' }); scroll = false; }
          if (a.status !== 'running' && !(r && (r.status === 'running' || r.status === 'checking'))) { list(); return; }
          await new Promise((res) => setTimeout(res, 3000));
          if (open !== id || !$root.isConnected) return;
        }
      }
      const row = (x) => h('button', { type: 'button', class: `isx-row askrow${x.id === open ? ' on' : ''}`, onclick: () => { count('both.past'); show(x.id, true); } },
        h('span', { class: 'isx-t' }, h('b', {}, x.question), h('span', {}, `${x.charts} in Your Vault · ${x.found} Found Online · ${when(x.created_at)}`)),
        h('span', { class: 'isx-go', 'aria-hidden': 'true' }, '›'));
      const drawPast = () => fill($past, items.length ? slabel('Past in Both', `${items.length} Kept`) : null, items.length ? h('div', { class: 'stack' }, ...items.map(row)) : null);
      async function list() {
        try {
          const d = await api('/api/both');
          items = d.items; cost = d.cost; if (d.levels) pick.setLevels(d.levels); else pick.redraw(); drawPast();
          fill($spend, d.spend ? `AI spend this month: $${d.spend.spent.toFixed(2)} of $${d.spend.cap.toFixed(2)}` : null);
          return d;
        } catch { return null; }
      }
      async function send() {
        const q = $q.value.trim(); if (!q) { toast('Type a question first.', true); $q.focus(); return; }
        count('both.send'); $send.disabled = true; $send.textContent = 'Starting…';
        try {
          const a = await postJson('/api/both', { question: q, level: pick.get() });
          if (a.existing) toast('You searched this before online: adding to that search.');
          $q.value = ''; try { sessionStorage.setItem(draftKey, ''); } catch {} grow(); $q.blur();
          items = [{ id: a.id, question: a.question, status: a.status, charts: 0, found: 0, created_at: a.created_at }, ...items];
          show(a.id, true);
        } catch (err) { toast(err.message, true); }
        $send.disabled = false; $send.textContent = 'Find in Both · Asks Before $2';
      }
      render($root); grow();
      list().then((d) => {
        if (!d || !d.items.length) { if (!$q.value) $q.focus(); return; }
        let last = 0; try { last = Number(sessionStorage.getItem('bothOpen')) || 0; } catch {}
        const p = d.items.find((x) => x.status === 'running' || x.research_status === 'running') || d.items.find((x) => x.id === last);
        if (p) show(p.id, false);
      });
    };

    const homeButton = () => h('a', { class: 'act', href: '#/lookup', onclick: () => count('home.find') }, h('span', { class: 'qicon' }, '⌕'), h('span', { class: 'al' }, 'Find'));
    return { top, levelPicker, internetAbout, homeButton, USAGE_LABELS };
  }
  root.Find = { install };
})(typeof globalThis !== 'undefined' ? globalThis : this);
