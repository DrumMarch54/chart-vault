/* Numbers picked by hand on a drawn chart and read together (owner 2026-12-04). Press and hold a number: it lights up
   and a tray opens at the bottom. Tap more numbers to add them (any spots, up to six); a tap on a picked one drops it.
   Diamonds are not drawn: when two picked numbers are the two parts of a diamond, the tray offers that ONE diamond
   ("Add the Diamond 26/8") and nothing else (owner 2026-12-07: no other recommendations, no list of every diamond).
   Interpret opens the screen: for two numbers what the course says about the pair wherever it is written, then the
   card: free when one is written, else the price on the button first, with length, layout and a line of your own
   (paid, server/picks.js -> server/combo-write.js). A plain tap with no tray open stays what it was (outline, then the
   number's page). ONE picked number can be interpreted alone (owner 2026-12-26: "just press one number ... and have you
   interpret that position ... a sentence long to a few sentences long"): a short paid reading of that number in that
   spot, written once and free after on every chart with it there. app.js hands over its plumbing through
   Picks.install; the viewer and the Quick Chart call hold(el) / tap(el). */
(function (root) {
  'use strict';
  function install({ h, sv, api, count, toast, comboCard, subScreen, askPanel, wordsBody, openDoc, cardWrite, howMade, pillOf, openNumber, numberOf }) {
    const MAX = 6;
    const cents = (usd) => (usd >= 1 ? `$${usd.toFixed(2)}` : `${Math.round(usd * 100)}¢`);
    const titleCase = (s) => String(s).replace(/(^|[\s(+])([a-z])/g, (m, pre, c) => pre + c.toUpperCase());
    let svg = null, inputs = null, picks = [], diamonds = [], $tray = null, trayRo = null;
    const idOf = (p) => `${p.chart}.${p.position}#${p.n || 0}`;
    const active = () => !!$tray;

    function fromEl(el) {
      const [chart, position] = String(el.getAttribute('data-pos') || '').split('.');
      const label = String(el.getAttribute('aria-label') || '').replace(/^What | means in this position$/g, '');
      return { chart, position, n: Number(el.getAttribute('data-n')) || 0, sum: Number(el.getAttribute('data-num')), text: label || el.getAttribute('data-num'), drawn: true, el };
    }
    // A solid ring round every picked number that is drawn; a picked diamond rings the two numbers that make it, dashed.
    function ring(t, cls) {
      const b = t.getBBox(), pad = Math.max(6, b.height * 0.28);
      t.parentNode.append(sv('rect', { x: b.x - pad, y: b.y - pad * 0.6, width: b.width + pad * 2, height: b.height + pad * 1.2, rx: (b.height + pad * 1.2) / 2, class: cls }));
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
    // the diamond two picked numbers make together (both its parts are picked): the only thing the tray offers
    // ANY two picked numbers make a diamond (owner 2026-12-07: "if I just select a number and then any other number I
    // select I should be able to make a diamond out of it"): the chart's own when it has one for the two, else their
    // digit sums side by side, either way round ("38/2" and "83/2"), made by hand (server "made.diamond").
    const dsum = (n) => { n = Number(n); while (n > 9) n = String(n).split('').reduce((a, c) => a + Number(c), 0); return n; };
    const madeOf = (a, b) => { const sum = dsum(a.sum) * 10 + dsum(b.sum); return { chart: 'made', position: 'diamond', n: 0, sum, text: `${sum}/${dsum(sum)}`, label: 'Made by Hand', parts: [a, b] }; };
    function offers() {
      const own = diamonds.filter((d) => !picked(d) && d.parts.every((part) => picks.some((p) => p.drawn && idOf(p) === idOf(part)))).slice(0, 3);
      const drawn = picks.filter((p) => p.drawn);
      if (own.length || drawn.length !== 2 || picks.some((p) => !p.drawn)) return own;
      const [a, b] = drawn, one = madeOf(a, b), two = madeOf(b, a);
      return one.sum === two.sum ? [one] : [one, two];
    }

    function draw() {
      if (!$tray) return;
      const chip = (p) => h('button', { type: 'button', class: 'pk-chip', 'aria-label': `Remove ${p.text}`, onclick: () => toggle(p) }, p.drawn ? null : h('i', { class: 'pk-dia', 'aria-hidden': 'true' }), h('b', {}, p.text), h('span', { 'aria-hidden': 'true' }, '×'));
      const off = offers();
      // one number can be read alone (owner 2026-12-26); more are read together
      const $go = h('button', { type: 'button', class: 'btn btn-primary pk-go', disabled: !picks.length, onclick: interpret }, !picks.length ? 'Tap a Number' : picks.length === 1 ? 'Interpret This Number' : `Interpret ${picks.length} Together`);
      $tray.replaceChildren(
        h('div', { class: 'pk-top' }, h('div', { class: 'pk-label' }, picks.length === 1 ? 'Picked 1 · Tap More to Add' : picks.length ? `Picked ${picks.length}` : 'Tap a Number to Pick It'), h('button', { type: 'button', class: 'btn pk-done', onclick: clear }, 'Done')),
        ...(picks.length ? [h('div', { class: 'pk-chips' }, ...picks.map(chip))] : []),
        ...(off.length ? [h('div', { class: 'pk-offers' },
          ...off.map((d) => h('button', { type: 'button', class: 'pk-offer', onclick: () => { count('picks.offer'); toggle(asPick(d)); } }, `◇ Add the Diamond ${d.text}`, d.chart === 'made' ? null : h('small', {}, ` ${d.label}`)))) ] : []),
        $go);
    }
    function interpret() {
      if (!picks.length) return;
      count(picks.length === 1 ? 'picks.one' : 'picks.interpret');
      openSet(picks);
    }
    // The card for any spots read together: the tray's Interpret, and the chart sheet's Key Combinations
    // (owner 2026-12-07: a combination row opens its card). Free when written; else the price on the button first.
    async function openSet(list) {
      let r;
      try { r = await api('/api/picks/open', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ picks: list.map((p) => ({ chart: p.chart, position: p.position, sum: p.sum })) }) }); }
      catch (err) { toast(err.message, true); return; }
      // Design A (owner 2026-12-10, .brain/mockups/picks-screen-1.html): one clean page. The version pills, the reading,
      // then ONE card of three rows that each open their own screen with Back: Write Another Version, What the Course
      // Says (owner 2026-12-07: the paid reading first, the course second) and Ask About This Reading.
      const $box = h('div', { class: 'stack pk-page' });
      // Every version paid for, newest first (owner 2026-12-07: "easily pull back up the paid API calls I did before"):
      // one pill a version, saying how it was made ("Brainstorm · Short · Bullets").
      let shown = 0;
      const versionBar = () => {
        const v = r.versions || [];
        if (v.length < 2) return null;
        return h('div', { class: 'pk-vers', role: 'group', 'aria-label': `${v.length} versions you paid for` },
          ...v.map((c, i) => h('button', { type: 'button', class: `chip ${i === shown ? 'active' : 'off'}`, 'aria-pressed': String(i === shown), onclick: () => { count('picks.version'); shown = i; show(); } }, pillOf(c))));
      };
      // What the course says about these two numbers, wherever it is written (server/pair-course.js): the combination
      // guide's whole family section, each place under its own heading; other files' lines; the numbers they make.
      const courseParts = () => {
        const c = r.course, [a, b] = r.sides;
        const parts = [];
        if (!c.guide && !c.more.length) parts.push(h('div', { class: 'ns-empty' }, `The course has no words on ${a.text} and ${b.text} together.`));
        if (c.guide) parts.push(h('div', { class: 'ns-says' }, `${c.guide.heading}. Each part says the place it was written for.`),
          h('div', { class: 'ns-card ns-pairc' }, wordsBody({ bits: { groups: c.guide.groups, sources: [] }, passages: [] }),
            h('div', { class: 'mblk mfoot' }, h('button', { type: 'button', class: 'mmore', onclick: () => openDoc({ source: c.guide.source, title: c.guide.title, heading: c.guide.heading, text: c.guide.heading }) }, 'Open the Document'))));
        if (c.more.length) parts.push(h('div', { class: 'ns-says' }, 'Elsewhere in the course'),
          h('div', { class: 'ns-card ns-pairc' }, wordsBody({ bits: { groups: [{ title: '', points: c.more.map((m) => `${m.text} (${m.from})`) }], sources: [] }, passages: [] })));
        if (c.made.length) parts.push(h('div', { class: 'nc-made' }, `Side by side they make ${c.made.map((m) => `${m.text} ${m.name}`).join(' and ')}.`));
        return parts;
      };
      // Ask About This Reading (owner 2026-12-05): made once, so its questions and answers are still there when reopened
      const $ask = askPanel ? askPanel({ title: 'Ask About This Reading', count: 'picks.ask', placeholder: r.sides.length === 1 ? 'Ask about this number in this spot, like “how does this show up at work?”' : 'Ask about these numbers together, like “how does this show up at work?”',
        intro: r.sides.length === 1 ? 'The AI answers from this reading and the course\'s words on this number in this spot. Ask again to follow up: it remembers the questions before.' : 'The AI answers from this reading and the course\'s words on these numbers. Ask again to follow up: it remembers the questions before.',
        from: 'Answered from this reading and the course',
        send: (question, history) => api('/api/picks/ask', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: r.key, question, history }) }) }) : null;
      const sideLine = r.sides.map((s) => titleCase(s.short).replace(/ Main Vibration$/, '')).join(' · ');
      const one = r.sides.length === 1, onePick = list[0];
      const row = (title, sub, onclick) => h('button', { type: 'button', class: 'pk-row', onclick }, h('span', { class: 'pk-rowt' }, h('b', {}, title), sub ? h('small', {}, sub) : null), h('i', { 'aria-hidden': 'true' }, '›'));
      const rows = (written) => {
        const [a, b] = r.sides;
        const list = [
          written && one ? row('Write It Again', 'Another voice, or add a line of your own', () => {
            let close = null;
            close = subScreen('+', 'Write It Again', `${r.title} · ${sideLine}`, oneBox('Write It', true, () => close()));
          }) : null,
          written && !one ? row('Write Another Version', 'Shorter, longer, another layout or voice', () => {
            let close = null;
            close = subScreen('+', 'Write Another Version', `${r.title} · ${sideLine}`, writeBox('Write It', true, () => close()));
          }) : null,
          // one number: the course's own words on it in this spot are its number page (the page a second tap opens)
          one && openNumber ? row('What the Course Says', `About ${r.sides[0].text} in this spot, word for word`, () => { count('picks.one_course'); const p = onePick; openNumber(p.el && p.el.isConnected && numberOf ? numberOf(p.el) : { chart: p.chart, position: p.position, sum: p.sum, n: p.n || 0 }); }) : null,
          r.course ? row('What the Course Says', `About ${a.text} and ${b.text}, word for word`, () => { count('picks.course'); subScreen(String(r.sides.length), 'What the Course Says', `${r.title} · ${sideLine}`, ...courseParts()); }) : null,
          $ask ? row(one && !written ? 'Ask About This Number' : 'Ask About This Reading', 'About 2 to 3 cents a question', () => subScreen('?', 'Ask About This Reading', `${r.title} · ${sideLine}`, $ask)) : null,
        ].filter(Boolean);
        return list.length ? h('div', { class: 'pk-rows' }, ...list) : null;
      };
      const show = () => {
        if (r.paid) $box.replaceChildren(...[versionBar(), comboCard((r.versions || [])[shown] || r.paid, r.key, r.label), rows(true)].filter(Boolean));
        else if (one) $box.replaceChildren(...[h('div', { class: 'ns-src none' }, h('i', { class: 'ns-src-i', 'aria-hidden': 'true' }), h('div', { class: 'ns-src-t' }, h('b', {}, 'Not Written Yet'), h('span', {}, 'A short reading of this number in this spot: one to four sentences. Written once, then free on every chart that has it here.'))),
          oneBox('Interpret'), rows(false)].filter(Boolean));
        else $box.replaceChildren(...[h('div', { class: 'ns-src none' }, h('i', { class: 'ns-src-i', 'aria-hidden': 'true' }), h('div', { class: 'ns-src-t' }, h('b', {}, 'Not Written Yet'), h('span', {}, r.sides.length > 2 ? `No one has read these ${r.sides.length} numbers together yet. Written once, then free on every chart that has them in these spots.` : 'No one has read these two together yet. Written once, then free on every chart that has them in these spots.'))),
          writeBox('Write It'), rows(false)].filter(Boolean));
      };
      // the price at a thinking level: before the first write, and again for another version (was "about 0¢" there)
      const priceAt = (level) => (r.usdBy && r.usdBy[level]) || (r.again && r.again[level]) || r.usd;
      // ONE number (owner 2026-12-26: "straight to the point ... a sentence long to a few sentences long"): one button,
      // the price on it first. Written again: a voice, a thinking level and a line of your own; never a length or layout.
      const oneBox = (title, again = false, done = null) => {
        const LEVELS = [['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['xhigh', 'Extra High']];
        const $effort = h('select', { class: 'pickbox', 'aria-label': 'Thinking level' }, ...LEVELS.map(([v, l]) => h('option', { value: v }, l)));
        $effort.value = r.effort || 'medium';
        const $voice = h('select', { class: 'pickbox', 'aria-label': 'Voice' }, ...[['plain', 'Plain'], ['lofty', 'Lofty'], ['blunt', 'Blunt']].map(([v, l]) => h('option', { value: v }, l)));
        const $add = h('textarea', { class: 'maskq', rows: 2, maxlength: 300, placeholder: 'Anything to add? Like “focus on money” (optional)', 'aria-label': 'Anything to add' });
        const words = () => `${title} · about ${cents(priceAt($effort.value))}`;
        const $btn = h('button', { type: 'button', class: 'btn btn-primary btn-block' }, words());
        $effort.onchange = () => { count('picks.effort'); $btn.textContent = words(); };
        const $note = h('div', { class: 'muted small' }, 'Paid: the AI reasons it from what the spot is and the course\'s words on the number. Under a minute.');
        $btn.onclick = async () => {
          count(again ? 'picks.one_again' : 'picks.one_write');
          $btn.disabled = true; $btn.textContent = 'Writing…';
          try {
            const w = await cardWrite('/api/picks/write', { key: r.key, label: r.label, effort: $effort.value, voice: $voice.value, note: $add.value.trim(), again }, (sec, lost) => { $btn.textContent = lost > 2 ? 'No signal… still trying' : `Writing… ${sec} s`; });
            r.paid = w.card; r.versions = [w.card, ...(r.versions || [])]; shown = 0; show();
            if (done) done();
          } catch (err) { $btn.disabled = false; $btn.textContent = words(); $note.textContent = err.message; $note.className = 'err small'; }
        };
        const opt = (label, $s) => h('label', { class: 'nc-effort muted small' }, `${label} `, $s);
        return h('div', { class: 'nc-write' }, ...(again ? [h('div', { class: 'pk-opts two' }, opt('Voice', $voice), opt('Thinking level', $effort)), $add] : []), $btn, $note);
      };
      const writeBox = (title, again = false, done = null) => {
        // Thinking level for this one card (owner 2026-12-07: "default high, but what if I want it on medium or low"); starts on Settings'
        const LEVELS = [['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['xhigh', 'Extra High']];
        const $effort = h('select', { class: 'pickbox', 'aria-label': 'Thinking level' }, ...LEVELS.map(([v, l]) => h('option', { value: v }, l)));
        $effort.value = r.effort || 'high';
        const price = () => cents(priceAt($effort.value));
        // Length, layout, voice, mode and a line of your own, for this one card (owner 2026-12-07, Tiny 2026-12-10)
        const pick = (label, list, start) => { const $s = h('select', { class: 'pickbox', 'aria-label': label, onchange: () => count('picks.style') }, ...list.map(([v, l]) => h('option', { value: v }, l))); $s.value = start; return $s; };
        const $length = pick('Length', [['tiny', 'Tiny'], ['short', 'Short'], ['medium', 'Medium'], ['long', 'Long']], 'medium');
        const $layout = pick('Layout', [['paragraphs', 'Paragraphs'], ['bullets', 'Bullet Points'], ['bits', 'Pithy Points (a Few Words Each)'], ['dodont', 'Do and Don\'t'], ['balance', 'In Balance vs Out'], ['qa', 'Questions and Answers'], ['day', 'A Day in Their Life']], 'paragraphs');
        // Brainstorm (owner 2026-12-07): the AI reasons past the course; the whole card is its own reasoning
        const $mode = pick('Mode', [['course', 'By the Course'], ['brainstorm', 'Brainstorm']], 'course');
        const $voice = pick('Voice', [['plain', 'Plain'], ['lofty', 'Lofty'], ['blunt', 'Blunt']], 'plain');
        const $add = h('textarea', { class: 'maskq', rows: 2, maxlength: 300, placeholder: 'Anything to add? Like “focus on money” (optional)', 'aria-label': 'Anything to add' });
        const $btn = h('button', { type: 'button', class: 'btn btn-primary btn-block' }, `${title} · about ${price()}`);
        $effort.onchange = () => { count('picks.effort'); $btn.textContent = `${title} · about ${price()}`; };
        const $note = h('div', { class: 'muted small' }, 'Paid: written by the AI from the course and your corrections. About a minute.');
        $btn.onclick = async () => {
          count(again ? 'picks.again' : 'picks.write');
          $btn.disabled = true; $btn.textContent = 'Writing… about a minute';
          try {
            const w = await cardWrite('/api/picks/write', { key: r.key, label: r.label, effort: $effort.value, length: $length.value, layout: $layout.value, voice: $voice.value, mode: $mode.value, note: $add.value.trim(), again }, (sec, lost) => { $btn.textContent = cardWrite.waitWords(sec, lost); });
            r.paid = w.card; r.versions = [w.card, ...(r.versions || [])]; shown = 0; show();
            if (done) done();
          } catch (err) { $btn.disabled = false; $btn.textContent = `${title} · about ${price()}`; $note.textContent = err.message; $note.className = 'err small'; }
        };
        const opt = (label, $s) => h('label', { class: 'nc-effort muted small' }, `${label} `, $s);
        return h('div', { class: 'nc-write' }, h('div', { class: 'pk-opts' }, opt('Length', $length), opt('Voice', $voice), opt('Thinking level', $effort)), h('div', { class: 'pk-opts two' }, opt('Mode', $mode), opt('Layout', $layout)), $add, $btn, $note);
      };
      show();
      subScreen(String(r.sides.length), r.title, sideLine, $box);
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
    const USAGE_LABELS = { 'picks.hold': 'Press and hold a number (pick numbers)', 'picks.interpret': 'Interpret picked numbers', 'picks.write': 'Write It (picked numbers)', 'picks.effort': 'Change thinking level (picked numbers)', 'picks.offer': 'Add the diamond two picked numbers make', 'picks.style': 'Change length or layout (picked numbers)', 'picks.again': 'Write It Again another way (picked numbers)', 'picks.version': 'Open an earlier version of a reading', 'picks.course': 'Open What the Course Says (picked numbers)', 'picks.ask': 'Ask About This Reading (picked numbers, paid)',
      'picks.one': 'Interpret one picked number', 'picks.one_write': 'Write the reading of one number (paid)', 'picks.one_again': 'Write one number\'s reading again (paid)', 'picks.one_course': 'Open What the Course Says (one picked number)' };
    return { hold, tap, active, clear, watch, openSet, USAGE_LABELS };
  }
  root.Picks = { install };
})(window);
