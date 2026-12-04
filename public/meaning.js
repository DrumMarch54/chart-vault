/* What a number means where it sits. Tap a number on a drawn chart (the viewer, the Quick Chart) once and an
   outline goes round it; tap it again and this page opens, three tabs the same on every spot: This Spot (the
   course's words for that number in that position, a box saying whether they were written for this exact spot,
   borrowed from a similar one, or there are none; whether it is balanced there; the charts with it there), The
   Number (the owner's guide, the number anywhere) and Connections (the diamonds it makes or is made from,
   server/connections.js, and the numbers beside it with their combination cards). Ask sits at the foot. The server does the lookup (GET /api/meaning, server/meaning.js); nothing here guesses a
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
      const $q = h('textarea', { class: 'maskq', rows: 3, maxlength: 500, placeholder: `Ask about ${m.text} here, like “what does it do in love?”` });
      const $answers = h('div', { class: 'stack' });
      const label2 = 'Ask (about 2 to 3 cents)';
      const $btn = h('button', { type: 'button', class: 'btn btn-primary btn-block' }, label2);
      $btn.onclick = async () => {
        const question = $q.value.trim();
        if (!question) { $q.focus(); return; }
        count('meaning.ask');
        $btn.disabled = true; $btn.textContent = 'Reading the course…';
        try {
          const r = await api('/api/meaning/ask', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...spot, question }) });
          $answers.prepend(h('div', { class: 'mbits manswer' }, h('div', { class: 'mbits-t' }, question), ...answerParts(r.text),
            h('div', { class: 'mbits-from' }, `Answered from the course's words for this spot · $${Number(r.usd).toFixed(3)}`)));
          $q.value = '';
        } catch (err) {
          $answers.prepend(h('p', { class: 'err' }, err.message));
        }
        $btn.disabled = false; $btn.textContent = label2;
      };
      return h('section', { class: 'ns-sec mask' }, label('Ask About This', 'ask'),
        h('div', { class: 'mblk' }, h('p', { class: 'muted small', style: 'margin:0 0 8px' }, `The AI answers from the course's words on ${m.text} here, the numbers beside it and its connected diamonds, and names its sources.`),
          $q, $btn, $answers));
    }
    // A combination card (owner's parts, never renamed or reordered: combinations.md "How it gets built"): the pair as
    // two chips, the phrases, By Position, What They Share / What Sets Them Apart, What the Course Says, My Reasoning
    // (separate points), At Its Best, At Its Worst, the number they make, and This Is Off. Every "(17/8)" stands out.
    const withNums = (t) => String(t).split(/(\([^()]*\d[^()]*\))/).filter((x) => x !== '').map((x) => (/^\(.*\d.*\)$/.test(x) ? h('span', { class: 'nc-n' }, x) : x));
    const ncPart = (title, ...body) => h('div', { class: 'nc-part' }, h('div', { class: 'nc-pl' }, title), ...body.filter(Boolean));
    function comboCard(c, key, pairName) {
      const chip = (x) => h('span', { class: 'nc-chip' }, `${titleCase(x.short).replace(/ Main Vibration$/, '')} `, h('b', {}, x.text));
      const tag = !c.graded ? h('span', { class: 'nc-tag new' }, 'New · For You to Grade')
        : c.unreviewed && c.unreviewed.length ? h('span', { class: 'nc-tag' }, `Not Graded Yet: ${c.unreviewed.map((u) => ({ phrases: 'Two Phrases', best: 'At Its Best', worst: 'At Its Worst' }[u] || u)).join(', ')}`) : null;
      const $note = h('textarea', { class: 'maskq', rows: 3, maxlength: 1000, placeholder: 'What is wrong with this card? Your words go to the next writing chat.' });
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
      return h('div', { class: 'nc-card' },
        // two sides, or a set picked by hand on the chart (public/picks.js): three to six chips
        h('div', { class: 'nc-head' }, ...(c.spots || [c.a, c.b]).flatMap((x, i) => (i ? [h('span', { class: 'nc-plus' }, '+'), chip(x)] : [chip(x)])), tag),
        h('div', { class: 'nc-phr' }, h('span', { class: 'main' }, c.phrases[0]), c.phrases.length > 1 ? h('span', { class: 'alt' }, c.phrases.slice(1).join(' · ')) : null),
        // v1.1 (owner 2026-11-30): The Reading, plain paragraphs, in place of By Position and My Reasoning
        c.reading && c.reading.length ? ncPart('The Reading', h('div', { class: 'nc-read' }, ...c.reading.map((t) => h('p', {}, ...withNums(t))))) : null,
        !(c.reading && c.reading.length) && c.position ? ncPart('By Position', h('p', {}, ...withNums(c.position))) : null,
        c.share ? ncPart(c.share.title, h('p', {}, ...withNums(c.share.text))) : null,
        c.course ? ncPart('What the Course Says', h('div', { class: 'nc-quote' }, c.course.about ? h('small', {}, `Of ${c.course.about}:`) : null, h('div', {}, ...withNums(c.course.text)))) : null,
        !(c.reading && c.reading.length) && c.reasoning && c.reasoning.length ? ncPart('My Reasoning', h('div', { class: 'mblk mpts nc-pts' }, ...c.reasoning.map((t) => h('div', { class: 'mpt' }, h('i', { class: 'mdot', 'aria-hidden': 'true' }), h('div', { class: 'mpt-x' }, ...withNums(t))))),
          h('div', { class: 'nc-mine' }, 'Past the course: reasoning from the two numbers.')) : null,
        c.best ? ncPart('At Its Best', h('div', { class: 'nc-best' }, ...withNums(c.best))) : null,
        c.worst ? ncPart('At Its Worst', h('div', { class: 'nc-worst' }, ...withNums(c.worst))) : null,
        c.made ? h('div', { class: 'nc-made' }, ...withNums(c.made)) : null,
        c.by === 'app' ? h('div', { class: 'nc-made' }, `Written in the app by ${c.model} on ${c.written} · cost ${money(c.usd)}`) : null,
        h('div', { class: 'nc-foot' }, h('button', { type: 'button', class: 'btn btn-block', onclick: () => { $offBox.hidden = !$offBox.hidden; if (!$offBox.hidden) $note.focus(); } }, 'This Is Off'), $offBox));
    }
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
    function open({ chart, position, sum, pair, rel, n, at, inputs }) {
      if (document.querySelector('.mpop')) return; // one at a time
      const $band = h('div', { class: 'ns-band' }, h('span', { class: 'ns-num' }, String(sum)), h('div', { class: 'ns-t' }, h('h1', { class: 'mtitle' }, '…')));
      const $tabs = h('div', { class: 'ns-tabs', role: 'tablist' });
      const $body = h('div', { class: 'ns-body' }, h('p', { class: 'muted' }, 'Reading the course…'));
      const $ask = h('button', { type: 'button', class: 'btn btn-primary btn-block ns-askbtn', disabled: true }, 'Ask About This · About 2 to 3 Cents');
      const close = () => { $pop.remove(); overlayGone($pop); document.body.classList.remove('noscroll'); window.removeEventListener('keydown', keys); };
      const keys = (e) => { if (e.key === 'Escape' && !document.querySelector('.nsub')) close(); };
      const $pop = h('div', { class: 'wordpop mpop' },
        h('div', { class: 'ns-head' }, h('div', { class: 'pagetop ns-top' }, h('button', { type: 'button', class: 'btn iconbtn', 'aria-label': 'Close', onclick: close }, '‹'), $band), $tabs),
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
        // THIS SPOT: what the spot is, then the number's words in it and the box that says where they come from
        const spotTab = () => [
          m.what ? slab(`What the ${short(m)} Is`) : null,
          m.what ? h('div', { class: 'ns-what' }, m.what) : null,
          slab(`${m.text} in This Spot${verdictText(m)}`, 'spot'),
          srcBox(m, short(m)),
          ...(statusOf(m) === 'none' ? [card2(
            h('button', { type: 'button', class: 'ns-item', onclick: () => pickTab('number') }, h('div', { class: 'ns-it' }, h('b', {}, 'The Number in General'), h('small', {}, m.guide ? [m.guide.name, m.guide.alt].filter(Boolean).join(' · ') : `About ${m.text} anywhere`)), h('span', { class: 'ns-chev', 'aria-hidden': 'true' }, '›')),
            dias.length || nbs.length ? h('button', { type: 'button', class: 'ns-item', onclick: () => pickTab('conn') }, h('div', { class: 'ns-it' }, h('b', {}, 'Connections'), h('small', {}, [dias.length ? `${dias.length} diamond${dias.length === 1 ? '' : 's'}` : null, nbs.length ? `${nbs.length} number${nbs.length === 1 ? '' : 's'} beside it` : null].filter(Boolean).join(' · '))), h('span', { class: 'ns-chev', 'aria-hidden': 'true' }, '›')) : null),
          m.count ? h('div', { class: 'ns-pills' }, h('button', { type: 'button', class: 'ns-pill', onclick: showCharts(m) }, `${m.count} Chart${m.count === 1 ? '' : 's'} With ${m.text} Here ›`)) : null] : words(m, { onShow: showCharts(m) })),
          // a sub-chart center: the name chart's words for the same center, a similar spot, under its own
          ...(nc ? [slab(`The Name Chart's ${short(nc)}`, 'spot'),
            h('div', { class: 'ns-src kind' }, h('i', { class: 'ns-src-i', 'aria-hidden': 'true' }), h('div', { class: 'ns-src-t' }, h('b', {}, 'From a Similar Spot'), h('span', {}, `What the course says about ${nc.text} in the Name Chart's ${short(nc)}: ${bookPages(nc.passages).join(' · ')}`))),
            ...words(nc)] : []),
        ];
        // THE NUMBER: the owner's guide and Number Notes, about the number anywhere
        const numberTab = () => {
          const g = m.guide;
          return [slab(`${m.text} Anywhere`, 'gen'),
            h('div', { class: 'ns-src gen' }, h('i', { class: 'ns-src-i', 'aria-hidden': 'true' }, 'i'), h('div', { class: 'ns-src-t' }, h('b', {}, 'About the Number, Not This Spot'), h('span', {}, `What ${m.text} means wherever it sits.`))),
            g ? card2(h('div', { class: 'ns-gname' }, h('b', {}, g.name || m.text), g.alt ? h('small', {}, g.alt) : null), guideBody(g)) : h('div', { class: 'ns-empty' }, `Your guide has no entry for ${m.text} yet.`)];
        };
        // CONNECTIONS: the diamonds this number makes or is made from, and the numbers beside it (each opens its screen)
        const partText = (x) => `${short(x)} ${x.text}`;
        const diaSub = (r) => {
          const on = r.chart !== m.chart ? ` · ${chartName(r)}` : '';
          if (!r.parts) return `${r.name || ''}${on}`;
          if (r.role === 'made') return `${r.parts.map(partText).join(' + ')}${on}`;
          const other = r.parts.find((x) => !(x.chart === m.chart && x.position === m.position)) || r.parts[1];
          return `${r.name ? `${r.name} · ` : ''}with ${partText(other)}${on}`;
        };
        const item = (numText, title, sub, tag, onclick) => h('button', { type: 'button', class: 'ns-item', onclick },
          h('span', { class: 'ns-n' }, numText), h('div', { class: 'ns-it' }, h('b', {}, title), sub ? h('small', {}, sub) : null), tag ? h('span', { class: 'ns-tag' }, tag) : null, h('span', { class: 'ns-chev', 'aria-hidden': 'true' }, '›'));
        const openDia = (r) => () => {
          count('meaning.diamond');
          const own = statusOf(r) !== 'none';
          const closeSub = subScreen(r.text, short(r), [chartName(r), r.name].filter(Boolean).join(' · '),
            r.what ? slab(`What the ${short(r)} Is`) : null, r.what ? h('div', { class: 'ns-what' }, r.what) : null,
            r.parts ? h('div', { class: 'ns-what' }, r.role === 'made' ? `Made by ${r.parts.map(partText).join(' beside ')}; its digit sum is this ${num}.` : `This ${num} beside ${diaSub(r).replace(/^.*with /, '').replace(/ · .*$/, '')} makes it.`) : null,
            slab(`${r.text} in This Spot${verdictText(r)}`, 'dia'), srcBox(r, short(r)),
            ...(own ? words(r, { onShow: () => showCharts(r, closeSub)() }) : []),
            // a diamond with no words for its spot opens straight to its number's general guide (owner 2026-11-27)
            !own && r.guide ? slab(`${r.text} Anywhere`, 'gen') : null,
            !own && r.guide ? card2(h('div', { class: 'ns-gname' }, h('b', {}, r.guide.name || r.text), r.guide.alt ? h('small', {}, r.guide.alt) : null), guideBody(r.guide)) : null,
            own && r.guide ? slab(`${r.text} Anywhere`, 'gen') : null,
            own && r.guide ? card2(h('div', { class: 'ns-gname' }, h('b', {}, r.guide.name || r.text), r.guide.alt ? h('small', {}, r.guide.alt) : null), guideBody(r.guide)) : null);
        };
        const nbLabel = (x) => (x.kind === 'circle' ? `${spotName(x)} ${x.text}, in the Same Center` : `${x.chart !== m.chart ? `${chartName(x)} ` : ''}${spotName(x)} ${x.text}`);
        const pairLabel = (x) => `${chartName(m)} ${spotName(m)} ${m.text} + ${nbLabel(x)}`;
        const openNb = (x) => () => {
          count('meaning.combo');
          if (!x.card && !x.paid && !x.asked) { x.asked = true; api('/api/combo/wanted', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: x.key, label: pairLabel(x) }) }).catch(() => {}); }
          subScreen(`${m.text} + ${x.text}`, `${spotName(m)} and ${spotName(x)}`, x.kind === 'circle' ? 'In the Same Center' : x.chart !== m.chart ? `${chartName(m)} and ${chartName(x)}` : chartName(m), cardsOf(x));
        };
        // owner 2026-11-30: the chat-written cards stay; the new style can be written beside any of them (paid)
        function cardsOf(x) {
          if (!x.card) return x.paid ? comboCard(x.paid, x.key, pairLabel(x)) : missingCard(x);
          const old = comboCard(x.card, x.key, pairLabel(x));
          if (x.paid) return h('div', {}, comboCard(x.paid, x.key, pairLabel(x)), h('div', { class: 'nc-before' }, 'The Card Written Before'), old);
          return h('div', {}, writeBox(x, { title: 'Write It in the New Style', intro: 'Paid: the AI writes this pair again in the new plain style, beside the card below. About half a minute.' }), old);
        }
        // Not written yet: noted for the writing chats (free), and Write It (owner 2026-11-27: a paid call, one card,
        // the price on the button before the tap and on the card after it; kept for every chart with this pair).
        function missingCard(x) {
          return h('div', { class: 'stack' },
            h('div', { class: 'ns-src none' }, h('i', { class: 'ns-src-i', 'aria-hidden': 'true' }), h('div', { class: 'ns-src-t' }, h('b', {}, 'No Card Written Yet'), h('span', {}, 'Opening it put it on the list for the next writing chat (free), or write it now.'))),
            writeBox(x, { title: 'Write It', intro: 'Paid: written by the AI from the course and the card rules. About half a minute.' }),
            x.pairWords ? slab('What the Course Says About the Two in One Center', 'pair') : null,
            x.pairWords ? wordsBody({ bits: pairSplit(x.pairWords.bits, [m.text, x.text]), passages: x.pairWords.passages, empty: '' }) : null);
        }
        function writeBox(x, { title, intro }) {
          const $btn = h('button', { type: 'button', class: 'btn btn-primary btn-block' }, title);
          const $note = h('div', { class: 'muted small' }, intro);
          const $wrap = h('div', { class: 'nc-write' }, $btn, $note);
          api('/api/combo/estimate?' + new URLSearchParams({ key: x.key })).then((e) => { if (!$btn.disabled) $btn.textContent = `${title} · about ${cents(e.usd)}`; }).catch(() => {});
          $btn.onclick = async () => {
            count('meaning.combo_write');
            $btn.disabled = true; $btn.textContent = 'Writing… about half a minute';
            try {
              const r = await api('/api/combo/write', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ key: x.key, label: pairLabel(x) }) });
              x.paid = withLabels(r.card);
              $wrap.replaceWith(h('div', {}, comboCard(x.paid, x.key, pairLabel(x)), x.card ? h('div', { class: 'nc-before' }, 'The Card Written Before') : null));
              if (connWhich === 'nb' && tab === 'conn') pickTab('conn'); // the row under the screen shows the new phrase
            } catch (err) { $btn.disabled = false; $btn.textContent = title; $note.textContent = err.message; $note.className = 'err small'; }
          };
          return $wrap;
        }
        // a card written now comes back with spots only: give its two sides the names the screen shows
        const sideOf = (spot, s) => (spot === `${m.chart}.${m.position}` && s === m.sum ? m : nbs.find((y) => `${y.chart}.${y.position}` === spot && y.sum === s)) || {};
        const named = (x) => ({ ...x, short: sideOf(x.spot, x.sum).short || x.spot, text: sideOf(x.spot, x.sum).text || String(x.sum) });
        const withLabels = (c) => ({ ...c, a: named(c.a), b: named(c.b) });
        let connWhich = dias.length ? 'dia' : 'nb';
        const connTab = () => {
          if (!dias.length && !nbs.length) return [h('div', { class: 'ns-empty' }, `${m.text} here makes no diamond and has no number beside it.`)];
          const $list = h('div', { class: 'ns-conn' });
          const $d = h('button', { type: 'button' }, `Diamonds · ${dias.length}`), $n = h('button', { type: 'button' }, `Numbers Beside It · ${nbs.length}`);
          const role = (r) => r.role || 'any';
          const heads = { made: `What Makes This ${num}`, helps: `What This ${num} Helps Make`, any: 'Diamonds' };
          const diaList = () => ['made', 'helps', 'any'].flatMap((k) => { const rs = dias.filter((r) => role(r) === k); return rs.length ? [slab(heads[k], 'dia'), card2(...rs.map((r) => item(r.text, short(r), diaSub(r), null, openDia(r))))] : []; });
          const nbList = () => [h('div', { class: 'ns-what' }, `${m.text} read together with a number beside it. Tap one for its combination card.`),
            card2(...nbs.map((x) => item(x.text, x.kind === 'circle' ? spotName(x) : `${x.chart !== m.chart ? `${chartName(x)} ` : ''}${spotName(x)}`, (x.paid || x.card) ? (x.paid || x.card).phrases[0] : x.kind === 'circle' ? 'In the Same Center · No card yet' : 'No card yet', null, openNb(x))))];
          const show = (w) => { connWhich = w; $d.className = w === 'dia' ? 'on' : ''; $n.className = w === 'nb' ? 'on' : ''; fill($list, ...(w === 'dia' ? (dias.length ? diaList() : [h('div', { class: 'ns-empty' }, `${m.text} here makes no diamond.`)]) : (nbs.length ? nbList() : [h('div', { class: 'ns-empty' }, `${m.text} here has no number beside it.`)]))); };
          $d.onclick = () => show('dia'); $n.onclick = () => show('nb');
          show(connWhich);
          return [h('div', { class: 'ns-seg conn', role: 'group' }, $d, $n), $list];
        };
        const TABS = [['spot', 'This Spot', spotTab], ['number', 'The Number', numberTab], ['conn', 'Connections', connTab]];
        let tab = 'spot';
        function pickTab(k) {
          tab = k;
          if (k === 'number') count('meaning.number_guide');
          if (k === 'conn') count('meaning.connections');
          fill($tabs, ...TABS.map(([key, text]) => h('button', { type: 'button', role: 'tab', class: `ns-tab${key === k ? ' on' : ''}`, 'aria-selected': String(key === k), onclick: () => pickTab(key) }, text)));
          fill($body, ...TABS.find((t) => t[0] === k)[2]().filter(Boolean));
          $pop.scrollTop = 0;
        }
        pickTab('spot');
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
    return { open, fromEl, openDoc, comboCard, subScreen };
  }
  root.Meaning = { install };
})(window);
