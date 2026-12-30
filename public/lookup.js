/* Look Up (owner's ask 2026-11-01; businesses and organizations 2026-11-14; products 2026-12-22): type a name ("Fifty Cent") or describe
   someone ("the rapper who got shot nine times"). The vault is checked first, for free; then the AI searches
   the web for the birth name and birth date (about 3 to 20 cents) and each person found is drawn as a chart,
   with the name and date in boxes to fix and a Save to Vault button. Nothing is saved until that tap.
   Also opened from the phone's app icon: press and hold it, "Look Up" (manifest shortcut). No microphone button
   (owner 2026-11-23: the keyboard's own speech-to-text does that); the box takes the cursor at once.
   app.js hands over its plumbing through Lookup.install, like reading.js. */
(function (root) {
  'use strict';
  const USAGE_LABELS = {
    'screen.lookup': 'Look Up', 'home.lookup': 'Look Up (home)', 
    'lookup.search': 'Look Up: search the web', 'lookup.web_anyway': 'Look Up: search the web anyway', 'lookup.save': 'Look Up: Save to Vault',
    'lookup.quick': 'Look Up: open in Quick Chart', 'lookup.pick_name': 'Look Up: pick a name', 'lookup.pick_date': 'Look Up: pick a date',
    'lookup.clarify': 'Look Up: add a detail and search again', 'lookup.others': 'Look Up: open Others With This Name', 'lookup.past_open': 'Look Up: open a past search',
    'lookup.past_remove': 'Look Up: remove a past search', 'lookup.photo': 'Look Up: the picture opened or closed', 'lookup.ask': 'Look Up: Ask a Question',
    'lookup.one_word': 'Look Up: with 0 or with the day', 'lookup.sources': 'Look Up: Sources and Notes', 'lookup.vault': 'Look Up: Already in Your Vault',
    'lookup.also': 'Look Up: open another result', 'lookup.fresh': 'Look Up: Search Again on a saved answer',
    'lookup.social': 'Look Up: Search Social Media for birthday posts', 'lookup.proof': 'Look Up: See the Proof', 'lookup.year_back': 'Look Up: Check one more year',
    'lookup.stop': 'Look Up: Stop',
    'lookup.name_typed': 'Look Up: type a name on the chart', 'lookup.put_back': 'Look Up: Put Back the name found', 'lookup.full_screen': 'Look Up: chart full screen', 'lookup.meaning': 'Look Up: tap a number for its meaning',
  };

  function install(A) {
    const { routes, h, fill, api, toast, count, go, render, pageTop, drawnChart, chartPng, chartTaps, fullChart, dropPicks, holdButton, findTop, overlay, overlayGone } = A;
    const whenOf = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) + ', ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); };
    const money = (usd) => { const c = Math.round(usd * 100); return usd < 0.005 ? 'under a cent' : c === 1 ? '1 cent' : usd < 1 ? `${c} cents` : `$${usd.toFixed(2)}`; };
    const postJson = (url, body) => api(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    // Stop (owner 2026-12-29): everything sent off from here carries a name (`run`), and its Stop button hands that name
    // back. The server's answer to the thing itself says how it ended; this only asks. `late` = it had just finished.
    const runId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    function stopButton(what, run, { asked, late } = {}) {
      const $t = h('span', {}, 'Stop');
      const $b = h('button', { type: 'button', class: 'lk-stop', 'aria-label': `Stop: ${what}`,
        onmousedown: (e) => e.preventDefault(), // the cursor stays in the box: the next name can be typed on
        onclick: async () => {
          count('lookup.stop');
          $b.disabled = true; $t.textContent = 'Stopping…';
          if (asked) asked(true);
          try { const r = await postJson('/api/lookup/stop', { run: run() }); if (!r.stopping && late) late(); }
          catch (err) { $b.disabled = false; $t.textContent = 'Stop'; if (asked) asked(false); toast(err.message, true); }
        } }, h('span', { class: 'lk-ring', 'aria-hidden': 'true' }), $t);
      return $b;
    }
    const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const partialDate = (s) => { const md = /^(\d{2})-(\d{2})$/.exec(s || ''); if (md) return `${MON[+md[1] - 1]} ${+md[2]} (year not found)`; const m = /^(\d{4})(?:-(\d{2}))?$/.exec(s || ''); return m ? (m[2] ? `${MON[+m[2] - 1]} ${m[1]}` : m[1]) : ''; };
    const longDate = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? `${MON[+m[2] - 1]} ${+m[3]}, ${m[1]}` : ''; };
    const cell = (img) => h('a', { class: 'cell', href: `#/chart/${img.id}` }, img.has_file ? h('img', { class: 'thumb', src: `/thumb/${img.id}`, loading: 'lazy', alt: img.title || '' }) : h('div', { class: 'nofile' }, 'no picture'), h('div', { class: 'label' }, img.title || img.filename));

    // One person found: who, the boxes (name, day, month, year) prefilled, the chart drawn from them and
    // redrawn on every change, the sources, Save to Vault.
    // The octave of a day: its digits summed to one, plus 9 (the 5th -> 14). The owner's way of charting ONE word
    // (CLAUDE.md, "Birth name vs known name"): "Ozempic 0" and "Ozempic 14". Same sum as dayOctave in app.js.
    const octave = (day) => { let d = Number(day); if (!(d >= 1 && d <= 31)) return null; while (d > 9) d = String(d).split('').reduce((a, c) => a + Number(c), 0); return d + 9; };
    const oneWord = (n) => /^\p{L}[^\s]*$/u.test(n);
    const KIND = {
      person: { name: 'Birth name', date: 'Born' }, business: { name: 'Registered name', date: 'Registered' }, product: { name: 'Product name', date: 'Released' },
      event: { name: 'Event name', date: 'Happened' }, country: { name: 'Official name', date: 'Founded' },
    };
    // A sheet from the bottom: the choices behind a row (layout A, owner 2026-12-22).
    function openSheet(title, build) {
      const bg = h('div', { class: 'sheet-bg', onclick: (e) => { if (e.target === bg) close(); } });
      const close = () => { bg.remove(); overlayGone(bg); };
      bg.append(h('div', { class: 'sheet lk-sheet' }, h('h3', {}, title), ...build(close), h('button', { type: 'button', class: 'lk-close', onclick: close }, 'Close')));
      document.body.append(bg); overlay(bg, close);
    }
    const factRow = (onclick) => {
      const $l = h('span', { class: 'lk-l' }), $v = h('b', {}), $n = h('span', { class: 'lk-n' });
      return { el: h('button', { type: 'button', class: 'lk-fact', onclick }, h('span', { class: 'lk-t' }, $l, $v), $n, h('span', { class: 'lk-go', 'aria-hidden': 'true' }, '›')),
        set: (l, v, n) => { $l.textContent = l; $v.textContent = v; $n.textContent = n || ''; } };
    };
    const optRow = (on, title, sub, onclick) => h('button', { type: 'button', class: `lk-opt${on ? ' on' : ''}`, 'aria-pressed': String(!!on), onclick },
      h('span', { class: 'lk-dot', 'aria-hidden': 'true' }), h('span', { class: 'lk-t' }, h('b', {}, title), sub ? h('span', { class: 'lk-l' }, sub) : null));

    // How a birthday found on social media was proven (owner's design A, 2026-12-24, .brain/mockups/birthday-proof.html): how
    // sure the day and the year are, then every wish with who, when, their words and the post. The counts come from the
    // server (`sureOf`); times are shown in US Pacific, the clock the day was judged by.
    const plural = (n, one, many) => `${n} ${n === 1 ? one : many || `${one}s`}`;
    const backYear = (c) => { const now = new Date(), y = now.getFullYear(), md = c.date.slice(-5), last = `${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}` >= md ? y : y - 1;
      const seen = [...c.sure.day.years, ...(c.back || []).map((b) => b.year)]; return (seen.length ? Math.min(...seen) : last) - 1; };
    const sureTag = (level) => h('span', { class: `lk-sure${level === 'Strong' || level === 'Confirmed' ? ' ok' : ''}` }, level || 'Missing');
    function proofCard(c, open) {
      const s = c.sure, md = c.date.slice(-5), [y] = c.date.length === 10 ? c.date.split('-') : [''];
      const line = (title, sub, level) => h('div', { class: 'lk-proof' }, h('span', { class: 'lk-t' }, h('b', {}, title), h('span', { class: 'lk-l' }, sub)), sureTag(level));
      const row = factRow(open); row.set('Every post, linked', 'See the Proof', '');
      return h('div', { class: 'stack lk-names' }, h('div', { class: 'slabel' }, h('b', {}, 'How We Got This Date')),
        line(`Day: ${MON[+md.slice(0, 2) - 1]} ${+md.slice(3)}`, s.day.people ? `${plural(s.day.people, 'person', 'people')}, ${plural(s.day.posts, 'post')}, ${s.day.years.length > 1 ? `in ${s.day.years.slice(0, -1).join(', ')} and ${s.day.years.slice(-1)}` : `all in ${s.day.years[0]}`}` : 'No wish written on the day itself', s.day.level),
        line(`Year: ${y || 'Not Found'}`, !y ? 'Nobody said an age' : `${s.year.people ? `${plural(s.year.people, 'person', 'people')} said the age` : 'No age quoted'}${s.year.other.length ? `, but another number gives ${s.year.other.join(' or ')}` : ''}`, s.year.level), row.el);
    }
    const when = (ms) => new Date(ms).toLocaleString('en-US', { timeZone: 'America/Los_Angeles', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
    function proofSheet(c, readText, again) {
      const wish = (l, label) => h('div', { class: `lk-wish${label ? ' key' : ''}` }, h('span', { class: 'lk-l' }, `${when(l.ms)}${label ? ` · ${label}` : ''}`), h('div', {}, `“${l.text}”`),
        l.age ? h('b', {}, `${l.born + l.age} − ${l.age} = ${l.born}`) : null, h('span', { class: 'lk-l' }, `${l.by} on ${l.site} · `, h('a', { href: l.url, target: '_blank', rel: 'noopener noreferrer' }, 'See the Post')));
      const years = [...new Set(c.proof.map((l) => l.year || new Date(l.ms).getUTCFullYear()))].sort();
      const part = (y) => {
        const all = c.proof.filter((l) => (l.year || new Date(l.ms).getUTCFullYear()) === y), first = all.find((l) => l.year), key = all.filter((l) => l === first || l.age), rest = all.filter((l) => !key.includes(l));
        return [h('div', { class: 'slabel' }, h('b', {}, `Written in ${y}`)), ...key.map((l) => wish(l, [l === first ? 'First Wish' : '', l.age ? 'Gives the Year' : ''].filter(Boolean).join(' · '))),
          rest.length ? h('details', { class: 'lk-more' }, h('summary', {}, `${rest.length} More ${rest.length === 1 ? 'Wish' : 'Wishes'}`), ...rest.map((l) => wish(l, ''))) : null];
      };
      const rd = c.read || {}, note = (t) => h('div', { class: 'lk-note' }, t);
      return [h('b', { class: 'lk-when' }, longDate(c.date) || partialDate(c.date)), c.note ? note(c.note.replace(/ ?\(lines? [\d, and]+\)/gi, '').replace(/\blines? \d+(?:(?:, | and )\d+)*/gi, (m) => (/^L/.test(m) ? 'One wish' : 'one wish'))) : null, ...years.flatMap(part),
        h('div', { class: 'slabel' }, h('b', {}, 'What Was Searched')), note(`${readText}${rd.opened ? ` · ${plural(rd.comments, 'comment')} on ${plural(rd.opened, 'birthday post')}` : ''}`),
        ...(c.back || []).map((b) => note(`${b.year}: ${b.reached ? `${plural(b.posts, 'post')} listed, ${plural(b.comments, 'comment')} read` : 'Instagram did not reach back that far'}, ${plural(b.x, 'X post')}. ${b.found ? `Found ${plural(b.found, 'wish', 'wishes')}.` : 'Nothing about their birthday.'}`)),
        note(`Cost: ${money(c.usd || 0)}`), h('div', { class: 'slabel' }, h('b', {}, 'What the Labels Mean')),
        note('Confirmed: two different years agree. Strong: three or more people (for the day, on two or more posts). Likely: two people, or many on one post. Check It: one person, or numbers that disagree. Times are US Pacific.'),
        h('button', { type: 'button', class: 'btn btn-block lk-close', onclick: again }, 'Search It All Again · 5 to 30¢')].filter(Boolean);
    }

    // One result (layout A of .brain/mockups/lookup-result.html, owner 2026-12-22: "massive blobs of text ... less cluttered,
    // but you also need to be showing all of the relevant information"): who, the chart, then ONE row each for the name,
    // the date and the sources and notes; a tap opens the choices. The name is a box right above the chart (owner 2026-12-29,
    // "edit what's on the name line right there"); the date's typing boxes sit behind Fix the Date.
    function personCard(p, r) {
      const words = KIND[p.kind] || KIND.person, person = !KIND[p.kind] || p.kind === 'person', biz = p.kind === 'business';
      const dates = p.dates || [], changes = p.name_changes || [];
      const plain = (x) => String(x).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
      // Every name to chart, the main answer first; the name they go by is one of them (it has its own chart).
      const names = (p.names || []).slice();
      if (p.known_as && !names.some((n) => plain(n.chart) === plain(p.known_as))) names.push({ chart: p.known_as, what: person ? (p.birth_name ? 'Known as' : 'Known as (birth name not found)') : 'Goes by' });
      // An older kept search can have its date only in the list: the boxes follow the first full date, else the parts.
      const full = p.birth_date || (dates.find((d) => !d.partial) || {}).date || '';
      const bday = full ? '' : (dates.find((d) => d.no_year) || {}).date || '';
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(full), md = /^(\d{2})-(\d{2})$/.exec(bday);
      const box = (ph, value) => h('input', { type: 'text', inputmode: 'numeric', placeholder: ph, 'aria-label': ph, autocomplete: 'off', value, maxlength: ph === 'year' ? 4 : 2 });
      const $day = box('day', m ? String(+m[3]) : md ? String(+md[2]) : ''), $month = box('month', m ? String(+m[2]) : md ? String(+md[1]) : ''), $year = box('year', m ? m[1] : '');
      const $name = h('input', { type: 'text', placeholder: 'Type a name', 'aria-label': 'Name on the chart', autocomplete: 'off', autocapitalize: 'words', spellcheck: 'false', enterkeyhint: 'done' });
      const $chart = h('div', { class: 'nscope-box' }), $chips = h('div', { class: 'lk-chips' }), $names = h('div', { class: 'stack lk-names' });
      let svg = null, pick = names[0] || null, withDay = false; // pick = the name chosen (null = typed by hand)
      let found = null; // the last name chosen and how it was written in the box: what Put Back returns to
      const inp = () => ({ day: $day.value, month: $month.value, year: $year.value, name: $name.value });
      const put = () => { if (!pick) return; const w = pick.chart; $name.value = oneWord(w) ? `${w} ${withDay && octave($day.value) ? octave($day.value) : 0}` : w; found = { pick, text: $name.value }; };
      const boxesAre = (d) => { const [y, mo, dd] = d.no_year ? [null, ...d.date.split('-')] : d.date.split('-'); return (!y || y === $year.value.trim()) && (!mo || +mo === +$month.value) && (!dd || +dd === +$day.value); };
      const chosen = () => { const f = dates.filter((d) => !d.partial && boxesAre(d)); return f.length ? f : dates.filter((d) => d.partial && boxesAre(d)); };
      const dateText = () => {
        const d = +$day.value, mo = MON[+$month.value - 1], y = $year.value.trim();
        return d && mo && y ? `${mo} ${d}, ${y}` : d && mo ? `${mo} ${d} (year not found)` : mo && y ? `${mo} ${y} (day not found)` : y ? `${y} (day not found)` : 'Not found';
      };
      const site = (it) => (it.from ? it.from.site : '');
      const plainDates = (t) => String(t || '').replace(/\b\d{4}-\d{2}-\d{2}\b/g, (d) => longDate(d) || d); // "2018-02-01" inside a sentence
      const nameSub = (n) => [plainDates(n.what), n.ending ? (n.with ? `with “${n.ending}”, as registered` : `without “${n.ending}”, the course leaves it out`) : '',
        n.long ? 'over 34 letters: the course uses the shorter name' : '', oneWord(n.chart) ? 'one word: with 0 and with the day' : '', site(n)].filter(Boolean).join(' · ');
      const setName = (n) => { count('lookup.pick_name'); pick = n; withDay = false; put(); fresh(); draw(); };
      const setDate = (d) => {
        count('lookup.pick_date'); const [y, mo, dd] = d.no_year ? ['', ...d.date.split('-')] : d.date.split('-');
        // A part of a date fills its own boxes only, so a birthday from one page and a year from another go together.
        if (dd) $day.value = String(+dd); if (mo) $month.value = String(+mo); if (y) $year.value = y;
        put(); fresh(); draw();
      };
      const icon = (d) => { const el = h('span', { class: 'lk-ic', 'aria-hidden': 'true' }); el.innerHTML = `<svg viewBox="0 0 24 24">${d}</svg>`; return el; };
      const link = (onclick) => h('button', { type: 'button', class: 'linkbtn', onmousedown: (e) => e.preventDefault(), onclick });
      const $back = link(() => { count('lookup.put_back'); pick = found.pick; put(); fresh(); draw(); });
      // What the name is and how many were found: the bottom of the name box, one tap target the width of the box (owner
      // 2026-12-30: a long line here pushed "4 Names Found" off the screen). The keyboard goes away first: it covers the sheet.
      const $whatL = h('span', { class: 'lk-l' }), $whatN = h('span', { class: 'lk-n' });
      const $what = h('button', { type: 'button', class: 'lk-namewhat', onclick: () => { $name.blur(); openSheet('Which Name?', (close) => names.map((n) => optRow(n === pick, n.chart, nameSub(n), () => { close(); setName(n); }))); } },
        $whatL, $whatN, h('span', { class: 'lk-go', 'aria-hidden': 'true' }, '›'));
      const $foot = h('div', { class: 'lk-namefoot' }, $back, $what);
      // The pencil puts the cursor in the box; while typing it is a × that empties it. mousedown is stopped so the keyboard stays.
      const $edit = h('button', { type: 'button', class: 'lk-edit', 'aria-label': 'Edit the name', onmousedown: (e) => e.preventDefault(), onclick: () => {
        if (document.activeElement !== $name) { $name.focus(); $name.setSelectionRange($name.value.length, $name.value.length); return; }
        $name.value = ''; typed();
      } }, icon('<path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/>'), icon('<path d="M6 6l12 12M18 6L6 18"/>'));
      const $nameBox = h('div', { class: 'lk-name' }, h('span', { class: 'lk-l' }, 'Name on the Chart'), h('div', { class: 'lk-namebox' }, h('div', { class: 'lk-namein' }, $name, $edit), $foot));
      const $full = h('button', { type: 'button', class: 'lk-full', 'aria-label': 'Full screen', title: 'Full screen', onclick: () => { count('lookup.full_screen'); fullChart(inp(), 'lookup'); } }, icon('<path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/>'));
      chartTaps($chart, () => ({ svg, inp: inp() }), 'lookup');
      const dateRow = factRow(() => { if (!dates.length) return fix(true); openSheet('Which Date?', (close) => { const on = chosen(); return dates.map((d) => optRow(on.includes(d), longDate(d.date) || partialDate(d.date),
        [d.what, d.partial ? (d.no_year ? 'fills in the day and month' : 'fills in only this part') : '', site(d)].filter(Boolean).join(' · '), () => { close(); setDate(d); })); }); });
      const draw = () => {
        dropPicks(svg); svg = drawnChart(inp()); fill($chart, svg);
        const day = octave($day.value);
        const chip = (label, on, run) => h('button', { type: 'button', class: `chip${on ? ' active' : ''}`, 'aria-pressed': String(on), onclick: run }, label);
        const one = pick && oneWord(pick.chart);
        $chips.classList.toggle('hidden', !one);
        fill($chips, ...(one ? [chip(`${pick.chart} 0`, !withDay || !day, () => { count('lookup.one_word'); withDay = false; put(); fresh(); draw(); }),
          day ? chip(`${pick.chart} ${day}`, withDay, () => { count('lookup.one_word'); withDay = true; put(); fresh(); draw(); }) : null] : []));
        // Found by the search: what this name is. Typed by hand: Put Back takes that place. A married woman's names are listed under the chart.
        const back = !pick && !!found, several = names.length > 1 && !changes.length, what = pick && !changes.length ? plainDates((pick.what || words.name).replace(/ \(.*/, '')) : '';
        $back.classList.toggle('hidden', !back); if (back) $back.textContent = `Put Back “${found.text}”`;
        $whatL.textContent = what; $whatN.textContent = several ? `${names.length} names` : '';
        $what.disabled = !several; $what.classList.toggle('hidden', !what && !several);
        $foot.classList.toggle('hidden', !back && !what && !several);
        const on = chosen();
        dateRow.set(person ? 'Born' : on.length ? on[0].what || words.date : dates.length ? 'Typed by hand' : words.date, dateText(), dates.length > 1 ? `${dates.length} dates` : '');
        // Her names stay in sight (owner 2026-12-19): birth name, married names, the name she goes by, one line each.
        if (changes.length) fill($names, ...names.map((n) => { const c = changes.find((x) => plain(x.name) === plain(n.chart));
          return optRow(n === pick, n.chart, c ? c.what : n.what, () => setName(n)); }), p.name_story ? h('div', { class: 'muted small' }, p.name_story) : null);
      };
      const $fields = h('div', { class: 'stack hidden' }, h('div', { class: 'row lookup-fields' }, $day, $month, $year));
      const $fix = h('button', { type: 'button', class: 'btn', onclick: () => fix($fields.classList.contains('hidden')) }, 'Fix the Date');
      const fix = (open) => { $fields.classList.toggle('hidden', !open); $fix.textContent = open ? 'Hide the Boxes' : 'Fix the Date'; if (open) { (!$day.value || $year.value ? $day : $year).focus({ preventScroll: true }); $fields.scrollIntoView({ block: 'center', behavior: 'smooth' }); } };
      let counted = false;
      const typed = () => {
        if (!counted) { counted = true; count('lookup.name_typed'); }
        pick = found && $name.value === found.text ? found.pick : null; fresh(); draw();
      };
      $name.addEventListener('input', typed);
      $name.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $name.blur(); } });
      // While the phone's keyboard is up, the name box goes to the top and the chart shrinks into what is left above the
      // keyboard, so it is seen changing letter by letter. No keyboard (a laptop, or it was closed): nothing moves.
      const vv = window.visualViewport;
      const room = () => {
        const up = document.activeElement === $name && vv && vv.scale < 1.05 && matchMedia('(pointer: coarse)').matches && vv.height < screen.height * 0.72;
        $chart.classList.toggle('lk-typing', !!up);
        if (!up) return;
        $chart.style.setProperty('--lk-h', `${Math.max(180, Math.floor(vv.height - ($chart.getBoundingClientRect().top - $nameBox.getBoundingClientRect().top) - 28))}px`);
        $nameBox.scrollIntoView({ block: 'start' });
      };
      $name.addEventListener('focus', () => { $edit.classList.add('x'); $edit.setAttribute('aria-label', 'Clear the name'); if (vv) vv.addEventListener('resize', room); room(); });
      // The chart grows back a moment later, so a tap on a button under it still lands on that button.
      $name.addEventListener('blur', () => { $edit.classList.remove('x'); $edit.setAttribute('aria-label', 'Edit the name'); setTimeout(() => { if (document.activeElement === $name) return; if (vv) vv.removeEventListener('resize', room); room(); }, 350); });
      $day.addEventListener('input', put);
      for (const el of [$day, $month, $year]) el.addEventListener('input', () => { fresh(); draw(); });
      const $save = h('button', { type: 'button', class: 'btn-primary btn-block' }, 'Save to Vault');
      // Each name and date is its own chart: once one is saved, another one picked or typed makes the button save
      // again (same name under the picture = the same person).
      const fresh = () => { if ($save.onclick !== saveIt) { $save.onclick = saveIt; $save.textContent = 'Save to Vault'; } };
      const saveIt = async () => {
        const name = $name.value.trim();
        if (!name) { toast('Type a name first.', true); $name.focus(); return; }
        const d = Number($day.value), mo = Number($month.value), y = Number($year.value);
        // No birth date found is fine (owner 2026-11-10): the chart is saved with the name line only.
        // A half-typed date is still refused, so a wrong date never gets saved by accident.
        const noDate = !$day.value.trim() && !$month.value.trim() && !$year.value.trim();
        if (!noDate && !(d >= 1 && d <= 31 && mo >= 1 && mo <= 12 && y >= 1000)) { toast(ev ? 'Fill in the whole date it happened, or clear all three boxes to save the name only.' : 'Fill in the whole birth date, or clear all three boxes to save the name only.', true); return; }
        count('lookup.save');
        $save.disabled = true; $save.textContent = 'Saving…';
        try {
          const date = noDate ? '' : `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
          const png = await chartPng(svg);
          const title = p.known_as && p.known_as !== name ? p.known_as : '';
          // The picture shown here goes with the chart (owner 2026-12-23: saved to the vault, "there is no more picture").
          const photoId = ((p.photo && /\/api\/photos\/([\w-]+)\.jpg$/.exec(p.photo.url)) || [])[1] || '';
          const r = await api(`/api/quick/save?name=${encodeURIComponent(name)}&date=${date}${title ? `&title=${encodeURIComponent(title)}` : ''}${photoId ? `&photo=${photoId}` : ''}`, { method: 'PUT', headers: { 'content-type': 'image/png' }, body: png });
          toast(`Saved “${title || name}” to the vault`);
          // The chart opens OVER this screen, which stays drawn underneath: the button must not stay
          // "Saving…" (owner 2026-11-07). It now opens the saved chart; a second tap never saves twice.
          $save.disabled = false; $save.textContent = 'Saved ✓ Open the Chart';
          $save.onclick = () => go(`#/chart/${r.id}?sheet=1`);
          go(`#/chart/${r.id}?sheet=1`);
        } catch (err) { toast(err.message, true); $save.disabled = false; $save.textContent = 'Save to Vault'; }
      };
      $save.onclick = saveIt;
      const $quick = h('button', { type: 'button', class: 'btn', onclick: () => {
        count('lookup.quick');
        try { localStorage.setItem('quickDraft', JSON.stringify(inp())); } catch {}
        go('#/quick');
      } }, 'Quick Chart');
      // Their picture (owner 2026-12-10, server/lookup-photos.js): a square beside the name, a tap shows it whole with
      // who took it, a tap closes it. A business shows its logo whole on white. No picture found: no square at all.
      const ph = p.photo;
      const $thumb = ph ? h('button', { type: 'button', class: 'pthumb lookup-photo hidden' + (biz ? ' logo' : ''), 'aria-label': 'Show the picture' }) : null;
      const $big = ph ? h('div', { class: 'pbig hidden' + (biz ? ' logo' : '') }) : null;
      if (ph) {
        const $img = h('img', { src: ph.url, alt: p.known_as || 'Picture', decoding: 'async' });
        $img.onerror = () => { $thumb.remove(); $big.remove(); };
        $img.onload = () => $thumb.classList.remove('hidden');
        fill($thumb, $img);
        const credit = ph.web ? h('div', { class: 'muted small pcredit' }, 'Picture from the web: ', h('a', { href: ph.page, target: '_blank', rel: 'noopener noreferrer' }, ph.site || 'its page'), ' · may not be them') : h('div', { class: 'muted small pcredit' }, 'Picture: ', ph.credit ? `${ph.credit} · ` : '',
          ph.license_url ? h('a', { href: ph.license_url, target: '_blank', rel: 'noopener noreferrer' }, ph.license) : ph.license, ' · ',
          h('a', { href: ph.page, target: '_blank', rel: 'noopener noreferrer' }, 'Wikimedia Commons'));
        $thumb.onclick = () => {
          count('lookup.photo');
          if (!$big.children.length) fill($big, h('img', { src: ph.url, alt: p.known_as || 'Picture', onclick: () => $thumb.click() }), credit);
          const open = $big.classList.toggle('hidden') === false;
          $thumb.classList.toggle('on', open); $thumb.setAttribute('aria-label', open ? 'Hide the picture' : 'Show the picture');
        };
      }
      // Everything that is reading, not choosing, sits behind one row: how it matched, doubts, the register, the pages.
      const srcs = p.sources || [], maybe = p.match === 'maybe', other = p.match === 'same_name';
      const infoRow = factRow(() => { count('lookup.sources'); openSheet('Sources and Notes', () => [
        ...[[maybe ? 'Why it might be the one' : other ? 'Why it is probably not' : 'Why this one', p.match_why], ['Names', p.name_story], ['Good to know', p.note], ['Recorded in', biz ? p.register : ''],
          ['About the search', r && r.note !== p.note ? r.note : '']].filter(([, t]) => t).map(([l, t]) => h('div', { class: 'lk-note' }, h('span', { class: 'lk-l' }, l), h('div', {}, t))),
        ...srcs.map((x) => h('a', { class: 'lk-src', href: x.url, target: '_blank', rel: 'noopener noreferrer' }, h('b', {}, x.site), x.title ? h('span', { class: 'lk-l' }, x.title) : null)),
        srcs.length ? null : h('p', { class: 'muted' }, 'No page was given for this one. Check it before saving.')].filter(Boolean)); });
      infoRow.set('Sources and notes', other ? 'Probably someone else' : maybe ? 'Might not be the right one' : p.sure ? 'The sources agree' : !srcs.length ? 'No source given' : 'Check before saving', srcs.length ? `${srcs.length} page${srcs.length === 1 ? '' : 's'}` : '');
      const have = p.vault || [];
      const vaultRow = have.length ? factRow(() => { count('lookup.vault'); openSheet('Already in Your Vault', (close) => [h('div', { class: 'grid' }, ...have.map((i) => { const c = cell(i); c.addEventListener('click', (e) => { e.preventDefault(); close(); go(c.getAttribute('href')); }); return c; }))]); }) : null;
      if (vaultRow) vaultRow.set('Same date or name', 'Already in Your Vault', `${have.length} chart${have.length === 1 ? '' : 's'}`);
      // Birthday posts on social media (owner 2026-12-24, server/social.js): only while no full date is known. The app finds
      // their accounts itself ("I'm never gonna want to go hunt down a person's Instagram handle"); the box for a name shows
      // only after a search that found no account. It runs in the background; the screen asks every few seconds.
      const chk = p.social, idx = r ? r.people.indexOf(p) : -1;
      let $ig = null;
      if (person && !other && r && r.id && idx >= 0 && (chk || !full)) {
        const $h = chk && !chk.handle ? h('input', { type: 'text', placeholder: 'Their Instagram name, if you know it', 'aria-label': 'Their Instagram name', autocomplete: 'off', autocapitalize: 'none', spellcheck: 'false', maxlength: 60 }) : null;
        const rd = chk ? chk.read || {} : {};
        const readText = chk ? [chk.handle ? `Instagram @${chk.handle}: ${plural(rd.instagram || 0, 'post')}, ${rd.tagged || 0} that tag them` : 'Instagram: no account found', `X: ${plural(rd.x || 0, 'post')}`, rd.facebook == null ? '' : `Facebook: ${rd.facebook} posts`].filter(Boolean).join(' · ') : '';
        const shown = chk && chk.date && chk.sure, back = shown ? backYear(chk) : 0;
        const $say = shown ? h('div', { class: 'stack' }, proofCard(chk, () => { count('lookup.proof'); openSheet('How We Got This Date', (close) => proofSheet(chk, readText, () => { close(); run(); })); }),
            chk.failed ? h('div', { class: 'err small' }, chk.failed.join(' ')) : null)
          : h('div', { class: chk ? 'lk-note' : 'lk-l' }, chk ? h('span', { class: 'lk-l' }, `Social media · ${money(chk.usd || 0)}`) : null,
          chk ? h('div', {}, chk.date ? `${longDate(chk.date) || partialDate(chk.date)}: ${chk.what}.${chk.weak ? ' Check it: could be a day off.' : ''} ` : '', chk.note || '', chk.url ? ' ' : '', chk.url ? h('a', { href: chk.url, target: '_blank', rel: 'noopener noreferrer' }, 'See the post') : null)
            : 'Finds their Instagram, then reads Instagram, X and Facebook for birthday wishes. 5 to 30 cents.',
          chk ? h('div', { class: 'lk-l' }, readText) : null, chk && chk.failed ? h('div', { class: 'err small' }, chk.failed.join(' ')) : null);
        const label = shown ? `Check ${back} Too · Up to 60¢` : chk ? 'Search Social Media Again' : 'Search Social Media for Birthday Posts';
        const $run = h('button', { type: 'button', class: 'btn btn-block', onclick: () => run(shown ? 'back' : '') }, label);
        let hunt = '';
        const $busy = h('div', { class: 'lk-busy hidden' });
        const working = (text) => { $run.classList.toggle('hidden', !!text); $busy.classList.toggle('hidden', !text); fill($busy, ...(text ? [h('span', { class: 'lk-t' }, h('b', {}, text), h('span', { class: 'lk-l' }, '1 to 3 min')), stopButton(text, () => hunt)] : [])); };
        const fail = (text) => { working(''); $say.className = 'err small'; $say.textContent = text; };
        const run = async (mode) => {
          count(mode === 'back' ? 'lookup.year_back' : 'lookup.social');
          hunt = runId();
          working(mode === 'back' ? `Checking ${back}…` : 'Searching social media…');
          const url = `/api/lookups/${r.id}/social`;
          try { const st = await postJson(url, { person: idx, handle: $h ? $h.value.trim() : '', back: mode === 'back', run: hunt }); if (st.run) hunt = st.run; } catch (err) { if (!err.network) return fail(`Did not work: ${err.message}`); }
          for (let i = 0; i < 75 && $run.isConnected; i++) {
            await new Promise((res) => setTimeout(res, 4000));
            let out = null;
            try { out = await api(`${url}?person=${idx}`); } catch (err) { if (!err.network) return fail(`Did not work: ${err.message}`); }
            if (!out || out.running) continue;
            if (out.stopped) { working(''); toast('Stopped'); return; }
            if (out.error) return fail(`Did not work: ${out.error}`);
            Object.assign(p, out.person);
            if (out.warning) toast(out.warning.text);
            const b1 = mode === 'back' && p.social && (p.social.back || []).slice(-1)[0];
            toast(b1 ? (b1.found ? `Found ${b1.found} more in ${b1.year}` : `Nothing about it in ${b1.year}`) : p.social && p.social.date ? 'Found a birthday on social media' : 'No birthday found on social media');
            if (r.redraw) r.redraw(p);
            return;
          }
          if ($run.isConnected) fail('Still running. Open this search again from Past Searches in a minute.');
        };
        $ig = h('div', { class: 'stack lk-ig' }, $say, $h ? h('div', { class: 'row lookup-fields' }, $h) : null, $run, $busy);
        if (r.autoIg === p) { r.autoIg = null; setTimeout(() => run(), 0); }
      }
      put(); draw();
      if ($day.value && !$year.value) { $fields.classList.remove('hidden'); $fix.textContent = 'Hide the Boxes'; } // only the year is missing: its box is ready
      return h('div', { class: 'card lookup-card' },
        h('div', { class: 'lookup-head' }, $thumb, h('div', { class: 'lookup-headtext' }, h('h2', { class: 'lookup-who' }, p.known_as || p.birth_name), p.who ? h('div', { class: 'lk-who' }, p.who) : null),
          maybe || other ? h('span', { class: 'lk-pill' }, maybe ? 'Maybe' : 'Same name') : null),
        $big, $nameBox, $chips, h('div', { class: 'lk-chart' }, $chart, $full), changes.length ? $names : null, dateRow.el, $fields, $ig, infoRow.el, vaultRow ? vaultRow.el : null, $save, h('div', { class: 'lk-two' }, $quick, $fix));
    }

    routes.lookup = function lookupView(_, query) {
      count('screen.lookup');
      const $q = h('input', { type: 'text', placeholder: 'Person, company, product…', autocomplete: 'off', enterkeyhint: 'search', maxlength: 200, value: query && query.get('q') ? query.get('q') : '' });
      const $go = h('button', { type: 'button', class: 'btn-primary', onclick: () => send(false) }, 'Search');
      const $out = h('div', { class: 'stack' });
      // Rapid fire (owner 2026-12-10, "type in one person's name and then immediately ... another"): every search is
      // its own card, newest on top; the box empties at once for the next name while the earlier ones still search.
      const $running = h('p', { class: 'muted small hidden', style: 'margin:4px 0 0' });
      let searched = false, running = 0;
      const tally = (d) => { running += d; $running.textContent = `${running} searches running`; $running.classList.toggle('hidden', running < 2); };
      // One box under the results, two buttons (owner's layout A, 2026-12-22). Ask a Question (owner 2026-12-13): about what
      // was found, the answer kept with the search. Search Again ("I will click what's correct or clarify", 2026-11-14): the
      // same words plus the detail typed, or just the same words again; always a new, paid search.
      const moreBox = (r) => {
        const canAsk = r.id && r.people.length;
        const bubble = (a) => [h('div', { class: 'lookup-q' }, a.q),
          h('div', { class: 'lookup-a' }, h('div', { class: 'lookup-atext' }, a.a),
            h('div', { class: 'muted small' }, ...(a.sources || []).flatMap((s, i) => [i ? ' · ' : 'Found on ', h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.site)]),
              (a.sources || []).length ? ' · ' : '', money(a.usd || 0)))];
        const $list = h('div', { class: 'stack' }, ...(r.asks || []).flatMap(bubble));
        const $in = h('input', { type: 'text', placeholder: canAsk ? 'Ask, or add a detail…' : 'Add a detail…', autocomplete: 'off', enterkeyhint: 'done', maxlength: 300 });
        const ask = async () => {
          const q = $in.value.trim();
          if (!q) { toast('Type a question first.', true); $in.focus(); return; }
          count('lookup.ask');
          $in.value = '';
          const $q = h('div', { class: 'lookup-q' }, q), run = runId(), $wait = h('div', { class: 'lookup-a lk-wait muted' }, h('span', {}, 'Looking into it… 5 to 30 s'), stopButton(q, () => run));
          $list.append($q, $wait);
          try {
            const a = await postJson(`/api/lookups/${r.id}/ask`, { question: q, run });
            if (a.stopped) { $q.remove(); $wait.remove(); if (!$in.value) $in.value = q; toast('Stopped'); return; } // the words go back in the box
            $q.remove(); $wait.replaceWith(...bubble(a));
            r.asks = [...(r.asks || []), a];
            if (a.warning) toast(a.warning.text);
          } catch (err) { $wait.className = 'lookup-a err'; $wait.textContent = `Did not work: ${err.message}`; }
        };
        const again = () => { const d = $in.value.trim(); count('lookup.clarify'); send(true, true, (d ? `${r.query}. ${d}` : r.query).slice(0, 200), null, r.id || true); window.scrollTo({ top: 0, behavior: 'smooth' }); };
        return h('div', { class: 'card stack lookup-ask' }, $list, $in,
          h('div', { class: canAsk ? 'lk-two' : 'stack' }, canAsk ? h('button', { type: 'button', class: 'btn-primary', onclick: ask }, 'Ask') : null, h('button', { type: 'button', class: 'btn', onclick: again }, 'Search Again')),
          h('div', { class: 'lk-l' }, canAsk ? 'Ask: 1 to 5 cents. Search Again: 3 to 20 cents.' : '3 to 20 cents'));
      };
      const bornText = (p) => { const d = (p.dates || []); return longDate(p.birth_date) || partialDate((d.find((x) => x.no_year) || d[0] || {}).date) || (d[0] ? longDate(d[0].date) : '') || 'no date'; };
      // What came back, laid out the same way for a new search and a kept one: the best match as a card, everything else
      // one row each under it (its maker, other people it could be). A tap brings that one up into the card.
      const showResult = (r, $box) => {
        const main = r.people.filter((p) => p.match !== 'same_name'), others = r.people.filter((p) => p.match === 'same_name');
        const cards = new Map(), $slot = h('div', { class: 'lk-slot' }), $also = h('div', { class: 'stack' });
        let cur = main[0] || null, openOthers = false;
        // A new search with no full birth date goes on to social media right away, once (owner 2026-12-24).
        if (r.reader && !r.past && !r.saved && cur && !cur.social && (!cur.kind || cur.kind === 'person') && !cur.birth_date && !(cur.dates || []).some((d) => !d.partial || (!d.no_year && Number(String(d.date).slice(0, 4)) < 1925)) && !/centur|\bB\.?C\b|\blegend(ary)? figure|\bdied\b/i.test(cur.who || '')) r.autoIg = cur; // nobody wished Saint Nicholas a happy birthday on X
        const row = (p) => h('button', { type: 'button', class: 'lk-row', onclick: () => { count('lookup.also'); cur = p; show(); $slot.scrollIntoView({ block: 'start', behavior: 'smooth' }); } },
          p.photo ? h('span', { class: 'pthumb lk-mini' + (p.kind === 'business' ? ' logo' : '') }, h('img', { src: p.photo.url, alt: '', loading: 'lazy', onerror: (e) => e.target.parentNode.remove() })) : null,
          h('span', { class: 'lk-t' }, h('b', {}, p.known_as || p.birth_name), h('span', { class: 'lk-l' }, [p.related || p.who, bornText(p)].filter(Boolean).join(' · '))), h('span', { class: 'lk-go', 'aria-hidden': 'true' }, '›'));
        const show = () => {
          if (cur && !cards.has(cur)) cards.set(cur, personCard(cur, r));
          fill($slot, cur ? cards.get(cur) : h('div', { class: 'card' }, h('p', { style: 'margin:0' }, others.length ? 'Nobody matched everything you said.' : r.note || 'Nothing found. Try saying it another way.')));
          const rest = main.filter((p) => p !== cur), same = others.filter((p) => p !== cur);
          // Same name, other person (owner 2026-11-22: "show it on the bottom part"): folded, never mixed in.
          fill($also, rest.length ? h('div', { class: 'slabel' }, h('b', {}, rest.some((p) => !p.related) ? 'Also Found' : 'Goes With It'), h('span', {}, 'Tap to see its chart')) : null, ...rest.map(row),
            same.length ? h('details', { class: 'lookup-others', open: openOthers || !main.length ? '' : null, ontoggle: (e) => { openOthers = e.target.open; if (openOthers) count('lookup.others'); } },
              h('summary', { class: 'slabel' }, h('b', {}, 'Others With This Name'), h('span', {}, `${same.length} · Show or Hide`)), h('div', { class: 'stack' }, ...same.map(row))) : null);
        };
        r.redraw = (p) => { cards.delete(p); show(); };
        show();
        fill($box,
          r.past ? h('div', { class: 'lk-saved' }, h('span', {}, `Saved ${whenOf(r.past.at)}. Free.`), h('button', { type: 'button', class: 'linkbtn', onclick: () => { count('lookup.fresh'); send(true, true, r.query, null, r.id || true); } }, 'Search Again')) : null,
          $slot, $also,
          h('div', { class: 'lk-l' }, [`${r.past ? 'Cost ' : ''}${money(r.usd)}`, `${r.searches} search${r.searches === 1 ? '' : 'es'}`, r.pages ? `${r.pages} page${r.pages === 1 ? '' : 's'} opened` : '', r.spend && !r.past ? `$${r.spend.spent.toFixed(2)} of $${r.spend.cap.toFixed(2)} this month` : ''].filter(Boolean).join(' · ')),
          r.warning ? h('p', { class: 'lookup-warn small' }, r.warning.text) : null,
          moreBox(r),
          r.past && !r.saved ? holdButton('Hold to Remove From Past Searches', async () => {
            try { await api(`/api/lookups/${r.id}`, { method: 'DELETE' }); count('lookup.past_remove'); toast('Removed from Past Searches'); location.replace('#/lookup'); } catch (err) { toast(err.message, true); }
          }, { cls: 'btn-danger btn-block' }) : null);
      };
      // One search's card: the words searched as its title (tap to fold it away), then what came back.
      const runCard = (q) => {
        const $status = h('span', { class: 'lookup-run-status muted small' }, 'Searching…');
        const $arrow = h('span', { class: 'arrow hidden' }, '⌃');
        const $body = h('div', { class: 'stack' });
        const $head = h('button', { type: 'button', class: 'lookup-run-head', 'aria-expanded': 'true', onclick: () => {
          if ($arrow.classList.contains('hidden')) return;
          const fold = !$body.classList.contains('hidden');
          $body.classList.toggle('hidden', fold); $arrow.textContent = fold ? '⌄' : '⌃'; $head.setAttribute('aria-expanded', String(!fold));
        } }, h('span', { class: 'lookup-run-q' }, h('b', {}, `“${q}”`), $status), $arrow);
        const $top = h('div', { class: 'lookup-run-top' }, $head);
        const el = h('div', { class: 'lookup-run stack' }, $top, $body);
        let $stop = null;
        const noStop = () => { if ($stop) $stop.remove(); $stop = null; $top.classList.remove('busy'); };
        const card = { el, $body, stopped: false, lost: false, // lost = the connection dropped, the answer is being fetched from Past Searches
          // Stop sits on the card while it searches; `run` is what the server knows the search by.
          stoppable: (run) => { noStop(); card.stopped = card.lost = false; $top.classList.add('busy');
            $stop = stopButton(q, () => run, { asked: (on) => { card.stopped = on; }, late: () => { if (!$stop || card.lost) return; card.stopped = false; noStop(); $top.classList.add('busy'); $status.textContent = 'It just finished. Opening it…'; } }); $top.append($stop); },
          // Stopped: the same chip, Stop's place taken by Search Again.
          halted: (text, again) => { noStop(); $top.classList.add('busy'); $status.textContent = text; $stop = h('button', { type: 'button', class: 'lk-stop lk-again', onclick: again }, 'Search Again'); $top.append($stop); },
          done: (text) => { noStop(); $status.textContent = text; $head.classList.add('done'); $arrow.classList.remove('hidden'); }, busy: (text) => { $status.textContent = text; $head.classList.remove('done'); $arrow.classList.add('hidden'); $body.classList.remove('hidden'); } };
        return card;
      };
      const same = (a, b) => String(a).replace(/\s+/g, ' ').trim().toLowerCase() === String(b).replace(/\s+/g, ' ').trim().toLowerCase();
      const recover = async (q, t0, card, old) => { // old = the kept answer being searched again, never the new one
        card.lost = true; card.busy('Lost the connection. Getting the answer…');
        for (let i = 0; i < 30 && card.el.isConnected; i++) {
          try {
            const { items } = await api('/api/lookups');
            const hit = items.find((it) => same(it.query, q) && new Date(it.created_at).getTime() > t0 - 120000 && it.id !== old);
            if (hit) return await api(`/api/lookups/${hit.id}`);
          } catch { /* still no signal: ask again */ }
          if (card.stopped) return null;
          await new Promise((res) => setTimeout(res, 4000));
        }
        return null;
      };
      const send = async (web, quiet, text, card, again) => {
        const q = (text ?? $q.value).trim();
        if (!q) { toast('Type a name first.', true); $q.focus(); return; }
        if (!quiet) count(web ? 'lookup.web_anyway' : 'lookup.search');
        if (!card) {
          card = runCard(q);
          if (!searched) fill($out); // the first search clears the screen's opening note (or a past search)
          searched = true; fill($past);
          $out.prepend(card.el);
          if (text == null) { $q.value = ''; $q.focus(); }
        }
        card.busy(web ? 'Searching the web… 10 to 60 s' : 'Vault, then the web… 10 to 60 s');
        const t0 = Date.now(), run = runId();
        card.stoppable(run);
        const stoppedCard = (usd) => card.halted(usd == null ? 'Stopped' : usd ? `Stopped. About ${money(usd)} used.` : 'Stopped. Nothing spent.', () => send(web, false, q, card, again));
        fill(card.$body);
        tally(1);
        try {
          const r = await postJson('/api/lookup', { query: q, web, fresh: !!again, run });
          if (r.stopped) stoppedCard(r.usd);
          else if (r.vault) {
            card.done(`Already in your vault: ${r.vault.length}`);
            fill(card.$body, h('div', { class: 'card stack' }, h('div', { class: 'grid' }, ...r.vault.map(cell)),
              h('button', { type: 'button', class: 'btn btn-block', onclick: () => send(true, false, q, card) }, 'Search the Web Anyway (about 3 to 20 cents)')));
          } else {
            const found = r.people.filter((p) => p.match !== 'same_name' && !p.related).map((p) => p.known_as || p.birth_name).filter(Boolean);
            card.done(found.length ? `Found: ${found.join(', ')}` : 'Nobody found');
            showResult(r, card.$body);
          }
        } catch (err) {
          // The phone dropped the connection (locked, in the background, a long search): the server finished anyway and
          // kept the answer in Past Searches. Fetch it from there, never make the owner pay for the same search again.
          const kept = err.network ? await recover(q, t0, card, again) : null;
          if (kept) { const found = kept.people.filter((p) => p.match !== 'same_name' && !p.related).map((p) => p.known_as || p.birth_name).filter(Boolean); card.done(found.length ? `Found: ${found.join(', ')}` : 'Nobody found'); showResult(kept, card.$body); }
          else if (card.stopped && err.network) stoppedCard();
          else { card.done('Did not work'); fill(card.$body, h('p', { class: 'err' }, err.network ? `${err.message} If the search finished, it is under Past Searches.` : err.message)); }
        }
        tally(-1);
      };
      // Past Searches (owner 2026-11-16): every web search is kept; a tap opens it again, free. Newest first.
      const $past = h('div', { class: 'stack' });
      const pastList = () => api('/api/lookups').then(({ items }) => {
        if (!items.length || searched) return;
        fill($past, h('h3', { class: 'lookup-past-title' }, 'Past Searches'),
          h('div', { class: 'card lookup-past' }, ...items.map((it) => h('a', { class: 'lookup-past-row', href: `#/lookup?past=${it.id}`, onclick: () => count('lookup.past_open') },
            h('b', {}, `“${it.query}”`),
            h('span', { class: 'muted small' }, it.names ? `Found: ${it.names}` : 'Nobody found'),
            h('span', { class: 'muted small' }, whenOf(it.created_at))))));
      }).catch((err) => fill($past, h('p', { class: 'err' }, `Past Searches could not load: ${err.message}`)));
      const openPast = (id) => {
        fill($out, h('p', { class: 'muted' }, 'Opening the past search…'));
        api(`/api/lookups/${encodeURIComponent(id)}`).then((r) => { $q.value = r.query; const $box = h('div', { class: 'stack' }); fill($out, $box); showResult(r, $box); })
          .catch((err) => fill($out, h('p', { class: 'err' }, err.message)));
      };
      $q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); send(false); } });
      render(h('div', { class: 'screen stack' }, findTop ? findTop('person') : pageTop('Look Up', '#/'),
        h('div', { class: 'row', style: 'flex-wrap:nowrap' }, $q, $go),
        $running, $out, $past));
      api('/api/ai/settings').then((s) => { if (!s.key_set) fill($out, h('div', { class: 'card stack' }, h('p', { class: 'muted', style: 'margin:0' }, 'Add the AI key first.'), h('a', { class: 'btn btn-block', href: '#/ai' }, 'AI Reading Settings'))); }).catch(() => {});
      if (query && query.get('past')) openPast(query.get('past'));
      else if ($q.value) send(false);
      else if (!(query && query.get('past'))) $q.focus(); // the keyboard comes up at once: its own microphone does the talking (owner 2026-11-23)
      if (!(query && query.get('past')) && !$q.value) pastList();
    };

    const homeButton = () => h('a', { class: 'act', href: '#/lookup', onclick: () => count('home.lookup') }, h('span', { class: 'qicon' }, '⌕'), h('span', { class: 'al' }, 'Look Up'));
    return { homeButton, USAGE_LABELS };
  }
  root.Lookup = { install };
})(typeof globalThis !== 'undefined' ? globalThis : this);
