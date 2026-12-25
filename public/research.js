/* A search of the internet for the Ask screen (owner's ask 2026-11-23; behind Find → Ask since 2026-12-23): the AI finds
   well-known people or businesses with the name and date a chart needs. The answer itself is on #/answer (find.js); these
   are the screens behind its "More, Only If You Want It":
     #/research?id=N            What These Charts Share: the patterns, nothing else
     #/research?id=N&view=who   who it found, each with a tick, and the ways to find more
     #/research?id=N&view=save  Save to Vault: tick which ones
     #/research?id=N&p=3        one person: the chart, the sources, Birth Name / Name Now, a fix, Save to Vault
   Nothing is saved to the vault, explained or paid for until its own button is tapped. The counting is the same as What
   This Group Shares (app.js groupFinds). app.js hands over its plumbing through Research.install, like lookup.js. */
(function (root) {
  'use strict';
  const USAGE_LABELS = {
    'screen.research': 'Answer: patterns, who is in, save, or one person',
    'research.more': 'Research: keep going or search for more', 'research.reword': 'Research: Ask It Another Way (after an empty search)', 'research.angle': 'Research: search from a suggested angle', 'research.angle_own': 'Research: search from my own angle', 'research.check': 'Research: Check the Dates', 'research.done': 'Research: What Next? Done', 'research.auto': 'Research: Search Everything', 'research.answer': 'Research: answer the question', 'research.what_counts': 'Research: keep What Counts', 'research.fits': 'Research: Check Who Fits', 'research.database': 'Research: Add From the Free Database',
    'research.tick': 'Research: tick or untick someone', 'research.show': 'Research: Show the Answer',
    'research.open_person': 'Research: open a person', 'research.name_now': 'Research: Birth Name or Name Now',
    'research.fix': 'Research: keep a fixed name or date', 'research.save': 'Research: Save to Vault', 'research.save_all': 'Research: save the ticked ones',
    'research.summary_again': 'Research: write the reading again', 'research.insight_who': 'Research: open Who on an insight', 'research.quick': 'Research: open in Quick Chart',
  };

  function install(A) {
    const { routes, h, fill, api, toast, count, go, swap, render, pageTop, drawnChart, chartPng, holdButton, sizeControl, groupFinds, fmtN } = A;
    const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const money = (usd) => { const c = Math.round(usd * 100); return usd < 0.005 ? 'under a cent' : c === 1 ? '1 cent' : usd < 1 ? `${c} cents` : `$${usd.toFixed(2)}`; };
    const longDate = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); return m ? `${MON[+m[2] - 1]} ${+m[3]}, ${m[1]}` : ''; };
    const whenOf = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); };
    const send = (url, method, body) => api(url, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
    const inputsOf = (p, name) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(p.birth_date || ''); return { name: name || p.chart_name || '', day: m ? +m[3] : '', month: m ? +m[2] : '', year: m ? +m[1] : '' }; };
    const plural = (n, one, many) => `${fmtN(n)} ${n === 1 ? one : many}`;
    const noun = (g) => (g.people.length && g.people.every((p) => p.kind === 'business') ? ['business', 'businesses'] : ['person', 'people']);
    const saveChart = async (name, date, title, svg) => {
      const png = await chartPng(svg);
      return api(`/api/quick/save?name=${encodeURIComponent(name)}&date=${date}${title && title !== name ? `&title=${encodeURIComponent(title)}` : ''}`, { method: 'PUT', headers: { 'content-type': 'image/png' }, body: png });
    };
    const fail = ($el, err) => fill($el, h('p', { class: 'err' }, err.message));

    const answerOf = (g) => `#/answer?q=${(g && g.answer_key) || `r${g ? g.id : ''}`}`;
    const each = (g) => (g.cost ? money(g.cost.round_usd) : 'a few cents');
    // What a search at work is doing, in a title and a line: the Answer screen and Who It Found say the same.
    function workingText(g) {
      const leave = 'You can leave: it keeps going.', c = g.checking || { total: 0, done: 0 };
      if (g.status === 'checking' && c.fits) return { title: `Checking Who Fits… ${c.done} of ${c.total}`, sub: `${c.unfit} do not fit so far. ${leave}` };
      if (g.status === 'checking') return { title: `Checking the Dates… ${c.done} of ${c.total}`, sub: `Each one is looked up on a web page. ${leave}` };
      if (!g.planned) return { title: 'Reading Your Question…', sub: leave };
      if (g.mode === 'answer') return { title: 'Searching the Internet…', sub: 'About half a minute.' };
      if (g.filling) return { title: 'Reading Full Birth Names…', sub: `${fmtN(g.filling.done)} of ${fmtN(g.filling.total)} read on Wikipedia, free. ${leave}` };
      if (g.mode === 'fit') return { title: g.tested ? `Adding Up Names… ${fmtN(g.tested)} Tested` : 'Adding Up Names…', sub: `${fmtN(g.people.length)} fit so far. ${leave}` };
      if (!g.wikidata_done && !g.rounds) return { title: 'Looking in the Free Database…', sub: leave };
      return { title: `Searching the Internet… Round ${g.rounds + 1}`, sub: `${fmtN(g.people.length)} found so far · ${money(g.usd)} spent. ${leave}` };
    }

    // How the search is going (it runs on the server): shown on top of Who It Found and of the results. While it
    // runs the screen asks again every few seconds; `redraw` is called when the state changes. Paused = it would
    // pass the money limit: the owner taps Keep Going or leaves it there.
    let watch = 0;
    function statusCard(g, id, redraw, compact, place) {
      const cost = each(g);
      const more = async () => {
        count('research.more');
        try { await send(`/api/research/${id}/more`, 'POST', { keep: g.status !== 'failed' }); redraw(); } catch (err) { toast(err.message, true); }
      };
      const moreBtn = (label) => h('button', { type: 'button', class: 'btn btn-block', onclick: more }, label);
      if (g.status === 'running' || g.status === 'checking') {
        const mine = ++watch, w = workingText(g);
        setTimeout(() => { if (mine === watch && location.hash.includes(`id=${id}`)) redraw(); }, 4000);
        return h('div', { class: 'card stack rs-status' }, h('b', {}, w.title), h('div', { class: 'muted' }, w.sub));
      }
      watch++;
      // A paid step that found nothing stops by itself (owner 2026-12-25: "we don't want to be wasteful"): more of the same
      // is one tap, and so is asking it another way (the Ask box opens with the same words to change).
      if (g.status === 'paused' && g.empty) return h('div', { class: 'card stack rs-status' }, h('b', {}, 'Stopped Before Spending More'),
        h('div', { class: 'muted' }, `${g.stop} Spent so far: ${money(g.usd)}. Nothing more is spent unless you say so.`),
        h('button', { type: 'button', class: 'btn-primary btn-block', onclick: () => { count('research.reword'); go(`#/ask?q=${encodeURIComponent(g.query || '')}&place=${place || 'internet'}`); } }, 'Ask It Another Way'),
        moreBtn(g.mode === 'fit' ? 'Test More Names Anyway' : `Search One More Round Anyway (about ${cost})`));
      if (g.status === 'paused') return h('div', { class: 'card stack rs-status' }, h('b', {}, `Stopped to ask: ${g.people.length} found for ${money(g.usd)}`),
        h('div', { class: 'muted' }, g.mode === 'fit' ? `${g.stop} Nothing more is spent unless you say so.` : `Another round would pass your $${g.limit.toFixed(0)} limit. Each round is about ${cost} and brings up to 30 more.`),
        moreBtn('Keep Going (up to $2 More)'));
      if (g.status === 'interrupted') return h('div', { class: 'card stack rs-status' }, h('b', {}, 'The search was cut short'), h('div', { class: 'muted' }, `${g.stop} ${g.people.length} found for ${money(g.usd)}.`), moreBtn(g.mode ? 'Keep Going' : `Keep Searching (about ${cost} a round)`));
      if (g.status === 'failed') return h('div', { class: 'card stack rs-status' }, h('b', {}, 'The search failed'), h('p', { class: 'err', style: 'margin:0' }, g.stop || 'Nothing came back.'), moreBtn(g.mode ? 'Try Again' : `Try Again (about ${cost})`));
      if (g.status === 'asking') {
        // The plan's question (owner 2026-11-24: "cases where you need to ask for the clarification").
        watch++;
        const $a = h('input', { type: 'text', placeholder: 'Your answer…', autocomplete: 'off', enterkeyhint: 'send', maxlength: 300 });
        const send2 = async (answer) => { count('research.answer'); try { await send(`/api/research/${id}/answer`, 'POST', { answer }); redraw(); } catch (err) { toast(err.message, true); } };
        const go2 = () => { const a = $a.value.trim(); if (!a) { toast('Type your answer first.', true); $a.focus(); return; } send2(a); };
        $a.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go2(); } });
        return h('div', { class: 'card stack rs-status rs-next' }, h('div', { class: 'rs-next-head' }, 'One Question First'),
          h('p', { style: 'margin:0' }, g.question), h('div', { class: 'row', style: 'flex-wrap:nowrap' }, $a, h('button', { type: 'button', class: 'btn-primary', onclick: go2 }, 'Send')),
          h('button', { type: 'button', class: 'btn btn-block', onclick: () => send2('Search it the way you think best.') }, 'Search It Your Way'));
      }
      if (compact) return null; // the Answer screen has its own rows for the rest
      if (g.status === 'done' && !g.closed) return whatNext(g, id, redraw);
      return null;
    }

    // What Next? (owner 2026-11-23: "give me a pop-up stating what you want to do or what we could do, and just give me
    // the options"): when a search stops, what happened and every choice with its cost; it stays until Done.
    function whatNext(g, id, redraw) {
      const each1 = each(g);
      const open = g.people.filter((p) => !p.checked && !p.fixed && !p.check_failed).length;
      const post = async (path, body, name) => { count(name); try { await send(`/api/research/${id}/${path}`, 'POST', body); redraw(); } catch (err) { toast(err.message, true); } };
      const angle = (a) => h('button', { type: 'button', class: 'rs-angle', onclick: () => post('more', { angle: a }, 'research.angle') }, h('b', {}, a), h('span', { class: 'muted small' }, `about ${each1} a round`));
      const $own = h('input', { type: 'text', placeholder: g.mode === 'fit' ? 'Or one kind, like hotels…' : 'Or type your own angle…', autocomplete: 'off', enterkeyhint: 'search', maxlength: 60 });
      const ownGo = () => { const a = $own.value.trim(); if (!a) { toast('Type an angle first.', true); $own.focus(); return; } post('more', { angle: a }, 'research.angle_own'); };
      $own.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ownGo(); } });
      const $counts = h('textarea', { rows: 3, placeholder: 'Who belongs, in your words…', maxlength: 500, class: 'rs-counts' });
      $counts.value = g.what_counts || '';
      const saveCounts = () => { const w = $counts.value.trim(); if (!w) { toast('Type who belongs first.', true); return; } post('answer', { what_counts: w }, 'research.what_counts'); };
      // A question with a number: the app tests more names, or looks up the dates still open. Nothing else fits it.
      if (g.mode === 'fit') return h('div', { class: 'card stack rs-status rs-next' }, h('div', { class: 'rs-next-head' }, 'Find More'),
        h('div', { class: 'muted' }, `${fmtN(g.tested)} names tested, ${fmtN(g.people.length)} fit.`),
        h('button', { type: 'button', class: 'btn-primary btn-block', onclick: () => post('more', {}, 'research.more') }, `Test More Names (about ${money(g.more_usd || 0.2)})`),
        h('div', { class: 'row', style: 'flex-wrap:nowrap' }, $own, h('button', { type: 'button', class: 'btn', onclick: ownGo }, 'Go')),
        open ? h('button', { type: 'button', class: 'btn btn-block', onclick: () => post('check', {}, 'research.check') }, `Check ${open} Date${open === 1 ? '' : 's'} (about ${money(open * (g.check_each || 0.012))})`) : null);
      let n = 0;
      const title = (t) => h('div', { class: 'rs-next-title' }, `${++n}. ${t}`);
      return h('div', { class: 'card stack rs-status rs-next' },
        h('div', { class: 'rs-next-head' }, 'What Next?'),
        h('div', { class: 'muted' }, `${g.stop || 'The search stopped.'} ${fmtN(g.people.length)} found in ${g.rounds} round${g.rounds === 1 ? '' : 's'} for ${money(g.usd)}.`),
        title('What Counts'),
        h('div', { class: 'muted small' }, 'Who belongs in this group. Every search follows it.'),
        $counts, h('button', { type: 'button', class: 'btn btn-block', onclick: saveCounts }, 'Keep This Definition'),
        g.what_counts ? h('button', { type: 'button', class: 'btn btn-block', onclick: () => post('fits', {}, 'research.fits') }, `Check Who Fits (about ${money(Math.max(0.02, Math.ceil(g.people.length / 60) * 0.04))})`) : null,
        g.what_counts ? h('div', { class: 'muted small' }, 'Reads everyone against What Counts and unticks whoever does not fit. Nobody is deleted.') : null,
        title('Find More'),
        !g.personal && !g.wikidata_done ? h('button', { type: 'button', class: 'btn-primary btn-block', onclick: () => post('database', {}, 'research.database') }, 'Add From the Free Database (Free)') : null,
        !g.personal && !g.wikidata_done ? h('div', { class: 'muted small' }, 'Wikidata, the database behind Wikipedia: often hundreds or thousands more, with birth dates, at no cost.') : null,
        (g.wikidata_used || []).length ? h('div', { class: 'muted small' }, `Free database used: ${g.wikidata_used.map((w) => (w.error ? `${w.words} (${w.error})` : `${w.label}: ${fmtN(w.dated)} with a birth date, ${fmtN(w.added)} new`)).join(' · ')}.`) : null,
        h('button', { type: 'button', class: 'btn-primary btn-block', onclick: () => post('more', { auto: true }, 'research.auto') }, 'Search the Web for Everything'),
        h('div', { class: 'muted small' }, `Keeps going by itself: the plain search, then one angle after another, until three ways in a row find nobody new. About ${each1} a round. It stops and asks you at every $2.`),
        h('button', { type: 'button', class: 'btn btn-block', onclick: () => post('more', {}, 'research.more') }, 'One More Plain Search'),
        (g.angles || []).length ? h('div', { class: 'muted small' }, 'Or one angle only:') : null,
        ...(g.angles || []).map(angle),
        h('div', { class: 'row', style: 'flex-wrap:nowrap' }, $own, h('button', { type: 'button', class: 'btn', onclick: ownGo }, 'Go')),
        (g.tried || []).length ? h('div', { class: 'muted small' }, `Already tried: ${g.tried.join(', ')}`) : null,
        open ? title('Check the Dates') : null,
        open ? h('div', { class: 'muted small' }, `${open} ${open === 1 ? 'person has a' : 'people have a'} birth date not confirmed on a web page: the AI wrote it from what it already knew, or found none. It looks each one up on a page, fills in missing ones and corrects any that are wrong.`) : null,
        open ? h('button', { type: 'button', class: 'btn btn-block', onclick: () => post('check', {}, 'research.check') }, `Check ${open} Date${open === 1 ? '' : 's'} (about ${money(open * (g.check_each || 0.012))})`) : null,
        title('Done'),
        h('button', { type: 'button', class: 'btn btn-block', onclick: () => post('close', {}, 'research.done') }, 'Done: Hide These Choices'));
    }

    // ---------- screen 2: who it found ----------
    // `$old` = the screen is already up and only refreshes itself (while the search runs): no blank flash.
    async function whoView(id, $old) {
      const $body = $old || h('div', { class: 'stack' }, h('p', { class: 'muted' }, 'Opening…'));
      let g = null;
      if (!$old) render(h('div', { class: 'screen stack qscreen rs-screen' }, pageTop('Who It Found', () => go(g ? answerOf(g) : '#/ask')), $body));
      try { g = await api(`/api/research/${id}`); } catch (err) { fail($body, err); return; }
      const again = () => { if (location.hash === `#/research?id=${id}&view=who` && $body.isConnected) whoView(id, $body); };
      const [one, many] = noun(g);
      const $show = h('button', { type: 'button', class: 'btn-primary btn-block' });
      const onCount = () => g.people.filter((p) => p.on).length + g.vault.filter((v) => v.on).length;
      const label = () => { $show.textContent = `Show the Answer (${onCount()})`; };
      let saving = Promise.resolve();
      const store = () => { saving = saving.then(() => send(`/api/research/${id}/off`, 'PUT', { p: g.people.filter((p) => !p.on).map((p) => p.ref), v: g.vault.filter((v) => !v.on).map((v) => v.id) })).catch((err) => toast(`The tick was not kept: ${err.message}`, true)); return saving; };
      const row = (item, title, lines, marks) => {
        const $box = h('input', { type: 'checkbox', ...(item.on ? { checked: '' } : {}) });
        $box.checked = !!item.on;
        const $row = h('label', { class: 'rs-row' + (item.on ? '' : ' off') }, $box,
          h('span', { class: 'rs-rowtext' }, h('b', {}, title), ...lines.filter(Boolean).map((t) => h('span', { class: 'muted small' }, t)),
            marks.length ? h('span', { class: 'rs-marks' }, ...marks) : null));
        $box.onchange = () => { item.on = $box.checked; $row.classList.toggle('off', !item.on); count('research.tick'); label(); store(); };
        return $row;
      };
      const mark = (text, cls = '') => h('span', { class: `rs-mark ${cls}` }, text);
      const personRow = (p) => row(p, p.known_as, [
        [p.fit, p.birth_name && p.birth_name !== p.known_as ? p.birth_name : '', longDate(p.birth_date) || 'date not found'].filter(Boolean).join(' · '),
        p.name_now ? `Name now: ${p.name_now}` : '', p.why || p.who,
        p.member_source ? `Found on ${p.member_source.site}` : p.date_source ? `Found on ${p.date_source.site}` : '',
      ], [
        p.vault ? mark('In Your Vault', 'ok') : null,
        !p.drawable ? mark('No Date: Cannot Be Counted', 'warn') : !p.checked && !p.fixed ? mark(p.check_failed ? 'No Page Found for the Date' : 'Date Not Confirmed', 'warn') : p.was ? mark('Date Corrected', 'ok') : p.confirmed_later ? mark('Date Confirmed', 'ok') : null,
        p.fixed ? mark('Fixed by You') : null,
        p.from_db ? mark('From Wikidata') : null,
        /Wikipedia/.test(p.name_from || '') ? mark('Full Name From Wikipedia', 'ok') : null,
        p.middle_unsure && p.kind !== 'business' ? mark('Middle Names Not Confirmed', 'warn') : null,
        p.unfit ? mark(`Does Not Fit: ${p.unfit}`, 'warn') : null,
      ].filter(Boolean));
      label();
      $show.onclick = async () => { count('research.show'); $show.disabled = true; await store(); swap(answerOf(g)); };
      const unchecked = g.people.filter((p) => p.drawable && !p.checked && !p.fixed).length;
      // A big group is shown 150 at a time: thousands of rows at once freeze a phone.
      const $plist = h('div', { class: 'card rs-list' });
      let shownP = 0;
      const moreP = () => { const next = g.people.slice(shownP, shownP + 150); shownP += next.length; $plist.querySelector('.rs-morep') && $plist.querySelector('.rs-morep').remove(); $plist.append(...next.map(personRow)); if (shownP < g.people.length) $plist.append(h('button', { type: 'button', class: 'btn btn-block rs-morep', onclick: moreP }, `Show ${Math.min(150, g.people.length - shownP)} More of ${fmtN(g.people.length - shownP)}`)); };
      moreP();
      const top = window.scrollY;
      fill($body, statusCard(g, id, again),
        g.status === 'running' && !g.people.length ? null : h('div', { class: 'card stack' }, h('div', { class: 'simname' }, g.category),
          h('p', { class: 'muted', style: 'margin:0' }, `${plural(g.people.length, one, many)} found online${g.vault.length ? `, ${fmtN(g.vault.length)} more from your vault` : ''}. Untick anyone who does not belong, then show the answer.`),
          g.note ? h('p', { class: 'muted small', style: 'margin:0' }, g.note) : null,
          g.personal ? h('p', { class: 'lookup-warn small' }, `A personal category: only people who said it about themselves in public are listed, each with the page that says so.${g.dropped ? ` ${g.dropped} left out: no such page was found.` : ''}`) : null,
          unchecked ? h('p', { class: 'lookup-warn small' }, `${unchecked} marked Date Not Confirmed: the AI wrote the date from what it already knew, without opening a web page this time. Tap Check the Dates above, or tap a name on the next screen to fix it yourself.`) : null),
        g.people.length ? h('div', { class: 'summary rhead' }, 'Found Online') : g.status === 'running' ? null : h('p', { class: 'muted' }, 'Nobody was found. Go back and say it another way.'),
        g.people.length ? $plist : null,
        g.vault.length ? h('div', { class: 'summary rhead' }, `From Your Vault: ${g.vault_kinds.join(', ')}`) : null,
        g.vault.length ? h('div', { class: 'card rs-list' }, ...g.vault.map((v) => row(v, v.title, [v.inputs ? '' : 'No name and date read yet: cannot be counted'], []))) : null,
        g.people.length ? h('div', { class: 'rs-foot' }, $show) : null);
      if (top) window.scrollTo(0, top); // a refresh while it searches keeps the place
    }

    // ---------- What These Charts Share: the patterns, only when asked for ----------
    async function resultsView(id) {
      // A count already done opens at once; "Counting" shows only when it takes a while (owner 2026-12-01).
      const $wait = h('p', { class: 'muted' }, 'Opening…');
      const $body = h('div', { class: 'stack' }, $wait);
      const slow = setTimeout(() => { $wait.textContent = 'Counting every position…'; }, 1200);
      let g = null, s;
      render(h('div', { class: 'screen stack rs-screen' }, pageTop('What These Charts Share', () => go(g ? answerOf(g) : '#/ask')), $body));
      try { [g, s] = await Promise.all([api(`/api/research/${id}`), api(`/api/research/${id}/shares`)]); } catch (err) { clearTimeout(slow); fail($body, err); return; }
      clearTimeout(slow);
      const [one, many] = noun(g);
      const hrefOf = (c) => (c.id ? `#/chart/${c.id}` : `#/research?id=${id}&p=${c.ref}`);

      // The findings (owner 2026-11-23): ONE list, the most solid first, then by how big; each card says in plain words
      // how many of the group have it and how common it is in everyone else, and explains itself FOR THIS GROUP (the
      // explanations are written once per group, paid, kept). The search's housekeeping sits at the bottom.
      const ins = { expand: [], combos: [], collapse: [], ...(s.insights || {}) };
      const RANK = { solid: 0, strong: 1, lean: 2 };
      // Most solid first; inside a level, what is the most times as common as in ordinary people (owner 2026-11-23: "wouldn't
      // the highest be at the top?": the top is what is most special to this group, and the card says how many times).
      const all = [...ins.expand, ...ins.combos, ...ins.collapse].sort((a, b) => (RANK[a.level] ?? 3) - (RANK[b.level] ?? 3) || (b.times || 0) - (a.times || 0));
      const cost = g.summary_cost ? `about ${money(g.summary_cost.usd)}` : 'a few cents';
      const groupWord = g.category || 'this group';
      const pctOf = (a, of) => (of ? Math.round((a / of) * 100) : 0);
      const $list = h('div', { class: 'stack' }), $explain = h('div', { class: 'stack' });
      const LEVEL = { solid: ['Solid', 'Random groups of this size almost never show this.'], strong: ['Strong Lean', 'Probably real; more charts will tell.'], lean: ['Lean', 'Worth a look, could be chance.'] };
      const kindWord = (i) => (i.kind === 'combo' ? 'Combination' : i.kind === 'spot' || i.kind === 'center' || i.kind === 'theme' ? 'In a Specific Spot' : 'Across the Whole Chart');
      const card = (i, note) => {
        const of = i.group_of || s.size, here = pctOf(i.in_group, of);
        return h('div', { class: `card ins ins-lvl-${i.level}` },
          h('div', { class: 'ins-top' }, h('span', { class: 'ins-big' }, i.big),
            h('div', { class: 'ins-headbox' }, h('div', { class: 'ins-head' }, i.head), i.sub ? h('div', { class: 'muted small' }, i.sub) : null,
              h('div', { class: 'ins-tags' }, h('span', { class: `ins-lean ${i.level || ''}` }, LEVEL[i.level] ? LEVEL[i.level][0] : 'Lean'), h('span', { class: 'muted small' }, kindWord(i))))),
          h('div', { class: 'ins-plain' }, h('b', {}, `${fmtN(i.in_group)} of the ${fmtN(of)} ${groupWord}`), ` have this (${here}%).`,
            i.usual !== null && i.usual !== undefined ? h('span', {}, ` In ordinary people: ${i.usual}%.`) : null,
            i.times ? h('div', { class: 'ins-times' }, `${i.times >= 10 ? Math.round(i.times) : i.times}× as common as in ordinary people`) : null),
          note ? h('p', { class: 'ins-note' }, note.line) : pendingNote ? h('p', { class: 'muted small', style: 'margin:0' }, 'Writing what this means for the group…') : null,
          ...String(i.detail || '').split(' · ').filter(Boolean).map((d) => h('div', { class: 'muted small' }, d)),
          h('details', { class: 'ins-who', ontoggle: (e) => { if (e.target.open) count('research.insight_who'); } }, h('summary', {}, `Who (${i.people.length}) and How Solid`),
            h('div', { class: 'muted small' }, `${LEVEL[i.level] ? LEVEL[i.level][1] : ''} ${i.luck === 0 ? 'No random group of this size' : `${Math.max(1, Math.round(i.luck * 100))} in 100 random groups of this size`} found something this strong.${i.halves === true ? ' It shows in both halves of the group.' : ''}`),
            h('div', { class: 'simpills' }, ...i.people.map((c) => h('a', { class: 'simpill', href: hrefOf(c) }, c.title || 'No name')))));
      };
      let pendingNote = false;
      const draw = (sm) => {
        const stale = sm && sm.key !== s.key;
        const notes = new Map(((sm && !stale && sm.notes) || []).map((x) => [x.key, x]));
        fill($list, ...all.map((i) => card(i, notes.get(i.key))), all.length ? null : h('p', { class: 'muted', style: 'margin:0' }, 'Nothing stands out in this group yet. More charts will show more.'));
        fill($explain, !pendingNote && all.length && (!sm || stale || !(sm.notes || []).length) ? h('button', { type: 'button', class: 'btn btn-block', onclick: explain(!!sm) }, `Explain What These Mean for ${groupWord} (${cost})`) : null,
          !pendingNote && sm && !stale && (sm.notes || []).length ? h('button', { type: 'button', class: 'btn btn-block rs-again', onclick: explain(true) }, `Write the Explanations Again (${cost})`) : null);
      };
      const explain = (again) => async () => {
        if (again) count('research.summary_again');
        pendingNote = true; draw(g.summary);
        let r = null, err = null;
        for (let tries = 0; tries < 4 && !r; tries++) {
          try { r = await send(`/api/research/${id}/summary`, 'POST', { again: again && tries === 0 }); err = null; }
          catch (e) { err = e; if (!(e instanceof TypeError)) break; await new Promise((ok) => setTimeout(ok, 4000)); }
        }
        pendingNote = false;
        if (r) { g.summary = r.summary; draw(r.summary); if (r.warning) toast(r.warning.text, true); }
        else { draw(g.summary); toast(err instanceof TypeError ? 'The connection dropped. Tap the button again: if it was already written, it is free.' : err.message, true); }
      };
      draw(g.summary);
      const left = [s.undated ? `${plural(s.undated, one, many)} without a full date cannot be counted everywhere` : '', s.tagged - s.size - s.undated > 0 ? `${s.tagged - s.size - s.undated} left out: no name and date read yet, or the same person twice` : ''].filter(Boolean).join('; ');
      fill($body,
        h('div', { class: 'rs-title' }, h('div', { class: 'simname' }, g.category), h('div', { class: 'muted small' }, `${plural(s.size, one, many)} counted, against ${fmtN(s.rest)} ordinary people.${left ? ` ${left[0].toUpperCase()}${left.slice(1)}.` : ''}`)),
        s.size >= 3 ? $explain : null,
        s.size >= 3 ? $list : h('p', { class: 'muted' }, 'A group needs at least three with a name and a full date before anything can be said about it.'));
    }

    // ---------- Save to Vault: none ticked, the owner picks ----------
    async function saveView(id) {
      const $body = h('div', { class: 'stack' }, h('p', { class: 'muted' }, 'Opening…'));
      let g = null;
      render(h('div', { class: 'screen stack qscreen rs-screen' }, pageTop('Save to Vault', () => go(g ? answerOf(g) : '#/ask')), $body));
      try { g = await api(`/api/research/${id}`); } catch (err) { fail($body, err); return; }
      const list = g.people.filter((p) => p.on && !p.vault && p.chart_name), had = g.people.filter((p) => p.on && p.vault).length;
      const picked = new Set(), rows = [];
      const $save = h('button', { type: 'button', class: 'btn-primary btn-block' }), $all = h('button', { type: 'button', class: 'btn btn-block' });
      const label = () => { $save.textContent = picked.size ? `Save ${fmtN(picked.size)} to Vault` : 'Tick Who to Save'; $save.disabled = !picked.size; $all.textContent = picked.size === list.length ? 'Untick All' : `Tick All ${fmtN(list.length)}`; };
      const row = (p) => {
        const $box = h('input', { type: 'checkbox' }); $box.checked = picked.has(p.ref);
        $box.onchange = () => { if ($box.checked) picked.add(p.ref); else picked.delete(p.ref); label(); };
        rows.push([$box, p.ref]);
        const mark = !p.birth_date ? 'No Date: Saves the Name Only' : !p.checked && !p.fixed ? 'Date Not Confirmed' : '';
        return h('label', { class: 'rs-row' }, $box, h('span', { class: 'rs-rowtext' }, h('b', {}, p.chart_name === p.known_as ? p.known_as : `${p.known_as}: ${p.chart_name}`), h('span', { class: 'muted small' }, [p.fit, longDate(p.birth_date)].filter(Boolean).join(' · ')), mark ? h('span', { class: 'rs-marks' }, h('span', { class: 'rs-mark warn' }, mark)) : null));
      };
      $all.onclick = () => { if (picked.size === list.length) picked.clear(); else for (const p of list) picked.add(p.ref); for (const [$b, ref] of rows) $b.checked = picked.has(ref); label(); };
      const $list = h('div', { class: 'card rs-list' }); let shown = 0;
      const more = () => { const next = list.slice(shown, shown + 150); shown += next.length; const $m = $list.querySelector('.rs-morep'); if ($m) $m.remove(); $list.append(...next.map(row)); if (shown < list.length) $list.append(h('button', { type: 'button', class: 'btn btn-block rs-morep', onclick: more }, `Show ${Math.min(150, list.length - shown)} More of ${fmtN(list.length - shown)}`)); };
      more();
      $save.onclick = async () => {
        const todo = list.filter((p) => picked.has(p.ref)); if (!todo.length) return;
        count('research.save_all'); $save.disabled = true; $all.disabled = true;
        const $tmp = h('div', { class: 'rs-offscreen' }); document.body.append($tmp);
        let done = 0; const failed = [];
        for (const p of todo) {
          $save.textContent = `Saving ${done + failed.length + 1} of ${todo.length}…`;
          try { const svg = drawnChart(inputsOf(p)); fill($tmp, svg); await saveChart(p.chart_name, p.birth_date, p.known_as, svg); done++; }
          catch (err) { failed.push(`${p.known_as}: ${err.message}`); }
        }
        $tmp.remove();
        toast(failed.length ? `Saved ${done}. Not saved: ${failed.join('; ')}` : `Saved ${done} to the vault`, failed.length > 0);
        if (failed.length) saveView(id); else swap(answerOf(g));
      };
      label();
      fill($body, had ? h('p', { class: 'muted small', style: 'margin:0' }, `${plural(had, 'is', 'are')} already in your vault and not listed.`) : null,
        list.length ? $all : h('p', { class: 'muted' }, 'Everyone here is already in your vault.'), list.length ? $list : null, list.length ? h('div', { class: 'rs-foot' }, $save) : null);
    }

    // ---------- one person ----------
    async function personView(id, ref) {
      const $body = h('div', { class: 'stack' }, h('p', { class: 'muted' }, 'Opening…'));
      let g = null;
      render(h('div', { class: 'screen stack qscreen rs-screen' }, pageTop('From the Answer', () => go(g ? answerOf(g) : '#/ask')), $body));
      try { g = await api(`/api/research/${id}`); } catch (err) { fail($body, err); return; }
      const draw = () => {
        const p = g.people[ref];
        if (!p) { fill($body, h('p', { class: 'err' }, 'That person is not in this research.')); return; }
        const biz = p.kind === 'business';
        const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(p.birth_date || '');
        const box = (ph, value, attrs = {}) => h('input', { type: 'text', inputmode: 'numeric', placeholder: ph, autocomplete: 'off', value, ...attrs });
        const $name = h('input', { type: 'text', placeholder: biz ? 'Registered name' : 'Full birth name', autocomplete: 'off', autocapitalize: 'words', spellcheck: 'false', value: p.chart_name || '' });
        const $day = box('day', m ? String(+m[3]) : '', { maxlength: 2 }), $month = box('month', m ? String(+m[2]) : '', { maxlength: 2 }), $year = box('year', m ? m[1] : '', { maxlength: 4 });
        const $chart = h('div', { class: 'nscope-box' });
        let now = false, svg = null;
        const inp = () => ({ day: $day.value, month: $month.value, year: $year.value, name: now ? p.name_now : $name.value });
        const paint = () => { svg = drawnChart(inp()); fill($chart, svg); };
        // Birth Name / Name Now (owner 2026-11-23): the birth name is the chart that counts; the changed name is one tap away.
        const $which = p.name_now ? h('div', { class: 'chips' }) : null;
        const chips = () => { if ($which) fill($which, ...[[false, 'Birth Name'], [true, 'Name Now']].map(([v, t]) => h('button', { type: 'button', class: 'chip' + (now === v ? ' active' : ' off'), onclick: () => { now = v; count('research.name_now'); chips(); paint(); $shown.textContent = now ? p.name_now : $name.value; saveText(); } }, t))); };
        const $shown = h('b', {}, p.chart_name || '');
        const $keep = h('button', { type: 'button', class: 'btn btn-block hidden' }, 'Keep This Fix');
        const dateIn = () => { const d = Number($day.value), mo = Number($month.value), y = Number($year.value); return !$day.value.trim() && !$month.value.trim() && !$year.value.trim() ? '' : d >= 1 && d <= 31 && mo >= 1 && mo <= 12 && y >= 1000 ? `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}` : null; };
        const changed = () => $name.value.trim() !== (p.chart_name || '') || dateIn() !== (p.birth_date || '');
        for (const el of [$name, $day, $month, $year]) el.addEventListener('input', () => { if (now) { now = false; chips(); } $shown.textContent = $name.value; paint(); $keep.classList.toggle('hidden', !changed()); });
        $keep.onclick = async () => {
          const date = dateIn();
          if (!$name.value.trim()) { toast('Type a name first.', true); return; }
          if (date === null) { toast('Fill in the whole date, or clear all three boxes.', true); return; }
          count('research.fix'); $keep.disabled = true;
          try { g = await send(`/api/research/${id}/person/${ref}`, 'PUT', { birth_name: $name.value.trim(), birth_date: date }); toast('Fix kept. The counts now use it.'); draw(); } catch (err) { toast(err.message, true); $keep.disabled = false; }
        };
        const $save = h('button', { type: 'button', class: 'btn-primary btn-block' });
        const saveText = () => { $save.textContent = now ? 'Save the Name Now Chart to Vault' : p.vault ? 'In Your Vault ✓ Open the Chart' : 'Save to Vault'; };
        $save.onclick = async () => {
          if (!now && p.vault) { go(`#/chart/${p.vault.id}?sheet=1`); return; }
          const name = (now ? p.name_now : $name.value).trim(), date = dateIn();
          if (!name) { toast('Type a name first.', true); return; }
          if (date === null) { toast('Fill in the whole date, or clear all three boxes to save the name only.', true); return; }
          count('research.save'); $save.disabled = true; $save.textContent = 'Saving…';
          try {
            const r = await saveChart(name, date, p.known_as, svg);
            toast(`Saved “${p.known_as}” to the vault`);
            if (!now) p.vault = { id: r.id, title: p.known_as };
            $save.disabled = false; saveText();
            go(`#/chart/${r.id}?sheet=1`);
          } catch (err) { toast(err.message, true); $save.disabled = false; saveText(); }
        };
        const $quick = h('button', { type: 'button', class: 'btn btn-block', onclick: () => { count('research.quick'); try { localStorage.setItem('quickDraft', JSON.stringify(inp())); } catch {} go('#/quick'); } }, 'Open in Quick Chart');
        const $in = h('button', { type: 'button', class: 'btn btn-block' }, p.on ? 'Take Out of This Group' : 'Put Back Into This Group');
        $in.onclick = async () => {
          count('research.tick'); p.on = !p.on;
          try { await send(`/api/research/${id}/off`, 'PUT', { p: g.people.filter((x) => !x.on).map((x) => x.ref), v: g.vault.filter((v) => !v.on).map((v) => v.id) }); toast(p.on ? 'Back in the group' : 'Taken out of the group'); draw(); } catch (err) { p.on = !p.on; toast(err.message, true); }
        };
        const src = (label, s) => (s ? h('div', {}, h('span', { class: 'muted small' }, `${label} `), h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.site)) : null);
        chips(); paint(); saveText();
        fill($body, h('div', { class: 'card stack lookup-card' },
          $chart, $which,
          h('div', {}, h('h2', { class: 'lookup-who' }, p.known_as), p.who ? h('div', { class: 'muted small' }, p.who) : null),
          h('div', { class: 'lookup-facts' },
            h('div', {}, h('span', { class: 'muted small' }, 'Chart drawn from '), $shown),
            h('div', {}, h('span', { class: 'muted small' }, biz ? 'Registered name ' : 'Birth name '), h('b', {}, p.birth_name || 'not found')),
            p.name_now ? h('div', {}, h('span', { class: 'muted small' }, 'Name now '), h('b', {}, p.name_now)) : null,
            h('div', {}, h('span', { class: 'muted small' }, biz ? 'Started ' : 'Born '), h('b', {}, longDate(p.birth_date) || 'date not found')),
            p.why ? h('div', {}, h('span', { class: 'muted small' }, `In ${g.category} because `), h('b', {}, p.why)) : null),
          p.fit ? h('p', { class: 'muted small', style: 'margin:0' }, `Fits the question: ${p.fit}.`) : null,
          p.name_now ? h('p', { class: 'muted small', style: 'margin:0' }, 'The patterns count the birth name. Name Now shows the chart of the name used today.') : null,
          !p.on ? h('p', { class: 'lookup-warn small' }, 'Taken out of this group: not counted in the patterns.') : null,
          !p.drawable ? h('p', { class: 'lookup-warn small' }, 'No full date was found, so this chart cannot be counted in the patterns. Type the date below if you know it.') : !p.checked && !p.fixed ? h('p', { class: 'lookup-warn small' }, p.check_failed ? 'No web page was found that gives this date. It is what the AI already knew. Check it before you rely on it, or fix it below.' : 'Date not confirmed: the AI wrote it from what it already knew, without opening a web page this time. Check the Dates (on the list screen) looks it up.') : null,
          p.was ? h('p', { class: 'muted small', style: 'margin:0' }, `Corrected by Check the Dates.${p.was.birth_date ? ` The search first said ${longDate(p.was.birth_date) || p.was.birth_date}.` : ''}${p.was.birth_name ? ` The birth name was first given as ${p.was.birth_name}.` : ''}`) : null,
          p.fixed ? h('div', { class: 'muted small' }, 'The name or date was fixed by you.') : null,
          src('They belong, found on', p.member_source), src('Name found on', p.name_source), src('Date found on', p.date_source),
          h('div', { class: 'muted small' }, 'Wrong? Fix the name or date here; the chart redraws.'),
          h('div', { class: 'row lookup-fields' }, $day, $month, $year),
          h('div', { class: 'row lookup-fields' }, $name),
          $keep, $save, $quick, $in));
      };
      draw();
    }

    routes.research = function researchView(_, query) {
      count('screen.research');
      const q = query || new URLSearchParams();
      const id = Number(q.get('id'));
      if (!id) return swap('#/ask'); // the old Groups tab: one Ask box since 2026-12-23
      if (q.get('p') !== null && q.get('p') !== '') return personView(id, Number(q.get('p')));
      if (q.get('view') === 'who') return whoView(id);
      if (q.get('view') === 'save') return saveView(id);
      return resultsView(id);
    };
    return { USAGE_LABELS, statusCard, workingText };
  }
  root.Research = { install };
})(typeof globalThis !== 'undefined' ? globalThis : this);
