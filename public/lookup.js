/* Look Up (owner's ask 2026-11-01; businesses and organizations 2026-11-14): type a name ("Fifty Cent") or describe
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
  };

  function install(A) {
    const { routes, h, fill, api, toast, count, go, render, pageTop, drawnChart, chartPng, holdButton, findTop } = A;
    const whenOf = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) + ', ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); };
    const money = (usd) => { const c = Math.round(usd * 100); return usd < 0.005 ? 'under a cent' : c === 1 ? '1 cent' : usd < 1 ? `${c} cents` : `$${usd.toFixed(2)}`; };
    const postJson = (url, body) => api(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const partialDate = (s) => { const md = /^(\d{2})-(\d{2})$/.exec(s || ''); if (md) return `${MON[+md[1] - 1]} ${+md[2]} (year not found)`; const m = /^(\d{4})(?:-(\d{2}))?$/.exec(s || ''); return m ? (m[2] ? `${MON[+m[2] - 1]} ${m[1]}` : m[1]) : ''; };
    const longDate = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? `${MON[+m[2] - 1]} ${+m[3]}, ${m[1]}` : ''; };
    const cell = (img) => h('a', { class: 'cell', href: `#/chart/${img.id}` }, img.has_file ? h('img', { class: 'thumb', src: `/thumb/${img.id}`, loading: 'lazy', alt: img.title || '' }) : h('div', { class: 'nofile' }, 'no picture'), h('div', { class: 'label' }, img.title || img.filename));

    // One person found: who, the boxes (name, day, month, year) prefilled, the chart drawn from them and
    // redrawn on every change, the sources, Save to Vault.
    function personCard(p) {
      // an older kept search can have its date only in the list: the boxes follow the date the list marks
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(p.birth_date || ((p.dates || []).find((d) => !d.partial) || {}).date || '');
      // A birthday with no year (owner 2026-12-21: "you still need to show the information"): day and month filled in, the year left to type.
      const bday = !m && (p.dates || []).every((d) => d.partial) ? /^(\d{2})-(\d{2})$/.exec(((p.dates || []).find((d) => d.no_year) || {}).date || '') : null;
      const box = (ph, value, attrs = {}) => h('input', { type: 'text', inputmode: 'numeric', placeholder: ph, autocomplete: 'off', value, ...attrs });
      const biz = p.kind === 'business', ev = p.kind === 'event', land = p.kind === 'country';
      const names = p.names || [], dates = p.dates || [];
      const $name = h('input', { type: 'text', placeholder: biz ? 'Registered name' : ev ? 'Event name' : land ? 'Official name' : 'Full birth name', autocomplete: 'off', autocapitalize: 'words', spellcheck: 'false', value: names[0] ? names[0].chart : (p.birth_name || p.known_as || '') });
      const $day = box('day', m ? String(+m[3]) : bday ? String(+bday[2]) : '', { maxlength: 2 }), $month = box('month', m ? String(+m[2]) : bday ? String(+bday[1]) : '', { maxlength: 2 }), $year = box('year', m ? m[1] : '', { maxlength: 4 });
      const $chart = h('div', { class: 'nscope-box' });
      let svg = null;
      const inp = () => ({ day: $day.value, month: $month.value, year: $year.value, name: $name.value });
      const draw = () => { svg = drawnChart(inp()); fill($chart, svg); };
      // Every name and date the sources gave, the main answer first; a tap fills the boxes and redraws
      // (owner 2026-11-14: "lay everything out and I will click what's correct"). Typing in a box unmarks them.
      // A business always shows its lists, even with one answer (owner 2026-11-14: "full transparency").
      // A date known only to the year or month is listed but cannot be picked (it cannot be drawn).
      const optList = (title, items, label, sub, onPick) => {
        if (!items.length) return { el: null, clear() {} }; // always shown, with where each was found (owner 2026-11-22: "so I can confirm")
        const full = items.findIndex((it) => !it.partial), first = full >= 0 ? full : items.findIndex((it) => it.no_year);
        // A part of a date (a year, a month and year, a day and month) is a button too: it fills its own boxes and
        // leaves the others, so a birthday from one page and a year from another go together (owner 2026-12-21).
        const part = (it) => (it.no_year ? 'tap to fill in the day and month' : /^\d{4}$/.test(it.date) ? 'year only: tap to fill in the year' : 'month and year: tap to fill them in');
        const btns = items.map((it, i) => h('button', { type: 'button', class: 'lookup-opt' + (i === first ? ' on' : ''), onclick: () => {
          items.forEach((o, j) => { if (j === i) btns[j].classList.add('on'); else if (!it.partial || !o.partial || !!o.no_year === !!it.no_year) btns[j].classList.remove('on'); });
          onPick(it); draw();
        } }, h('b', {}, label(it)), h('span', { class: 'muted small' }, [sub(it), it.partial ? part(it) : ''].filter(Boolean).join(' · '))));
        return { el: h('div', { class: 'stack lookup-opts' }, h('div', { class: 'small' }, h('b', {}, title)), ...btns), clear() { for (const b of btns) b.classList.remove('on'); } };
      };
      const where = (it) => (it.from ? `found on ${it.from.site}` : 'no page given for it');
      const nameSub = (n) => [n.what, where(n), n.ending ? (n.with ? `with “${n.ending}”, as registered` : `without “${n.ending}”, the course leaves it out`) : '',
        n.long ? 'over 34 letters: the course uses the shorter name it goes by' : ''].filter(Boolean).join(' · ');
      const changes = p.name_changes || [];
      const nameOpts = optList(biz || ev || land || changes.length ? 'Which name goes on the chart? Tap one.' : 'Which birth name? Tap the right one.', names, (n) => n.chart, nameSub, (n) => { count('lookup.pick_name'); $name.value = n.chart; fresh(); });
      const dateOpts = optList(biz || ev || land ? 'Which date goes on the chart? Tap one.' : 'Which birth date? Tap the right one.', dates, (d) => longDate(d.date) || partialDate(d.date), (d) => [d.what, where(d)].filter(Boolean).join(' · '), (d) => {
        count('lookup.pick_date'); const [y, mo, dd] = d.no_year ? ['', ...d.date.split('-')] : d.date.split('-');
        if (dd) $day.value = String(+dd); if (mo) $month.value = String(+mo); if (y) $year.value = y;
      });
      $name.addEventListener('input', () => { nameOpts.clear(); fresh(); });
      for (const el of [$day, $month, $year]) el.addEventListener('input', () => dateOpts.clear());
      for (const el of [$name, $day, $month, $year]) el.addEventListener('input', draw);
      const $save = h('button', { type: 'button', class: 'btn-primary btn-block' }, 'Save to Vault');
      // A married woman has a chart per name (owner 2026-12-19): once one is saved, another name picked or typed
      // makes the button save a new chart again (same name under the picture = the same person).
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
          const r = await api(`/api/quick/save?name=${encodeURIComponent(name)}&date=${date}${title ? `&title=${encodeURIComponent(title)}` : ''}`, { method: 'PUT', headers: { 'content-type': 'image/png' }, body: png });
          toast(`Saved “${title || name}” to the vault`);
          // The chart opens OVER this screen, which stays drawn underneath: the button must not stay
          // "Saving…" (owner 2026-11-07). It now opens the saved chart; a second tap never saves twice.
          $save.disabled = false; $save.textContent = 'Saved ✓ Open the Chart';
          $save.onclick = () => go(`#/chart/${r.id}?sheet=1`);
          go(`#/chart/${r.id}?sheet=1`);
        } catch (err) { toast(err.message, true); $save.disabled = false; $save.textContent = 'Save to Vault'; }
      };
      $save.onclick = saveIt;
      const $quick = h('button', { type: 'button', class: 'btn btn-block', onclick: () => {
        count('lookup.quick');
        try { localStorage.setItem('quickDraft', JSON.stringify(inp())); } catch {}
        go('#/quick');
      } }, 'Open in Quick Chart');
      draw();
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
        const credit = h('div', { class: 'muted small pcredit' }, 'Picture: ', ph.credit ? `${ph.credit} · ` : '',
          ph.license_url ? h('a', { href: ph.license_url, target: '_blank', rel: 'noopener noreferrer' }, ph.license) : ph.license, ' · ',
          h('a', { href: ph.page, target: '_blank', rel: 'noopener noreferrer' }, 'Wikimedia Commons'));
        $thumb.onclick = () => {
          count('lookup.photo');
          if (!$big.children.length) fill($big, h('img', { src: ph.url, alt: p.known_as || 'Picture', onclick: () => $thumb.click() }), credit);
          const open = $big.classList.toggle('hidden') === false;
          $thumb.classList.toggle('on', open); $thumb.setAttribute('aria-label', open ? 'Hide the picture' : 'Show the picture');
        };
      }
      // Who it is first (owner 2026-12-10: the picture where it is seen at once), then the chart.
      return h('div', { class: 'card stack lookup-card' },
        h('div', { class: 'lookup-head' }, $thumb, h('div', { class: 'lookup-headtext' }, h('h2', { class: 'lookup-who' }, p.known_as || p.birth_name), p.who ? h('div', { class: 'muted small' }, p.who) : null)),
        $big,
        $chart,
        h('div', { class: 'lookup-facts' },
          h('div', {}, h('span', { class: 'muted small' }, biz ? 'Registered name ' : ev ? 'Event name ' : land ? 'Official name ' : 'Birth name '), h('b', {}, p.birth_name || 'not found')),
          // Her names (owner 2026-12-19): birth name, then each married name with how it changed, then the name she goes by.
          ...changes.map((c) => h('div', {}, h('span', { class: 'muted small' }, `${c.what} `), h('b', {}, c.name))),
          changes.length && p.known_as ? h('div', {}, h('span', { class: 'muted small' }, 'Goes by '), h('b', {}, p.known_as)) : null,
          biz && p.register ? h('div', {}, h('span', { class: 'muted small' }, 'Recorded in '), h('b', {}, p.register)) : null,
          h('div', {}, h('span', { class: 'muted small' }, biz || ev || land ? `${(dates[0] && dates[0].what) || (ev ? 'Happened' : land ? 'Founded' : 'Registered')} ` : 'Born '), h('b', {}, longDate(m ? m[0] : '') || partialDate((dates.find((d) => d.no_year) || dates[0] || {}).date) || 'date not found'))),
        bday ? h('p', { class: 'lookup-warn small' }, (p.dates || []).some((d) => /^\d{4}/.test(d.date)) ? 'Only the day and month were found for sure. A possible year is below: tap it, or type the year yourself.' : 'Only the day and month were found. Type the year below if you know it, or clear the three boxes to save the name only.') : null,
        p.name_story ? h('p', { class: 'lookup-warn small' }, p.name_story, changes.length ? ' Each name has its own chart: tap one below, Save to Vault, then tap the next and save again.' : '') : null,
        biz && names[0] && names[0].ending ? h('p', { class: 'lookup-warn small' }, `The registered name ends in “${names[0].ending}”. The course leaves that out of the chart. Both ways are below: tap the one you want.`) : null,
        biz && dates.length > 1 ? h('p', { class: 'lookup-warn small' }, 'More than one date came back (for example founded and registered). Each one is below with what it is: tap the one you want.') : null,
        land && dates.length > 1 ? h('p', { class: 'lookup-warn small' }, 'A country has more than one start date (founded, independence, constitution, and so on). Each one is below with what it is: tap the one you want.') : null,
        biz && names[0] && names[0].long ? h('p', { class: 'lookup-warn small' }, 'This name is over 34 letters. The course uses the shorter name the business goes by: fix it in the box.') : null,
        p.match === 'maybe' ? h('p', { class: 'lookup-warn small' }, `Could be the one you mean${p.match_why ? `: ${p.match_why}` : ''}. Check it is the right ${ev ? 'event' : land ? 'country' : biz ? 'one' : 'person'} before saving.`) : null,
        p.match === 'same_name' ? h('p', { class: 'lookup-warn small' }, `Same name, probably someone else${p.match_why ? `: ${p.match_why}` : ''}.`) : null,
        p.match === 'fits' && p.match_why ? h('div', { class: 'muted small' }, `Matches what you said: ${p.match_why}`) : null,
        p.sure || (changes.length && !p.note) || (p.match !== 'fits' && !p.note && names.length < 2 && dates.length < 2) ? null : h('p', { class: 'lookup-warn small' }, p.note || (names.length > 1 || dates.length > 1 ? 'More than one answer came back. Tap the right name and date below.' : 'The sources do not agree, or none were found. Check before saving.')),
        p.sure && p.note ? h('p', { class: 'muted small', style: 'margin:0' }, p.note) : null,
        p.sources && p.sources.length ? h('div', { class: 'muted small' }, 'Found on ', ...p.sources.flatMap((s, i) => [i ? ' · ' : '', h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.site)])) : null,
        nameOpts.el, dateOpts.el,
        h('div', { class: 'muted small' }, 'Wrong? Fix the name or date here; the chart redraws.'),
        h('div', { class: 'row lookup-fields' }, $day, $month, $year),
        h('div', { class: 'row lookup-fields' }, $name),
        $save, $quick,
        p.vault && p.vault.length ? h('div', { class: 'stack' }, h('div', { class: 'muted small' }, biz || ev ? 'Already in your vault, the same date or name:' : 'Already in your vault, born that day or with that name:'), h('div', { class: 'grid' }, ...p.vault.map(cell))) : null);
    }

    routes.lookup = function lookupView(_, query) {
      count('screen.lookup');
      const $q = h('input', { type: 'text', placeholder: 'A person, a business, an event or a country…', autocomplete: 'off', enterkeyhint: 'search', maxlength: 200, value: query && query.get('q') ? query.get('q') : '' });
      const $go = h('button', { type: 'button', class: 'btn-primary', onclick: () => send(false) }, 'Search');
      const $out = h('div', { class: 'stack' });
      // Rapid fire (owner 2026-12-10, "type in one person's name and then immediately ... another"): every search is
      // its own card, newest on top; the box empties at once for the next name while the earlier ones still search.
      const $running = h('p', { class: 'muted small hidden', style: 'margin:4px 0 0' });
      let searched = false, running = 0;
      const tally = (d) => { running += d; $running.textContent = running > 1 ? `${running} searches running. Type the next name any time.` : 'Searching. Type the next name any time.'; $running.classList.toggle('hidden', !running); };
      // "Not right?" (owner 2026-11-14: "I will click what's correct or clarify"): a detail added to the
      // same words, searched again (paid, like any web search).
      const clarifyBox = (q) => {
        const $more = h('input', { type: 'text', placeholder: 'For example: the one in Texas', autocomplete: 'off', enterkeyhint: 'search', maxlength: 120 });
        const again = () => {
          const d = $more.value.trim();
          if (!d) { toast('Type the detail first.', true); $more.focus(); return; }
          count('lookup.clarify');
          send(true, true, `${q}. ${d}`.slice(0, 200));
        };
        $more.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); again(); } });
        return h('div', { class: 'card stack' }, h('b', {}, 'Not right? Tell it more'),
          h('div', { class: 'muted small' }, 'Add a detail and it searches again: about 3 to 20 cents.'),
          $more, h('button', { type: 'button', class: 'btn btn-block', onclick: again }, 'Search Again'));
      };
      // Ask a Question (owner's design B, 2026-12-13): one box under the whole search, about anything it found ("is that
      // year right?"). The AI knows what the search found and searches the web when it needs to; every answer is kept
      // with the search, so a past search opened again shows them free.
      const askBox = (r) => {
        const bubble = (a) => [h('div', { class: 'lookup-q' }, a.q),
          h('div', { class: 'lookup-a' }, h('div', { class: 'lookup-atext' }, a.a),
            h('div', { class: 'muted small' }, ...(a.sources || []).flatMap((s, i) => [i ? ' · ' : 'Found on ', h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.site)]),
              (a.sources || []).length ? ' · ' : '', money(a.usd || 0)))];
        const $list = h('div', { class: 'stack' }, ...(r.asks || []).flatMap(bubble));
        const $in = h('input', { type: 'text', placeholder: 'Ask about this search…', autocomplete: 'off', enterkeyhint: 'send', maxlength: 300 });
        const ask = async () => {
          const q = $in.value.trim();
          if (!q) { toast('Type a question first.', true); $in.focus(); return; }
          count('lookup.ask');
          $in.value = '';
          const $q = h('div', { class: 'lookup-q' }, q), $wait = h('div', { class: 'lookup-a muted' }, 'Looking into it… 5 to 30 s');
          $list.append($q, $wait);
          try {
            const a = await postJson(`/api/lookups/${r.id}/ask`, { question: q });
            $q.remove(); $wait.replaceWith(...bubble(a));
            r.asks = [...(r.asks || []), a];
            if (a.warning) toast(a.warning.text);
          } catch (err) { $wait.className = 'lookup-a err'; $wait.textContent = `Did not work: ${err.message}`; }
        };
        $in.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ask(); } });
        return h('div', { class: 'card stack lookup-ask' },
          h('div', { class: 'slabel', style: 'margin:0' }, h('b', {}, 'Ask a Question'), h('span', {}, 'About this search')),
          $list,
          h('div', { class: 'row', style: 'flex-wrap:nowrap' }, $in, h('button', { type: 'button', class: 'btn-primary', onclick: ask }, 'Ask')),
          h('div', { class: 'muted small' }, 'It searches the web if it needs to: about 1 to 5 cents. Kept with the search.'));
      };
      // The people found, laid out the same way for a new search and for a past one opened again.
      const showResult = (r, $box) => {
        // Same name, other person (owner 2026-11-22: "show it on the bottom part"): folded under the ones that fit.
        const main = r.people.filter((p) => p.match !== 'same_name'), others = r.people.filter((p) => p.match === 'same_name');
        const head = main.length ? null : h('div', { class: 'card' }, h('p', { style: 'margin:0' }, others.length ? 'Nobody matched everything you said. Others with that name are below; tap to see them.' : r.note || 'Nobody found. Try saying it another way.'));
        const $others = others.length ? h('details', { class: 'card lookup-others', ontoggle: (e) => { if (e.target.open) count('lookup.others'); } },
          h('summary', {}, h('b', {}, `Others With This Name (${others.length})`), h('div', { class: 'muted small' }, 'Probably not who you mean. Tap to see them.')),
          h('div', { class: 'stack' }, ...others.map(personCard))) : null;
        const past = r.past ? h('p', { class: 'lookup-past-head small' }, `Past search from ${whenOf(r.past.at)}. Opening it again is free; tap Search to look it up fresh.`) : null;
        fill($box, past, head, ...main.map(personCard),
          main.length > 1 ? h('p', { class: 'muted small' }, 'More than one could be them. The best match is first.') : null,
          $others,
          r.people.length && r.note ? h('p', { class: 'muted small' }, r.note) : null,
          h('div', { class: 'muted small' }, `${r.past ? 'It cost ' : ''}${money(r.usd)} · ${r.searches} web search${r.searches === 1 ? '' : 'es'}${r.pages ? ` · ${r.pages} page${r.pages === 1 ? '' : 's'} opened` : ''} · ${Math.round(r.seconds)} s${r.spend ? ` · $${r.spend.spent.toFixed(2)} of $${r.spend.cap.toFixed(2)} this month` : ''}`),
          r.warning ? h('p', { class: 'lookup-warn small' }, r.warning.text) : null,
          r.id && r.people.length ? askBox(r) : null,
          clarifyBox(r.query),
          r.past ? holdButton('Hold to Remove From Past Searches', async () => {
            try { await api(`/api/lookups/${r.id}`, { method: 'DELETE' }); count('lookup.past_remove'); toast('Removed from Past Searches'); location.replace('#/lookup'); } catch (err) { toast(err.message, true); }
          }) : null);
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
        const el = h('div', { class: 'lookup-run stack' }, $head, $body);
        return { el, $body, done: (text) => { $status.textContent = text; $arrow.classList.remove('hidden'); }, busy: (text) => { $status.textContent = text; $arrow.classList.add('hidden'); $body.classList.remove('hidden'); } };
      };
      const same = (a, b) => String(a).replace(/\s+/g, ' ').trim().toLowerCase() === String(b).replace(/\s+/g, ' ').trim().toLowerCase();
      const recover = async (q, t0, card) => {
        card.busy('Lost the connection. Getting the answer…');
        for (let i = 0; i < 30 && card.el.isConnected; i++) {
          try {
            const { items } = await api('/api/lookups');
            const hit = items.find((it) => same(it.query, q) && new Date(it.created_at).getTime() > t0 - 120000);
            if (hit) return await api(`/api/lookups/${hit.id}`);
          } catch { /* still no signal: ask again */ }
          await new Promise((res) => setTimeout(res, 4000));
        }
        return null;
      };
      const send = async (web, quiet, text, card) => {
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
        const t0 = Date.now();
        fill(card.$body);
        tally(1);
        try {
          const r = await postJson('/api/lookup', { query: q, web });
          if (r.vault) {
            card.done(`Already in your vault: ${r.vault.length}`);
            fill(card.$body, h('div', { class: 'card stack' }, h('div', { class: 'grid' }, ...r.vault.map(cell)),
              h('button', { type: 'button', class: 'btn btn-block', onclick: () => send(true, false, q, card) }, 'Search the Web Anyway (about 3 to 20 cents)')));
          } else {
            const found = r.people.filter((p) => p.match !== 'same_name').map((p) => p.known_as || p.birth_name).filter(Boolean);
            card.done(found.length ? `Found: ${found.join(', ')}` : 'Nobody found');
            showResult(r, card.$body);
          }
        } catch (err) {
          // The phone dropped the connection (locked, in the background, a long search): the server finished anyway and
          // kept the answer in Past Searches. Fetch it from there, never make the owner pay for the same search again.
          const kept = err.network ? await recover(q, t0, card) : null;
          if (kept) { const found = kept.people.filter((p) => p.match !== 'same_name').map((p) => p.known_as || p.birth_name).filter(Boolean); card.done(found.length ? `Found: ${found.join(', ')}` : 'Nobody found'); showResult(kept, card.$body); }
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
        h('p', { class: 'muted small', style: 'margin:0' }, 'Your vault is checked first, for free. A web search finds a person\'s birth name and birth date, a business\'s registered name and founding date, the day an event happened, or a country\'s official name and every start date: about 3 to 20 cents (it digs further when the date is hard to find). Nothing is saved until you tap Save to Vault.'),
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
