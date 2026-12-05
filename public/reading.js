/* Chart Vault – reading a chart: the rule-based facts, the AI reading and questions about one chart
   (in the viewer's sheet), "Ask the Vault" (a question answered with charts), and the AI Reading settings
   (key, monthly cap, spend). app.js hands over its plumbing through Reading.install, like tools.js. */
(function (root) {
  'use strict';
  const USAGE_LABELS = {
    'reading.write': 'Write an AI reading', 'reading.again': 'Write a reading again', 'reading.ask': 'Ask about a chart',
    'screen.ask': 'Ask the Vault', 'ask.send': 'Ask the Vault a question', 'ask.example': 'Tap an example question',
    'screen.ai': 'AI Reading settings', 'ai.save': 'Save the AI settings', 'home.ask': 'Ask the Vault (home)',
  };
  const money = (usd) => `$${Number(usd || 0).toFixed(2)}`;

  function install(A) {
    const { h, fill, api, toast, count, go, render, pageTop, routes } = A;
    const postJson = (p, d) => api(p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(d) });

    // The reading's text as it comes from the model: short headers, paragraphs, bullets, **bold**. Built as
    // nodes (never raw HTML): the model's words go through the same text handling as everything else.
    function richText(text) {
      const out = [];
      let para = [], list = null;
      const flush = () => { if (para.length) { out.push(h('p', {}, ...inline(para.join(' ')))); para = []; } if (list) { out.push(list); list = null; } };
      for (const raw of String(text || '').split(/\r?\n/)) {
        const line = raw.trim();
        if (!line) { flush(); continue; }
        const hm = /^#{1,6}\s+(.*)$/.exec(line);
        if (hm) { flush(); out.push(h('h4', { class: 'rd-h' }, ...inline(hm[1].replace(/\*\*/g, '')))); continue; }
        const bm = /^(?:[-*•]|\d+[.)])\s+(.*)$/.exec(line);
        if (bm) { if (para.length) flush(); if (!list) list = h('ul', { class: 'rd-list' }); list.append(h('li', {}, ...inline(bm[1]))); continue; }
        if (list) flush();
        para.push(line);
      }
      flush();
      return out;
    }
    const inline = (s) => s.split(/(\*\*[^*]+\*\*)/g).filter(Boolean).map((part) => (part.startsWith('**') && part.endsWith('**') ? h('b', {}, part.slice(2, -2)) : document.createTextNode(part)));

    // A warning about the monthly cap, handed out once per level by the server; "OK" marks it seen.
    function warningNode(w, onSeen) {
      if (!w) return null;
      const $b = h('div', { class: `aiwarn ${w.level}` }, h('span', {}, w.text), h('button', { type: 'button', onclick: async () => { try { await postJson('/api/ai/warning-seen', { level: w.level }); } catch {} $b.remove(); onSeen && onSeen(); } }, 'OK'));
      return $b;
    }
    const spendLine = (s) => (s ? h('div', { class: 'muted small' }, `AI spend this month: ${money(s.spent)} of ${money(s.cap)}${s.level === 'over' ? ' · cap reached' : ''}`) : null);

    // ---------- in the viewer's sheet: Reading ----------
    // The owner's last choices (length, focus) are remembered on this phone; the note is not.
    const recallOpts = () => { try { const o = JSON.parse(localStorage.getItem('readingOpts') || '{}'); return { length: o.length || 'normal', focus: o.focus || 'everything', note: '' }; } catch { return { length: 'normal', focus: 'everything', note: '' }; } };
    const rememberOpts = (o) => { try { localStorage.setItem('readingOpts', JSON.stringify({ length: o.length, focus: o.focus })); } catch {} };
    const sameOpts = (a, b) => a && b && a.length === b.length && a.focus === b.focus && String(a.note || '').trim().toLowerCase() === String(b.note || '').trim().toLowerCase();
    const DEFAULT_CHOICES = { lengths: [{ key: 'short', label: 'Short' }, { key: 'normal', label: 'Normal' }, { key: 'deep', label: 'In Depth' }], focuses: [{ key: 'everything', label: 'Everything' }] };

    function section(img, hooks = {}) {
      const $facts = h('div', { class: 'stack' }, h('p', { class: 'muted small' }, 'Looking at the numbers…'));
      const $ai = h('div', { class: 'stack' });
      // `split` (the tabbed chart sheet, owner 2026-11-26): the free reading and the AI part are two tabs of their own.
      const $root = hooks.split
        ? { reading: h('div', { class: 'chartread2 stack' }, h('div', { class: 'muted small' }, 'From the course rules, free.'), $facts), ai: h('div', { class: 'chartread2 stack' }, $ai) }
        : h('div', { class: 'chartread stack' }, h('div', { class: 'row', style: 'justify-content:space-between' }, h('b', {}, 'Reading'), h('span', { class: 'muted small' }, 'From the course rules, free')), $facts, $ai);
      let state = null, shownId = null, showEarlier = false;
      const opts = recallOpts();
      const drawFacts = (f) => {
        if (!f || f.missing) { fill($facts, h('p', { class: 'muted small' }, 'No numbers read for this chart yet, so nothing to read. Tap "Type Them" on the Overview tab.')); return; }
        // Repeated numbers (owner 2026-10-19: the five most repeated with their counts, never where they sit;
        // owner 2026-10-21: as pills, and a tap rings every spot holding that number on the chart through
        // hooks.showNumber). The other facts (nexus, unbalanced, karmic, ...) stay as they are.
        const facts = f.facts || [];
        const reps = facts.filter((x) => x.kind === 'repeated' && /^\S+ appears \d+ times/.test(x.title)).slice(0, 5)
          .map((x) => { const m = /^(\S+) appears (\d+) times/.exec(x.title); return { label: m[1], sum: m[1].split('/')[0], times: Number(m[2]) }; });
        const $reps = reps.length ? h('div', { class: 'reps' },
          h('div', { class: 'row', style: 'justify-content:space-between;align-items:baseline' }, h('b', {}, 'Most Often'), hooks.showNumber ? h('span', { class: 'muted small' }, 'Tap one to see it on the chart') : null),
          h('div', { class: 'reppills' }, ...reps.map((r) => h('button', { type: 'button', class: 'reppill', disabled: !hooks.showNumber, 'aria-label': `${r.label}, ${r.times} times; show on the chart`, onclick: () => { count('reading.show_number'); hooks.showNumber(r.sum, r.label); } }, h('b', {}, r.label), h('span', { class: 'times' }, `×${r.times}`))))) : null;
        const all = facts.filter((x) => x.kind !== 'repeated').map((x) => h('div', { class: `fact ${x.severity || 'info'}` }, h('b', {}, x.title), h('span', {}, ' ' + x.text)));
        if (!all.length && !$reps) { fill($facts, h('p', { class: 'muted small' }, 'Nothing stands out by the rules.')); return; }
        const first = all.slice(0, 5), rest = all.slice(5);
        const $rest = h('div', { class: 'stack hidden' }, ...rest);
        fill($facts, $reps, ...first, rest.length ? $rest : null, rest.length ? h('button', { type: 'button', class: 'btn-block', onclick: (e) => { $rest.classList.toggle('hidden'); e.target.textContent = $rest.classList.contains('hidden') ? `Show ${rest.length} More` : 'Show Less'; } }, `Show ${rest.length} More`) : null);
      };
      const chipRow = (list, key) => h('div', { class: 'chips optchips' }, ...list.map((c) => h('button', { type: 'button', class: `chip ${opts[key] === c.key ? 'active' : ''}`, onclick: () => { opts[key] = c.key; rememberOpts(opts); drawAi(); } }, c.label)));
      const drawAi = () => {
        if (!state) { fill($ai, h('p', { class: 'muted small' }, 'Loading…')); return; }
        if (state.error) { fill($ai, h('p', { class: 'err small' }, state.error)); return; }
        const est = state.estimate || {};
        const choices = state.choices || DEFAULT_CHOICES;
        const keyMissing = state.spend && state.spend.key_set === false;
        const head = h('div', { class: 'row', style: 'justify-content:space-between' }, h('b', {}, 'AI Reading'), h('a', { class: 'muted small', href: '#/ai' }, 'Key and Cap'));
        if (!est.possible) { fill($ai, head, h('p', { class: 'muted small' }, 'A reading needs the name and date first.')); return; }
        if (keyMissing) { fill($ai, head, h('p', { class: 'muted small' }, 'Add the AI key first, then readings can be written here.'), h('a', { class: 'btn btn-block', href: '#/ai' }, 'AI Reading Settings')); return; }
        const readings = state.readings || [];
        const saved = readings.find((r) => sameOpts(r.options, opts));
        const shown = readings.find((r) => r.id === shownId) || saved || readings[0] || null;
        const price = est.per && est.per[opts.length] ? ` · about ${money(Math.max(est.per[opts.length], 0.05))}` : '';
        const $note = h('input', { type: 'text', placeholder: 'Anything else? (optional)', autocomplete: 'off', maxlength: 300, value: opts.note || '' });
        $note.addEventListener('input', () => { opts.note = $note.value; const nowSaved = readings.find((r) => sameOpts(r.options, opts)); $write.textContent = nowSaved ? 'Show Saved Reading · free' : `Write Reading${price}`; });
        const write = async (force) => {
          opts.note = $note.value.trim();
          const local = readings.find((r) => sameOpts(r.options, opts));
          if (local && !force) { shownId = local.id; drawAi(); return; }
          count(force ? 'reading.again' : 'reading.write');
          const $btn = force ? $again : $write;
          $btn.disabled = true; $btn.textContent = opts.length === 'deep' ? 'Writing… about a minute' : 'Writing… about 30 seconds';
          try { const res = await postJson(`/api/images/${img.id}/reading`, { ...opts, force }); state = { ...state, ...res }; shownId = res.reading && res.reading.id; toast(res.cached ? 'Saved reading shown' : `Reading written for ${money(res.usd)}`); drawAi(); }
          catch (err) { toast(err.message, true); $btn.disabled = false; $btn.textContent = force ? 'Write Again' : `Write Reading${price}`; }
        };
        const $write = h('button', { type: 'button', class: 'btn-primary btn-block', onclick: () => write(false) }, saved ? 'Show Saved Reading · free' : `Write Reading${price}`);
        const $again = h('button', { type: 'button', onclick: () => write(true) }, 'Write Again');
        const $q = h('input', { type: 'text', placeholder: 'Ask about this chart…', autocomplete: 'off', enterkeyhint: 'send', maxlength: 500 });
        const $askBtn = h('button', { type: 'button', class: 'btn-primary', onclick: () => ask() }, 'Ask');
        const ask = async () => {
          const q = $q.value.trim(); if (!q) { toast('Type a question first', true); return; }
          count('reading.ask'); $askBtn.disabled = true; $askBtn.textContent = '…';
          try { const res = await postJson(`/api/images/${img.id}/ask`, { question: q, length: opts.length }); state = { ...state, ...res }; toast(`Answered for ${money(res.usd)}`); drawAi(); }
          catch (err) { toast(err.message, true); $askBtn.disabled = false; $askBtn.textContent = 'Ask'; }
        };
        $q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ask(); } });
        const earlier = readings.filter((r) => !shown || r.id !== shown.id);
        fill($ai,
          warningNode(state.warning, () => { state.warning = null; }),
          head,
          shown ? h('div', { class: 'rd-card stack' },
            h('div', { class: 'row', style: 'justify-content:space-between;flex-wrap:nowrap' }, h('span', { class: 'rd-label' }, shown.label), sameOpts(shown.options, opts) ? $again : null),
            h('div', { class: 'rd-text' }, ...richText(shown.text)),
            h('div', { class: 'muted small' }, `Written ${new Date(shown.created_at).toLocaleDateString()} · ${money(shown.usd)} · build ${shown.build || '?'}`)) : null,
          earlier.length ? h('button', { type: 'button', class: 'btn-block', onclick: () => { showEarlier = !showEarlier; drawAi(); } }, showEarlier ? 'Hide Other Readings' : `Other Readings (${earlier.length})`) : null,
          earlier.length && showEarlier ? h('div', { class: 'stack' }, ...earlier.map((r) => h('button', { type: 'button', class: 'rd-pick', onclick: () => { shownId = r.id; showEarlier = false; drawAi(); } }, h('span', {}, r.label), h('span', { class: 'muted small' }, `${new Date(r.created_at).toLocaleDateString()} · ${money(r.usd)}`)))) : null,
          h('div', { class: 'rd-opts stack' },
            h('div', { class: 'muted small' }, shown ? 'Write another reading:' : 'How should it read?'),
            h('div', { class: 'optlabel' }, 'Length'), chipRow(choices.lengths, 'length'),
            h('div', { class: 'optlabel' }, 'Focus'), chipRow(choices.focuses, 'focus'),
            $note, $write,
            h('p', { class: 'muted small', style: 'margin:0' }, 'Short is straight to the point; In Depth elaborates. Every reading is kept, and asking again with the same choices shows it for free.')),
          h('div', { class: 'stack' },
            h('div', { class: 'optlabel' }, 'Questions'),
            ...(state.answers || []).map((a) => h('div', { class: 'rd-answer' }, h('div', { class: 'rd-q' }, a.question), h('div', { class: 'rd-text' }, ...richText(a.text)), h('div', { class: 'muted small' }, `${money(a.usd)} · ${new Date(a.created_at).toLocaleDateString()}`))),
            h('div', { class: 'row', style: 'flex-wrap:nowrap' }, $q, $askBtn),
            est.question ? h('p', { class: 'muted small', style: 'margin:0' }, `About ${money(Math.max(est.question, 0.03))} a question.`) : null),
          spendLine(state.spend));
      };
      api(`/api/images/${img.id}/facts`).then(drawFacts).catch((err) => fill($facts, h('p', { class: 'err small' }, err.message)));
      api(`/api/images/${img.id}/reading`).then((r) => { state = r; api('/api/ai/settings').then((s) => { state.spend = { ...state.spend, key_set: s.key_set, model: s.model }; drawAi(); }).catch(() => drawAi()); }).catch((err) => { state = { error: err.message }; drawAi(); });
      drawAi();
      return $root;
    }

    // ---------- Ask the Vault ----------
    const EXAMPLES = ['The five most unbalanced charts', 'Five people most influenced by the number 8', 'Who has 16 in a center and a 1 life path?', 'Charts with 28/1 as life expression', 'Who has the same day vibration as me?'];
    routes.ask = function askView(_, query) {
      count('screen.ask');
      const $q = h('input', { type: 'text', placeholder: 'Ask in plain words…', autocomplete: 'off', enterkeyhint: 'send', maxlength: 400, value: query && query.get('q') ? query.get('q') : '' });
      const $send = h('button', { type: 'button', class: 'btn-primary', onclick: () => send() }, 'Ask');
      const $out = h('div', { class: 'stack' });
      const $spend = h('div', {});
      const cell = (img) => { const label = img.title || (img.tags && img.tags.length ? img.tags[0].display || img.tags[0].name : '') || img.filename; return h('a', { class: 'cell', href: `#/chart/${img.id}` }, img.has_file ? h('img', { class: 'thumb', src: `/thumb/${img.id}`, loading: 'lazy', alt: label }) : h('div', { class: 'nofile' }, 'no file yet'), h('div', { class: 'label' }, label)); };
      const send = async () => {
        const q = $q.value.trim(); if (!q) { toast('Type a question first', true); return; }
        count('ask.send'); $send.disabled = true; $send.textContent = 'Thinking…';
        fill($out, h('p', { class: 'muted' }, 'Searching the vault… about 10 to 20 seconds.'));
        try {
          const r = await postJson('/api/ask', { question: q });
          fill($out, warningNode(r.warning), h('div', { class: 'card' }, h('p', { style: 'margin:0' }, r.answer), h('div', { class: 'muted small', style: 'margin-top:8px' }, `${r.items.length} chart${r.items.length === 1 ? '' : 's'} · ${money(r.usd)} · ${Math.round(r.seconds)} s`)),
            r.items.length ? h('div', { class: 'grid' }, ...r.items.map(cell)) : null);
          fill($spend, spendLine(r.spend));
        } catch (err) { fill($out, h('p', { class: 'err' }, err.message)); }
        $send.disabled = false; $send.textContent = 'Ask';
      };
      $q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); send(); } });
      render(h('div', { class: 'screen stack' }, pageTop('Ask the Vault', '#/'),
        h('p', { class: 'muted small' }, 'A question in plain words; the answer comes with the charts it found. Only charts whose name and date have been read can be found. About a cent a question.'),
        h('div', { class: 'row', style: 'flex-wrap:nowrap' }, $q, $send),
        h('div', { class: 'chips' }, ...EXAMPLES.map((ex) => h('button', { type: 'button', class: 'chip name', onclick: () => { count('ask.example'); $q.value = ex; send(); } }, ex))),
        $out, $spend));
      api('/api/ai/settings').then((s) => { if (!s.key_set) fill($out, h('div', { class: 'card stack' }, h('p', { class: 'muted', style: 'margin:0' }, 'Add the AI key first.'), h('a', { class: 'btn btn-block', href: '#/ai' }, 'AI Reading Settings'))); fill($spend, spendLine(s), warningNode(s.warning)); }).catch(() => {});
      if ($q.value) send();
    };

    // ---------- Settings → AI Reading ----------
    routes.ai = function aiView() {
      count('screen.ai');
      const $key = h('input', { type: 'password', placeholder: 'Paste the AI key (starts with sk-ant-)', autocomplete: 'off', spellcheck: 'false' });
      const $kie = h('input', { type: 'password', placeholder: 'Paste the KIE key', autocomplete: 'off', spellcheck: 'false' });
      const $google = h('input', { type: 'password', placeholder: 'Paste the Google key (starts with AIza)', autocomplete: 'off', spellcheck: 'false' });
      const $cap = h('input', { type: 'text', inputmode: 'decimal', placeholder: '8', maxlength: 7 });
      // How hard Gemini thinks (owner 2026-12-05): one setting for readings, questions, Ask About This and combination cards.
      const EFFORTS = [['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['xhigh', 'Extra High']];
      const $effort = h('select', { class: 'pickbox', 'aria-label': 'Gemini thinking level' }, ...EFFORTS.map(([v, l]) => h('option', { value: v }, l)));
      const $msg = h('p', { class: 'muted small' }, 'Loading…');
      const $state = h('div', { class: 'card' });
      const $warn = h('div', {});
      const $what = h('div', {});
      const show = (s) => {
        fill($state,
          h('div', { class: 'stat' }, h('span', {}, 'AI key'), h('b', { class: s.key_set ? 'ok' : 'err' }, s.key_set ? `Set, ends in ${s.key_hint}` : 'Not set')),
          h('div', { class: 'stat' }, h('span', {}, 'Gemini key (KIE)'), h('b', { class: s.kie_set ? 'ok' : 'err' }, s.kie_set ? `Set, ends in ${s.kie_hint}` : 'Not set')),
          h('div', { class: 'stat' }, h('span', {}, 'Gemini key (Google backup)'), h('b', { class: s.google_set ? 'ok' : 'err' }, s.google_set ? `Set, ends in ${s.google_hint}` : 'Not set')),
          h('div', { class: 'stat' }, h('span', {}, 'Spent this month'), h('b', {}, money(s.spent))),
          h('div', { class: 'stat' }, h('span', {}, 'Monthly cap'), h('b', {}, money(s.cap))),
          h('div', { class: 'stat' }, h('span', {}, 'Left this month'), h('b', { class: s.level === 'over' ? 'err' : s.level === 'near' ? 'warn' : 'ok' }, money(s.remaining))),
          h('div', { class: 'stat' }, h('span', {}, 'Calls this month'), h('b', {}, String(s.calls))),
          h('div', { class: 'stat' }, h('span', {}, 'Readings written by'), h('b', { style: 'font-size:16px' }, s.model)),
          h('div', { class: 'stat' }, h('span', {}, 'Gemini thinking level'), h('b', { style: 'font-size:16px' }, (EFFORTS.find((x) => x[0] === s.gemini_effort) || ['', s.gemini_effort])[1])),
          h('div', { class: 'stat' }, h('span', {}, 'Ask the Vault answered by'), h('b', { style: 'font-size:16px' }, s.ask_model)),
          s.card_model ? h('div', { class: 'stat' }, h('span', {}, 'Combination cards written by'), h('b', { style: 'font-size:16px' }, s.card_model)) : null);
        // Spent on what (owner 2026-11-27): this month by kind, then every paid call with its price, newest first.
        const by = s.by || [], log = s.log || [];
        fill($what, h('div', { class: 'slabel' }, h('b', {}, 'Spent This Month on What')),
          by.length ? h('div', { class: 'card' }, ...by.map((x) => h('div', { class: 'stat' }, h('span', {}, `${x.area} (${x.calls})`), h('b', {}, money(x.usd)))))
            : h('p', { class: 'muted small' }, 'Nothing spent this month yet.'),
          h('div', { class: 'slabel' }, h('b', {}, 'Recent Paid Calls')),
          log.length ? h('div', { class: 'card ai-log' }, ...log.map((x) => h('div', { class: 'ai-log-row' },
            h('div', { class: 'ai-log-top' }, h('span', {}, x.area), h('b', {}, money(x.usd))),
            h('div', { class: 'muted small' }, `${String(x.at).slice(0, 16).replace('T', ' ')} · ${x.model} · ${x.what}`))))
            : h('p', { class: 'muted small' }, 'No paid calls kept yet. Every call from now on is listed here with its price.'));
        $cap.value = String(s.cap);
        $effort.value = s.gemini_effort || 'high';
        fill($warn, warningNode(s.warning));
      };
      const save = async (clear = false) => {
        count('ai.save');
        try {
          const body = { cap: $cap.value.trim(), gemini_effort: $effort.value };
          if (clear) body.key = ''; else if ($key.value.trim()) body.key = $key.value.trim();
          if (!clear && $kie.value.trim()) body.kie_key = $kie.value.trim();
          if (!clear && $google.value.trim()) body.google_key = $google.value.trim();
          const s = await api('/api/ai/settings', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
          show(s); $key.value = ''; $kie.value = ''; $google.value = ''; $msg.textContent = clear ? 'Key removed. Readings and questions are off until a key is added.' : 'Saved.'; $msg.className = 'ok small'; toast('Saved');
        } catch (err) { $msg.textContent = err.message; $msg.className = 'err small'; }
      };
      render(h('div', { class: 'screen stack' }, pageTop('AI Reading'),
        $warn, $state, $what,
        h('div', { class: 'card stack' },
          h('h2', { style: 'margin-top:0' }, 'AI key'),
          h('p', { class: 'muted small' }, 'The key lets the app pay for readings and questions. It is kept on the server only and never shown again: this screen says only its last 4 characters. Pasting a new one replaces the old one.'),
          $key,
          h('h2', {}, 'Gemini keys, for combination cards'),
          h('p', { class: 'muted small' }, 'Combination cards are written by Gemini 4 Neon. The app asks through KIE first. When KIE is down, it asks Google instead, paid from your Google Cloud credits. One key is enough; both is safest. Leave a box empty to keep the key already saved.'),
          $kie, $google,
          h('h2', {}, 'Gemini thinking level'),
          h('p', { class: 'muted small' }, 'How hard Gemini thinks before it writes readings, answers and combination cards. Higher is deeper, slower and costs more: a card is about 10 cents on Medium, 20 on High, 35 on Extra High. Low is fastest and cheapest.'),
          $effort,
          h('h2', {}, 'Monthly cap, in dollars'),
          h('p', { class: 'muted small' }, 'Readings and questions stop when the month\'s spend reaches this. You are warned here and in the app at 80% and at the cap. A reading costs about 15 to 30 cents; a question about a chart about 3 to 10 cents; an Ask the Vault question about a cent; a combination card about 10 to 25 cents. Every price shows on its button before you tap.'),
          $cap, $msg,
          h('div', { class: 'row', style: 'flex-wrap:nowrap' }, h('button', { type: 'button', class: 'btn-primary', style: 'flex:1', onclick: () => save(false) }, 'Save'), h('button', { type: 'button', class: 'btn-danger', onclick: () => save(true) }, 'Remove key')))));
      api('/api/ai/settings').then((s) => { show(s); $msg.textContent = s.key_set ? 'Leave the key box empty to keep the current key.' : 'No key yet. Paste one and tap Save.'; }).catch((err) => { $msg.textContent = err.message; $msg.className = 'err small'; });
    };

    // The home screen's banner: shows the cap warning when one is pending, else nothing.
    function homeBanner() {
      const $b = h('div', {});
      api('/api/ai/spend').then((s) => fill($b, warningNode(s.warning))).catch(() => {});
      return $b;
    }
    const homeButton = () => h('a', { class: 'act', href: '#/ask', onclick: () => count('home.ask') }, h('span', { class: 'qicon' }, '?'), h('span', { class: 'al' }, 'Ask the Vault'));

    return { section, homeBanner, homeButton, USAGE_LABELS };
  }
  root.Reading = { install };
})(typeof globalThis !== 'undefined' ? globalThis : this);
