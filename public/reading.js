/* Chart Vault – reading a chart: the rule-based facts, the AI reading and questions about one chart
   (in the viewer's sheet), "Ask the Vault" (a question answered with charts), and the AI Reading settings
   (key, monthly cap, spend). app.js hands over its plumbing through Reading.install, like tools.js. */
(function (root) {
  'use strict';
  const USAGE_LABELS = {
    'reading.write': 'Write an AI reading', 'reading.again': 'Write a reading again', 'reading.ask': 'Ask about a chart',
    'screen.ask': 'Ask the Vault', 'ask.send': 'Ask the Vault a question', 'ask.example': 'Tap an example question',
    'ask.past': 'Ask the Vault: open a past question', 'ask.again': 'Ask the Vault: Ask Again', 'ask.edit': 'Ask the Vault: Edit the Question', 'ask.remove': 'Ask the Vault: remove a question', 'ask.size': 'Ask the Vault: chart size', 'ask.level': 'Ask the Vault: pick a strength (Quick, Deep, Deepest)',
    'screen.ai': 'AI Reading settings', 'ai.save': 'Save the AI settings', 'home.ask': 'Ask the Vault (home)',
    'insights.combo': 'Chart sheet Insights: open a combination', 'insights.watch': 'Chart sheet Insights: open a Watch Out spot',
    'insights.pair': 'Chart sheet Insights: open a hard pair or good sign', 'insights.pair_places': 'Chart sheet Insights: show where a pair sits',
    'insights.rare_open': 'Chart sheet Insights: How Rare', 'insights.rare': 'Chart sheet Insights: open a rare number',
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

    // The Ask AI tab of the chart sheet: the paid reading and questions about this chart. The free facts that used
    // to sit beside it are the Insights tab now (`insights` below, owner's design A 2026-12-07).
    function section(img) {
      const $ai = h('div', { class: 'stack' });
      const $root = h('div', { class: 'chartread2 stack' }, $ai);
      let state = null, shownId = null, showEarlier = false;
      const opts = recallOpts();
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
      api(`/api/images/${img.id}/reading`).then((r) => { state = r; api('/api/ai/settings').then((s) => { state.spend = { ...state.spend, key_set: s.key_set, model: s.model }; drawAi(); }).catch(() => drawAi()); }).catch((err) => { state = { error: err.message }; drawAi(); });
      drawAi();
      return $root;
    }

    // ---------- in the viewer's sheet: Insights (owner's design A, 2026-12-07) ----------
    // One tab in place of Archetypes and Reading: Most Often (five boxes, a tap rings the number on the chart), Key
    // Combinations (the archetype lines, each saying its positions and numbers; a tap opens the combination card),
    // Watch Out (the course's trouble spots, worst first; a tap opens the number's page), Centers (one bar), and how
    // rare the main numbers are behind one row. Free: the rule-based facts and the archetype word bank, no AI.
    const titleCase = (s) => String(s).replace(/(^|[\s(/+-])([a-z])/g, (m, pre, c) => pre + c.toUpperCase()).replace(/ (Of|The|And|In|As|A|An|With|To|For|On|At|By)(?= )/g, (m) => m.toLowerCase());
    // "emotion center main vibration of the vocation chart" -> "Emotion Center · Vocation Chart"
    const placeName = (place) => String(place).replace(/ main vibration/g, '').replace(/^the /, '').split(' of the ').map(titleCase).join(' · ');
    const shortLabel = (label) => titleCase(String(label).replace(/ main vibration$/i, '').replace(/ vibration$/i, '').replace(/^little /i, ''));
    const cap1 = (t) => String(t).charAt(0).toUpperCase() + String(t).slice(1);
    const numText = (p) => (p.sum > 9 && p.ds && p.sum !== p.ds ? `${p.sum}/${p.ds}` : String(p.sum));

    function insights(img, hooks = {}) {
      const $most = h('div', {}), $combos = h('div', {}), $good = h('div', {}), $watch = h('div', {}), $pairs = h('div', {}), $centers = h('div', {}), $rare = h('div', {});
      const $root = h('div', { class: 'isx stack' }, $most, $combos, $good, $watch, $pairs, $centers, $rare);
      const slabel = (text, hint) => h('div', { class: 'slabel' }, h('b', {}, text), hint ? h('span', {}, hint) : null);
      const row = (badge, cls, title, sub, onclick) => h('button', { type: 'button', class: 'isx-row', onclick },
        badge ? h('span', { class: `isx-bd ${cls}` }, badge) : null,
        h('span', { class: 'isx-t' }, h('b', {}, title), sub ? h('span', {}, sub) : null),
        h('span', { class: 'isx-go', 'aria-hidden': 'true' }, '›'));
      if (!img.inputs) { fill($most, h('p', { class: 'muted small' }, 'No numbers read for this chart yet. Tap More, then "Type the Name and Date".')); return $root; }

      api(`/api/images/${img.id}/facts`).then((f) => {
        if (!f || f.missing) return;
        const facts = f.facts || [];
        // Most Often: the five most repeated numbers, as even boxes.
        const reps = facts.filter((x) => x.kind === 'repeated' && /^\S+ appears \d+ times/.test(x.title)).slice(0, 5)
          .map((x) => { const m = /^(\S+) appears (\d+) times/.exec(x.title); return { label: m[1], sum: m[1].split('/')[0], times: Number(m[2]), spots: x.spots || null }; });
        if (reps.length) fill($most, slabel('Most Often', hooks.showNumber ? 'Tap One to See It on the Chart' : ''),
          h('div', { class: 'isx-most' }, ...reps.map((r) => h('button', { type: 'button', class: 'isx-box', disabled: !hooks.showNumber, 'aria-label': `${r.label}, ${r.times} times; show on the chart`, onclick: () => { count('reading.show_number'); hooks.showNumber(r.sum, r.label, r.spots); } },
            h('b', {}, r.label), h('span', {}, `${r.times} times`)))));

        // Watch Out: unbalanced, karmic and tension facts, one row per spot, the worst first.
        const subCenters = facts.find((x) => x.kind === 'tension' && /sub-chart centers/.test(x.title));
        const spots = new Map();
        for (const x of facts) {
          if (!['unbalanced', 'karmic', 'tension'].includes(x.kind) || x === subCenters) continue;
          const p = (x.positions || [])[0]; if (!p) continue;
          const key = x.kind === 'tension' ? x.title : `${p.chart}.${p.position}`;
          const place = (/ in the (.+)$/.exec(x.title) || [])[1] || x.title;
          const note = x.kind === 'tension' ? x.text.replace(/^.*?: /, '')
            : (/The guide's note for \S+ here: (.+)$/.exec(x.text) || [])[1] || (/As a teenage number, (.+)$/.exec(x.text) || [])[1] || (/: (.+)$/.exec(x.text) || [])[1] || x.text;
          const it = spots.get(key) || { p, pain: false, karmic: false, fact: x, note: '',
            badge: x.kind === 'tension' && /^4 and 8/.test(x.title) ? '4 + 8' : numText(p),
            title: x.kind === 'tension' && !/^4 and 8/.test(x.title) ? titleCase(x.title) : placeName(place) };
          if (x.severity === 'pain') it.pain = true;
          if (x.kind === 'karmic') it.karmic = true;
          if (!it.note || x.kind === 'unbalanced') it.note = note; // the guide's note for the spot beats the karmic line
          spots.set(key, it);
        }
        const list = [...spots.values()].sort((a, b) => (b.pain - a.pain) || (b.karmic - a.karmic));
        const openIt = (it) => () => {
          count('insights.watch');
          const ps = it.fact.positions || [];
          if (it.fact.kind === 'tension' && ps.length === 2 && hooks.openSet) hooks.openSet(ps);
          else if (hooks.openSpot) hooks.openSpot(it.p);
        };
        const watchRow = (it) => row(it.badge, it.pain ? 'bad' : 'meh', it.title + (it.karmic ? ' · Karmic' : ''), cap1(it.note.replace(/\.$/, '')), openIt(it));
        if (list.length) {
          const first = list.slice(0, 5), rest = list.slice(5);
          const $rest = h('div', { class: 'stack hidden' }, ...rest.map(watchRow));
          const $more = rest.length ? h('button', { type: 'button', class: 'btn-block isx-more', onclick: () => { const open = $rest.classList.toggle('hidden') === false; $more.textContent = open ? 'Show Less' : `Show ${rest.length} More`; } }, `Show ${rest.length} More`) : null;
          fill($watch, slabel(`Watch Out · ${list.length}`, 'Worst First'), h('div', { class: 'stack' }, ...first.map(watchRow), $rest, $more));
        } else fill($watch, slabel('Watch Out'), h('p', { class: 'muted small' }, 'Nothing the course warns about.'));

        // Centers: one bar, balanced / semi / unbalanced, and the course's rule on the four sub-chart centers.
        const c = facts.find((x) => x.kind === 'centers');
        const m = c && /(\d+) balanced, (\d+) semi-balanced, (\d+) unbalanced/.exec(c.title);
        if (m) {
          const [b, sm, u] = m.slice(1).map(Number);
          fill($centers, slabel('Centers'), h('div', { class: 'isx-centers' },
            h('div', { class: 'isx-bar', role: 'img', 'aria-label': `${b} balanced, ${sm} semi-balanced, ${u} unbalanced` },
              b ? h('i', { class: 'ok', style: `flex:${b}` }) : null, sm ? h('i', { class: 'meh', style: `flex:${sm}` }) : null, u ? h('i', { class: 'bad', style: `flex:${u}` }) : null),
            h('div', {}, `${b} Balanced · ${sm} Semi-Balanced · ${u} Unbalanced`),
            subCenters ? h('div', { class: 'isx-warn' }, `Vocation and Personality Centers: ${(/(\d+) of the four/.exec(subCenters.title) || [])[1] || 0} of 4 Balanced (the course wants 2)`) : null));
        }

        // How rare: folded behind one row.
        const rare = facts.filter((x) => x.kind === 'rarity');
        if (rare.length) {
          const $list = h('div', { class: 'stack hidden' }, ...rare.map((x) => { const p = x.positions[0]; const mm = /: (\d+ of \d+ charts)$/.exec(x.title); return row(numText(p), 'plain', placeName((/ as (.+):/.exec(x.title) || [])[1] || ''), mm ? `${mm[1]} in the vault` : x.text, () => { count('insights.rare'); hooks.openSpot && hooks.openSpot(p); }); }));
          const $n = h('span', { class: 'isx-go' }, '›');
          fill($rare, h('div', { class: 'stack', style: 'margin-top:16px' },
            h('button', { type: 'button', class: 'isx-row', onclick: () => { count('insights.rare_open'); const open = $list.classList.toggle('hidden') === false; $n.textContent = open ? '⌃' : '›'; } }, h('span', { class: 'isx-t' }, h('b', {}, 'How Rare Its Main Numbers Are')), $n), $list));
        }
      }).catch((err) => fill($watch, h('p', { class: 'err small' }, err.message)));

      // Hard pairs, sets, illness, addiction (under Watch Out) and Good Signs (under Key Combinations): the owner's approved
      // list from the Main Combo Guide (server/pair-rules.js, 2026-12-10). One row per line of the list, the teacher's words
      // as the title, where it sits under them; a tap opens the combination card (the places first when there are several).
      api(`/api/images/${img.id}/pairs`).then((r) => {
        if (!r || r.missing) return;
        const where = (ps) => {
          const charts = [...new Set(ps.map((p) => p.chart))];
          const own = charts.length === 1 ? `${titleCase(String(ps[0].chartLabel).replace(/ chart$/i, ''))}: ` : '';
          return own + ps.map((p) => `${shortLabel(String(p.label).replace(/ \(.*\)$/, ''))}${charts.length > 1 ? ` (${titleCase(String(p.chartLabel).replace(/ chart$/i, ''))})` : ''}`).join(' + ');
        };
        const groups = new Map();
        for (const x of r.pairs) {
          const k = `${x.kind}|${x.words}`;
          if (!groups.has(k)) groups.set(k, { kind: x.kind, words: x.words, hits: [] });
          groups.get(k).hits.push(x);
        }
        const by = (kind) => [...groups.values()].filter((g) => g.kind === kind).sort((a, b) => b.hits.length - a.hits.length);
        const capw = (t) => String(t).replace(/[a-z]/, (c) => c.toUpperCase()); // '"perfect storm"' -> '"Perfect storm"'
        const open = (x) => () => { count('insights.pair'); hooks.openSet && hooks.openSet(x.positions); };
        const groupRow = (g, cls) => {
          const first = g.hits[0];
          const badge = [...new Set(g.hits.map((x) => x.numbers.join(' + ')))][0];
          if (g.hits.length === 1) return row(badge, cls, capw(g.words), where(first.positions), open(first));
          const $places = h('div', { class: 'stack hidden isx-places' }, ...g.hits.map((x) => row(x.numbers.join(' + '), cls, where(x.positions), '', open(x))));
          const $go = h('span', { class: 'isx-go', 'aria-hidden': 'true' }, '›');
          return h('div', { class: 'stack' }, h('button', { type: 'button', class: 'isx-row', onclick: () => { count('insights.pair_places'); const shut = $places.classList.toggle('hidden'); $go.textContent = shut ? '›' : '⌃'; } },
            h('span', { class: `isx-bd ${cls}` }, badge), h('span', { class: 'isx-t' }, h('b', {}, capw(g.words)), h('span', {}, `In ${g.hits.length} places · tap to see them`)), $go), $places);
        };
        const block = (title, hint, list, cls) => {
          if (!list.length) return [];
          const first = list.slice(0, 3), rest = list.slice(3);
          const $rest = h('div', { class: 'stack hidden' }, ...rest.map((g) => groupRow(g, cls)));
          const $more = rest.length ? h('button', { type: 'button', class: 'btn-block isx-more', onclick: () => { const shown = $rest.classList.toggle('hidden') === false; $more.textContent = shown ? 'Show Less' : `Show ${rest.length} More`; } }, `Show ${rest.length} More`) : null;
          return [slabel(`${title} · ${list.length}`, hint), h('div', { class: 'stack' }, ...first.map((g) => groupRow(g, cls)), $rest, $more)];
        };
        const note = h('p', { class: 'muted small' }, "The teacher's themes for numbers side by side, from the Main Combo Guide. They show when the numbers are out of balance; illness lines are themes, not a diagnosis.");
        const bad = [...block('Hard Pairs', 'Numbers Side by Side', by('hard'), 'bad'), ...block('Three or More Together', '', by('set'), 'bad'), ...block('Illness', '', by('illness'), 'meh'), ...block('Addiction', '', by('addiction'), 'meh')];
        if (bad.length) fill($pairs, ...bad, note);
        const good = block('Good Signs', 'Numbers Side by Side', by('good'), 'ok');
        if (good.length) fill($good, ...good);
      }).catch(() => {});

      // Key Combinations: the archetype lines; the positions and numbers in gold, the words under them.
      api(`/api/images/${img.id}/archetypes`).then((r) => {
        if (!r || r.missing || !r.lines.length) return;
        const posLine = (parts) => {
          const charts = [...new Set(parts.map((p) => p.chart))];
          const own = charts.length === 1 && !['essence', 'name'].includes(charts[0]) ? `${titleCase(String(parts[0].chartLabel).replace(/ chart$/i, ''))}: ` : '';
          return own + parts.map((p) => `${shortLabel(p.label)} ${p.text}`).join(' + ');
        };
        fill($combos, slabel('Key Combinations', hooks.openSet ? 'Tap One for Its Card' : ''),
          h('div', { class: 'stack' }, ...r.lines.map((l) => h('button', { type: 'button', class: 'isx-row isx-combo', disabled: !hooks.openSet, onclick: () => { count('insights.combo'); hooks.openSet(l.parts); } },
            h('span', { class: 'isx-t' }, h('span', { class: 'isx-pos' }, posLine(l.parts)), h('b', {}, titleCase(l.bright[0] || ''))),
            h('span', { class: 'isx-go', 'aria-hidden': 'true' }, '›')))));
      }).catch(() => {});
      return $root;
    }

    // ---------- Ask the Vault ----------
    // Owner 2026-12-07: the question box is a tall box that grows with the words (a one-line box showed only the
    // last few); every question is kept by the server from the moment it is sent, so a failed answer, or leaving
    // the screen while it thinks, loses nothing: it is under Past Questions, and the screen opens the newest again.
    const EXAMPLES = ['The five most unbalanced charts', 'Five people most influenced by the number 8', 'Who has 16 in a center and a 1 life path?', 'Charts with 28/1 as life expression', 'What do people with a 19/1 day vibration share?'];
    const ASK_MAX = 400;
    const slabel = (text, hint) => h('div', { class: 'slabel' }, h('b', {}, text), hint ? h('span', {}, hint) : null);
    const askWhen = (iso) => { const d = new Date(iso); if (isNaN(d)) return ''; const mins = (Date.now() - d) / 60000; return mins < 2 ? 'Just Now' : mins < 60 ? `${Math.round(mins)} Min Ago` : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ', ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); };
    routes.ask = function askView(_, query) {
      count('screen.ask');
      const draft = () => { try { return sessionStorage.getItem('askDraft') || ''; } catch { return ''; } };
      const keepDraft = (v) => { try { sessionStorage.setItem('askDraft', v); } catch {} };
      const $q = h('textarea', { class: 'askq', rows: 3, placeholder: 'Ask in plain words…', autocomplete: 'off', enterkeyhint: 'send', maxlength: ASK_MAX, 'aria-label': 'Your question' });
      $q.value = query && query.get('q') ? query.get('q') : draft();
      const $left = h('div', { class: 'askleft' });
      const grow = () => { $q.style.height = 'auto'; $q.style.height = `${Math.max($q.scrollHeight + 4, 96)}px`; const n = $q.value.length; fill($left, n >= ASK_MAX - 80 ? `${n} of ${ASK_MAX} letters` : null); };
      $q.addEventListener('input', () => { keepDraft($q.value); grow(); });
      $q.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
      const $send = h('button', { type: 'button', class: 'btn-primary btn-block', onclick: () => send() }, 'Ask');
      // How hard to work on it (owner 2026-12-07): three strengths, each with its model and price, remembered here.
      let levels = [{ key: 'quick', label: 'Quick', model: '', about: 'About 1 Cent' }], level = 'quick';
      try { level = JSON.parse(localStorage.getItem('askLevel')) || 'quick'; } catch {}
      const $levels = h('div', { class: 'asklevels', role: 'group', 'aria-label': 'Strength' });
      const drawLevels = () => {
        if (!levels.some((l) => l.key === level)) level = 'quick';
        const on = levels.find((l) => l.key === level);
        fill($levels, ...levels.map((l) => h('button', { type: 'button', class: `asklevel${l.key === level ? ' on' : ''}`, 'aria-pressed': String(l.key === level), onclick: () => { level = l.key; try { localStorage.setItem('askLevel', JSON.stringify(level)); } catch {} count('ask.level'); drawLevels(); } }, h('b', {}, l.label), h('span', {}, l.model), h('span', {}, l.about))));
        if (!$send.disabled) $send.textContent = `Ask · ${on.about}`;
      };
      const $warn = h('div', {}), $now = h('div', {}), $past = h('div', {}), $spend = h('div', {});
      const $grid = h('div', { class: 'grid askgrid' });
      const size = A.sizeControl ? A.sizeControl('askCols', { min: 2, max: window.innerWidth >= 700 ? 6 : 4, def: 3, countName: 'ask.size', apply: (c) => $grid.style.setProperty('--grid-cols', c) }) : null;
      if (size) size.node.hidden = true;
      const $root = h('div', { class: 'screen stack askscreen' }, A.findTop ? A.findTop('vault', size ? size.node : null) : h('div', { class: 'pagetop' }, h('a', { class: 'btn iconbtn', href: '#/', 'aria-label': 'Back' }, '‹'), h('h1', {}, 'Ask the Vault'), size ? size.node : null),
        $warn,
        h('div', { class: 'askbox' }, $q, $left, slabel('Strength', 'Stronger Costs More'), $levels, $send, h('p', { class: 'muted small askhint' }, 'Every question and its answer is kept below.')),
        $now, $past,
        h('div', {}, slabel('Try One'), h('div', { class: 'asktry' }, ...EXAMPLES.map((ex) => h('button', { type: 'button', class: 'askex', onclick: () => { count('ask.example'); $q.value = ex; send(); } }, h('span', {}, ex), h('span', { class: 'isx-go', 'aria-hidden': 'true' }, '›'))))),
        $spend);
      const cell = (img) => {
        const label = img.title || (img.tags && img.tags.length ? img.tags[0].display || img.tags[0].name : '') || img.filename;
        return h('a', { class: 'cell', href: `#/chart/${img.id}` },
          img.inputs && img.inputs.name && A.drawnChart ? h('div', { class: 'thumb drawn', role: 'img', 'aria-label': label }, A.drawnChart(img.inputs)) : img.has_file ? h('img', { class: 'thumb', src: `/thumb/${img.id}`, loading: 'lazy', alt: label }) : h('div', { class: 'nofile' }, 'no file yet'),
          h('div', { class: 'label' }, label));
      };
      let open = 0, items = [];
      const editBtn = (r) => h('button', { type: 'button', class: 'btn', onclick: () => { count('ask.edit'); $q.value = r.question; keepDraft(r.question); grow(); $q.focus(); $root.scrollIntoView({ block: 'start' }); } }, 'Edit the Question');
      const removeBtn = (r) => (A.holdButton ? A.holdButton('Hold to Remove', async () => { count('ask.remove'); try { await api(`/api/asks/${r.id}`, { method: 'DELETE' }); open = 0; fill($now); if (size) size.node.hidden = true; await list(); } catch (err) { toast(err.message, true); } }) : null);
      // The question that is open: thinking, answered (with its charts) or failed (why, and Ask Again).
      function draw(r) {
        const head = [slabel(r.status === 'failed' ? 'No Answer' : r.status === 'running' ? 'Thinking' : 'Answer', askWhen(r.created_at)), h('p', { class: 'askquestion' }, r.question)];
        if (size) size.node.hidden = !(r.status === 'done' && r.items.length);
        if (r.status === 'running') return fill($now, h('div', { class: 'card askcard' }, ...head, h('div', { class: 'askbusy' }, h('span', { class: 'askspin', 'aria-hidden': 'true' }), h('span', {}, 'Searching the vault. About 10 to 20 seconds.')), h('p', { class: 'muted small', style: 'margin:10px 0 0' }, 'You can leave this screen. The answer is kept here.')));
        if (r.status === 'failed') return fill($now, h('div', { class: 'card askcard' }, ...head, h('p', { class: 'askerr' }, r.error || 'No answer came back.'),
          h('button', { type: 'button', class: 'btn-primary btn-block', onclick: () => { count('ask.again'); send(r.question); } }, 'Ask Again'),
          h('div', { class: 'askacts' }, editBtn(r), removeBtn(r))));
        const n = r.items.length;
        fill($grid, ...r.items.map(cell));
        fill($now, h('div', { class: 'card askcard' }, ...head, h('div', { class: 'askanswer' }, ...richText(r.answer)),
          h('div', { class: 'askmeta' }, h('span', {}, r.level_label || 'Quick'), h('span', {}, `${n} Chart${n === 1 ? '' : 's'}`), h('span', {}, money(r.usd)), h('span', {}, `${Math.round(r.seconds)} s`)),
          h('div', { class: 'askacts' }, editBtn(r), removeBtn(r))),
          n ? slabel('Charts in the Answer', 'Tap One to Open') : null, n ? $grid : null);
      }
      const row = (r) => h('button', { type: 'button', class: `isx-row askrow${r.id === open ? ' on' : ''}`, onclick: () => { count('ask.past'); show(r.id, true); } },
        h('span', { class: 'isx-t' }, h('b', {}, r.question), h('span', { class: r.status === 'failed' ? 'askbad' : '' }, r.status === 'running' ? 'Thinking…' : r.status === 'failed' ? `No answer · ${askWhen(r.created_at)}` : `${r.charts} chart${r.charts === 1 ? '' : 's'} · ${askWhen(r.created_at)}`)),
        h('span', { class: 'isx-go', 'aria-hidden': 'true' }, '›'));
      let allPast = false; // six rows, then Show All: a long history never pushes the examples off the screen
      const drawPast = () => { const shown = allPast ? items : items.slice(0, 6); fill($past, items.length ? slabel('Past Questions', `${items.length} Kept`) : null, items.length ? h('div', { class: 'stack' }, ...shown.map(row), items.length > shown.length ? h('button', { type: 'button', class: 'btn btn-block', onclick: () => { allPast = true; drawPast(); } }, `Show All ${items.length}`) : null) : null); };
      let again = 0;
      async function list() {
        try {
          const r = await api('/api/asks'); items = r.items; if (r.levels) { levels = r.levels; drawLevels(); } drawPast(); fill($spend, spendLine(r.spend)); fill($warn, warningNode(r.warning));
          // A question still thinking that is not the open one: read the list again until it has its answer.
          clearTimeout(again); if (items.some((x) => x.status === 'running' && x.id !== open)) again = setTimeout(() => { if ($root.isConnected) list(); }, 3000);
          return r;
        } catch { return null; }
      }
      // Open one question and, while it is being answered, read it again every second and a half until it is not.
      async function show(id, scroll) {
        open = id; drawPast();
        try { sessionStorage.setItem('askOpen', String(id)); } catch {}
        let r;
        try { r = await api(`/api/asks/${id}`); } catch (err) { if (open === id) { open = 0; fill($now); toast(err.message, true); } return; }
        if (open !== id) return;
        draw(r);
        if (scroll) $now.scrollIntoView({ block: 'start', behavior: 'smooth' });
        while (r.status === 'running' && open === id && $root.isConnected) {
          await new Promise((res) => setTimeout(res, 1500));
          if (open !== id || !$root.isConnected) return;
          try { r = await api(`/api/asks/${id}`); } catch { continue; }
          if (open !== id) return;
          if (r.status !== 'running') { draw(r); list(); }
        }
      }
      async function send(again) {
        const q = (again || $q.value).trim(); if (!q) { toast('Type a question first', true); $q.focus(); return; }
        count('ask.send'); $send.disabled = true; $send.textContent = 'Sending…';
        try {
          const r = await postJson('/api/ask', { question: q, level });
          if (!again || again === $q.value.trim()) { $q.value = ''; keepDraft(''); grow(); }
          $q.blur();
          items = [{ id: r.id, question: r.question, status: r.status, charts: 0, created_at: r.created_at }, ...items.filter((x) => x.id !== r.id)];
          show(r.id, true);
        } catch (err) { toast(err.message, true); }
        $send.disabled = false; drawLevels();
      }
      render($root);
      grow(); drawLevels();
      api('/api/ai/settings').then((s) => { if (!s.key_set) fill($warn, h('div', { class: 'card stack' }, h('p', { class: 'muted', style: 'margin:0' }, 'Add the AI key first.'), h('a', { class: 'btn btn-block', href: '#/ai' }, 'AI Reading Settings'))); }).catch(() => {});
      // Coming back: a question still being answered opens by itself, and so does the one that was open last.
      list().then((r) => {
        if (query && query.get('q')) { send(); return; }
        if (!r || !r.items.length) return;
        let last = 0; try { last = Number(sessionStorage.getItem('askOpen')) || 0; } catch {}
        const pick = r.items.find((x) => x.status === 'running') || r.items.find((x) => x.id === last);
        if (pick) show(pick.id, false);
      });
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
          h('div', { class: 'stat' }, h('span', {}, 'Ask the Vault answered by'), h('b', { style: 'font-size:16px' }, 'Your Pick on Its Screen')),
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

    return { section, insights, homeBanner, homeButton, USAGE_LABELS };
  }
  root.Reading = { install };
})(typeof globalThis !== 'undefined' ? globalThis : this);
