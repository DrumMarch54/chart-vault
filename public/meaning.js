/* What a number means where it sits. Tap a number on a drawn chart (the viewer, the Quick Chart) once and an
   outline goes round it; tap it again and this page opens, ONE page (owner's design 2026-12-05): what the spot is,
   the course's words for that number in that position (a box saying whether they were written for this exact spot,
   borrowed from a similar one, or there are none; whether it is balanced there; the charts with it there), for a
   center the two numbers together (the course's points, then the paid reading), then rows that open the number in
   general, the other number in the center and the diamonds it comes from. Ask sits at the foot. The server does the lookup (GET /api/meaning, server/meaning.js); nothing here guesses a
   meaning. app.js hands over its plumbing through Meaning.install. */
(function (root) {
  'use strict';
  function install({ h, fill, api, count, go, overlay, overlayGone, positionHash }) {
    const VERDICT = { balanced: ['Balanced Here', 'ok'], semi: ['Semi-Balanced Here', 'mid'], unbalanced: ['Unbalanced Here', 'err'] };
    const titleCase = (s) => String(s).replace(/(^|[\s(+])([a-z])/g, (m, pre, c) => pre + c.toUpperCase());
    // Course text with a little markdown: a leading bold title line, bold marks and heading marks go; line breaks
    // inside a paragraph become spaces; blank lines split paragraphs.
    const clean = (t) => String(t).replace(/^\s*(?:#+\s*)?\*\*[^*\n]{1,80}\*\*\s*\n/, '').replace(/\*\*/g, '').replace(/(^|\n)#+\s*/g, '$1').replace(/[ \t]+\n/g, '\n').replace(/(^|\n)\s*-{3,}\s*(?=\n|$)/g, '$1');
    const paras = (text) => clean(text).split(/\n{2,}/).map((p) => p.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean);
    const tail = (heading) => String(heading || '').split(' > ').pop().replace(/\*\*/g, '').replace(/[^\w\s/'’:().,+&-]/g, '').replace(/\s+/g, ' ').trim();
    // Where the words come from: the book's short name and its page(s) when the passage is from a course PDF with
    // page marks (knowledge/books.json), else the document's title. "Name Numeroscopes book · 7 in the Heart Center · p. 140".
    const pages = (p) => (!p.page ? '' : p.pageEnd && p.pageEnd !== p.page ? `pp. ${p.page}–${p.pageEnd}` : `p. ${p.page}`);
    const card = (p) => h('div', { class: 'mcard' }, h('div', { class: 'mfrom' }, [p.book || p.title, tail(p.heading), pages(p)].filter(Boolean).join(' · ')), ...paras(p.text).map((t) => h('p', {}, t)),
      p.source ? h('button', { type: 'button', class: 'mdocbtn', onclick: () => openDoc(p) }, 'Open the Document ›') : null);

    // "Open the Document" (owner 2026-11-07): the whole document a card's words come from, opened AT those words
    // (marked), with what is written above and below; Show Earlier / Show More read further (GET /api/knowledge/doc,
    // server/doc.js). One step in Back history, over the meaning page.
    const inline = (t) => String(t).replace(/<[^>]*>/g, '').split('**').map((part, i) => (i % 2 ? h('b', {}, part) : part)).filter((x) => x !== '');
    const docBlock = (b) => {
      if (b.heading) return h(`h${Math.min(b.heading + 1, 5)}`, { class: 'dblock dhead', 'data-n': b.n }, ...inline(b.text.replace(/^\*\*|\*\*$/g, '')));
      const lines = b.text.split('\n').map((l) => l.trim()).filter(Boolean);
      const items = lines.filter((l) => /^[-*•]\s+/.test(l));
      if (items.length && items.length === lines.length) return h('ul', { class: 'dblock', 'data-n': b.n }, ...items.map((l) => h('li', {}, ...inline(l.replace(/^[-*•]\s+/, '')))));
      return h('p', { class: 'dblock', 'data-n': b.n }, ...inline(lines.join(' ')));
    };
    function openDoc(p) {
      count('meaning.open_doc');
      const $body = h('div', { class: 'dbody' }, h('p', { class: 'muted' }, 'Opening the document…'));
      const $title = h('h1', { class: 'mtitle' }, p.book || p.title || 'Course Document');
      const close = () => { $pop.remove(); overlayGone($pop); };
      const $pop = h('div', { class: 'wordpop mpop docpop' },
        h('div', { class: 'pagetop' }, h('button', { type: 'button', class: 'btn iconbtn', 'aria-label': 'Close', onclick: close }, '‹'), h('div', { class: 'mhead' }, $title, h('div', { class: 'muted small msub' }, 'The words you were reading are marked in yellow.'))),
        $body);
      overlay($pop, close); document.body.append($pop);
      let from = 0, to = 0, total = 0;
      const $earlier = h('button', { type: 'button', class: 'btn btn-block dmore' }, '↑ Show Earlier');
      const $later = h('button', { type: 'button', class: 'btn btn-block dmore' }, 'Show More ↓');
      const $doc = h('div', { class: 'mcard ddoc' });
      const more = async (dir) => {
        const a = dir < 0 ? Math.max(0, from - 80) : to, b = dir < 0 ? from : to + 80;
        if (a >= b) return;
        const btn = dir < 0 ? $earlier : $later; btn.disabled = true;
        try {
          const w = await api('/api/knowledge/doc?' + new URLSearchParams({ source, from: a, to: b }));
          const nodes = w.blocks.map(docBlock);
          if (dir < 0) { const keep = $doc.firstChild; const y0 = keep ? keep.getBoundingClientRect().top : 0; $doc.prepend(...nodes); from = w.from; if (keep) $pop.scrollTop += keep.getBoundingClientRect().top - y0; }
          else { $doc.append(...nodes); to = w.to; }
        } catch (err) { toastErr(btn, err); }
        btn.disabled = false; showButtons();
      };
      const toastErr = (btn, err) => { btn.textContent = err.message; };
      const showButtons = () => { $earlier.hidden = from <= 0; $later.hidden = to >= total; };
      $earlier.onclick = () => more(-1); $later.onclick = () => more(1);
      // p.number (Year Rows, owner 2026-11-08): that number's own section in the number books.
      let source = p.source || '';
      const q = p.number ? { number: String(p.number) } : { source, text: String(p.text || '').slice(0, 600), heading: p.heading || '' };
      api('/api/knowledge/doc?' + new URLSearchParams(q)).then((w) => {
        source = w.source; from = w.from; to = w.to; total = w.total;
        if (w.book) $title.textContent = w.book;
        if (w.title && !p.book) $title.textContent = w.title;
        fill($doc, ...w.blocks.map(docBlock));
        fill($body, w.at === null || w.at === undefined ? h('p', { class: 'muted small' }, 'These words could not be found in the document, so it opens at the top.') : null, $earlier, $doc, $later);
        showButtons();
        if (w.at !== null && w.at !== undefined) {
          // the found block, and the paragraph under it when it is a heading line
          const hit = $doc.querySelector(`[data-n="${w.at}"]`);
          if (hit) {
            hit.classList.add('dhl');
            if (hit.classList.contains('dhead') && hit.nextElementSibling && !hit.nextElementSibling.classList.contains('dhead')) hit.nextElementSibling.classList.add('dhl');
            requestAnimationFrame(() => hit.scrollIntoView({ block: 'center' }));
          }
        }
      }).catch((err) => fill($body, h('p', { class: 'err' }, err.message)));
    }
    // A section: the short points first (knowledge/bits.json, the course's words shortened), the full course words
    // folded under "Course Words" (owner 2026-10-19). With no points yet, the course words show open.
    // "**words**" in a point = words that should stand out: shown bold (text nodes only, never HTML).
    const boldParts = (t) => String(t).split('**').map((part, i) => (i % 2 ? h('b', {}, part) : part)).filter((x) => x !== '');
    // A point written by hand from a book page carries its own citation (bits "cites": one per point): a small
    // "Essence book p. 47" tag at its end. The other points were written from the course words shown under
    // "Course Words": the card's foot names those books and pages, so every point can be checked in the book.
    // a book page ("Essence book p. 47") or the minute of a lecture ("Sub-chart Rules lecture at 8:07")
    const cite = (c) => (c && c.book ? h('span', { class: 'mcite' }, `${c.book}${c.page ? ` p. ${c.page}` : c.at ? ` at ${c.at.replace(/^0/, '')}` : ''}`) : null);
    const docTitle = (t) => String(t).replace(/^[A-Z][A-Za-z0-9-]*-v\d+\s*\((.+)\)$/, '$1'); // "NU-Superdates-INT-v1 (Success Codes & Superdates)"
    const bookPages = (passages) => {
      const by = new Map(), docs = [];
      for (const p of passages) {
        if (p.book && p.page) { const r = by.get(p.book) || { a: p.page, b: p.pageEnd || p.page }; r.a = Math.min(r.a, p.page); r.b = Math.max(r.b, p.pageEnd || p.page); by.set(p.book, r); }
        else if (p.title && !docs.includes(docTitle(p.title))) docs.push(docTitle(p.title));
      }
      return [...[...by].map(([book, r]) => `${book} ${r.a === r.b ? `p. ${r.a}` : `pp. ${r.a}–${r.b}`}`), ...docs];
    };
    // The pieces the number screen is built from (the screen itself: open() below).
    const kindOf = (title) => (/out of balance|imbalance|unbalanced/i.test(title || '') ? 'err' : /in balance|balanced/i.test(title || '') ? 'ok' : /^Only With/.test(title || '') ? 'other' : title ? 'topic' : '');
    const capFirst = (t) => t.replace(/^([^A-Za-z0-9]*)([a-z])/, (m, pre, c) => pre + c.toUpperCase());
    const point = (t, c) => h('div', { class: 'mpt' }, h('i', { class: 'mdot', 'aria-hidden': 'true' }),
      h('div', { class: 'mpt-x' }, ...boldParts(capFirst(String(t).trim())), c ? h('div', {}, cite(c)) : null));
    const label = (text, color) => h('div', { class: `ns-label c-${color}` }, h('i', { class: 'mdot', 'aria-hidden': 'true' }), text);
    const group = (g) => {
      const k = kindOf(g.title);
      return h('div', { class: `mgrp ns-strip ${k}` },
        g.title ? h('div', { class: 'mgrp-h' }, k === 'ok' ? 'In Balance' : k === 'err' ? 'Out of Balance' : titleCase(g.title)) : null,
        g.note ? h('div', { class: 'mblk mnote' }, g.note) : null,
        h('div', { class: 'mblk mpts' }, ...g.points.map((t, i) => point(t, g.cites && g.cites[i]))));
    };
    // The short points, where they came from, and the full course words behind one button (shown open when there
    // are no points yet). `empty` = the one line shown when the course has nothing here.
    const wordsBody = ({ bits, passages = [], empty }) => {
      if (!bits && !passages.length) return h('div', { class: 'ns-empty' }, empty);
      const own = bits && bits.groups.some((g) => g.cites && g.cites.some(Boolean));
      const from = bits && !own ? bookPages(passages) : [];
      const foot = [];
      if (from.length) foot.push(h('div', { class: 'mfoot-from' }, `From ${from.join(' · ')}`));
      if (bits && passages.length) {
        const $words = h('div', { class: 'mwords', hidden: true }, ...passages.map(card));
        const $btn = h('button', { type: 'button', class: 'mmore', 'aria-expanded': 'false', onclick: () => {
          $words.hidden = !$words.hidden; $btn.setAttribute('aria-expanded', String(!$words.hidden));
          $btn.textContent = $words.hidden ? 'Course Words' : 'Hide the Course Words';
          if (!$words.hidden) count('meaning.course_words');
        } }, 'Course Words');
        foot.push($btn, $words);
      } else if (passages.length) foot.push(...passages.map(card));
      return h('div', { class: 'ns-words' }, ...(bits ? bits.groups.map(group) : []), foot.length ? h('div', { class: 'mblk mfoot' }, ...foot) : null);
    };
    // About the number in general (owner 2026-11-23): the owner's own guide and Number Notes, wherever it sits. One
    // folded row: its title and opening lines; open = the opening lines in full, every section of the guide as
    // written, then the owner's notes. Under the spot's own words, never mixed into them.
    const guideBody = (g) => {
      const groups = [...(g.groups || []).map((x) => ({ ...x, title: /^(?:Balanced|Unbalanced) Manifestation$/.test(x.title) ? x.title.replace(' Manifestation', '') : x.title })),
        ...(g.notes || []).map((x) => ({ title: x.title ? `Your Notes on ${x.title}` : 'Your Number Notes', points: x.points, notes: true }))];
      return h('div', { class: 'ns-guide' }, g.intro ? h('div', { class: 'mblk mguide-i' }, ...boldParts(g.intro)) : null,
        ...groups.map(group),
        h('div', { class: 'mblk mfoot-from' }, `From ${[g.book ? `your ${g.book}` : null, g.notes ? 'your Number Notes' : null].filter(Boolean).join(' and ')}`));
    };
    // A combination's points (owner 2026-11-07): the course writes "3 + 6 Combinations (and 12/3 + 6, 3 + 15/6, etc.)" as
    // one family, so some points are about one exact compound number. A point that names a compound this chart does NOT
    // have moves to its own group, titled with those numbers, so the family's words never pass for this chart's own.
    const COMPOUND = /\b(\d{1,2})\/(\d)\b/g;
    const pairSplit = (bits, own) => {
      if (!bits) return bits;
      const mine = new Set(own);
      const groups = [];
      for (const g of bits.groups) {
        const keep = { ...g, points: [], cites: g.cites ? [] : undefined }, other = { named: new Set(), points: [] };
        g.points.forEach((t, i) => {
          const named = [...String(t).matchAll(COMPOUND)].map((x) => x[0]).filter((x) => !mine.has(x));
          if (!named.length) { keep.points.push(t); if (keep.cites) keep.cites.push(g.cites[i]); return; }
          for (const x of named) other.named.add(x);
          other.points.push(t);
        });
        if (keep.points.length) groups.push(keep);
        if (other.points.length) {
          const n = [...other.named].sort((a, b) => parseInt(a) - parseInt(b));
          const list = n.length > 1 ? `${n.slice(0, -1).join(', ')} or ${n[n.length - 1]}` : n[0];
          groups.push({ title: `Only With ${list}`, note: `This chart has ${own.join(' and ')}, not ${list}. Each point says which numbers it is about; shown because the course writes them as one family.`, points: other.points });
        }
      }
      return { ...bits, groups };
    };

    // Ask About This (owner 2026-11-07): a question about this number in this spot, answered by the AI from the
    // course's words for it (POST /api/meaning/ask, server/spot-ask.js). Paid: the button says so. Answers stay on
    // the page while it is open, newest first.
    const answerParts = (text) => String(text).split(/\n{2,}/).map((t) => t.trim()).filter(Boolean).map((t) => (/^[-*•] /m.test(t)
      ? h('ul', {}, ...t.split('\n').map((l) => l.replace(/^[-*•]\s+/, '').trim()).filter(Boolean).map((l) => h('li', {}, ...boldParts(l))))
      : h('p', {}, ...boldParts(t.replace(/^#+\s*/, '').replace(/\n/g, ' ')))));
    function askBox(m, spot) {
      return askPanel({ count: 'meaning.ask', placeholder: `Ask about ${m.text} here, like “what does it do in love?”`,
        intro: `The AI answers from the course's words on ${m.text} here, the numbers beside it and its connected diamonds, and names its sources.`,
        from: 'Answered from the course\'s words for this spot',
        send: (question) => api('/api/meaning/ask', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...spot, question }) }) });
    }
    // The question box itself, shared with Ask About This Reading on picked numbers (public/picks.js, owner 2026-12-05).
    // send(question, history) -> { text, usd }; history = the earlier questions and answers in this box, oldest first,
    // so a follow-up knows what it is about. Answers show newest first under the box.
    function askPanel({ title = 'Ask About This', count: countName, placeholder, intro, from, send }) {
      const $q = h('textarea', { class: 'maskq', rows: 3, maxlength: 500, placeholder });
      const $answers = h('div', { class: 'stack' });
      const history = [];
      const label2 = 'Ask (about 2 to 3 cents)';
      const $btn = h('button', { type: 'button', class: 'btn btn-primary btn-block' }, label2);
      $btn.onclick = async () => {
        const question = $q.value.trim();
        if (!question) { $q.focus(); return; }
        count(countName);
        $btn.disabled = true; $btn.textContent = 'Reading the course…';
        try {
          const r = await send(question, history.slice());
          history.push({ q: question, a: r.text });
          $answers.prepend(h('div', { class: 'mbits manswer' }, h('div', { class: 'mbits-t' }, question), ...answerParts(r.text),
            h('div', { class: 'mbits-from' }, `${from} · $${Number(r.usd).toFixed(3)}`)));
          $q.value = '';
        } catch (err) {
          $answers.prepend(h('p', { class: 'err' }, err.message));
        }
        $btn.disabled = false; $btn.textContent = label2;
      };
      return h('section', { class: 'ns-sec mask' }, label(title, 'ask'),
        h('div', { class: 'mblk' }, h('p', { class: 'muted small', style: 'margin:0 0 8px' }, intro), $q, $btn, $answers));
    }
    // A combination card (owner's parts, never renamed or reordered: combinations.md "How it gets built"): the pair as
    // two chips, the phrases, By Position, What They Share / What Sets Them Apart, What the Course Says, My Reasoning
    // (separate points), At Its Best, At Its Worst, the number they make, and This Is Off. Every "(17/8)" stands out.
    const withNums = (t) => String(t).split(/(\s*\([^()]*\d[^()]*\))/).filter((x) => x !== '').map((x) => (/^\s*\(.*\d.*\)$/.test(x) ? h('span', { class: 'nc-n' }, ` ${x.trim().slice(1, -1)}`) : x));
    const HOW = { tiny: 'Tiny', short: 'Short', medium: 'Medium', long: 'Long', paragraphs: 'Paragraphs', bullets: 'Bullet Points', bits: 'Pithy Points', dodont: 'Do and Don\'t', balance: 'In Balance vs Out', qa: 'Questions and Answers', day: 'A Day in Their Life', plain: 'Plain', lofty: 'Lofty', blunt: 'Blunt', low: 'Low', high: 'High', xhigh: 'Extra High' };
    // The layouts that carry a lead word on each item (owner 2026-12-07): Do / Don't and In Balance / Out of Balance as two
    // colored groups, Questions and Answers as a question in bold over its answer. An item without its lead word is a plain point.
    const ptRow = (t) => h('li', {}, ...withNums(t));
    const twoGroups = (list, sides) => h('div', { class: 'nc-two' }, ...sides.map(([re, title, cls]) => {
      const mine = list.filter((t) => re.test(t)).map((t) => t.replace(re, '').trim());
      return mine.length ? h('div', { class: `nc-grp ${cls}` }, h('span', { class: 'nc-pl' }, title), h('ul', { class: 'nc-list' }, ...mine.map(ptRow))) : null;
    }), h('ul', { class: 'nc-list' }, ...list.filter((t) => !sides.some(([re]) => re.test(t))).map(ptRow)));
    const LAID = {
      dodont: (list) => twoGroups(list, [[/^\s*do\s*:\s*/i, 'Do', 'ok'], [/^\s*don[’']?t\s*:\s*/i, 'Don\'t', 'err']]),
      balance: (list) => twoGroups(list, [[/^\s*in balance\s*:\s*/i, 'In Balance', 'ok'], [/^\s*out of balance\s*:\s*/i, 'Out of Balance', 'err']]),
      qa: (list) => h('div', { class: 'nc-qa' }, ...list.map((t) => { const m = /^\s*Q:\s*(.*?)\s*A:\s*([\s\S]*)$/.exec(t); return m ? h('div', { class: 'nc-qai' }, h('b', {}, ...withNums(m[1])), h('p', {}, ...withNums(m[2]))) : h('p', {}, ...withNums(t)); })),
    };
    const PILL = { paragraphs: 'Paragraphs', bullets: 'Bullets', bits: 'Pithy', dodont: 'Do and Don\'t', balance: 'Balance', qa: 'Q and A', day: 'A Day' };
    // one number read alone (owner 2026-12-26) has no length or layout: it is always a sentence to a few
    const pillOf = (c) => (c.one ? [HOW[c.voice || 'plain'], c.note ? 'Your Line' : null, c.effort ? `${HOW[c.effort] || 'Medium'} Thinking` : null].filter(Boolean).join(' · ') : null) || [c.mode === 'brainstorm' ? 'Brainstorm' : null, HOW[c.length || 'medium'], PILL[c.layout || 'paragraphs'], c.voice ? HOW[c.voice] : null].filter(Boolean).join(' · ');
    const howMade = (c) => (c.one ? ['One Number', `${HOW[c.voice || 'plain']} Voice`, c.effort ? `${HOW[c.effort] || 'Medium'} Thinking` : null].filter(Boolean) : null) || [c.mode === 'brainstorm' ? 'Brainstorm' : null, HOW[c.length || 'medium'], HOW[c.layout || 'paragraphs'], c.voice ? `${HOW[c.voice]} Voice` : null, c.effort ? `${HOW[c.effort] || 'Medium'} Thinking` : null].filter(Boolean);
    const ncPart = (title, ...body) => h('div', { class: 'nc-part' }, h('div', { class: 'nc-pl' }, title), ...body.filter(Boolean));
    // Writing a paid card (owner 2026-12-07: "Failed to fetch" after leaving the app while it wrote). The tap only STARTS
    // the job on the server and comes straight back; the screen then asks how it is going every 3 s, and at once when
    // the app comes back to the front. A dropped line, the app in the background, a server restart: it just asks again.
    // Only the server saying so ends it: the card, the AI's own error word for word, or "not being written".
    async function cardWrite(url, body, onWait) {
      let w = null;
      try { w = await api(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); }
      catch (err) { if (!err.network) throw err; } // the request may have reached the server: ask
      const t0 = Date.now();
      const nap = () => new Promise((ok) => { const done = () => { clearTimeout(t); document.removeEventListener('visibilitychange', seen); ok(); }; const seen = () => { if (!document.hidden) done(); }; const t = setTimeout(done, 3000); document.addEventListener('visibilitychange', seen); });
      let lost = 0;
      while (!w || w.writing) {
        if (Date.now() - t0 > 12 * 60_000) throw new Error('Still not written after 12 minutes. Open these numbers again later: the reading may be there.');
        if (onWait) onWait(Math.round((Date.now() - t0) / 1000), lost);
        await nap();
        try { w = await api(`${url}?${new URLSearchParams({ key: body.key })}`); lost = 0; }
        catch (err) {
          if (err.status === 404) throw new Error(w ? 'The server restarted while it was writing, so this one was lost. Tap the button again.' : 'The tap never reached the server (no signal at that moment). Nothing was charged. Tap the button again.');
          if (!err.network) throw err;
          lost++;
        }
      }
      return w;
    }
    // past 2 min the first AI service is usually stuck and the backup takes over (owner 2026-12-07: "is it running up a bill?")
    const waitWords = (s, lost) => (lost > 2 ? 'No signal… still trying' : s < 90 ? `Writing… ${s} s (about a minute)` : s < 150 ? `Still writing… ${Math.floor(s / 60)} min ${s % 60} s` : `${Math.floor(s / 60)} min ${s % 60} s: the first AI service is slow, the backup takes over. Only a finished reading is charged.`);
    // A combination card, design A (owner 2026-12-10, .brain/mockups/picks-screen-1.html: "make everything easy to read ...
    // not a cluster fuck of text"): the title and two phrases, The Reading, At Its Best / At Its Worst, What They Share,
    // then two small lines saying how it was made with This Is Off beside them. The two numbers are NOT repeated inside
    // the card: the screen's header says them. Numbers in the text are quiet colored words, not white boxes.
    function comboCard(c, key, pairName) {
      const tag = c.graded && c.unreviewed && c.unreviewed.length ? h('span', { class: 'nc-tag' }, `Not Graded Yet: ${c.unreviewed.map((u) => ({ phrases: 'Two Phrases', best: 'At Its Best', worst: 'At Its Worst' }[u] || u)).join(', ')}`) : null;
      const $note = h('textarea', { class: 'maskq', rows: 3, maxlength: 1000, placeholder: 'What is wrong with this reading? Your words go to the next writing chat.' });
      const $said = h('div', { class: 'muted small' });
      const $send = h('button', { type: 'button', class: 'btn btn-block' }, 'Send');
      const $offBox = h('div', { class: 'nc-offbox', hidden: true }, $note, $send, $said);
      $send.onclick = async () => {
        const note = $note.value.trim();
        if (!note) { $note.focus(); return; }
        $send.disabled = true;
        try {
          await api('/api/combo/off', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key, label: pairName, note }) });
          count('meaning.combo_off'); $note.value = ''; $said.textContent = 'Saved. The next writing chat reads it and fixes the card.';
        } catch (err) { $said.textContent = err.message; }
        $send.disabled = false;
      };
      const points = (list) => h('ul', { class: 'nc-list' }, ...list.map((t) => h('li', {}, ...withNums(t))));
      const reading = !(c.reading && c.reading.length) ? null
        : LAID[c.layout] ? LAID[c.layout](c.reading)
        : c.layout === 'bullets' || c.layout === 'bits' ? h('div', { class: `nc-${c.layout}` }, points(c.reading))
        : h('div', { class: 'nc-read' }, ...c.reading.map((t) => h('p', {}, ...withNums(t))));
      const sec = (title, ...body) => h('div', { class: 'nc-sec' }, h('div', { class: 'nc-pl' }, title), ...body.filter(Boolean));
      const how = c.by === 'app' ? [howMade(c).join(' · '), [c.model, c.written ? dateShort(c.written) : '', c.usd ? cents(c.usd) : ''].filter(Boolean).join(' · ')] : [];
      return h('div', { class: 'nc-card' },
        h('div', { class: 'nc-top' }, c.phrases[0] ? h('h2', { class: 'nc-title' }, c.phrases[0]) : null,
          c.phrases.length > 1 ? h('div', { class: 'nc-alts' }, ...c.phrases.slice(1).map((p) => h('span', {}, p))) : null, tag),
        // one number's reading is the whole card: no label over it
        reading ? (c.one ? h('div', { class: 'nc-sec' }, reading) : sec('The Reading', reading)) : null,
        !reading && c.position ? sec('By Position', h('p', { class: 'nc-p' }, ...withNums(c.position))) : null,
        !reading && c.reasoning && c.reasoning.length ? sec('My Reasoning', points(c.reasoning)) : null,
        c.best || c.worst ? h('div', { class: 'nc-bw' },
          c.best ? h('div', { class: 'nc-best' }, h('span', { class: 'nc-pl' }, 'At Its Best'), h('div', {}, ...withNums(c.best))) : null,
          c.worst ? h('div', { class: 'nc-worst' }, h('span', { class: 'nc-pl' }, 'At Its Worst'), h('div', {}, ...withNums(c.worst))) : null) : null,
        c.share ? sec(c.share.title, h('p', { class: 'nc-p' }, ...withNums(c.share.text))) : null,
        c.course ? sec('What the Course Says', h('div', { class: 'nc-quote' }, c.course.about ? h('small', {}, `Of ${c.course.about}:`) : null, h('div', {}, ...withNums(c.course.text)))) : null,
        c.made ? h('p', { class: 'nc-p nc-madeline' }, ...withNums(c.made)) : null,
        c.note ? h('div', { class: 'nc-you' }, `You added: “${c.note}”`) : null,
        h('div', { class: 'nc-foot' },
          h('div', { class: 'nc-how' }, ...how.map((l) => h('div', {}, l))),
          h('button', { type: 'button', class: 'nc-offlink', onclick: () => { $offBox.hidden = !$offBox.hidden; if (!$offBox.hidden) $note.focus(); } }, 'This Is Off')),
        $offBox);
    }
    const dateShort = (d) => { const t = new Date(`${d}T12:00:00`); return Number.isNaN(t.getTime()) ? d : t.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
    const short = (x) => titleCase(x.short || x.label);
    const money = (n) => `$${Number(n || 0).toFixed(2)}`;
    const cents = (n) => (Number(n) < 1 ? `${Math.max(1, Math.round(Number(n) * 100))}¢` : money(n));
    const spotName = (x) => short(x).replace(/ Main Vibration$/, ''); // "Mind Center 16/7", as the mockup and the course say
    // The number screen (owner's design 2026-11-28, canvas https://claude.ai/artifact/LTtfvpWuqXS1WCnZdsGCJg): the band,
    // three tabs the same on every spot (This Spot / The Number / Connections) and Ask at the foot. This Spot says in a
    // box which words you are reading (owner: "I don't know exactly what I'm looking at"): green = written for this exact
    // spot, amber = borrowed from a similar spot (named), dashed = nothing written. A diamond, a neighbor and Ask open a
    // screen of their own with Back, never unfolding in place (owner: no scrolling back up to close a fold).
    const SRC = { exact: 'Written for This Exact Spot', kind: 'Borrowed From a Similar Spot', none: 'Nothing Written for This Spot' };
    const statusOf = (x) => ((x.passages || []).some((p) => p.fit === 'exact') ? 'exact' : (x.passages || []).length || x.bits ? 'kind' : 'none');
    const headTail = (p) => { const t = tail(p.heading); return t && t === t.toUpperCase() ? titleCase(t.toLowerCase()) : t; };
    const fromLine = (p) => [headTail(p), p.book || p.title, pages(p)].filter(Boolean).join(' · ');
    const citeBooks = (bits) => [...new Set(bits.groups.flatMap((g) => [titleCase(g.title || ''), ...(g.cites || []).filter(Boolean).map((c) => c.book)]).filter(Boolean))].join(' · ');
    const srcBox = (x, what) => {
      const st = statusOf(x), ps = x.passages || [];
      const lines = [];
      if (st === 'exact') {
        const other = ps.filter((p) => p.fit !== 'exact');
        lines.push(bookPages(ps.filter((p) => p.fit === 'exact')).join(' · '));
        if (other.length) lines.push(`Some points are about ${x.text} in a similar spot: ${other.map(fromLine).join('; ')}.`);
      } else if (st === 'kind') {
        lines.push(`Nothing written on ${x.text} as the ${what}. These words are about ${x.text} in a similar spot:`);
        lines.push(ps.length ? ps.map(fromLine).join('; ') : citeBooks(x.bits));
      } else lines.push(`The course has no words on ${x.text} as the ${what}, or on a similar spot.`);
      return h('div', { class: `ns-src ${st}` }, h('i', { class: 'ns-src-i', 'aria-hidden': 'true' }, st === 'exact' ? '✓' : ''),
        h('div', { class: 'ns-src-t' }, h('b', {}, SRC[st]), ...lines.filter(Boolean).map((t) => h('span', {}, t))));
    };
    const slab = (text, cls = '') => h('div', { class: `ns-slab ${cls}` }, text);
    const card2 = (...kids) => h('div', { class: 'ns-card' }, ...kids.filter(Boolean));
    // In Balance / Out of Balance: one at a time behind a two-way switch; the strip keeps its green or red.
    const balance = (ok, err) => {
      const $g = h('div', {});
      const $ok = h('button', { type: 'button', class: 'on ok' }, 'In Balance'), $err = h('button', { type: 'button', class: 'err' }, 'Out of Balance');
      const pick = (g, on) => { fill($g, group(g)); $ok.classList.toggle('on', on === $ok); $err.classList.toggle('on', on === $err); };
      $ok.onclick = () => pick(ok, $ok); $err.onclick = () => pick(err, $err);
      pick(ok, $ok);
      return [h('div', { class: 'ns-seg', role: 'group' }, $ok, $err), h('div', { class: 'ns-card ns-bal' }, $g)];
    };
    // the number anywhere: its name and opening lines, In Balance / Out of Balance one at a time, the rest as cards
    const general = (g, text) => {
      if (!g) return [slab(`${text} in General`, 'gen'), h('div', { class: 'ns-empty' }, `Your guide has no entry for ${text} yet.`)];
      const groups = [...(g.groups || []), ...(g.notes || []).map((x) => ({ title: x.title ? `Your Notes on ${x.title}` : 'Your Number Notes', points: x.points }))];
      const ok = groups.find((x) => kindOf(x.title) === 'ok'), err = groups.find((x) => kindOf(x.title) === 'err');
      return [slab(`${text} in General`, 'gen'),
        card2(h('div', { class: 'ns-gname' }, h('b', {}, g.name || text), g.alt ? h('small', {}, g.alt) : null), g.intro ? h('div', { class: 'mblk mguide-i ns-gintro' }, ...boldParts(g.intro)) : null),
        ...(ok && err ? balance(ok, err) : [ok, err].filter(Boolean).map((x) => card2(group(x)))),
        ...groups.filter((x) => x !== ok && x !== err).map((x) => card2(group(x))),
        h('div', { class: 'muted small' }, `From ${[g.book ? `your ${g.book}` : null, g.notes ? 'your Number Notes' : null].filter(Boolean).join(' and ')}`)];
    };
    // The words of one spot: the short points (plain first, then In Balance / Out of Balance, then titled groups), the
    // full course words behind "Course Words", and the charts with the same number there.
    const words = (x, { onShow } = {}) => {
      const out = [], bits = x.bits, ps = x.passages || [];
      if (bits) {
        const ok = bits.groups.find((g) => kindOf(g.title) === 'ok'), err = bits.groups.find((g) => kindOf(g.title) === 'err');
        const rest = bits.groups.filter((g) => g !== ok && g !== err);
        for (const g of rest.filter((g) => !g.title)) out.push(card2(group(g)));
        if (ok && err) out.push(...balance(ok, err)); else for (const g of [ok, err].filter(Boolean)) out.push(card2(group(g)));
        for (const g of rest.filter((g) => g.title)) out.push(card2(group(g)));
      } else if (ps.length) out.push(...ps.map(card));
      const pills = [];
      let $words = null;
      if (bits && ps.length) {
        $words = h('div', { class: 'mwords', hidden: true }, ...ps.map(card));
        const $b = h('button', { type: 'button', class: 'ns-pill', 'aria-expanded': 'false', onclick: () => {
          $words.hidden = !$words.hidden; $b.setAttribute('aria-expanded', String(!$words.hidden));
          $b.textContent = $words.hidden ? 'Course Words' : 'Hide the Course Words';
          if (!$words.hidden) count('meaning.course_words');
        } }, 'Course Words');
        pills.push($b);
      }
      if (onShow) pills.push(x.count ? h('button', { type: 'button', class: 'ns-pill', onclick: onShow }, `${x.count} Chart${x.count === 1 ? '' : 's'} With ${x.text} Here ›`) : h('span', { class: 'ns-pill muted' }, `No Chart in the Vault Has ${x.text} Here`));
      return [...out, pills.length ? h('div', { class: 'ns-pills' }, ...pills) : null, $words];
    };
    const verdictText = (x) => (VERDICT[x.verdict] ? ` · ${VERDICT[x.verdict][0]}` : '');
    const band = (num, title, sub) => h('div', { class: 'ns-band' }, h('span', { class: 'ns-num' }, num), h('div', { class: 'ns-t' }, h('h1', { class: 'mtitle' }, title), h('div', { class: 'ns-sub' }, sub)));
    const chartName = (x) => x.chartLabel.replace(/ chart$/i, ' Chart');
    // A screen of its own over the number screen (a diamond, a combination, Ask): one step in Back history.
    function subScreen(num, title, sub, ...body) {
      const close = () => { $s.remove(); overlayGone($s); };
      const $s = h('div', { class: 'wordpop mpop nsub' },
        h('div', { class: 'ns-head' }, h('div', { class: 'pagetop ns-top' }, h('button', { type: 'button', class: 'btn iconbtn', 'aria-label': 'Back', onclick: close }, '‹'), band(num, title, sub))),
        h('div', { class: 'ns-body' }, ...body.filter(Boolean)));
      overlay($s, close); document.body.append($s);
      return close;
    }
    // Look Up a Number (home tool, owner 2026-12-10): the number in general on a screen of its own, the same words as
    // "N in General" on the number screen, with no chart behind it (GET /api/number-guide).
    function lookup(num) {
      api(`/api/number-guide?n=${num}`).then((g) => subScreen(g.text, `${g.text} in General`, g.name || '', ...general(g.guide, g.text)))
        .catch((err) => subScreen(String(num), 'Look Up a Number', '', h('p', { class: 'err' }, err.message)));
    }
    function open({ chart, position, sum, pair, rel, n, at, inputs }) {
      // one number page at a time; it may open over a screen of its own (the reading of one picked number: its
      // "What the Course Says" row, public/picks.js)
      if (document.querySelector('.mpop:not(.nsub)')) return;
      const $band = h('div', { class: 'ns-band' }, h('span', { class: 'ns-num' }, String(sum)), h('div', { class: 'ns-t' }, h('h1', { class: 'mtitle' }, '…')));
      const $body = h('div', { class: 'ns-body' }, h('p', { class: 'muted' }, 'Reading the course…'));
      const $ask = h('button', { type: 'button', class: 'btn btn-primary btn-block ns-askbtn', disabled: true }, 'Ask About This · About 2 to 3 Cents');
      const close = () => { $pop.remove(); overlayGone($pop); document.body.classList.remove('noscroll'); window.removeEventListener('keydown', keys); };
      const keys = (e) => { if (e.key === 'Escape' && !document.querySelector('.nsub')) close(); };
      const $pop = h('div', { class: 'wordpop mpop' },
        h('div', { class: 'ns-head' }, h('div', { class: 'pagetop ns-top' }, h('button', { type: 'button', class: 'btn iconbtn', 'aria-label': 'Close', onclick: close }, '‹'), $band)),
        $body, h('div', { class: 'ns-foot' }, $ask));
      overlay($pop, close); document.body.append($pop); document.body.classList.add('noscroll'); window.addEventListener('keydown', keys);
      const q = new URLSearchParams({ chart, position, sum: String(sum) });
      if (pair && pair.length) q.set('pair', pair.join(','));
      if (n) q.set('n', String(n));
      if (at) q.set('at', at);
      if (inputs) for (const k of ['day', 'month', 'year', 'name']) if (inputs[k] !== undefined && inputs[k] !== null && inputs[k] !== '') q.set(k, String(inputs[k]));
      if (!inputs && rel && rel.length) q.set('rel', rel.map((r) => `${r.position}:${r.sum}`).join(','));
      // the charts with this number here: every screen over the number screen closes first
      const showCharts = (x, closeSub) => () => { count('meaning.show_charts'); if (closeSub) closeSub(); close(); go(positionHash([{ pos: `${x.chart}.${x.position}`, num: String(x.sum) }])); };
      api('/api/meaning?' + q).then((m) => {
        fill($band, h('span', { class: 'ns-num' }, m.text), h('div', { class: 'ns-t' }, h('h1', { class: 'mtitle' }, short(m)), h('div', { class: 'ns-sub' }, [chartName(m), m.name].filter(Boolean).join(' · '))));
        const num = String(m.sum);
        const dias = m.related || [], nbs = m.neighbors || [];
        const nc = m.nameChart;
        // ONE page, no tabs (owner's design 2026-12-05, .brain/mockups/number-screen-4.html, "Not Yet"): what the spot is;
        // the number in this spot, every point; for a center with a sub vibration, the two together (the course's points,
        // then the AI's reading or its paid button; chat-written cards are not shown, owner's pick B); then rows that open a
        // screen of their own: the number in general, the other number in the center, the diamonds it comes from (a
        // center's main vibration also its sub diamond). No numbers beside it (owner: "it just adds confusion"); an aura
        // is read by tapping the aura.
        const circles = nbs.filter((x) => x.kind === 'circle');
        const isSub = (x) => /Extra$/.test(x.position);
        const spotWords = (x, closeSub) => [
          slab(`${x.text} in the ${spotName(x)}${verdictText(x)}`, 'spot'), srcBox(x, short(x)),
          ...(statusOf(x) === 'none' ? [x.count ? h('div', { class: 'ns-pills' }, h('button', { type: 'button', class: 'ns-pill', onclick: showCharts(x, closeSub) }, `${x.count} Chart${x.count === 1 ? '' : 's'} With ${x.text} Here ›`)) : null]
            : words(x, { onShow: () => showCharts(x, closeSub)() }))];
        const item = (numText, title, sub, onclick) => h('button', { type: 'button', class: 'ns-item', onclick },
          h('span', { class: 'ns-n' }, numText), h('div', { class: 'ns-it' }, h('b', {}, title), sub ? h('small', {}, sub) : null), h('span', { class: 'ns-chev', 'aria-hidden': 'true' }, '›'));
        const openGeneral = () => { count('meaning.number_guide'); subScreen(m.text, `${m.text} in General`, `${short(m)} · ${chartName(m)}`, ...general(m.guide, m.text)); };
        // the other number in the same center: its own words here and in general (its page is fetched once, free)
        const others = new Map();
        const otherOf = (x) => {
          if (!others.has(x)) {
            const q2 = new URLSearchParams(q); q2.set('position', x.position); q2.set('sum', String(x.sum)); q2.set('pair', String(m.sum)); q2.delete('rel');
            if (x.n) q2.set('n', String(x.n)); else q2.delete('n');
            others.set(x, api('/api/meaning?' + q2));
          }
          return others.get(x);
        };
        const vibName = (x) => `The ${isSub(x) ? 'Sub' : 'Main'} Vibration: ${x.text}`;
        const openOther = (x) => () => {
          count('meaning.other_vibration');
          otherOf(x).then((o) => { let closeSub = null; closeSub = subScreen(o.text, short(o), chartName(o), ...spotWords(o, () => closeSub && closeSub()), ...general(o.guide, o.text)); })
            .catch((err) => subScreen(x.text, vibName(x), chartName(m), h('p', { class: 'err' }, err.message)));
        };
        // the diamonds: the ones this number comes from; a center's main vibration also its sub diamond(s)
        const center = /^(heart|solar)$/.test(m.position);
        const ownDias = dias.filter((r) => r.role !== 'helps' || (center && /SubDiamond$/.test(r.position)));
        const diaTitle = (r) => short(r).replace(/\s*\(.*\)$/, '');
        const openDia = (r) => () => {
          count('meaning.diamond');
          const own = statusOf(r) !== 'none';
          let closeSub = null;
          closeSub = subScreen(r.text, diaTitle(r), [chartName(r), r.guide ? r.guide.name : r.name].filter(Boolean).join(' · '),
            r.what ? slab(`What the ${diaTitle(r)} Is`) : null, r.what ? h('div', { class: 'ns-what' }, r.what) : null,
            // the course's words for the diamond in this spot, where it has any (rare), then the number in general
            ...(own ? [slab(`${r.text} in the ${diaTitle(r)}${verdictText(r)}`, 'dia'), srcBox(r, diaTitle(r)), ...words(r, { onShow: () => showCharts(r, closeSub)() })] : []),
            ...general(r.guide, r.text));
        };
        // What the Course Says on the pair, sorted by the EXACT pair (owner 2026-12-22, design A; server sortPair): this
        // chart's own numbers first, or one plain line that the course has none here and then its words on the exact pair
        // in other places; the other versions (15/6 + 7, 6 + 7) are folded, each under its own numbers. Nothing reworded.
        const pairBody = (pw, a, b) => {
          const empty = `The course has no words on ${a.text} and ${b.text} together in this center.`;
          const sw = pw && pw.sorted && pw.sorted.split ? pw.sorted : null;
          if (!sw) return wordsBody({ bits: pw ? pairSplit(pw.bits, [a.text, b.text]) : null, passages: pw ? pw.passages : [], empty });
          const own = `${a.text} + ${b.text}`; // as the card's head writes the pair: main vibration first
          const mine = sw.passages.filter((p) => p.exact), rest = sw.passages.filter((p) => !p.exact);
          const here = sw.here && { ...sw.here, groups: sw.here.groups.map((g, i) => (i === 0 && !g.title ? { ...g, title: `Exactly ${own} Here` } : g)) };
          const at = sw.place ? ` in the ${sw.place}` : ' here';
          const parts = sw.none ? [h('div', { class: 'ns-empty' }, `The course has no words on exactly ${own}${at}.`), mine.length ? wordsBody({ bits: null, passages: mine, empty }) : null] : [wordsBody({ bits: here, passages: mine, empty })];
          if (sw.none && sw.elsewhere.length) parts.push(h('div', { class: 'ns-words' }, ...sw.elsewhere.map((e) => group({ title: /^In /.test(e.title) ? `${own} ${e.title.replace(/^In /, 'in ')}` : `${own} · ${e.title}`, points: e.points }))));
          if (sw.others.length || rest.length) {
            const $more = h('div', { class: 'ns-words', hidden: true }, ...sw.others.map((o) => group({ title: o.label, note: `Written for ${o.label}. This chart has ${own}.`, points: o.points, cites: o.cites })),
              rest.length ? h('div', { class: 'mblk mfoot' }, ...rest.map(card)) : null);
            const label = "Other Versions, Not This Chart's";
            const $btn = h('button', { type: 'button', class: 'mmore', 'aria-expanded': 'false', onclick: () => {
              $more.hidden = !$more.hidden; $btn.setAttribute('aria-expanded', String(!$more.hidden));
              $btn.textContent = $more.hidden ? label : `Hide the Other Versions`;
              if (!$more.hidden) count('meaning.other_versions');
            } }, label);
            parts.push(h('div', { class: 'mblk mfoot' }, $btn), $more);
          }
          return h('div', {}, ...parts);
        };
        const pairLabel = (x) => `${chartName(m)} ${spotName(m)} ${m.text} + ${spotName(x)} ${x.text}, in the Same Center`;
        // THE TWO TOGETHER: the course's points on the pair, then the reading (paid, written once, kept for every chart)
        const chipOf = (x) => h('span', { class: 'nc-chip' }, `${isSub(x) ? 'Sub' : 'Main'} Vibration `, h('b', {}, x.text));
        const together = (x) => {
          const [a, b] = isSub(m) ? [x, m] : [m, x];
          const pw = x.pairWords;
          const $reading = h('div', { class: 'ns-reading' });
          const showReading = () => fill($reading, x.paid ? comboCard(x.paid, x.key, pairLabel(x))
            : h('div', { class: 'ns-card' }, h('div', { class: 'ns-cardh pair' }, 'The Reading', h('span', { class: 'ns-ai' }, 'Written by the AI')),
              h('div', { class: 'mblk ns-cardp' }, 'Not written yet. The AI reads these two numbers together from the course and writes it once. It is kept for every chart with this pair.'),
              writeBox(x, { title: 'Write the Reading', intro: 'Paid. About a minute.', done: showReading })));
          showReading();
          return [slab(`${a.text} and ${b.text} Together`, 'pair'), h('div', { class: 'ns-says' }, 'The two numbers in this center, read together'),
            h('div', { class: 'ns-card ns-pairc' }, h('div', { class: 'nc-head' }, chipOf(a), h('span', { class: 'nc-plus' }, '+'), chipOf(b)),
              h('div', { class: 'ns-cardh pair' }, 'What the Course Says'),
              pairBody(pw, a, b),
              h('button', { type: 'button', class: 'cf-row', onclick: () => openFamily(a, b) },
                h('span', { class: 'cf-row-t' }, h('b', {}, `Every Version of ${a.text} + ${b.text}`), h('span', {}, 'Each octave · all the Main Combo Guide says')), h('span', { class: 'ns-chev' }, '›'))),
            $reading];
        };
        // EVERY VERSION OF THE PAIR (owner 2026-12-10, design A, `.brain/mockups/combo-family.html`): the Main Combo Guide's
        // whole family, word for word, one card a version (7 + 9, 16/7 + 9, 16/7 + 18/9), this chart's own first and green,
        // its place marked This Spot; chips on top show one version or all (GET /api/combo/family, server/pair-course.js).
        const openFamily = async (a, b) => {
          count('meaning.combo_family');
          const root = (t) => { let n = parseInt(t, 10); while (n > 9) n = String(n).split('').reduce((s, d) => s + Number(d), 0); return n; };
          const [p, q] = root(a.text) <= root(b.text) ? [a.text, b.text] : [b.text, a.text];
          const own = `${p} + ${q}`;
          const center = (/(Mind|Emotion) Center/.exec(spotName(m)) || [])[0];
          let fam = null;
          try { fam = (await api('/api/combo/family?' + new URLSearchParams({ a: parseInt(a.text, 10), b: parseInt(b.text, 10) }))).family; } catch { fam = null; }
          if (!fam || !fam.versions.length) {
            subScreen(`${p} + ${q}`, 'Every Version', 'Main Combo Guide', h('div', { class: 'ns-empty' }, `The Main Combo Guide has no section on ${p} and ${q} together.`));
            return;
          }
          const vs = [...fam.versions].sort((u, v) => (u.label === own ? -1 : v.label === own ? 1 : 0));
          const why = (v) => {
            if (v.label === own) return "This chart's own numbers";
            if (v.label === 'The Whole Family') return 'The guide names no one version';
            if (/ or /.test(v.label)) return 'Written for either octave';
            const [s, t] = v.label.split(' + ');
            const ds = [s !== p, t !== q];
            return ds[0] && ds[1] ? 'Both numbers in another octave' : `${ds[0] ? s : t} is another octave of ${ds[0] ? p : q}`;
          };
          const cards = vs.map((v) => h('div', { class: `cf-card${v.label === own ? ' mine' : ''}` },
            h('div', { class: 'cf-vhead' }, h('span', { class: 'n' }, v.label), h('span', { class: 'w' }, why(v))),
            ...v.places.flatMap((pl) => [
              h('div', { class: 'cf-place' }, pl.title, center && v.label === own && pl.title.includes(center) ? h('span', { class: 'cf-tag' }, 'This Spot') : null),
              ...pl.points.map((t) => h('p', { class: 'cf-words' }, ...boldParts(t)))])));
          const chips = [h('button', { type: 'button', 'aria-pressed': 'true' }, 'All', h('small', {}, `${vs.length} Version${vs.length === 1 ? '' : 's'}`)),
            ...vs.map((v) => h('button', { type: 'button', 'aria-pressed': 'false' }, v.label, h('small', {}, v.label === own ? 'This Chart' : v.label === 'The Whole Family' ? 'Any' : 'Octave')))];
          chips.forEach(($c, i) => { $c.onclick = () => {
            chips.forEach(($d, j) => $d.setAttribute('aria-pressed', String(i === j)));
            cards.forEach(($k, j) => { $k.hidden = i !== 0 && j !== i - 1; });
          }; });
          subScreen(`${p} + ${q}`, 'Every Version', 'Main Combo Guide · Word for Word',
            vs.length > 1 ? h('div', { class: 'cf-vers' }, ...chips) : null, ...cards,
            h('button', { type: 'button', class: 'cf-doc', onclick: () => openDoc({ source: fam.source, title: fam.title, heading: fam.heading, text: fam.heading }) }, 'Open the Document'));
        };
        // Write the Reading (owner 2026-11-27: a paid call, one card, the price on the button before the tap and on the
        // card after it; kept for every chart with this pair). done() redraws the place the button was in.
        function writeBox(x, { title, intro, done }) {
          const $btn = h('button', { type: 'button', class: 'btn btn-primary btn-block' }, title);
          const $note = h('div', { class: 'muted small' }, intro);
          const $wrap = h('div', { class: 'nc-write' }, $btn, $note);
          api('/api/combo/estimate?' + new URLSearchParams({ key: x.key })).then((e) => { if (!$btn.disabled) $btn.textContent = `${title} · about ${cents(e.usd)}`; }).catch(() => {});
          $btn.onclick = async () => {
            count('meaning.combo_write');
            $btn.disabled = true; $btn.textContent = 'Writing… about a minute';
            try {
              const r = await cardWrite('/api/combo/write', { key: x.key, label: pairLabel(x) }, (sec, lost) => { $btn.textContent = waitWords(sec, lost); });
              x.paid = withLabels(r.card);
              done();
            } catch (err) { $btn.disabled = false; $btn.textContent = title; $note.textContent = err.message; $note.className = 'err small'; }
          };
          return $wrap;
        }
        // a card written now comes back with spots only: give its two sides the names the screen shows
        const sideOf = (spot, sm) => (spot === `${m.chart}.${m.position}` && sm === m.sum ? m : nbs.find((y) => `${y.chart}.${y.position}` === spot && y.sum === sm)) || {};
        const named = (x) => ({ ...x, short: sideOf(x.spot, x.sum).short || x.spot, text: sideOf(x.spot, x.sum).text || String(x.sum) });
        const withLabels = (c) => ({ ...c, a: named(c.a), b: named(c.b) });
        const rows = (title, list) => (list.length ? [slab(title, list[0].cls), card2(...list.map((r) => r.el))] : []);
        const numberRows = [{ cls: 'gen', el: item(m.text, `${m.text} in General`, m.guide ? m.guide.name : null, openGeneral) },
          ...circles.map((x) => {
            const $it = item(x.text, vibName(x), null, openOther(x));
            otherOf(x).then((o) => { if (o.guide && o.guide.name) $it.querySelector('.ns-it').append(h('small', {}, o.guide.name)); }).catch(() => {});
            return { cls: 'gen', el: $it };
          })];
        const diaRows = ownDias.map((r) => ({ cls: 'dia', el: item(r.text, diaTitle(r), r.guide ? r.guide.name : r.name, openDia(r)) }));
        fill($body,
          m.what ? slab(`What the ${spotName(m)} Is`) : null,
          m.what ? h('div', { class: 'ns-what' }, m.what) : null,
          ...spotWords(m),
          // a sub-chart center: the name chart's words for the same center, a similar spot, under its own
          ...(nc ? [slab(`The Name Chart's ${short(nc)}`, 'spot'),
            h('div', { class: 'ns-src kind' }, h('i', { class: 'ns-src-i', 'aria-hidden': 'true' }), h('div', { class: 'ns-src-t' }, h('b', {}, 'From a Similar Spot'), h('span', {}, `What the course says about ${nc.text} in the Name Chart's ${short(nc)}: ${bookPages(nc.passages).join(' · ')}`))),
            ...words(nc)] : []),
          ...circles.flatMap(together),
          ...rows(circles.length ? 'The Numbers' : 'The Number', numberRows),
          ...rows(diaRows.length > 1 ? 'The Diamonds' : 'The Diamond', diaRows));
        // Ask About This: its own screen; the answers stay while the number screen is open
        const $askBox = askBox(m, { chart, position, sum, pair: pair || [], rel: rel || [], n: n || 0, at: at || 'name', inputs: inputs || null });
        $ask.disabled = false;
        $ask.onclick = () => subScreen(m.text, `Ask About ${m.text}`, `${short(m)} · ${chartName(m)}`, $askBox);
      }).catch((err) => fill($body, h('p', { class: 'err' }, err.message)));
    }
    // What a tapped number carries (data- attributes set by numeroscopeSvg in app.js; the chart's name and date sit on the drawing).
    const fromEl = (el) => {
      const [chart, position] = String(el.getAttribute('data-pos') || '').split('.');
      const pair = String(el.getAttribute('data-pair') || '').split(',').map(Number).filter(Boolean);
      const rel = String(el.getAttribute('data-rel') || '').split(',').filter(Boolean).map((x) => { const [p, n] = x.split(':'); return { position: p, sum: Number(n) }; });
      const svg = el.ownerSVGElement || el.closest('svg');
      let inputs = null;
      try { inputs = svg && svg.getAttribute('data-inputs') ? JSON.parse(svg.getAttribute('data-inputs')) : null; } catch { inputs = null; }
      return { chart, position, sum: Number(el.getAttribute('data-num')), pair, rel, n: Number(el.getAttribute('data-n')) || 0, at: el.getAttribute('data-at') || null, inputs };
    };
    return { open, lookup, fromEl, openDoc, comboCard, howMade, pillOf, subScreen, askPanel, wordsBody, cardWrite: Object.assign(cardWrite, { waitWords }) };
  }
  root.Meaning = { install };
})(window);
