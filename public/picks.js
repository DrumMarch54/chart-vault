/* Numbers picked by hand on a drawn chart and read together (owner 2026-12-04). Press and hold a number: it lights up
   and a tray opens at the bottom. Tap more numbers to add them (any spots, up to six); a tap on a picked one drops it.
   Diamonds are not drawn, so the tray offers the diamonds the picked numbers help make, and "Add a Diamond" lists every
   diamond of the chart. Interpret opens the card: free when one is written, else the price on the button first
   (paid, server/picks.js -> server/combo-write.js). A plain tap with no tray open stays what it was (outline, then the
   number's page). app.js hands over its plumbing through Picks.install; the viewer and the Quick Chart call
   hold(el) / tap(el). */
(function (root) {
  'use strict';
  function install({ h, sv, api, count, toast, comboCard, subScreen, askPanel }) {
    const MAX = 6;
    const cents = (usd) => (usd >= 1 ? `$${usd.toFixed(2)}` : `${Math.round(usd * 100)}¢`);
    const titleCase = (s) => String(s).replace(/(^|[\s(+])([a-z])/g, (m, pre, c) => pre + c.toUpperCase());
    let svg = null, inputs = null, picks = [], diamonds = [], $tray = null, trayRo = null;
    const idOf = (p) => `${p.chart}.${p.position}#${p.n || 0}`;
    const active = () => !!$tray;

    function fromEl(el) {
      const [chart, position] = String(el.getAttribute('data-pos') || '').split('.');
      const label = String(el.getAttribute('aria-label') || '').replace(/^What | means in this position$/g, '');
      return { chart, position, n: Number(el.getAttribute('data-n')) || 0, sum: Number(el.getAttribute('data-num')), text: label || el.getAttribute('data-num'), drawn: true };
    }
    // A solid ring round every picked number that is drawn; a picked diamond rings the two numbers that make it, dashed.
    function ring(t, cls) {
      const b = t.getBBox(), pad = Math.max(6, b.height * 0.28);
      svg.append(sv('rect', { x: b.x - pad, y: b.y - pad * 0.6, width: b.width + pad * 2, height: b.height + pad * 1.2, rx: (b.height + pad * 1.2) / 2, class: cls }));
    }
    const textOf = (p) => [...svg.querySelectorAll('text[data-pos]')].find((t) => t.getAttribute('data-pos') === `${p.chart}.${p.position}` && (Number(t.getAttribute('data-n')) || 0) === (p.n || 0) && Number(t.getAttribute('data-num')) === p.sum);
    function rings() {
      if (!svg) return;
      svg.querySelectorAll('.n-pick, .n-sel, .n-hl').forEach((r) => r.remove()); delete svg.dataset.sel;
      for (const p of picks) {
        if (p.drawn) { const t = textOf(p); if (t) ring(t, 'n-pick'); }
        else for (const part of p.parts || []) { const t = textOf(part); if (t) ring(t, 'n-pick part'); }
      }
    }
    function clear() {
      if (svg) svg.querySelectorAll('.n-pick').forEach((r) => r.remove());
      if ($tray) $tray.remove();
      if (trayRo) { trayRo.disconnect(); trayRo = null; }
      document.body.classList.remove('picking'); document.body.style.removeProperty('--pk-h');
      svg = null; inputs = null; picks = []; diamonds = []; $tray = null;
    }
    const alive = () => (svg && svg.isConnected ? true : (clear(), false));

    function start(el) {
      clear();
      svg = el.ownerSVGElement || el.closest('svg');
      try { inputs = svg.getAttribute('data-inputs') ? JSON.parse(svg.getAttribute('data-inputs')) : null; } catch { inputs = null; }
      $tray = h('div', { class: 'pk-tray', role: 'region', 'aria-label': 'Picked numbers' });
      document.body.append($tray); document.body.classList.add('picking');
      // The chart moves up above the tray (owner 2026-12-05: the tray hid the lower numbers and they could not be reached).
      trayRo = new ResizeObserver(() => { if ($tray) document.body.style.setProperty('--pk-h', $tray.offsetHeight + 'px'); });
      trayRo.observe($tray);
      if (inputs) {
        const mine = svg;
        api('/api/picks/diamonds?' + new URLSearchParams({ name: inputs.name || '', day: inputs.day ?? '', month: inputs.month ?? '', year: inputs.year ?? '' }))
          .then((r) => { if (svg === mine) { diamonds = r.diamonds || []; draw(); } }).catch(() => {});
      }
    }
    function toggle(p) {
      const i = picks.findIndex((x) => idOf(x) === idOf(p));
      if (i >= 0) picks.splice(i, 1);
      else if (picks.length >= MAX) { toast(`Up to ${MAX} numbers at a time.`, true); return; }
      else picks.push(p);
      rings(); draw();
    }
    // Press and hold a number: start picking with it (or add it when the tray is already open on this chart).
    function hold(el) {
      const mine = el.ownerSVGElement || el.closest('svg');
      if (!active() || svg !== mine || !alive()) { start(el); count('picks.hold'); }
      const p = fromEl(el);
      if (!picks.some((x) => idOf(x) === idOf(p))) toggle(p);
      try { navigator.vibrate && navigator.vibrate(12); } catch {}
    }
    // A plain tap while the tray is open adds or drops the number; false = not picking, the tap is someone else's.
    function tap(el) {
      if (!active() || !alive()) return false;
      if ((el.ownerSVGElement || el.closest('svg')) !== svg) return false;
      toggle(fromEl(el));
      return true;
    }

    const asPick = (d) => ({ chart: d.chart, position: d.position, n: d.n, sum: d.sum, text: d.text, label: d.label, chartLabel: d.chartLabel, parts: d.parts, drawn: false });
    const picked = (d) => picks.some((x) => idOf(x) === idOf(d));
    // the diamonds a picked number helps make, or that two picked numbers make together: offered in the tray
    const offers = () => diamonds.filter((d) => !picked(d) && d.parts.some((part) => picks.some((p) => p.drawn && idOf(p) === idOf(part)))).slice(0, 8);

    function draw() {
      if (!$tray) return;
      const chip = (p) => h('button', { type: 'button', class: 'pk-chip', 'aria-label': `Remove ${p.text}`, onclick: () => toggle(p) }, p.drawn ? null : h('i', { class: 'pk-dia', 'aria-hidden': 'true' }), h('b', {}, p.text), h('span', { 'aria-hidden': 'true' }, '×'));
      const off = offers();
      const $go = h('button', { type: 'button', class: 'btn btn-primary pk-go', disabled: picks.length < 2, onclick: interpret }, picks.length < 2 ? 'Tap Another Number' : `Interpret ${picks.length} Together`);
      $tray.replaceChildren(
        h('div', { class: 'pk-top' }, h('div', { class: 'pk-label' }, picks.length ? `Picked ${picks.length}` : 'Tap a Number to Pick It'), h('button', { type: 'button', class: 'btn pk-done', onclick: clear }, 'Done')),
        ...(picks.length ? [h('div', { class: 'pk-chips' }, ...picks.map(chip))] : []),
        ...(inputs ? [h('div', { class: 'pk-offers' },
          ...off.map((d) => h('button', { type: 'button', class: 'pk-offer', onclick: () => { count('picks.offer'); toggle(asPick(d)); } }, `+ ${d.label} ${d.text}`)),
          diamonds.length ? h('button', { type: 'button', class: 'pk-offer all', onclick: listDiamonds }, 'Add a Diamond ›') : null)] : []),
        $go);
    }
    // Every diamond of this chart, by chart, with the two numbers that make it; a tap adds it (or drops it) and goes back.
    function listDiamonds() {
      count('picks.diamonds');
      const groups = [];
      for (const d of diamonds) { let g = groups.find((x) => x.name === d.chartLabel); if (!g) groups.push(g = { name: d.chartLabel, list: [] }); g.list.push(d); }
      let close = null;
      const row = (d) => h('button', { type: 'button', class: 'ns-row pk-row' + (picked(d) ? ' on' : ''), onclick: () => { toggle(asPick(d)); close(); } },
        h('b', { class: 'pk-rnum' }, d.text),
        h('span', { class: 'pk-rt' }, h('span', {}, d.label), h('small', {}, `${d.parts.map((p) => `${p.label} ${p.text}`).join(' beside ')}`)),
        h('span', { class: 'pk-radd', 'aria-hidden': 'true' }, picked(d) ? 'Picked ✓' : 'Add'));
      close = subScreen('◇', 'Add a Diamond', 'Diamonds are not drawn: pick one here', ...groups.flatMap((g) => [h('div', { class: 'slabel pk-glabel' }, h('b', {}, g.name)), h('div', { class: 'pk-list' }, ...g.list.map(row))]));
    }

    function interpret() {
      if (picks.length < 2) return;
      count('picks.interpret');
      openSet(picks);
    }
    // The card for any spots read together: the tray's Interpret, and the chart sheet's Key Combinations
    // (owner 2026-12-07: a combination row opens its card). Free when written; else the price on the button first.
    async function openSet(list) {
      let r;
      try { r = await api('/api/picks/open', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ picks: list.map((p) => ({ chart: p.chart, position: p.position, sum: p.sum })) }) }); }
      catch (err) { toast(err.message, true); return; }
      const $box = h('div', { class: 'stack' });
      const show = () => {
        // the chat-written readings are kept on the server but not shown (owner 2026-12-07, as on the number screen)
        const old = null;
        if (r.paid) $box.replaceChildren(...[comboCard(r.paid, r.key, r.label), old ? h('div', { class: 'nc-before' }, 'The Card Written Before') : null, old].filter(Boolean));
        else $box.replaceChildren(...[old ? null : h('div', { class: 'ns-src none' }, h('i', { class: 'ns-src-i', 'aria-hidden': 'true' }), h('div', { class: 'ns-src-t' }, h('b', {}, 'Not Written Yet'), h('span', {}, r.sides.length > 2 ? `No one has read these ${r.sides.length} numbers together yet. Written once, then free on every chart that has them in these spots.` : 'No one has read these two together yet. Written once, then free on every chart that has them in these spots.'))),
          writeBox(old ? 'Write It in the New Style' : 'Write It'), old].filter(Boolean));
      };
      const writeBox = (title) => {
        // Thinking level for this one card (owner 2026-12-07: "default high, but what if I want it on medium or low"); starts on Settings'
        const LEVELS = [['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['xhigh', 'Extra High']];
        const $effort = h('select', { class: 'pickbox', 'aria-label': 'Thinking level' }, ...LEVELS.map(([v, l]) => h('option', { value: v }, l)));
        $effort.value = r.effort || 'high';
        const price = () => cents((r.usdBy && r.usdBy[$effort.value]) || r.usd);
        const $btn = h('button', { type: 'button', class: 'btn btn-primary btn-block' }, `${title} · about ${price()}`);
        $effort.onchange = () => { count('picks.effort'); $btn.textContent = `${title} · about ${price()}`; };
        const $note = h('div', { class: 'muted small' }, 'Paid: written by the AI from the course and your corrections. About a minute.');
        $btn.onclick = async () => {
          count('picks.write');
          $btn.disabled = true; $btn.textContent = 'Writing… about a minute';
          try {
            let w = await api('/api/picks/write', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: r.key, label: r.label, effort: $effort.value }) });
            // a long write (KIE down, Google after it) answers "writing": ask how it goes every 5 s; a dropped line just asks again
            for (let i = 0; w.writing && i < 120; i++) {
              $btn.textContent = 'Still writing… it can take a few minutes';
              await new Promise((ok) => setTimeout(ok, 5000));
              try { w = await api('/api/picks/write?' + new URLSearchParams({ key: r.key })); } catch (err) { if (/Server error|Failed to fetch|NetworkError|Load failed/i.test(err.message)) continue; throw err; }
            }
            if (!w.card) throw new Error('Still not written after 10 minutes. Open it again later: it may be there.');
            r.paid = w.card; show();
          } catch (err) { $btn.disabled = false; $btn.textContent = `${title} · about ${price()}`; $note.textContent = err.message; $note.className = 'err small'; }
        };
        return h('div', { class: 'nc-write' }, h('label', { class: 'nc-effort muted small' }, 'Thinking level ', $effort), $btn, $note);
      };
      show();
      // Ask About This Reading (owner 2026-12-05): questions and follow-ups about this reading, under it (server/combo-ask.js)
      const $ask = askPanel ? askPanel({ title: 'Ask About This Reading', count: 'picks.ask', placeholder: 'Ask about these numbers together, like “how does this show up at work?”',
        intro: 'The AI answers from this reading and the course\'s words on these numbers. Ask again to follow up: it remembers the questions before.',
        from: 'Answered from this reading and the course',
        send: (question, history) => api('/api/picks/ask', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: r.key, question, history }) }) }) : null;
      subScreen(String(r.sides.length), r.title, r.sides.map((s) => titleCase(s.short).replace(/ Main Vibration$/, '')).join(' · '), $box, ...($ask ? [$ask] : []));
    }

    // Press and hold on a chart that is not inside the viewer's zoom box (the Quick Chart): 450 ms without moving.
    // The click that follows the hold is swallowed, so the number is not toggled straight back off.
    function watch($el) {
      let timer = null, at = null, swallow = false;
      const stop = () => { clearTimeout(timer); timer = null; };
      $el.addEventListener('pointerdown', (e) => {
        const el = e.target.closest && e.target.closest('[data-pos]');
        stop(); swallow = false;
        if (!el || (e.pointerType === 'mouse' && e.button !== 0)) return;
        at = { x: e.clientX, y: e.clientY };
        timer = setTimeout(() => { timer = null; swallow = true; hold(el); }, 450);
      });
      $el.addEventListener('pointermove', (e) => { if (timer && at && Math.hypot(e.clientX - at.x, e.clientY - at.y) > 8) stop(); });
      for (const t of ['pointerup', 'pointercancel', 'pointerleave']) $el.addEventListener(t, stop);
      $el.addEventListener('click', (e) => { if (swallow) { swallow = false; e.stopPropagation(); e.preventDefault(); } }, true);
      $el.addEventListener('contextmenu', (e) => { if (e.target.closest && e.target.closest('[data-pos]')) e.preventDefault(); });
    }
    root.addEventListener('hashchange', clear);
    const USAGE_LABELS = { 'picks.hold': 'Press and hold a number (pick numbers)', 'picks.interpret': 'Interpret picked numbers', 'picks.write': 'Write It (picked numbers)', 'picks.effort': 'Change thinking level (picked numbers)', 'picks.offer': 'Add an offered diamond', 'picks.diamonds': 'Add a Diamond (list)', 'picks.ask': 'Ask About This Reading (picked numbers, paid)' };
    return { hold, tap, active, clear, watch, openSet, USAGE_LABELS };
  }
  root.Picks = { install };
})(window);
