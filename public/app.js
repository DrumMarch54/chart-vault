/* Chart Vault – phone-first front end. Plain JavaScript, no build step. */
(() => {
  'use strict';
  const $app = document.getElementById('app');
  const $toast = document.getElementById('toast');

  // ---------- helpers ----------
  const h = (tag, attrs = {}, ...children) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'html') el.innerHTML = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
    return el;
  };
  const fmtN = (n) => Number(n || 0).toLocaleString();
  const fmtBytes = (b) => (b >= 1e9 ? (b / 1e9).toFixed(2) + ' GB' : b >= 1e6 ? (b / 1e6).toFixed(1) + ' MB' : Math.round(b / 1e3) + ' KB');
  const fmtDate = (iso) => (iso ? new Date(iso.endsWith('Z') || iso.includes('+') ? iso : iso + 'Z').toLocaleString() : '—');
  const niceDate = (iso) => (iso ? iso.slice(0, 10) : '');
  let toastTimer;
  const toast = (msg, isErr = false) => {
    $toast.textContent = msg; $toast.className = isErr ? 'err' : '';
    clearTimeout(toastTimer); toastTimer = setTimeout(() => $toast.classList.add('hidden'), isErr ? 6000 : 3000);
  };

  async function api(path, opts = {}) {
    let res;
    // The browser's own words for a dropped request are "Failed to fetch" (owner 2026-12-07: "let me know on that screen
    // what the deal is"): say what happened. `network` marks it for code that just asks again.
    try { res = await fetch(path, { credentials: 'same-origin', ...opts }); }
    catch (err) { throw Object.assign(new Error('The phone could not reach Chart Vault just now: no signal, or the app was in the background. Nothing was lost. Try again.'), { network: true }); }
    if (res.status === 401) { showLogin(); throw new Error('Please log in.'); }
    let body = null;
    const ct = res.headers.get('content-type') || '';
    if (ct.includes('json')) body = await res.json();
    if (!res.ok) throw Object.assign(new Error((body && body.error) || (res.status >= 502 && res.status <= 504 ? `Chart Vault's server did not answer (${res.status}). It may be restarting for an update: try again in a minute.` : `Server error (${res.status})`)), { status: res.status, network: res.status >= 500 });
    return body;
  }
  const postJson = (path, data) => api(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });

  // Which buttons and screens get used, shown on Status as "What You Use Most".
  // A NAME and a count only: never what was typed, never a chart, a tag or a
  // filename. Never throws, never waits, so a count can never break a tap.
  // A renamed or removed button changes its name and its label here, same commit.
  // Whole-chart shapes searched by name (?pattern=), the SQL in server/queries.js PATTERNS.
  const PATTERN_NAMES = { hsd: 'Higher Self Diamond' };
  const USAGE_LABELS = {
    'screen.home': 'Home Screen', 'screen.chart': 'Chart Viewer', 'screen.settings': 'Settings', 'settings.search': 'Settings: search', 'settings.look': 'Settings: change the look', 'screen.quick': 'Quick Chart',
    'screen.tags': 'All Tags', 'screen.upload': 'Upload Screenshots', 'screen.import': 'Import Tags', 'screen.status': 'Status and Backup',
    'viewer.add_tag': 'Add a tag to a chart', 'quick.save': 'Save a quick chart', 'quick.full_screen': 'Quick Chart full screen',
    'quick.year_rows': 'Year Rows and Day Vibrations', 'rows.on_date': 'Year Rows: pick a date', 'rows.life_event': 'Year Rows: a life event tapped', 'rows.event_add': 'Year Rows: Add an Event', 'rows.event_find': 'Year Rows: Find More on the Web', 'rows.event_remove': 'Year Rows: an added event removed', 'rows.day_charts': 'Year Rows: charts of a date opened', 'rows.day_open': 'Year Rows: Day Vibrations opened', 'rows.meaning': 'Year Rows: tap a number for its meaning', 'quick.show_parts': 'Show and Hide Parts', 'quick.augment': 'Augmentation On or Off', 'quick.clear': 'Quick Chart: Clear', 'quick.shared': 'Quick Chart: a word shared from another app', 'quick.copied': 'Quick Chart: Chart What I Copied', 'quick.clear_undo': 'Quick Chart: Undo a Clear', 'status.backup': 'Back Up Now', 'status.logout': 'Log Out',
    'screen.position': 'Search by Position', 'home.quick': 'Home → Quick Chart', 'home.recent_all': 'Home → Recently Opened: Show All', 'app.back_to_start': 'Back to the home screen after a while away', 'home.position': 'Home → Search by Position', 'viewer.fix_inputs': 'Fix a chart\'s name or date', 'status.recompute': 'Recompute chart numbers',
    'viewer.show_screenshot': 'See the original screenshot', 'viewer.show_drawn': 'Back to the drawn chart', 'viewer.name_tap': 'Tap a name on a chart', 'viewer.year_rows': 'Year Rows from a chart',
    'position.add_more': 'Tap + Another number', 'reading.show_number': 'Most Often → ring a number on the chart', 'viewer.whole_pyramid': 'Whole Name Pyramid from a chart', 'viewer.share': 'Share Picture from a chart', 'quick.share': 'Share Picture from the Quick Chart', 'quick.whole_pyramid': 'Whole Name Pyramid from the Quick Chart',
    'grid.size': 'Chart size on the grid (− / +)', 'similar.size': 'Chart size on Similar Charts (− / +)', 'duplicates.size': 'Chart size on Possible Duplicates (− / +)',
    'viewer.similar': 'Similar Charts from a chart', 'viewer.quick': 'Open a chart in the Quick Chart', 'viewer.google': 'Search Google from a chart', 'viewer.more': 'Chart sheet: More', 'viewer.person_chart': 'Chart sheet: open another chart of the person', 'viewer.add_chart': 'Chart sheet: Add a Chart for This Person', 'viewer.add_chart_save': 'Add a Chart: save a version', 'viewer.add_chart_other': 'Add a Chart: Another Name or Spelling', 'quick.unlink': 'Quick Chart: stop saving to a person', 'viewer.tab_overview': 'Chart sheet: Overview tab', 'viewer.tab_insights': 'Chart sheet: Insights tab', 'viewer.tab_ai': 'Chart sheet: Ask AI tab', 'viewer.show_parts': 'Show and Hide Parts from a chart', 'viewer.parts_change': 'Chart: Change the hidden parts', 'viewer.parts_all': 'Chart: Show All parts', 'viewer.note_edit': 'Chart sheet: open My Notes to write', 'viewer.note_save': 'Chart sheet: save a note', 'screen.group': 'What This Group Shares', 'grid.group': 'Tag results → What This Group Shares', 'group.open_search': 'What This Group Shares: open a find', 'group.open_chart': 'What This Group Shares: open a chart', 'group.show_weak': 'What This Group Shares: show the weaker finds', 'screen.similar': 'Similar Charts', 'similar.by': 'Similar Charts: rank by one chart', 'similar.compare': 'Similar Charts → Compare',
    'viewer.delete': 'Delete a chart from the chart page', 'duplicates.delete': 'Delete a chart from Possible Duplicates', 'duplicates.keep': 'Keep a duplicate group', 'deleted.restore': 'Put a deleted chart back',
    'screen.notify': 'Notify Me When the AI Is Done', 'notify.on': 'Turn on notifications', 'notify.off': 'Turn off notifications', 'notify.test': 'Send a test notification', 'screen.duplicates': 'Possible Duplicates', 'screen.deleted': 'Deleted Charts', 'search.position': 'Search box → a position', 'search.name': 'Search box → a name', 'search.kind': 'Search box → a whole kind of person', 'search.lookup': 'Search box → Look Up on the web', 'grid.lookup': 'No charts named that → Look Up',
    'viewer.meaning': 'Tap a number on a chart for its meaning', 'quick.meaning': 'Tap a number on the Quick Chart for its meaning', 'meaning.diamond': 'Meaning → open a diamond (The Diamonds)', 'meaning.other_vibration': 'Meaning → open the other number in the same center', 'meaning.combo_off': 'Meaning → This Is Off on a combination card', 'meaning.combo_write': 'Meaning → Write the Reading (a paid combination reading)', 'meaning.show_charts': 'Meaning → show the charts with that number there', 'meaning.course_words': 'Meaning → open the full course words', 'meaning.other_versions': 'Meaning → Other Versions of a pair', 'meaning.number_guide': 'Meaning → the number in general (your guide)', 'meaning.open_doc': 'Meaning → Open the Document', 'meaning.combo_family': 'Meaning → Every Version of a combination', 'meaning.ask': 'Meaning → Ask About This (paid)',
  };
  const count = (name) => { try { fetch('/api/usage', { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name }) }).catch(() => {}); } catch { /* counting never breaks a tap */ } };

  // How a tag reads on screen ("alexjones" -> "Alex Jones"). The server decides (server/tagnames.js); every tag
  // row it sends carries `display`, and this map remembers them so a bare name (a search in the address, a
  // stored recent search) reads the same way. The stored tag itself never changes.
  const tagNames = new Map();
  try { for (const [k, v] of Object.entries(JSON.parse(localStorage.getItem('tagnames') || '{}'))) tagNames.set(k, v); } catch {}
  const learnTags = (list) => { for (const t of list || []) if (t && t.display && t.display !== t.name) tagNames.set(t.name, t.display); };
  const pretty = (name) => tagNames.get(name) || (TagCodes.parse(name) ? TagCodes.pretty(name) : String(name).replace(/([a-z])([A-Z])/g, '$1 $2').replace(/^\p{Ll}/u, (c) => c.toUpperCase()));
  let namesLoaded = false;
  const loadTagNames = () => api('/api/tags/names').then((m) => { namesLoaded = true; for (const [k, v] of Object.entries(m)) tagNames.set(k, v); try { localStorage.setItem('tagnames', JSON.stringify(m)); } catch {} }).catch(() => {});
  const chip = (tag, { onclick, active, removable } = {}) =>
    h('button', { class: `chip ${tag.kind || ''} ${active ? 'active' : ''} ${tag.source === 'app' ? 'app' : ''}`, type: 'button', onclick, title: tag.name },
      h('span', { class: 't' }, pretty(tag.name)),
      tag.count !== undefined ? h('span', { class: 'count' }, ` ${fmtN(tag.count)}`) : null,
      removable ? h('span', { class: 'x' }, '×') : null);

  // ---------- search by position: the catalog of positions (plain words, grouped by chart) ----------
  // Fetched once from the server (server/positions.js is the one list); remembered in browser storage so
  // a search in the address or a recent search reads right before the fetch answers.
  let catalog = null;
  try { catalog = JSON.parse(localStorage.getItem('positions') || 'null'); } catch {}
  // fresh: fetch again even when remembered. The picker always does: a list remembered from an older build
  // lacked the `combo` flag, so "4 meets 9" showed no centers at all on the owner's phone (2026-10-17).
  const loadCatalog = async (fresh = false) => { if (catalog && !fresh) return catalog; catalog = await api('/api/positions'); try { localStorage.setItem('positions', JSON.stringify(catalog)); } catch {} return catalog; };
  const chartLabel = (key) => (key === '*' ? 'any chart' : ((catalog && catalog.charts.find((c) => c.key === key)) || {}).label || key);
  const posLabel = (pos) => { const [chart, key = '*'] = String(pos).split('.'); if (key === '*') return chart === '*' ? 'anywhere' : `anywhere in the ${chartLabel(chart).toLowerCase()}`; const p = catalog && catalog.positions.find((x) => x.chart === chart && x.key === key); return `${p ? p.label : key} · ${chartLabel(chart)}`; };
  // "12" reads 12/3; "/3" reads "digit sum 3".
  // "12+5@35" reads "35/8 from 12/3 and 5" (the diamond the two make); "!3" reads "plain 3" (a 3 that is no 12/3).
  const numLabel = (num) => { const made = /^(.*)@(\d+)$/.exec(String(num)); if (made) return `${numLabel(made[2])} from ${numLabel(made[1])}`; if (/\+/.test(String(num))) return String(num).split('+').map(numLabel).join(' and '); if (/^!\d$/.test(String(num))) return `Plain ${String(num).slice(1)}`; const m = /^(\d+)?(?:\/(\d))?$/.exec(String(num)); if (!m) return String(num); if (!m[1]) return `Any ${m[2]}`; const n = Number(m[1]); return n < 10 ? String(n) : `${n}/${TagCodes.digitSum(n)}`; };
  // A position search is a list of conditions [{ pos, num }], all of which a chart must meet (day 8 AND first
  // name 15). The address carries them pairwise (?pos=essence.day&num=8&pos=name.first&num=15).
  const condLabel = (c) => { const p = posLabel(c.pos); return p.startsWith('anywhere') ? `${numLabel(c.num)} ${p}` : `${numLabel(c.num)} in ${p}`; };
  const searchLabel = (conds) => conds.map(condLabel).join(' and ');
  const condsOf = (query) => { const pos = query.getAll('pos'), num = query.getAll('num'); return pos.map((p, i) => ({ pos: p, num: num[i] || '' })).filter((c) => c.pos && c.num); };
  const condsQuery = (conds, more = {}) => { const p = new URLSearchParams(more); for (const c of conds) { p.append('pos', c.pos); p.append('num', c.num); } return p; };
  const positionHash = (conds) => '#/?' + condsQuery(conds);
  const sameConds = (a, b) => a.length === b.length && a.every((c) => b.some((d) => d.pos === c.pos && d.num === c.num));

  // ---------- routing ----------
  const routes = {};
  let lastRoute = null, lastHash = null; // the screen shown before this one (null = this is the first screen since the page loaded)
  let viewerFromApp = false; // the viewer was opened from another screen here, so Back can use the browser's own history
  let underHash = null; // the screen still drawn under the viewer: closing the viewer onto it needs no redraw, so the list keeps its place
  // The position search: the Search by Position screen, then its results ONE step further (owner 2026-11-25: Back
  // from the results went all the way home). Inside the results every change replaces the address (swap); changing
  // the search from the results steps back to the search screen (editPositionSearch) instead of adding a step, so
  // Back from the search screen leaves in one step: to the screen it was opened from (flowFromApp), else home.
  const parseHash = (hash) => { const [, name = ''] = /^#\/([^/?]*)/.exec(hash || '#/') || []; return { name, query: new URLSearchParams((hash || '').split('?')[1] || '') }; };
  const inFlow = (hash) => { const { name, query } = parseHash(hash); return name === 'position' || name === 'combo' || (name === '' && condsOf(query).length > 0); };
  const OVER_FLOW = new Set(['chart', 'compare', 'similar']); // screens that lie over the search and come back to it
  let flowFromApp = false;
  const leaveFlow = () => (flowFromApp ? history.back() : swap('#/'));
  // Results pushed by the search screen carry fromPos in history.state; posReturn = the conditions to show when the
  // results step back to it; carryFromPos keeps the mark when the results replace themselves (× on a condition).
  let posPushed = false, posReturn = null, carryFromPos = false;
  const showPositionResults = (conds) => { posPushed = true; go(positionHash(conds)); };
  const editPositionSearch = (conds) => { if (history.state && history.state.fromPos) { posReturn = conds; history.back(); } else swap('#/position?' + condsQuery(conds)); };
  const takePositionReturn = () => { const r = posReturn; posReturn = null; return r; };
  // How deep this step of the phone's Back history is (`d` in history.state; 0 = the step the app started on).
  // Coming back after a while rewinds to that first step and opens home (backToStart, below).
  let depth = Number.isInteger(history.state && history.state.d) ? history.state.d : 0, replacing = false, rewinding = false;
  const markDepth = (d) => { depth = d; try { history.replaceState({ ...(history.state || {}), d }, '', location.href); } catch {} };
  markDepth(depth);
  function route() {
    const hash = location.hash || '#/';
    if (Number.isInteger(history.state && history.state.d)) depth = history.state.d; else markDepth(replacing ? depth : depth + 1);
    replacing = false;
    seen();
    const [, name = '', arg = ''] = /^#\/([^/?]*)\/?([^?]*)/.exec(hash) || [];
    const query = new URLSearchParams(hash.split('?')[1] || '');
    if ((posPushed || carryFromPos) && name === '' && condsOf(query).length) { try { history.replaceState({ ...(history.state || {}), fromPos: true }, '', location.href); } catch {} }
    posPushed = carryFromPos = false;
    const view = routes[name] || routes[''];
    closeOverlays();
    if (viewerCleanup) { viewerCleanup(); viewerCleanup = null; }
    if (inFlow(hash) && !inFlow(lastHash) && !OVER_FLOW.has(lastRoute)) flowFromApp = lastRoute !== null;
    // The compare screen lies over the same list as the viewer it was opened from, so going between them
    // keeps what the viewer knows about the screen underneath.
    if (name === 'chart' && lastRoute !== 'chart' && lastRoute !== 'compare') { viewerFromApp = lastRoute !== null; underHash = viewerFromApp ? lastHash : null; }
    const keep = name !== 'chart' && lastRoute === 'chart' && underHash === hash;
    lastRoute = name; lastHash = hash;
    count('screen.' + (name || 'home'));
    if (name !== 'chart' && name !== 'compare') underHash = null;
    // The compare bar belongs to the list screen (browse draws it); the viewer and compare screen lie over
    // the list and leave it as is; any other screen replaces the list and hides it.
    if (name !== '' && name !== 'chart' && name !== 'compare') drawCmpBar(false);
    if (keep) return;
    view(arg, query);
  }
  window.addEventListener('hashchange', route);
  // No pull-to-refresh: a finger dragged down at the top of the page reloads the whole app in the browser
  // and loses what was being done. CSS (overscroll-behavior) stops it in most browsers; this stops the rest.
  // A drag inside something that can still scroll up on its own (a sheet, a list, a popup) is left alone.
  let touchY = null;
  const scrollsUp = (el) => { for (let n = el; n && n !== document.body; n = n.parentElement) { const o = getComputedStyle(n).overflowY; if ((o === 'auto' || o === 'scroll') && n.scrollTop > 0) return true; } return false; };
  document.addEventListener('touchstart', (e) => { touchY = e.touches.length === 1 ? e.touches[0].clientY : null; }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (touchY === null || e.touches.length !== 1 || !e.cancelable) return;
    if (window.scrollY <= 0 && e.touches[0].clientY > touchY && !scrollsUp(e.target)) e.preventDefault();
  }, { passive: false });
  // A screen change asked for while an overlay's own Close is still stepping back through the history
  // (see overlays below) waits for that step, so the new screen lands on top of the right one.
  const go = (hash) => afterOverlayClosed(() => { location.hash = hash; });
  // Same screen change, but without adding a step to the browser's history (used between charts in the
  // viewer, so the phone's Back button returns to the screen the viewer was opened from, not to the last chart).
  const swap = (hash) => afterOverlayClosed(() => { if (history.state && history.state.fromPos) carryFromPos = true; if ((location.hash || '#/') !== hash) replacing = true; location.replace(hash); });
  // Like replaceChildren, but skips null/false so a conditional part never shows as the word "null".
  const fill = (el, ...nodes) => el.replaceChildren(...nodes.filter((n) => n !== null && n !== undefined && n !== false));
  // Line drawings for the button symbols (owner 2026-11-23): the new looks show these, the classic looks keep the
  // old symbol. Keyed by the symbol the button was built with, so a button needs nothing new; upgradeIcons runs on render.
  const LINE_ICONS = {
    '◈': '<path d="M12 2.5L20 12L12 21.5L4 12Z"/><path d="M4 12h16"/><circle cx="12" cy="8.5" r="2"/><circle cx="12" cy="15.5" r="2"/>',
    '⚙': '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
    '⌕': '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/>',
    '⌖': '<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="1.5"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
    '?': '<path d="M4 5h16v11H9l-5 4z"/><path d="M10 9a2 2 0 1 1 2.5 2c-.5.2-.5.6-.5 1"/><circle cx="12" cy="13.8" r=".5"/>',
    '❖': '<circle cx="12" cy="8" r="3"/><circle cx="6" cy="15" r="3"/><circle cx="18" cy="15" r="3"/>',
    '▦': '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 9.5h17M8 3v4M16 3v4M8 13h.01M12 13h.01M16 13h.01M8 16.5h.01M12 16.5h.01"/>',
    '◇': '<path d="M12 3l8 9-8 9-8-9z"/><path d="M8 12h8"/>',
    '$': '<path d="M3.5 12.5V4.5h8l9 9-8 8z"/><circle cx="8" cy="9" r="1.4"/>',
    '☀': '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>',
    '☰': '<circle cx="12" cy="8" r="3.5"/><path d="M5 20c1-4 4-5.5 7-5.5s6 1.5 7 5.5"/>',
    '#': '<path d="M9 4L7 20M17 4l-2 16M4.5 9h16M3.5 15h16"/>',
    '✦': '<path d="M12 3l1.8 6.2L20 11l-6.2 1.8L12 19l-1.8-6.2L4 11l6.2-1.8z"/>',
    '☺': '<circle cx="9" cy="9" r="3"/><circle cx="16.5" cy="10" r="2.5"/><path d="M3.5 19c.8-3.4 3-4.8 5.5-4.8s4.7 1.4 5.5 4.8M14.5 15c2.6-.4 4.8.8 5.8 4"/>',
    '⧫': '<path d="M8 4l5 8-5 8-5-8z"/><path d="M16 4l5 8-5 8-5-8z"/>',
    '★': '<path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z"/>',
    '◎': '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".8"/>',
    '∞': '<path d="M12 12c-2-2.8-3.6-4-5.5-4a4 4 0 0 0 0 8c1.9 0 3.5-1.2 5.5-4s3.6-4 5.5-4a4 4 0 0 1 0 8c-1.9 0-3.5-1.2-5.5-4z"/>',
    '≡': '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="12" r="1.4"/>',
    '⌂': '<path d="M4 11l8-7 8 7"/><path d="M6 9.5V20h12V9.5"/><path d="M10 20v-5h4v5"/>',
    '☎': '<rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M11 18.5h2"/>',
    'Aa': '<path d="M3 19l5-14 5 14M5 14h6"/><path d="M15 14.5a3 3 0 1 0 6 0v-1a3 3 0 1 0-6 0M21 11v8"/>',
  };
  const upgradeIcons = (root) => {
    root.querySelectorAll('.qicon, .iconbtn.gear').forEach((el) => {
      if (el.querySelector('.li')) return;
      const g = el.textContent.trim(), d = LINE_ICONS[g];
      if (!d) return;
      el.textContent = '';
      el.append(h('span', { class: 'g' }, g));
      el.insertAdjacentHTML('beforeend', `<svg class="li" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`);
    });
  };
  const render = (...nodes) => { fill($app, ...nodes); upgradeIcons($app); window.scrollTo(0, 0); };

  // ---------- login ----------
  function showLogin() {
    const $pw = h('input', { type: 'password', placeholder: 'Password', autocomplete: 'current-password', autofocus: true, enterkeyhint: 'go' });
    const $msg = h('p', { class: 'err small' });
    const $btn = h('button', { class: 'btn-primary btn-block', type: 'submit' }, 'Log in');
    const form = h('form', { class: 'stack', style: 'width:100%;max-width:360px', onsubmit: async (e) => {
      e.preventDefault(); $btn.disabled = true; $msg.textContent = '';
      try {
        const r = await fetch('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: $pw.value }), credentials: 'same-origin' });
        const b = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(b.error || 'Could not log in.');
        route();
      } catch (err) { $msg.textContent = err.message; $btn.disabled = false; }
    } }, $pw, $btn, $msg);
    render(h('div', { class: 'screen center' }, h('img', { src: '/icons/icon-192.png', width: 96, height: 96, alt: '', style: 'border-radius:22px;margin-bottom:16px' }), h('h1', {}, 'Chart Vault'), form));
    setTimeout(() => $pw.focus(), 50);
  }

  // ---------- overlays (sheet, lightbox) ----------
  // Every overlay (a sheet, a popup, the meaning page, the pyramid) is one step in the phone's Back history
  // (owner 2026-10-19: Back closed the whole screen under the popup and landed on the home screen). Opening one
  // pushes a history step; the phone's Back then closes only that overlay. An overlay closed by its own button
  // steps back the same way, so the history never piles up; anything asked for right after (a screen change)
  // waits for that step through afterOverlayClosed.
  let overlays = []; // [{ el, close }], oldest first
  let peopleUi = null; // set once public/people.js is installed (bottom of this file)
  let meaningUi = null; // set once public/meaning.js is installed (bottom of this file)
  let picksUi = null; // press and hold a number to pick several (public/picks.js), installed with it
  let positionUi = null; // set once public/positionmap.js is installed (bottom of this file)
  let lookupUi = null; // set once public/lookup.js is installed (bottom of this file)
  let closingAll = false, pendingBack = 0, afterBack = [];
  const trackOverlay = (el, close = null) => { overlays.push({ el, close }); try { history.pushState({ overlay: true, d: depth + 1 }, '', location.href); depth += 1; } catch {} };
  const untrackOverlay = (el) => {
    const wasTop = overlays.length && overlays[overlays.length - 1].el === el;
    overlays = overlays.filter((o) => o.el !== el);
    if (!closingAll && wasTop && history.state && history.state.overlay) { pendingBack++; history.back(); }
  };
  const afterOverlayClosed = (fn) => { if (pendingBack) afterBack.push(fn); else fn(); };
  function closeOverlays() {
    closingAll = true;
    try { for (const o of [...overlays].reverse()) { if (o.close) o.close(); else o.el.remove(); } } finally { closingAll = false; }
    overlays = []; document.body.classList.remove('noscroll');
  }
  window.addEventListener('popstate', () => {
    if (Number.isInteger(history.state && history.state.d)) depth = history.state.d;
    if (rewinding) return;
    if (pendingBack) { pendingBack--; if (!pendingBack) { const fns = afterBack; afterBack = []; for (const fn of fns) fn(); } return; }
    const top = overlays[overlays.length - 1];
    if (top) { closingAll = true; try { if (top.close) top.close(); else top.el.remove(); } finally { closingAll = false; } overlays = overlays.filter((o) => o !== top); if (!overlays.length) document.body.classList.remove('noscroll'); return; }
    // A step left behind by an overlay that was not on top when it closed: skip it, never a dead Back.
    if (history.state && history.state.overlay) history.back();
  });
  function sheet(title, actions) {
    const bg = h('div', { class: 'sheet-bg', onclick: (e) => { if (e.target === bg) close(); } });
    const close = () => { bg.remove(); untrackOverlay(bg); };
    bg.append(h('div', { class: 'sheet' }, h('h3', {}, title),
      ...actions.map((a) => h('button', { type: 'button', class: a.cls || '', onclick: async () => { close(); await a.run(); } }, a.label)),
      h('button', { type: 'button', onclick: close }, 'Cancel')));
    document.body.append(bg); trackOverlay(bg, close);
  }


  // − / + size control (owner 2026-10-19: wherever charts sit in a grid, make them bigger or smaller as in
  // Coming Days). The number of columns is remembered per device under `key`; `apply(cols)` sets the grid.
  function sizeControl(key, { min, max, def, apply, countName }) {
    const clamp = (c) => Math.min(max, Math.max(min, Number(c) || def));
    let cols = clamp(readStore(key) || def);
    const $minus = h('button', { type: 'button', class: 'cbtn', 'aria-label': 'Smaller' }, '−');
    const $plus = h('button', { type: 'button', class: 'cbtn', 'aria-label': 'Bigger' }, '+');
    const set = (c, first = false) => { cols = clamp(c); if (!first) { writeStore(key, cols); if (countName) count(countName); } $minus.disabled = cols >= max; $plus.disabled = cols <= min; apply(cols); };
    $minus.onclick = () => set(cols + 1); $plus.onclick = () => set(cols - 1);
    const node = h('span', { class: 'sizectl', role: 'group', 'aria-label': 'Size' }, $minus, h('span', { class: 'small' }, 'Size'), $plus);
    set(cols, true);
    return { node, get cols() { return cols; } };
  }

  // Hold to confirm (owner's rule: destructive taps are hold-to-confirm, never a second dialog). The button
  // fills up while the finger stays on it; letting go early cancels; a full second runs the action once.
  function holdButton(label, run, { cls = 'btn-danger', ms = 1000 } = {}) {
    const $fill = h('span', { class: 'holdfill' });
    const $b = h('button', { type: 'button', class: `hold ${cls}` }, $fill, h('span', { class: 'holdlabel' }, label));
    let timer = null, done = false;
    const stop = () => { if (timer) clearTimeout(timer); timer = null; $b.classList.remove('holding'); };
    $b.addEventListener('pointerdown', (e) => { if (done) return; e.preventDefault(); $b.setPointerCapture(e.pointerId); $b.classList.add('holding'); timer = setTimeout(async () => { timer = null; done = true; $b.disabled = true; try { await run(); } finally { done = false; $b.disabled = false; $b.classList.remove('holding'); } }, ms); });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) $b.addEventListener(ev, stop);
    $b.addEventListener('contextmenu', (e) => e.preventDefault());
    return $b;
  }
  // A sheet with words and one hold-to-confirm button. `run` gets a `close` that steps the sheet out of the
  // history the quiet way, so the action may change screens right after.
  function confirmSheet(title, words, label, run) {
    const bg = h('div', { class: 'sheet-bg', onclick: (e) => { if (e.target === bg) close(); } });
    const close = () => { bg.remove(); untrackOverlay(bg); };
    bg.append(h('div', { class: 'sheet' }, h('h3', {}, title), h('p', { class: 'muted small', style: 'margin:0 0 8px' }, words),
      holdButton(label, () => { close(); return run(); }),
      h('button', { type: 'button', onclick: close }, 'Cancel')));
    document.body.append(bg); trackOverlay(bg, close);
  }

  // Pinch-to-zoom + swipes on an image inside a box (pointer events: works
  // with fingers on Samsung Internet and Chrome, and with a mouse on a laptop).
  // Swipes only fire when the picture is not zoomed in. All positions are
  // measured from the box's top-left, so the box can sit anywhere on screen
  // (the compare screen has two half-screen boxes). on.change fires after the
  // owner zooms or pans; view()/set() let a second picture follow along.
  function zoomable(box, img, on = {}) {
    let scale = 1, tx = 0, ty = 0; // transform: translate(tx,ty) scale(scale) with origin 0 0
    let base = null; // layout box of the image at scale 1, relative to the box
    let org = { x: 0, y: 0 }; // the box's top-left on screen
    const pointers = new Map();
    let start = null, lastTap = 0, swipe = null;
    const apply = () => { img.style.transform = `translate(${tx}px, ${ty}px) scale(${scale})`; };
    const changed = () => { apply(); on.change?.(); };
    const origin = () => { const b = box.getBoundingClientRect(); org = { x: b.left, y: b.top }; };
    const loc = (e) => ({ x: e.clientX - org.x, y: e.clientY - org.y });
    const clamp = () => {
      scale = Math.min(Math.max(scale, 1), 8);
      if (scale === 1 || !base) { tx = 0; ty = 0; return; }
      const W = box.clientWidth, H = box.clientHeight;
      const w = base.w * scale, hh = base.h * scale;
      const left = base.x + tx, right = left + w;
      if (w <= W) tx = (W - w) / 2 - base.x; else { if (left > 0) tx -= left; if (right < W) tx += W - right; }
      const top = base.y + ty, bottom = top + hh;
      if (hh <= H) ty = (H - hh) / 2 - base.y; else { if (top > 0) ty -= top; if (bottom < H) ty += H - bottom; }
    };
    const measure = () => {
      img.style.transform = '';
      const b = box.getBoundingClientRect(), r = img.getBoundingClientRect();
      base = r.width ? { x: r.left - b.left, y: r.top - b.top, w: r.width, h: r.height } : null;
      clamp(); apply();
    };
    const zoomAt = (cx, cy, factor) => {
      if (!base) return;
      const ns = Math.min(Math.max(scale * factor, 1), 8), k = ns / scale;
      tx = cx - base.x - (cx - base.x - tx) * k; ty = cy - base.y - (cy - base.y - ty) * k; scale = ns; clamp(); changed();
    };
    const reset = () => { scale = 1; tx = 0; ty = 0; measure(); };
    // Which spot of the picture is in the middle of the box, as a fraction of the picture.
    const view = () => (base ? { scale, u: (box.clientWidth / 2 - base.x - tx) / (base.w * scale), v: (box.clientHeight / 2 - base.y - ty) / (base.h * scale) } : { scale: 1, u: 0.5, v: 0.5 });
    const set = (vw) => {
      if (!base) return;
      scale = vw.scale;
      tx = box.clientWidth / 2 - base.x - vw.u * base.w * scale; ty = box.clientHeight / 2 - base.y - vw.v * base.h * scale;
      clamp(); apply();
    };
    img.addEventListener('load', () => { measure(); on.load?.(); }); if (img.complete) measure();
    const ro = new ResizeObserver(() => measure());
    ro.observe(box);
    // Every listener on the box goes through here so destroy() removes it: a viewer mounts a drawing over a
    // thumbnail, and two live sets of listeners made one tap fire twice (two pages opened, one close closed one).
    const ac = new AbortController();
    const listen = (type, fn, opts) => box.addEventListener(type, fn, { ...(opts || {}), signal: ac.signal });
    let holdT = null, down = null;
    listen('contextmenu', (e) => { if (on.hold) e.preventDefault(); });
    listen('pointerdown', (e) => {
      if (e.target.closest('button, a, input')) return;
      box.setPointerCapture(e.pointerId);
      origin();
      pointers.set(e.pointerId, loc(e));
      const pts = [...pointers.values()];
      clearTimeout(holdT); holdT = null;
      if (pts.length === 1) {
        const p = pts[0], now = Date.now();
        if (now - lastTap < 300) { zoomAt(p.x, p.y, scale > 1.5 ? 1 / scale : 2.5); lastTap = 0; swipe = null; down = null; }
        else { lastTap = now; swipe = scale === 1 ? { x: p.x, y: p.y, t: now, target: e.target } : null; down = { x: p.x, y: p.y, t: now, target: e.target }; }
        start = { tx, ty, x: p.x, y: p.y, scale };
        // Press and hold (on.hold, at any zoom): 450 ms on one finger that has not moved. No tap, swipe or double tap follows it.
        if (on.hold && down) { const target = e.target; holdT = setTimeout(() => { holdT = null; if (pointers.size === 1 && on.hold(target) !== false) { swipe = null; down = null; lastTap = 0; } }, 450); }
      } else if (pts.length === 2) {
        swipe = null; down = null;
        start = { tx, ty, scale, dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), cx: (pts[0].x + pts[1].x) / 2, cy: (pts[0].y + pts[1].y) / 2 };
      }
    });
    listen('pointermove', (e) => {
      if (!pointers.has(e.pointerId) || !start) return;
      const p = loc(e);
      pointers.set(e.pointerId, p);
      const pts = [...pointers.values()];
      if (holdT && down && Math.hypot(p.x - down.x, p.y - down.y) > 8) { clearTimeout(holdT); holdT = null; }
      if (pts.length === 2 && start.dist && base) {
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        const cx = (pts[0].x + pts[1].x) / 2, cy = (pts[0].y + pts[1].y) / 2;
        const ns = Math.min(Math.max(start.scale * (dist / start.dist), 1), 8), k = ns / start.scale;
        tx = cx - base.x - (start.cx - base.x - start.tx) * k; ty = cy - base.y - (start.cy - base.y - start.ty) * k; scale = ns;
        clamp(); changed();
      } else if (pts.length === 1 && start.x !== undefined && scale > 1) {
        tx = start.tx + (p.x - start.x); ty = start.ty + (p.y - start.y); clamp(); changed();
      } else if (pts.length === 1 && swipe && scale === 1) {
        // Not zoomed: the first clear move decides. Mostly downward, and the owner of the box agrees, and the
        // picture comes loose and follows the finger (on.drag); anything else is a plain swipe, judged on release.
        const dx = p.x - swipe.x, dy = p.y - swipe.y;
        if (!swipe.mode && Math.hypot(dx, dy) > 12) swipe.mode = (dy > Math.abs(dx) * 1.2 && on.dragStart?.() !== false) ? 'drag' : 'swipe';
        if (swipe.mode === 'drag') on.drag?.(dx, Math.max(dy, 0));
      }
    });
    const up = (e) => {
      const p = loc(e);
      pointers.delete(e.pointerId);
      const pts = [...pointers.values()];
      clearTimeout(holdT); holdT = null;
      // zoomed in, a tap is nobody's unless the owner of the box asks for it (on.tapZoomed: picking numbers)
      if (!swipe && down && scale > 1 && pts.length === 0 && on.tapZoomed && Math.hypot(p.x - down.x, p.y - down.y) < 8 && Date.now() - down.t < 300) on.tapZoomed(down.target);
      down = null;
      if (swipe && scale === 1 && pts.length === 0) {
        const dx = p.x - swipe.x, dy = p.y - swipe.y;
        if (swipe.mode === 'drag') on.dragEnd?.(dx, dy, Date.now() - swipe.t);
        else if (Math.abs(dx) > 70 && Math.abs(dy) < Math.abs(dx) * 0.7) (dx < 0 ? on.left : on.right)?.();
        else if (dy < -70 && Math.abs(dx) < 60) on.up?.();
        else if (dy > 90 && Math.abs(dx) < 60) on.down?.();
        else if (Math.abs(dx) < 8 && Math.abs(dy) < 8 && Date.now() - swipe.t < 300) on.tap?.(swipe.target);
      }
      swipe = null;
      start = pts.length === 1 ? { tx, ty, x: pts[0].x, y: pts[0].y, scale } : null;
    };
    listen('pointerup', up); listen('pointercancel', up);
    listen('wheel', (e) => { e.preventDefault(); origin(); const p = loc(e); zoomAt(p.x, p.y, e.deltaY < 0 ? 1.15 : 1 / 1.15); }, { passive: false });
    listen('dblclick', (e) => e.preventDefault());
    return { reset, view, set, destroy: () => { clearTimeout(holdT); ro.disconnect(); ac.abort(); } };
  }

  // ---------- compare: the chart picked to compare with ----------
  // Kept on this phone only (survives a reload), never on the server.
  const PICK_KEY = 'comparePick', CMPVIEW_KEY = 'compareView';
  const readStore = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const writeStore = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  // Look (owner 2026-10-19 light/dark; 2026-11-23 styles to match the new icon): Settings -> Look, on this device only.
  // `look`: 'glass' | 'blueprint' | 'light' | 'classic-dark' | 'classic-light' | nothing (follows the phone:
  // Blueprint Night when the phone is dark, Light when it is light). An older pinned `theme` ('light' | 'dark') reads as
  // the classic look of that color. index.html applies the same rule before the first paint; this keeps the browser's
  // bar color in step with the page.
  const THEME_KEY = 'theme', LOOK_KEY = 'look';
  const LOOKS = [[null, 'Follows the Phone'], ['glass', 'Glass on Color'], ['blueprint', 'Blueprint Night'], ['light', 'Light'], ['classic-dark', 'Classic Dark'], ['classic-light', 'Classic Light']];
  const currentLook = () => {
    let v = readStore(LOOK_KEY);
    if (!v) { const old = readStore(THEME_KEY); if (old === 'light' || old === 'dark') v = 'classic-' + old; }
    return LOOKS.some(([k]) => k && k === v) ? v : null;
  };
  const applyTheme = () => {
    const look = currentLook(), el = document.documentElement;
    let phoneLight = false; try { phoneLight = matchMedia('(prefers-color-scheme: light)').matches; } catch {}
    const style = look ? look.replace(/-.*/, '') : phoneLight ? 'light' : 'blueprint';
    el.dataset.style = style;
    el.dataset.theme = look === 'classic-light' || style === 'light' ? 'light' : 'dark';
    const meta = document.querySelector('meta[name=theme-color]');
    if (meta) meta.content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#1b1f2a';
  };
  applyTheme();
  try { matchMedia('(prefers-color-scheme: light)').addEventListener('change', applyTheme); } catch {}
  let comparePick = readStore(PICK_KEY); // { id, name } or null
  if (comparePick && !Number.isInteger(comparePick.id)) comparePick = null;
  const setPick = (p) => { comparePick = p; writeStore(PICK_KEY, p); drawCmpBar(); };
  // While a chart is picked, a bar at the bottom of the list screens says so (tap it to open that chart, × to stop).
  let $cmpbar = null, cmpBarScreen = false;
  const drawCmpBar = (onList = cmpBarScreen) => {
    cmpBarScreen = onList;
    const want = onList && comparePick;
    document.body.classList.toggle('withcmp', !!want);
    if ($cmpbar) { $cmpbar.remove(); $cmpbar = null; }
    if (!want) return;
    $cmpbar = h('div', { class: 'cmpbar' },
      h('a', { class: 'cmpbar-main', href: `#/chart/${comparePick.id}` },
        h('img', { src: `/thumb/${comparePick.id}`, alt: '' }),
        h('span', { class: 'cmpbar-text' }, h('b', {}, `Comparing ${comparePick.name || 'a chart'}`), h('span', { class: 'muted small' }, 'Open another chart, then ⋮ → Compare With'))),
      h('button', { type: 'button', class: 'iconbtn', 'aria-label': 'Stop comparing', onclick: () => { count('compare.cancel'); setPick(null); } }, '×'));
    document.body.append($cmpbar);
  };
  let compareReturn = null; // where the compare screen's back arrow goes
  // Who a chart is, as the viewer's title shows it.
  const imgName = (img) => (img.kind === 'archetype' ? img.tags.map((t) => pretty(t.name)).join(', ') : (img.title || pretty((img.tags.find((t) => t.kind === 'name') || {}).name || '')));

  // ---------- tag suggestion box ----------
  // `empty` gives what the box shows while nothing is typed (the home screen's recent searches).
  // `names`: also offer the charts NAMED what was typed (every chart whose name has a word starting with it,
  // then each distinct name), above the tags.
  function suggestBox($input, { onPick, onPickName = null, allowNew = false, kind = null, alsoArchetype = false, names = false, empty = null }) {
    const $list = h('div', { class: 'suggest hidden' });
    let timer, seq = 0;
    const hide = () => $list.classList.add('hidden');
    const show = (items, q, who = null, spots = [], extra = null) => {
      fill($list);
      if (!q && empty) { $list.append(...empty()); $list.classList.toggle('hidden', !$list.children.length); return; }
      learnTags(items);
      // A number first ("42", "42 life path"): the position search comes first, because it covers every chart
      // whose name and date are known, while a position tag only covers the charts the owner tagged by hand.
      for (const sp of spots) $list.append(h('button', { type: 'button', onclick: () => { count('search.position'); hide(); go(positionHash(sp.conds)); } },
        h('span', { class: 'chip position', style: 'min-height:32px;font-size:15px;pointer-events:none' }, sp.label),
        h('span', { class: 'count' }, `${fmtN(sp.count)} chart${sp.count === 1 ? '' : 's'}`)));
      if (who && who.count) {
        const one = who.names.length === 1; // one person found: their row alone (it holds all their charts)
        if (!one) $list.append(h('button', { type: 'button', onclick: () => { count('search.name'); onPickName(q); hide(); } }, h('span', { class: 'chip who', style: 'min-height:32px;font-size:15px;pointer-events:none' }, `Everyone named ${q}`), h('span', { class: 'count' }, `${fmtN(who.count)} chart${who.count === 1 ? '' : 's'}`)));
        for (const n of who.names) $list.append(h('button', { type: 'button', onclick: () => { count('search.name'); onPickName(n.name); hide(); } }, h('span', { class: 'chip who', style: 'min-height:32px;font-size:15px;pointer-events:none' }, n.name), h('span', { class: 'count' }, `${fmtN(n.count)} chart${n.count === 1 ? '' : 's'}`)));
      }
      // A whole kind of person ("YouTubers"): the researched people and the owner's group tag together.
      for (const k of (extra && extra.kinds) || []) $list.append(h('button', { type: 'button', onclick: () => { count('search.kind'); hide(); go('#/?' + new URLSearchParams({ who: k.who })); } },
        h('span', { class: 'chip who', style: 'min-height:32px;font-size:15px;pointer-events:none' }, `All ${k.label}`),
        h('span', { class: 'count' }, `${fmtN(k.charts)} chart${k.charts === 1 ? '' : 's'}`)));
      const nameRows = new Set(((who && who.names) || []).map((n) => n.name.toLowerCase()));
      const exact = items.some((t) => t.name === q || (t.display || '').toLowerCase() === q.toLowerCase());
      if (allowNew && q && !exact) $list.append(h('button', { type: 'button', onclick: () => { onPick(q); hide(); } }, h('span', {}, `Add new tag “${q}”`), h('span', { class: 'count' }, 'new')));
      for (const t of items) {
        // A tag that reads like a name row but holds more charts is that person's circle (owner 2026-11-28); a
        // nickname or stage-name tag whose charts are all one person says whose it is ("Penguinz0" -> Moist Critikal).
        const cov = extra && extra.tags && t.pickKind !== 'archetype' ? extra.tags[t.name] : null;
        const label = nameRows.has(pretty(t.name).toLowerCase()) ? `${pretty(t.name)}'s Circle` : pretty(t.name);
        const whose = cov && cov.title && cov.title.toLowerCase() !== pretty(t.name).toLowerCase() ? cov.title : null;
        $list.append(h('button', { type: 'button', onclick: () => { onPick(t.name, t.pickKind); hide(); } },
          h('span', { class: `chip ${t.kind}`, style: 'min-height:32px;font-size:15px;pointer-events:none' }, label),
          h('span', { class: 'count' }, t.pickKind === 'archetype' ? `${fmtN(t.count)} archetype pic${t.count === 1 ? '' : 's'}` : whose || `${fmtN(t.count)} chart${t.count === 1 ? '' : 's'}`)));
      }
      // Not in the vault? (owner 2026-12-10, "a button I can click if I don't find what I'm looking for"): the home
      // search always ends with Look Up for what was typed, so one tap searches the web for them (lookup.js).
      if (names && q && lookupUi && !/^\d+$/.test(q)) $list.append(h('a', { class: 'rsearch lookrow', href: '#/lookup?' + new URLSearchParams({ q }), onclick: () => { count('search.lookup'); hide(); } },
        h('span', {}, `Look Up “${q}”`), h('span', { class: 'count' }, 'on the web')));
      $list.classList.toggle('hidden', !$list.children.length);
    };
    const refresh = async () => {
      const q = $input.value.trim(); const my = ++seq;
      if (!q && empty) { show([], ''); return; }
      const params = new URLSearchParams({ q, limit: 25 }); if (kind) params.set('kind', kind);
      try {
        const whoP = names && q ? api('/api/names?' + new URLSearchParams({ q })).catch(() => null) : Promise.resolve(null);
        let items = await api('/api/tags?' + params);
        if (alsoArchetype && q) {
          const ap = new URLSearchParams({ q, limit: 5, kind: 'archetype' });
          const extra = await api('/api/tags?' + ap).catch(() => []);
          items = [...items, ...extra.map((t) => ({ ...t, pickKind: 'archetype' }))];
        }
        const who = await whoP;
        // The home search (names on): the owner's position-code tags ("42lp") stay out of the list altogether
        // (owner 2026-10-19): the position search below covers every chart, those tags only the hand-tagged few.
        // They are still on each chart's page and in All Tags, and still found by the position search.
        if (names) items = items.filter((t) => t.kind !== 'position');
        // A tag that reads the same as a chart name listed above it, on as many charts, is the same person twice
        // (owner 2026-11-25, "always two of the same person"): keep only the name row. The tag stays on the chart's page.
        // Owner 2026-11-28 ("we just need the name"): a tag whose every chart is already listed under the name typed,
        // or inside a whole kind offered ("All YouTubers" holds the youtube tag), is left out. A tag that adds charts
        // (a circle, a nickname, a group) stays. The tag itself stays on every chart's page.
        let extra = null;
        if (names && q) {
          const ep = new URLSearchParams({ q }); for (const t of items) if (t.pickKind !== 'archetype') ep.append('tag', t.name);
          extra = await api('/api/search/extra?' + ep).catch(() => null);
          if (extra) {
            const covered = new Set(extra.kinds.flatMap((k) => k.covers));
            items = items.filter((t) => { if (t.pickKind === 'archetype') return true; const c = extra.tags[t.name]; return !(covered.has(t.name.toLowerCase()) || (who && who.count && c && c.named === c.count)); });
          }
        }
        const spots = names ? await positionSpots(q, items).catch(() => []) : [];
        if (my === seq) show(items, q, who, spots, extra);
      } catch {}
    };
    $input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(refresh, 120); });
    $input.addEventListener('focus', refresh);
    $input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const first = $list.querySelector('button'); if (allowNew && $input.value.trim()) onPick($input.value.trim()); else if (first) first.click(); hide(); } if (e.key === 'Escape') hide(); });
    document.addEventListener('pointerdown', (e) => { if (!$list.contains(e.target) && e.target !== $input) hide(); });
    return $list;
  }

  // "42" -> every chart where 42 sits anywhere, then the positions that hold it most; "42 life path" -> only the
  // positions whose name starts with those words (Little life path, Big life path). The position-code tags for the
  // same thing ("42lp") are left out of the list: the position search finds everything they find and more.
  async function positionSpots(q, items) {
    const m = /^\s*(\d{1,3})(?:\/\d)?\s*([A-Za-z][A-Za-z' ]*)?\s*$/.exec(q);
    if (!m) return [];
    const num = Number(m[1]);
    if (!num) return [];
    const words = (m[2] || '').trim().toLowerCase().replace(/\s+/g, ' ');
    const [cat, counts] = await Promise.all([loadCatalog(), api('/api/positions/counts?num=' + num)]);
    const numText = num < 10 ? String(num) : `${num}/${TagCodes.digitSum(num)}`;
    const out = [];
    const matches = (label) => { const l = label.toLowerCase(); return !words || l.startsWith(words) || l.replace(/^(little|big|higher|lower|upper|outer|inner) /, '').startsWith(words) || l.includes(' ' + words); };
    if (!words && counts.total) out.push({ label: `${numText} anywhere`, count: counts.total, conds: [{ pos: '*.*', num: String(num) }] });
    // With words typed, a matching position is listed even at 0 charts: the answer to "42 life path" is a count.
    const rows = cat.positions.filter((p) => (words ? matches(p.label) : counts.counts[`${p.chart}.${p.key}`]))
      .map((p) => ({ label: `${numText} in ${p.label} · ${chartLabel(p.chart)}`, count: counts.counts[`${p.chart}.${p.key}`] || 0, conds: [{ pos: `${p.chart}.${p.key}`, num: String(num) }] }))
      .sort((a, b) => b.count - a.count);
    out.push(...rows.slice(0, words ? 8 : 4));
    if (words) { const codes = TagCodes.expandQuery(q); const drop = new Set(codes); let i = items.length; while (i--) if (drop.has(items[i].name)) items.splice(i, 1); }
    else { let i = items.length; while (i--) if (items[i].kind === 'position' && new RegExp(`^${num}[A-Za-z]`).test(items[i].name)) items.splice(i, 1); }
    return out;
  }

  // ---------- browse ----------
  routes[''] = function browse(_, query) {
    // One tag at a time: picking a tag replaces the search, never narrows it.
    const tag = query.get('tag') || '';
    const kind = query.get('kind') === 'archetype' ? 'archetype' : 'chart';
    // A position search (?pos=name.heart&num=12): every chart with that number in that position, computed
    // from the chart's name and date. Shown and remembered like a tag search.
    const conds = condsOf(query);
    const position = conds.length ? conds : null;
    // A name search (?name=john): every chart whose name has a word starting with that, from the search box.
    const name = query.get('name') || '';
    // ?drawn=0: only the charts still shown as the screenshot (no name and date read yet), from Settings.
    const drawn = query.get('drawn') === '0' ? false : query.get('drawn') === '1' ? true : null;
    // ?pattern=hsd: a shape of the whole chart (server/queries.js PATTERNS), from Search by Position.
    const pattern = PATTERN_NAMES[query.get('pattern')] ? query.get('pattern') : '';
    // ?who=field:music: a kind of person (public/people.js, server/people.js), from Kinds of People or a chart's About card.
    const who = peopleUi ? query.getAll('who').filter(Boolean) : [];
    const setName = (n) => go('#/?' + new URLSearchParams({ name: n }));
    const setTag = (t, k = kind) => { const p = new URLSearchParams(); if (k === 'archetype') p.set('kind', 'archetype'); if (t) p.set('tag', t); go('#/' + (p.toString() ? '?' + p : '')); };
    const home = !tag && !position && !name && kind === 'chart' && drawn === null && !pattern && !who.length;
    const $quickIcon = h('a', { class: 'btn iconbtn gear', href: '#/quick', 'aria-label': 'Quick Chart', title: 'Quick Chart' }, '◈');
    const $gear = h('a', { class: 'btn iconbtn gear', href: '#/settings', 'aria-label': 'Settings', title: 'Settings' }, '⚙');
    const $input = h('input', { type: 'search', placeholder: 'Search names, tags, numbers', autocomplete: 'off', enterkeyhint: 'search' });
    if (tag) $input.value = pretty(tag); // the search box shows what is being searched; typing replaces it
    if (name) $input.value = name;
    if (position) { $input.value = searchLabel(conds); loadCatalog().then(() => { if (document.activeElement !== $input) $input.value = searchLabel(conds); }).catch(() => {}); }
    const showClear = () => $clear.classList.toggle('hidden', !$input.value); // the × only when there is something to clear
    $input.addEventListener('input', showClear);
    const $sugg = suggestBox($input, { kind, alsoArchetype: kind === 'chart', names: kind === 'chart', empty: home ? () => recentNodes(setTag, setName) : null, onPick: (picked, pickKind) => setTag(picked, pickKind || kind), onPickName: setName });
    $input.addEventListener('focus', () => { if ((tag && $input.value === pretty(tag)) || position || (name && $input.value === name)) $input.select(); });
    const $clear = h('button', { type: 'button', class: 'clear', 'aria-label': 'Clear the search', onclick: () => { if (position) { leaveFlow(); return; } if (tag || name) { setTag('', 'chart'); return; } $input.value = ''; showClear(); $input.focus(); $sugg.classList.add('hidden'); } }, '×');
    showClear();
    const $filters = kind === 'archetype' ? h('div', { class: 'filters' }, chip({ name: 'Archetype Pics', kind: 'name' }, { active: true, removable: true, onclick: () => setTag(tag, 'chart') }))
      : drawn === false ? h('div', { class: 'filters' }, chip({ name: 'Still the screenshot', kind: 'name' }, { active: true, removable: true, onclick: () => setTag('', 'chart') }))
      : pattern ? h('div', { class: 'filters' }, chip({ name: PATTERN_NAMES[pattern], kind: 'name' }, { active: true, removable: true, onclick: () => setTag('', 'chart') }))
      : who.length ? peopleUi.filters(who)
      // One chip per condition: tap it to change it on the Search by Position screen (every condition kept), tap × to drop it.
      // "+ Another number" opens that screen too, every condition kept, to tap one more spot.
      : null;
    // A position search (owner 2026-11-25): the screen says once what was searched. "‹ N Charts", one row per spot
    // (tap = change it on the search screen, × = drop it), "+ Add Another Spot"; no search box, no size buttons.
    const $posHead = position && positionUi ? positionUi.resultsHead(conds, { edit: editPositionSearch, remove: (rest) => (rest.length ? swap(positionHash(rest)) : history.state && history.state.fromPos ? editPositionSearch([]) : leaveFlow()), back: () => (history.state && history.state.fromPos ? editPositionSearch(conds) : leaveFlow()) }) : null;
    const $summary = h('div', { class: 'summary' }, 'Loading…');
    const $grid = h('div', { class: 'grid' });
    // One size for every grid of charts (the list, the search results, Recently Opened): − / + beside the count.
    const wide = window.innerWidth >= 1000 ? 2 : window.innerWidth >= 700 ? 1 : 0;
    let onCols = null; // the home screen's Recently Opened keeps to two rows whatever the size
    if ($posHead) $grid.style.setProperty('--grid-cols', [2, 4, 5][wide]);
    const size = $posHead ? { node: null } : sizeControl('gridCols', { min: 2, max: [5, 7, 9][wide], def: [3, 5, 6][wide], countName: 'grid.size', apply: (c) => { document.documentElement.style.setProperty('--grid-cols', c); if (onCols) onCols(c); } });
    const $bar = h('div', { class: 'gridbar' }, $summary, size.node);
    const $sentinel = h('div', { class: 'sentinel' });
    // A tag's charts against the rest of the vault (owner 2026-11-20); shown once the tag has three charts or more.
    const $group = (tag || who.length) && kind === 'chart' ? h('a', { class: 'btn btn-block groupbtn hidden', href: '#/group?' + (who.length ? new URLSearchParams(who.map((w) => ['who', w])) : new URLSearchParams({ tag })), onclick: () => count('grid.group') }, 'What This Group Shares') : null;
    const $recent = h('div', { class: 'recent hidden' });
    // The home screen is the search box and the way into the quick chart; the recently opened charts sit
    // below. The recent searches and the way to every tag drop down from the search box when it is tapped.
    if (tag) rememberSearch([tag], kind);
    if (position) rememberSearch([], kind, { conds });
    if (name) rememberSearch([], kind, { name });
    if (!namesLoaded) loadTagNames().then(() => { if (tag && document.activeElement !== $input) $input.value = pretty(tag); });
    // Under the search bar: the two buttons the owner uses most, Quick Chart and Find (owner 2026-11-20 Look Up; 2026-12-21
    // Find = Look Up + Ask, opening on Look Up). By Position leads the Tools grid.
    const $acts = h('div', { class: 'acts' },
      h('a', { class: 'act primary', href: '#/quick', onclick: () => count('home.quick') }, h('span', { class: 'qicon' }, '◈'), h('span', { class: 'al' }, 'Quick Chart')),
      findUi ? findUi.homeButton() : lookupUi ? lookupUi.homeButton() : null);
    drawCmpBar(true);
    render(h('div', { class: `screen ${home ? 'home' : ''}` },
      // No app name on home (owner 2026-11-27): the gear sits beside the search box, Tools come before Recently Opened.
      $posHead ? $posHead.node : h('div', { class: 'searchbar' }, h('div', { class: 'row', style: 'flex-wrap:nowrap;gap:8px' }, h('div', { class: 'searchbox', style: 'flex:1' }, $input, $clear, $sugg), home ? null : $quickIcon, $gear), $filters),
      home && readingUi ? readingUi.homeBanner() : null,
      home ? $acts : null, home && toolsUi ? toolsUi.homeButtons() : null, $recent,
      home || $posHead ? null : $bar, home ? null : $group, home ? null : $grid, home ? null : $sentinel));
    // Recently Opened charts (this phone remembers the last 48), a grid like a search result, only on the home screen.
    if (home && recentIds().length) {
      api('/api/images?ids=' + recentIds().join(',') + '&limit=50').then((r) => {
        const byId = new Map(r.items.map((i) => [i.id, i]));
        const items = recentIds().map((id) => byId.get(id)).filter(Boolean);
        if (!items.length) return;
        // No size buttons here (owner 2026-11-20: they looked bad and went unused); the size is the one the search
    // results' − / + set (`gridCols`).
        // Recently Opened sits under the Tools (owner 2026-11-27; was above them), two rows, "Show All" opens the rest.
        const cells = items.map(cell);
        let all = false;
        const $more = h('button', { type: 'button', class: 'btn btn-block showall', onclick: () => { all = !all; count('home.recent_all'); trim(); } });
        const trim = (c) => {
          const cols = Number(c) || Number(getComputedStyle(document.documentElement).getPropertyValue('--grid-cols')) || 3;
          cells.forEach((el, i) => el.classList.toggle('hidden', !all && i >= cols * 2));
          $more.classList.toggle('hidden', cells.length <= cols * 2);
          $more.textContent = all ? 'Show Fewer' : `Show All ${cells.length}`;
        };
        onCols = trim;
        fill($recent, h('div', { class: 'gridbar' }, h('div', { class: 'summary rhead' }, 'Recently Opened')), h('div', { class: 'grid' }, ...cells), $more);
        trim();
        $recent.classList.remove('hidden');
      }).catch(() => {});
    }
    if (home) return;

    let offset = 0, total = null, loading = false, done = false;
    const params = () => { const p = new URLSearchParams({ limit: 60, offset, kind }); if (tag) p.append('tag', tag); if (position) for (const c of conds) { p.append('pos', c.pos); p.append('num', c.num); } if (name) p.set('name', name); if (drawn !== null) p.set('drawn', drawn ? '1' : '0'); if (pattern) p.set('pattern', pattern); for (const w of who) p.append('who', w); return p; };
    async function more() {
      if (loading || done) return; loading = true; $sentinel.textContent = 'Loading…';
      try {
        const r = await api('/api/images?' + params());
        total = r.total; offset += r.items.length;
        if ($posHead) $posHead.setTotal(total, mostFirst);
        if ($group) $group.classList.toggle('hidden', total < 3);
        for (const img of r.items) $grid.append(cell(img));
        done = offset >= total || r.items.length === 0;
        const noun = kind === 'archetype' ? 'archetype pic' : 'chart';
        $summary.textContent = drawn === false ? `${fmtN(total)} ${noun}${total === 1 ? '' : 's'} still showing the screenshot` : pattern ? `${fmtN(total)} ${noun}${total === 1 ? '' : 's'} with a ${PATTERN_NAMES[pattern]}` : position ? `${fmtN(total)} ${noun}${total === 1 ? '' : 's'} with ${searchLabel(conds)}${mostFirst ? ', most first' : ''}` : name ? `${fmtN(total)} ${noun}${total === 1 ? '' : 's'} named ${name}` : who.length ? `${fmtN(total)} ${noun}${total === 1 ? '' : 's'}: ${who.map(peopleUi.label).join(' + ')}` : `${fmtN(total)} ${noun}${total === 1 ? '' : 's'}${tag ? '' : ', newest first'}`;
        $sentinel.textContent = done ? (total === 0 ? (drawn === false ? 'Every chart is drawn by the app now.' : pattern ? 'No chart has this. Only charts whose birth date has been read can be found this way.' : kind === 'archetype' && !tag ? 'No archetype pics yet. Add them on the Upload page.' : position ? (conds.length > 1 ? 'No chart has all of these. Remove one with its × to widen the search.' : 'No chart has that number there. Only charts whose name and date have been read can be found this way.') : `No ${noun}s match.`) : '') : '';
        // A name nobody in the vault has: Look Up is one tap away (owner 2026-12-10).
        if (done && total === 0 && name && lookupUi) $sentinel.style.cssText = 'height:auto;flex-direction:column;padding:12px 0', $sentinel.append(h('a', { class: 'btn btn-block', style: 'margin-top:12px', href: '#/lookup?' + new URLSearchParams({ q: name }), onclick: () => count('grid.lookup') }, `Look Up “${name}” on the Web`));
      } catch (err) { $sentinel.textContent = err.message; }
      loading = false;
    }
    function cell(img) {
      learnTags(img.tags);
      const label = img.kind === 'archetype'
        ? img.tags.map((t) => pretty(t.name)).join(', ')
        : img.title || pretty((img.tags.find((t) => t.kind === 'name') || img.tags[0] || {}).name || '');
      // A chart whose name and date are known is drawn by the app (every chart looks the same); the rest show the screenshot.
      if (img.inputs) inputsById.set(img.id, img.inputs); else inputsById.delete(img.id);
      // A number searched anywhere: the server lists the charts holding it the most first and says how many
      // times each has it (hits); the count sits on the thumbnail.
      return h('a', { class: 'cell', href: `#/chart/${img.id}${location.hash.includes('?') ? '?' + location.hash.split('?')[1] : ''}` },
        h('div', { class: 'thumbwrap' },
          img.inputs ? h('div', { class: 'thumb drawn', role: 'img', 'aria-label': label }, ((svg) => { ringSpots(svg, img.spots); return svg; })(drawnChart(img.inputs)))
            : img.has_file ? h('img', { class: 'thumb', src: `/thumb/${img.id}`, loading: 'lazy', alt: label }) : h('div', { class: 'nofile' }, 'no file yet'),
          img.hits !== undefined ? h('span', { class: 'hits', title: `${img.hits} time${img.hits === 1 ? '' : 's'} in the chart` }, `×${img.hits}`) : null),
        h('div', { class: `label ${label ? '' : 'muted'}` }, label || img.filename));
    }
    const mostFirst = position && conds.length === 1 && /\.\*$/.test(conds[0].pos) && !/\+/.test(conds[0].num);
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) more(); }, { rootMargin: '600px' });
    io.observe($sentinel);
    more();
  };
  const kindOf = (name) => (/^\d+$/.test(name) ? 'number' : /^\d+[A-Za-z]/.test(name) ? 'position' : 'name');
  // The last charts opened on this phone, newest first (browser storage; may be empty or blocked).
  const recentIds = () => { try { return (JSON.parse(localStorage.getItem('recent') || '[]') || []).filter(Number.isInteger).slice(0, 48); } catch { return []; } };
  const rememberOpened = (id) => { try { localStorage.setItem('recent', JSON.stringify([id, ...recentIds().filter((x) => x !== id)].slice(0, 48))); } catch {} };
  // The last searches made on this phone, newest first: [{ tags, kind }]. Searching the same tag again moves it to the top.
  // A position search is remembered too: { tags: [], kind, conds: [{ pos, num }] } (older entries: { pos, num }).
  // A name search is remembered too: { tags: [], kind, name }.
  const condsIn = (s) => (Array.isArray(s.conds) ? s.conds : s.pos && s.num ? [{ pos: s.pos, num: s.num }] : []);
  const recentSearches = () => { try { return (JSON.parse(localStorage.getItem('searches') || '[]') || []).filter((s) => s && Array.isArray(s.tags) && (s.tags.length || condsIn(s).length || s.name)).slice(0, 20); } catch { return []; } };
  const rememberSearch = (tags, kind, position = null) => {
    try {
      const kept = recentSearches().filter((s) => (position && position.name ? s.name !== position.name : position ? !sameConds(condsIn(s), position.conds) : !(s.kind === kind && s.tags.length && (s.tags.every((t) => tags.includes(t)) || tags.every((t) => s.tags.includes(t))))));
      localStorage.setItem('searches', JSON.stringify([{ tags, kind, ...(position || {}) }, ...kept].slice(0, 20)));
    } catch {}
  };
  const runSearch = (s) => (condsIn(s).length ? go(positionHash(condsIn(s))) : null);
  // What drops down from an empty search box: the recent searches (tap one to run it again) and the way to every tag.
  const recentNodes = (setTag, setName) => {
    const searches = recentSearches();
    return [
      h('div', { class: 'shead' }, searches.length ? 'Recent Searches' : 'Your recent searches will show here'),
      ...searches.map((s) => h('button', { type: 'button', class: 'rsearch', onclick: () => (condsIn(s).length ? runSearch(s) : s.name ? setName(s.name) : setTag(s.tags[0], s.kind)) },
        h('span', { class: 'chips' }, s.kind === 'archetype' ? h('span', { class: 'chip name', style: 'pointer-events:none' }, 'Archetype Pics') : null,
          condsIn(s).length ? h('span', { class: 'chip position', style: 'pointer-events:none' }, searchLabel(condsIn(s))) : null,
          s.name ? h('span', { class: 'chip who', style: 'pointer-events:none' }, s.name) : null,
          ...s.tags.slice(0, 1).map((t) => h('span', { class: `chip ${kindOf(t)}`, style: 'pointer-events:none' }, pretty(t)))),
        h('span', { class: 'muted', style: 'padding-left:8px' }, '›'))),
      h('a', { class: 'rsearch alltags', href: '#/position' }, h('span', {}, 'Search by Position'), h('span', { class: 'muted' }, '›')),
      h('a', { class: 'rsearch alltags', href: '#/tags' }, h('span', {}, 'All Tags'), h('span', { class: 'muted' }, '›')),
    ];
  };

  // ---------- viewer (full screen) ----------
  let viewerCleanup = null;
  routes.chart = async function viewer(id, query) {
    const qs = query.toString();
    const listQ = new URLSearchParams(); for (const t of query.getAll('tag')) listQ.append('tag', t); if (query.get('kind') === 'archetype') listQ.set('kind', 'archetype'); if (query.get('name')) listQ.set('name', query.get('name'));
    for (const k of ['pos', 'num']) for (const v of query.getAll(k)) listQ.append(k, v);
    if (query.get('drawn')) listQ.set('drawn', query.get('drawn'));
    if (query.get('pattern')) listQ.set('pattern', query.get('pattern'));
    const backHash = '#/' + (listQ.toString() ? '?' + listQ : '');
    // Back goes to the screen the viewer was opened from (the list, a search, the quick chart). Opened from a
    // link or a fresh load, there is no such screen, so it goes to the list this chart belongs to.
    const back = () => (viewerFromApp ? history.back() : swap(backHash));
    // The viewer lies over the screen it was opened from, which stays drawn underneath: dragging the picture
    // down shows it, and closing the viewer lands back on it exactly where it was. Opened from a link or a
    // fresh load, there is no such screen, so the list this chart belongs to is drawn first.
    if (!viewerFromApp) { routes['']('', listQ); underHash = backHash; }
    document.body.classList.add('fullscreen');
    viewerCleanup = () => document.body.classList.remove('fullscreen');

    // What fills the stage: the app's own drawing of the chart when its name and date are known (the Quick
    // Chart drawing, so every chart looks the same), else the screenshot. "Screenshot" in the top bar shows
    // the original picture; "Drawn" comes back. $img is whichever is on the stage now.
    let $img = null, z = null, mode = 'photo';
    const cached = inputsById.get(Number(id)) || null;
    const $stage = h('div', { class: 'vstage' });
    // The picture is sized from its own proportions to fill the stage, so the small thumbnail shown first
    // (already on the phone from the list) and the full picture that replaces it take exactly the same space.
    // A drawing has its proportions in its viewBox.
    const ratioOf = (el) => { if (el.tagName === 'svg') { const v = (el.getAttribute('viewBox') || '').split(' ').map(Number); return v[2] && v[3] ? v[2] / v[3] : 0; } return el.naturalWidth ? el.naturalWidth / el.naturalHeight : 0; };
    const fit = () => {
      if (!$img || !$img.isConnected) return;
      const r = ratioOf($img); if (!r) return;
      const W = $stage.clientWidth, H = $stage.clientHeight;
      const w = Math.min(W, H * r); $img.style.width = `${w}px`; $img.style.height = `${w / r}px`;
    };
    window.addEventListener('resize', fit);
    // alt is empty on purpose: with text in it the browser draws a "missing picture" icon until the file arrives.
    const photoEl = (src) => { const el = h('img', { class: 'vimg', alt: '', draggable: 'false' }); el.addEventListener('load', fit); el.src = src; return el; };
    const drawnEl = (inp) => { const el = drawnChart(inp); el.classList.add('vimg', 'drawn'); return el; };
    const $count = h('span', { class: 'vcount' }, '');
    const $name = h('span', { class: 'vname' }, '');
    // The ⋮ menu (owner 2026-12-10: "intuitively laid out and properly organized"), in groups: what is drawn
    // (Show and Hide Parts, the screenshot), where to go from this chart, Compare (moved here from the top bar: "I
    // don't use it that often"), Share, and Delete last on its own. Parts that need the name and date hide without them.
    const item = (label, cls = '') => h('button', { type: 'button', class: `cmenu-item ${cls}`, role: 'menuitem' }, label);
    const $partsItem = item('Show and Hide Parts');
    const $orig = item('Screenshot', 'hidden');
    const $rows = item('Year Rows and Day Vibrations');
    const $pyrItem = item('Whole Name Pyramid');
    const $simItem = item('Similar Charts');
    const $quickItem = item('Open in Quick Chart');
    const $cmp = item('Compare'), $cmpOff = item('Clear the Pick', 'hidden');
    const $shareItem = item('Share Picture');
    const $delItem = item('Delete This Chart', 'danger');
    const mlabel = (text) => h('div', { class: 'cmenu-label' }, text);
    const $drawnGroup = h('div', { class: 'cmenu-group' }, mlabel('This Chart'), $partsItem, $orig, $shareItem);
    const $openGroup = h('div', { class: 'cmenu-group' }, mlabel('Open'), $rows, $pyrItem, $simItem, $quickItem);
    const $menu = h('div', { class: 'cmenu cmenu-grouped hidden', role: 'menu' }, $drawnGroup, $openGroup,
      h('div', { class: 'cmenu-group' }, $cmp, $cmpOff),
      h('div', { class: 'cmenu-group' }, $delItem));
    const $dots = h('button', { type: 'button', class: 'iconbtn', 'aria-label': 'More', title: 'More', onclick: (e) => { e.stopPropagation(); $menu.classList.toggle('hidden'); } }, '⋮');
    const $more = h('div', { class: 'vmore' }, $dots, $menu);
    // Show and Hide Parts (owner 2026-12-10, "toggle off everything except the essence and name chart"): the same
    // sheet and the same remembered choice as the Quick Chart's, applied to every drawn chart opened here. While
    // anything is hidden a small bar says so, with Show All, so a chart never looks broken without a reason.
    const show = loadShow();
    const hiddenAny = () => [...SHOW_CHARTS.map(([k]) => !shown(show, 'charts', k)), ...SHOW_KINDS.map(([k]) => !shown(show, 'kinds', k))].some(Boolean);
    const $partsText = h('span', {}, 'Some parts hidden');
    const $parts = h('div', { class: 'vparts hidden' }, $partsText,
      h('button', { type: 'button', onclick: () => { count('viewer.parts_change'); showSheet(show, applyParts); } }, 'Change'),
      h('button', { type: 'button', onclick: () => { count('viewer.parts_all'); show.charts = {}; show.kinds = {}; saveShow(show); applyParts(); } }, 'Show All'));
    const applyParts = () => {
      const drawnNow = mode === 'drawn' && $img && $img.tagName === 'svg';
      if (drawnNow) { applyShow($img, show); fit(); }
      $parts.classList.toggle('hidden', !(drawnNow && hiddenAny()));
    };
    const $prev = h('button', { type: 'button', class: 'iconbtn varrow left hidden', 'aria-label': 'Previous' }, '‹');
    const $next = h('button', { type: 'button', class: 'iconbtn varrow right hidden', 'aria-label': 'Next' }, '›');
    const $sheetBody = h('div', { class: 'vsheet-body stack' });
    // "Most Often" in the sheet (public/reading.js): tap a number and every spot holding it is ringed on the drawn
    // chart, with a bar naming it; a tap anywhere on the chart, or Clear, takes the rings away (owner 2026-10-21).
    const $hlText = h('span', {});
    const $hl = h('div', { class: 'vhl hidden' }, $hlText, h('button', { type: 'button', onclick: () => clearHighlight() }, 'Clear'));
    const clearHighlight = () => { $hl.classList.add('hidden'); if ($img && $img.tagName === 'svg') clearPick($img); };
    // A number that sits in a diamond (never drawn) rings the two numbers that make it, dashed (owner 2026-12-19, 41/5).
    const showNumber = (sum, label, spots) => {
      if (!img || !img.inputs) return;
      closeSheet();
      if (mode !== 'drawn') { showDrawn(); drawOrig(); }
      const n = highlightNumber($img, String(sum));
      const made = spots ? highlightMade($img, spots.filter((s) => s.made)) : 0;
      $hlText.textContent = !made ? (n ? `${label} ringed in ${n} spot${n === 1 ? '' : 's'}` : `${label} is not drawn on the chart`)
        : `${label}${n ? `: ${n} ringed` : ''} · dashed = makes it`;
      $hl.classList.remove('hidden'); $root.classList.remove('bare');
    };
    const $sheet = h('div', { class: 'vsheet' }, h('div', { class: 'vsheet-grip', onclick: () => closeSheet() }, h('span', {})), $sheetBody);
    // Nothing over the picture until it is tapped: no back button, no name. The phone's own Back closes it.
    const $root = h('div', { class: 'viewer bare' },
      $stage,
      h('div', { class: 'vtop' }, h('button', { type: 'button', class: 'iconbtn', 'aria-label': 'Back to the list', onclick: back }, '‹'), $name, $count, $more),
      $prev, $next, $hl, $parts, $sheet);
    document.body.append($root);

    let img, ctx = { prev: null, next: null, index: null, total: 0 }, sheetOpen = false;
    // Put a picture or a drawing on the stage; the zoom, swipes and drag start over on it.
    const mount = (el, drawn) => {
      if (z) z.destroy();
      $img = el; mode = drawn ? 'drawn' : 'photo';
      $root.classList.toggle('drawn', drawn);
      fill($stage, el); if (drawn) trimDrawn(el); fit();
      applyParts();
      z = zoomable($stage, el, zoomOn);
    };
    const openSheet = () => { sheetOpen = true; $sheet.classList.add('open'); $root.classList.remove('bare'); };
    const closeSheet = () => { sheetOpen = false; $sheet.classList.remove('open'); };
    const toggleBare = () => $root.classList.toggle('bare'); // tap: hide or show the top bar
    const goTo = (nid) => { if (nid) swap(`#/chart/${nid}${qs ? '?' + qs : ''}`); };
    // Drag down and the picture comes loose: it follows the finger, shrinks a little, and the screen underneath
    // shows through. Let go after a real pull and it flies back into its place in the list (or off the bottom
    // when that place is not on screen) and the viewer closes; a short pull settles back.
    let dismissing = false;
    const base = () => { const W = $stage.clientWidth, H = $stage.clientHeight, w = parseFloat($img.style.width) || $img.offsetWidth || 0, hh = parseFloat($img.style.height) || $img.offsetHeight || 0; return { x: (W - w) / 2, y: (H - hh) / 2, w, h: hh }; };
    const cellOf = () => { for (const a of $app.querySelectorAll('a.cell')) { const m = /^#\/chart\/(\d+)(\?|$)/.exec(a.getAttribute('href') || ''); if (m && Number(m[1]) === Number(id)) { const r = a.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight ? r : null; } } return null; };
    const drag = (dx, dy) => {
      if (dismissing) return;
      const p = Math.min(dy / 300, 1);
      $root.classList.add('bare', 'dragging');
      $img.style.transformOrigin = '50% 50%';
      $img.style.transform = `translate(${dx}px, ${dy}px) scale(${1 - 0.25 * p})`;
      $root.style.background = `rgba(${mode === 'drawn' ? '255,255,255' : '0,0,0'},${(1 - 0.92 * p).toFixed(3)})`;
    };
    const settle = () => {
      if (dismissing) return;
      $img.style.transition = 'transform .2s ease'; $root.style.transition = 'background .2s ease';
      $img.style.transform = 'translate(0px, 0px) scale(1)'; $root.style.background = '';
      setTimeout(() => { $img.style.transition = ''; $root.style.transition = ''; $img.style.transformOrigin = ''; $root.classList.remove('dragging'); }, 220);
    };
    const flyOut = (dx, dy) => {
      if (dismissing) return; dismissing = true;
      const b = base(), cell = cellOf();
      $img.style.transition = 'transform .25s ease, opacity .25s ease'; $root.style.transition = 'background .25s ease';
      if (cell) {
        const sc = cell.width / b.w;
        $img.style.transform = `translate(${cell.left + cell.width / 2 - (b.x + b.w / 2)}px, ${cell.top + cell.height / 2 - (b.y + b.h / 2)}px) scale(${sc})`;
      } else $img.style.transform = `translate(${dx}px, ${innerHeight}px) scale(0.5)`;
      $img.style.opacity = '0.35'; $root.style.background = 'rgba(0,0,0,0)';
      setTimeout(back, 240);
    };
    // A tap on a name on the drawn chart's name line opens that name's own charts (pyramid, name chart,
    // vocation, personality), like on the Quick Chart. Any other tap hides or shows the top bar.
    const zoomOn = {
      left: () => goTo(ctx.next), right: () => goTo(ctx.prev), up: openSheet,
      down: () => (sheetOpen ? closeSheet() : back()),
      // Press and hold a number: pick it, and more after it, to read together (public/picks.js, owner 2026-12-04)
      hold: (target) => {
        const p = mode === 'drawn' && picksUi && target && target.closest ? target.closest('[data-pos]') : null;
        if (!p) return false;
        $menu.classList.add('hidden'); $hl.classList.add('hidden'); picksUi.hold(p);
      },
      tapZoomed: (target) => { const p = picksUi && picksUi.active() && target && target.closest ? target.closest('[data-pos]') : null; if (p) picksUi.tap(p); },
      tap: (target) => {
        $menu.classList.add('hidden');
        const p = mode === 'drawn' && target && target.closest ? target.closest('[data-pos]') : null;
        if (p && picksUi && picksUi.tap(p)) return;
        if (picksUi && picksUi.active()) return; // picking: a tap beside a number changes nothing (Done closes the tray)
        if (p && meaningUi) { $hl.classList.add('hidden'); pickNumber(p, () => { count('viewer.meaning'); meaningUi.open(meaningUi.fromEl(p)); }); return; }
        if (mode === 'drawn' && clearPick($img)) { $hl.classList.add('hidden'); return; }
        const w = mode === 'drawn' && target && target.closest ? target.closest('[data-word]') : null;
        if (w && img && img.inputs) { count('viewer.name_tap'); openWord(w.getAttribute('data-word'), dayOf(img.inputs)); return; }
        if (sheetOpen) closeSheet(); else toggleBare();
      },
      dragStart: () => !sheetOpen && img && (img.has_file || img.inputs), drag,
      dragEnd: (dx, dy, ms) => ((dy > 110 || (dy > 50 && dy / Math.max(ms, 1) > 0.6)) ? flyOut(dx, dy) : settle()),
    };
    // Something shows at once: the drawing when the list already knew the name and date, else the thumbnail.
    if (cached) mount(drawnEl(cached), true); else mount(photoEl(`/thumb/${id}`), false);
    $prev.onclick = () => goTo(ctx.prev); $next.onclick = () => goTo(ctx.next);
    const keys = (e) => { if (e.key === 'ArrowLeft') goTo(ctx.prev); else if (e.key === 'ArrowRight') goTo(ctx.next); else if (e.key === 'Escape') (sheetOpen ? closeSheet() : back()); };
    window.addEventListener('keydown', keys);
    viewerCleanup = () => { if (picksUi) picksUi.clear(); $root.remove(); document.body.classList.remove('fullscreen'); window.removeEventListener('keydown', keys); window.removeEventListener('resize', fit); if (z) z.destroy(); };
    // swipe down on the sheet grip closes it
    let gripY = null;
    $sheet.addEventListener('pointerdown', (e) => { if (e.target.closest('.vsheet-grip')) gripY = e.clientY; });
    $sheet.addEventListener('pointerup', (e) => { if (gripY !== null && e.clientY - gripY > 40) closeSheet(); gripY = null; });

    try { img = await api(`/api/images/${id}`); } catch (err) { fill($sheetBody, h('p', { class: 'err' }, err.message)); openSheet(); return; }
    learnTags(img.tags);
    if (query.get('sheet')) openSheet();
    if (img.kind === 'chart') rememberOpened(img.id);
    // The screenshot: the thumbnail first, the full picture replacing it only once it has arrived, so nothing
    // blank or broken shows in between. The drawing: made on the phone from the name and date, at once.
    const showPhoto = () => {
      if (!img.has_file) { if (z) z.destroy(); z = null; $img = null; mode = 'photo'; $root.classList.remove('drawn'); fill($stage, h('div', { class: 'center', style: 'min-height:100%' }, h('p', { class: 'muted' }, 'No picture for this chart yet.'), h('a', { class: 'btn', href: '#/upload' }, 'Go to Upload'))); return; }
      if (!$img || $img.tagName !== 'IMG') mount(photoEl(`/thumb/${img.id}`), false);
      const full = new Image(); full.onload = () => { if ($img && $img.tagName === 'IMG' && $img.isConnected) $img.src = full.src; }; full.src = `/img/${img.id}`;
    };
    const showDrawn = () => mount(drawnEl(img.inputs), true);
    const sameInputs = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    // "Screenshot" / "Drawn" in the top bar, only when the chart has both.
    const drawOrig = () => {
      const can = !!(img.inputs && img.has_file);
      $orig.classList.toggle('hidden', !can);
      $openGroup.classList.toggle('hidden', !img.inputs);
      $partsItem.classList.toggle('hidden', mode !== 'drawn');
      if (!can) return;
      $orig.textContent = mode === 'drawn' ? 'See the Screenshot' : 'Back to the Drawn Chart';
      $orig.setAttribute('aria-label', mode === 'drawn' ? 'See the original screenshot' : 'Back to the drawn chart');
      $orig.onclick = () => { $menu.classList.add('hidden'); if (mode === 'drawn') { count('viewer.show_screenshot'); showPhoto(); } else { count('viewer.show_drawn'); showDrawn(); } drawOrig(); };
    };
    // Year rows and day vibrations for this person (destiny periods, one year's rows, a day), from the
    // chart's own name and date; the same popup as the Quick Chart's. Needs the whole birth date.
    $partsItem.onclick = () => { $menu.classList.add('hidden'); count('viewer.show_parts'); showSheet(show, applyParts); };
    $rows.onclick = () => {
      $menu.classList.add('hidden');
      count('viewer.year_rows');
      yearRowsFor(img);
    };
    // The pyramid of every name run together, from the chart's own name (also a button in the sheet).
    const wholePyramid = () => {
      $menu.classList.add('hidden');
      const inp = img.inputs;
      if (!inp || !inp.name) { toast('This chart has no name read yet. Swipe up and tap "Type Them".', true); return; }
      count('viewer.whole_pyramid');
      openWord(inp.name, dayOf(inp), { wholeName: true });
    };
    $pyrItem.onclick = wholePyramid;
    // Open in Quick Chart (owner 2026-11-25): the chart's name and date go into the Quick Chart to play with or
    // edit; the vault's chart is never changed. Same hand-over as Look Up's (the Quick Chart's draft).
    const toQuick = () => {
      $menu.classList.add('hidden');
      const inp = img.inputs;
      if (!inp || !inp.name) { toast('This chart has no name read yet. Swipe up and tap "Type Them".', true); return; }
      count('viewer.quick');
      // The Quick Chart remembers whose chart it came from (owner 2026-12-08): Save to Vault then adds the new chart to
      // that person's charts, while the birth date stays theirs.
      const person = img.title ? { id: img.id, title: img.title, day: inp.day || '', month: inp.month || '', year: inp.year || '' } : null;
      try { localStorage.setItem('quickDraft', JSON.stringify({ day: inp.day || '', month: inp.month || '', year: inp.year || '', name: inp.name, person })); } catch {}
      go('#/quick');
    };
    $quickItem.onclick = toQuick;
    // Share Picture (owner's ask 2026-10-20): the drawn chart as a picture with the name and date under it, through
    // the phone's share sheet; a chart that is still a screenshot shares the screenshot itself.
    $shareItem.onclick = () => {
      $menu.classList.add('hidden'); count('viewer.share');
      const inp = img.inputs;
      if (inp && inp.name) sharePicture(inp, captionOf(inp, imgName(img)), fileNameOf(imgName(img) || img.filename));
      else if (img.has_file) sharePhoto(`/thumb/${img.id}`, imgName(img) || img.filename, fileNameOf(imgName(img) || img.filename, 'jpg'));
      else toast('This chart has no picture to share yet: no screenshot and no name read.', true);
    };
    $simItem.onclick = () => { $menu.classList.add('hidden'); if (!img.inputs) { toast('This chart has no name read yet. Swipe up and tap "Type Them".', true); return; } count('viewer.similar'); go(`#/similar/${img.id}`); };
    // Delete (owner's ask 2026-10-19): hold to confirm; the picture and everything about the chart go to
    // Settings -> Deleted Charts, where it can be put back. Then back to the list, redrawn without it.
    $delItem.onclick = () => {
      $menu.classList.add('hidden');
      confirmSheet(`Delete “${imgName(img) || img.filename}”?`, 'Hold the button to delete. The picture, its tags, name and numbers move to Deleted Charts in Settings, where you can put it back.', 'Hold to Delete', async () => {
        try {
          count('viewer.delete');
          await api(`/api/images/${img.id}`, { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ reason: 'deleted from the chart page' }) });
          toast('Deleted. Put it back from Settings → Deleted Charts.');
          underHash = null; // the list underneath is drawn again without this chart
          afterOverlayClosed(back);
        } catch (err) { toast(err.message, true); }
      });
    };
    if (img.inputs) { inputsById.set(img.id, img.inputs); if (!(cached && sameInputs(cached, img.inputs) && mode === 'drawn')) showDrawn(); }
    else { inputsById.delete(img.id); showPhoto(); }
    drawOrig();
    const showName = () => { $name.textContent = imgName(img); };
    showName();
    // Compare (in the ⋮ menu since 2026-12-10): with nothing picked, "Pick This Chart to Compare"; on another chart,
    // "Compare With <picked>" opens both side by side and "Clear the Pick" forgets it; on the picked chart, "Unpick".
    const drawCmp = () => {
      const p = comparePick, mine = !!p && p.id === img.id;
      $cmp.textContent = !p ? 'Pick This Chart to Compare' : mine ? '✓ Picked: Unpick It' : `Compare With ${p.name || 'the Picked Chart'}`;
      $cmpOff.classList.toggle('hidden', !p || mine);
      $cmp.onclick = () => {
        $menu.classList.add('hidden');
        if (!p) { count('compare.pick'); setPick({ id: img.id, name: imgName(img) }); toast('Picked. Open the other chart, then ⋮ → Compare With.'); drawCmp(); }
        else if (mine) { count('compare.unpick'); setPick(null); toast('No chart picked to compare.'); drawCmp(); }
        else { count('compare.open'); compareReturn = location.hash; go(`#/compare/${p.id}/${img.id}`); }
      };
      $cmpOff.onclick = () => { $menu.classList.add('hidden'); count('compare.cancel'); setPick(null); toast('No chart picked to compare.'); drawCmp(); };
    };
    drawCmp();
    api(`/api/images/${id}/context?${listQ}`).then((c) => {
      ctx = c;
      $count.textContent = c.index ? `${c.index} / ${c.total}` : '';
      $prev.classList.toggle('hidden', !c.prev); $next.classList.toggle('hidden', !c.next);
      for (const nid of [c.next, c.prev]) if (nid && !inputsById.has(nid)) { const pre = new Image(); pre.src = `/img/${nid}`; }
    }).catch(() => {});

    // ---------- the swiped-up sheet (owner 2026-11-26, design 1 "Tabs") ----------
    // The header (photo, name, dates · country, what they do), four tools (Pyramid, Year Rows, Similar, More), then
    // three tabs (owner's design A, 2026-12-07): Overview (Charts of This Person, Tags, About), Insights (Most Often,
    // Key Combinations, Watch Out, Centers: public/reading.js `insights`) and Ask AI, each built the first time it is
    // opened. Gone on the owner's word: the Position and Number Tags fold, File Details, the Archetypes and Reading tabs. One Edit (More → Edit Name and Date) replaced the two Fix buttons.
    const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const longDate = (i) => (i && i.year && i.month && i.day ? `${MONTHS[i.month - 1]} ${i.day}, ${i.year}` : i && i.year ? String(i.year) : '');
    const region = (code) => { try { return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) || code; } catch { return code; } };
    const normName = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').trim().replace(/\s+/g, ' ');
    // One name studied with the birth date (owner 2026-11-25): one word + a number, "MrBeast 16" or "MrBeast 0".
    // The number is the day's digit sum plus nine (the 7th -> 16, the 20th -> 11): `Numeroscope`-free, plain math.
    const STUDY = /^(\S+)\s+(\d+)$/;
    const SUFFIX = /\s+(jr\.?|sr\.?|ii|iii|iv)$/i;
    // A word under the picture that is a family label, never a name to chart (owner 2026-11-27).
    const FAMILY = /^(mom|mum|mother|dad|father|me|myself|grandma|grandpa|grandmother|grandfather|brother|sister|son|daughter|wife|husband|aunt|uncle|cousin|baby)$/i;
    const dayOctave = (day) => { let d = Number(day); if (!d) return null; while (d > 9) d = String(d).split('').reduce((a, c) => a + Number(c), 0); return d + 9; };
    const chartKind = (ch, all, title) => {
      const name = ch.inputs && ch.inputs.name;
      if (!name) return 'Name and Date Not Read Yet';
      const m = STUDY.exec(name.trim());
      if (m) {
        const n = Number(m[2]);
        if (n === 0) return 'One Name With 0';
        return dayOctave(ch.inputs.day) === n ? `One Name With the Day (${Number(ch.inputs.day) === n ? n : `${ch.inputs.day} → ${n}`})` : `One Name With ${n}`;
      }
      const plain = normName(name);
      const withSuffix = all.find((o) => o.inputs && o.inputs.name && SUFFIX.test(o.inputs.name.trim()) && normName(o.inputs.name.trim().replace(SUFFIX, '')) === plain);
      if (withSuffix) return `Without ${SUFFIX.exec(withSuffix.inputs.name.trim())[1].replace(/\.$/, '')}`;
      const known = normName(String(title || '').split(' · ')[0]);
      const birthElsewhere = all.some((o) => o.inputs && o.inputs.name && !STUDY.test(o.inputs.name.trim()) && normName(o.inputs.name) !== known);
      return known && normName(name) === known && birthElsewhere ? 'Known As' : 'Birth Name';
    };
    const ICON = {
      pyramid: '<path d="M12 4 3.5 19h17Z"/><path d="M8 13h8M10 9.5h4"/>',
      rows: '<rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 10h16M9 5v15M4 15h16"/>',
      similar: '<path d="M9 5 4 12l5 7 5-7Z"/><path d="M15 5l5 7-5 7"/>',
      more: '<circle cx="6" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18" cy="12" r="1.3"/>',
    };
    const tool = (key, label, run) => h('button', { type: 'button', class: 'vtool', onclick: run },
      h('span', { class: 'vt-ic', html: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICON[key]}</svg>` }), h('span', {}, label));
    const TABS = [['overview', 'Overview'], ['insights', 'Insights'], ['ai', 'Ask AI']];
    let tab = 'overview', editing = false, addingTag = false, built = {}, personList = null, note = null, noteEditing = false, noteDraft = null;
    const openGoogle = () => { const who = imgName(img) || (img.inputs && img.inputs.name) || ''; if (!who) { toast('This chart has no name yet.', true); return; } count('viewer.google'); window.open(`https://www.google.com/search?q=${encodeURIComponent(who)}`, '_blank', 'noopener'); };
    const moreSheet = () => {
      count('viewer.more');
      const acts = [
        { label: 'Open in Quick Chart', run: toQuick },
        { label: 'Search Google', run: openGoogle },
        { label: 'Share Picture', run: () => $shareItem.onclick() },
        img.inputs && img.has_file ? { label: mode === 'drawn' ? 'Show the Screenshot' : 'Show the Drawn Chart', run: () => $orig.onclick() } : null,
        { label: img.inputs ? 'Edit Name and Date' : 'Type the Name and Date', run: () => { editing = true; tab = 'overview'; draw(); $sheetBody.scrollTop = 0; } },
      ].filter(Boolean);
      sheet(imgName(img) || 'This Chart', acts);
    };
    const draw = () => {
      const groups = { name: [], position: [], number: [] };
      for (const t of img.tags) groups[t.kind].push(t);
      const addTag = async (name) => {
        try { const r = await postJson(`/api/images/${img.id}/tags`, { name }); img = r.image; toast(r.added ? `Added “${name}”` : `“${name}” was already there`); draw(); }
        catch (err) { toast(err.message, true); }
      };
      const tagBtn = (t) => chip(t, { onclick: () => sheet(pretty(t.name), [
        { label: `▦ Show all ${img.kind === 'archetype' ? 'archetype pics' : 'charts'} tagged “${pretty(t.name)}”`, run: () => go(`#/?${img.kind === 'archetype' ? 'kind=archetype&' : ''}tag=${encodeURIComponent(t.name)}`) },
        { label: `✕ Remove “${pretty(t.name)}” from this ${img.kind === 'archetype' ? 'picture' : 'chart'}`, cls: 'btn-danger', run: async () => {
          try { const r = await postJson(`/api/images/${img.id}/tags/remove`, { name: t.name }); img = r.image; toast(`Removed “${t.name}”`); draw(); } catch (err) { toast(err.message, true); }
        } },
      ]) });
      // A folded row: tap to show what is under it (an archetype pic's file details; charts no longer show them).
      const folded = (label, ...inside) => {
        const $in = h('div', { class: 'stack hidden' }, ...inside), $arrow = h('span', { class: 'arrow' }, '⌄');
        return [h('button', { type: 'button', class: 'tgroup', onclick: () => { $in.classList.toggle('hidden'); $arrow.textContent = $in.classList.contains('hidden') ? '⌄' : '⌃'; } }, h('span', { class: 'tg-title' }, label), $arrow), $in];
      };
      const slabel = (text, hint) => h('div', { class: 'slabel' }, h('b', {}, text), hint ? h('span', {}, hint) : null);

      // Tags: the name tags as chips with "+ Add Tag" among them; the box opens under them when tapped.
      const $tagInput = h('input', { type: 'text', placeholder: 'Type a tag…', autocomplete: 'off', autocapitalize: 'none', enterkeyhint: 'done' });
      const $sugg = suggestBox($tagInput, { onPick: addTag, allowNew: true });
      const submitTag = () => { const v = $tagInput.value.trim(); if (v) { count('viewer.add_tag'); addTag(v); $tagInput.value = ''; } };
      $tagInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submitTag(); } });
      const $tags = h('div', { class: 'vsec' },
        slabel('Tags', groups.name.length ? 'Tap a tag for options' : ''),
        h('div', { class: 'chips' }, ...groups.name.map(tagBtn),
          h('button', { type: 'button', class: 'chip addchip', onclick: () => { addingTag = !addingTag; draw(); } }, addingTag ? 'Done Adding' : '+ Add Tag')),
        addingTag ? h('div', { class: 'addtag row', style: 'flex-wrap:nowrap;margin-top:10px' }, $tagInput, h('button', { type: 'button', class: 'btn-primary', onclick: submitTag }, 'Add'), $sugg) : null);
      if (addingTag) setTimeout(() => $tagInput.focus(), 50);
      const $files = h('div', { class: 'vsec' }, ...folded('File Details', h('div', { class: 'small muted' },
        h('div', {}, img.kind === 'archetype' ? 'Type: archetype pic (a picture that represents a number)' : 'Type: chart'),
        h('div', {}, `Taken: ${img.taken_at ? img.taken_at.replace('T', ' ') : 'unknown'}`),
        h('div', {}, img.has_file ? `File: ${fmtBytes(img.size)}, ${img.width}×${img.height}, uploaded ${fmtDate(img.uploaded_at)}` : 'File: not uploaded yet'),
        h('div', { style: 'word-break:break-all' }, img.filename),
        ...img.paths.map((p) => h('div', { style: 'word-break:break-all;padding-left:8px' }, p)))));
      if (img.kind !== 'chart') { fill($sheetBody, $tags, $files); return; }

      // The header. The dates come from the chart; the death year, the country and what they do from the About research.
      const $sub1 = h('div', { class: 'vh-sub' }, longDate(img.inputs) || 'No birth date read yet');
      const $sub2 = h('div', { class: 'vh-sub' });
      const [$ph, $phBig] = peopleUi && img.title && !img.title_check ? peopleUi.photo(img) : [null, null];
      if (peopleUi && img.title) peopleUi.person(img).then((p) => {
        if (!p) return;
        const born = longDate(img.inputs) || (p.born ? String(p.born).slice(0, 4) : '');
        $sub1.textContent = [`${born}${p.died ? ` – ${String(p.died).slice(0, 4)}` : ''}`, p.country ? region(p.country) : ''].filter(Boolean).join(' · ') || 'No birth date read yet';
        $sub2.textContent = (p.roles || []).slice(0, 3).map((r) => r.charAt(0).toUpperCase() + r.slice(1)).join(' · ');
      }).catch(() => {});
      const ok = async () => { try { count('viewer.name_ok'); const r = await postJson(`/api/images/${img.id}/title/ok`, {}); img = r.image; toast('Name confirmed'); draw(); } catch (err) { toast(err.message, true); } };
      const $head = h('div', { class: 'vhead' }, $ph, h('div', { class: 'vh-text' }, h('div', { class: 'vh-name' }, img.title || 'No name yet'), $sub1, $sub2));
      const $guess = img.title_check || !img.title ? h('div', { class: 'vguess' }, h('span', {}, img.title ? 'A guess at the name. Is it right?' : 'This chart has no name yet.'),
        img.title ? h('button', { type: 'button', onclick: ok }, 'Yes') : null, h('button', { type: 'button', onclick: () => { editing = true; tab = 'overview'; draw(); } }, img.title ? 'Edit' : 'Name It')) : null;
      const $tools = h('div', { class: 'vtools' },
        tool('pyramid', 'Pyramid', wholePyramid), tool('rows', 'Year Rows', () => $rows.onclick()), tool('similar', 'Similar', () => $simItem.onclick()), tool('more', 'More', moreSheet));
      const $panel = h('div', { class: 'vpanel' });
      const $tabs = h('div', { class: 'vtabs', role: 'tablist' }, ...TABS.map(([k, label]) => h('button', { type: 'button', role: 'tab', class: `vtab ${tab === k ? 'on' : ''}`, 'aria-selected': tab === k ? 'true' : 'false', onclick: () => { if (tab === k) return; tab = k; count(`viewer.tab_${k}`); draw(); if ($sheetBody.scrollTop > $tabs.offsetTop) $sheetBody.scrollTop = $tabs.offsetTop; } }, label)));

      // Overview, part one: the edit form (More → Edit Name and Date), or every chart of this person.
      const editForm = () => {
        const inp = img.inputs;
        const field = (ph, v, attrs = {}) => h('input', { type: 'text', inputmode: 'numeric', placeholder: ph, autocomplete: 'off', value: v ?? '', ...attrs });
        const $title = h('input', { type: 'text', placeholder: 'First and last name, or the name they go by', autocomplete: 'off', autocapitalize: 'words', spellcheck: 'false', value: img.title || '', maxlength: 80 });
        const $day = field('Day', inp && inp.day, { maxlength: 2 }), $month = field('Month', inp && inp.month, { maxlength: 2 }), $year = field('Year', inp && inp.year, { maxlength: 4 });
        const $name = h('input', { type: 'text', placeholder: 'Full name, exactly as typed into the chart', autocomplete: 'off', autocapitalize: 'words', spellcheck: 'false', value: inp ? inp.name : '' });
        const $msg = h('p', { class: 'err small', style: 'margin:0' });
        const save = async () => {
          try {
            const title = $title.value.trim();
            if (title !== (img.title || '')) { count('viewer.fix_name'); const r = await api(`/api/images/${img.id}/title`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title }) }); img = { ...img, ...r.image, inputs: img.inputs }; showName(); }
            const typed = { day: $day.value.trim(), month: $month.value.trim(), year: $year.value.trim(), name: $name.value };
            const was = inp ? { day: String(inp.day ?? ''), month: String(inp.month ?? ''), year: String(inp.year ?? ''), name: inp.name } : { day: '', month: '', year: '', name: '' };
            if (JSON.stringify(typed) !== JSON.stringify(was)) {
              count('viewer.fix_inputs');
              const n = await api(`/api/images/${img.id}/inputs`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(typed) });
              const ni = n.inputs; img.inputs = ni ? { day: ni.day, month: ni.month, year: ni.year, name: ni.name } : null;
              if (img.inputs) { inputsById.set(img.id, img.inputs); showDrawn(); } else { inputsById.delete(img.id); showPhoto(); }
              drawOrig(); built = {};
            }
            editing = false; personList = null; toast('Saved'); draw();
          } catch (err) { $msg.textContent = err.message; }
        };
        return h('div', { class: 'vedit stack' },
          h('div', { class: 'slabel', style: 'margin-top:0' }, h('b', {}, 'Name Under the Picture')),
          $title, h('div', { class: 'muted small' }, 'Short: first and last name, a stage name, or “Name · Group”. Tags are not changed.'),
          h('div', { class: 'slabel' }, h('b', {}, 'Name and Birth Date in the Chart')),
          h('div', { class: 'row qfields fixfields' }, $day, $month, $year), $name,
          h('div', { class: 'muted small' }, 'Exactly as typed into the chart: same spelling, every name, Jr or III included. The numbers are worked out again at once.'),
          $msg,
          h('div', { class: 'row', style: 'flex-wrap:nowrap' }, h('button', { type: 'button', class: 'btn-primary', style: 'flex:1', onclick: save }, 'Save'), h('button', { type: 'button', style: 'flex:1', onclick: () => { editing = false; draw(); } }, 'Cancel')));
      };
      const $charts = h('div', { class: 'vsec' });
      const drawCharts = (list) => {
        if (!img.inputs) {
          fill($charts, slabel('Name and Birth Date'), h('div', { class: 'pchart here' }, h('span', { class: 'pc-main' }, h('span', { class: 'pc-name' }, 'Not read yet'), h('span', { class: 'pc-kind' }, 'This chart cannot be drawn or searched by position until they are typed.')),
            h('button', { type: 'button', class: 'btn-primary', onclick: () => { editing = true; draw(); } }, 'Type Them')));
          return;
        }
        const all = list && list.length ? list : [{ id: img.id, title: img.title, inputs: img.inputs }];
        const sameDay = (a, b) => a && b && a.day === b.day && a.month === b.month && a.year === b.year;
        const row = (ch) => {
          const here = ch.id === img.id;
          const extra = ch.inputs && !sameDay(ch.inputs, img.inputs) && ch.inputs.year ? ` · ${longDate(ch.inputs)}` : '';
          return h(here ? 'div' : 'button', { type: here ? null : 'button', class: `pchart ${here ? 'here' : ''}`, onclick: here ? null : () => { count('viewer.person_chart'); goTo(ch.id); } },
            h('span', { class: 'pc-main' }, h('span', { class: 'pc-name' }, (ch.inputs && ch.inputs.name) || ch.title || 'No name'), h('span', { class: 'pc-kind' }, chartKind(ch, all, img.title) + extra)),
            h('span', { class: 'pc-go' }, here ? 'This Chart' : 'Open ›'));
        };
        const $add = img.title ? h('button', { type: 'button', class: 'btn-block pc-add', onclick: () => { count('viewer.add_chart'); addChartSheet(all); } }, '+ Add a Chart for This Person') : null;
        fill($charts, slabel(all.length > 1 ? 'Charts of This Person' : 'Drawn From'), h('div', { class: 'pcharts' }, ...all.map(row)), $add);
      };
      // Add a Chart for This Person (owner 2026-12-08): the versions they do not have yet, one tap each, saved with the
      // same name under the picture and their own tags (server: createQuickChart `forChart`). Anything else opens the
      // Quick Chart with their name and date, still tied to them.
      const addChartSheet = (all) => {
        const has = (name, inp) => all.some((o) => o.inputs && normName(o.inputs.name) === normName(name) && sameDay(o.inputs, inp));
        const sameDay = (a, b) => a && b && a.day === b.day && a.month === b.month && a.year === b.year;
        const opts = [];
        for (const ch of all) {
          const nm = ch.inputs && ch.inputs.name ? ch.inputs.name.trim() : '';
          const m = SUFFIX.exec(nm);
          if (!m || !ch.inputs.day) continue;
          const plain = nm.replace(SUFFIX, '').replace(/,$/, '').trim();
          if (!has(plain, ch.inputs) && !opts.some((o) => o.name === plain)) opts.push({ kind: `Without ${m[1].replace(/\.$/, '')}`, name: plain, inputs: ch.inputs });
        }
        const birth = all.find((o) => o.inputs && o.inputs.day && o.inputs.name && !STUDY.test(o.inputs.name.trim())) || all.find((o) => o.inputs && o.inputs.day);
        const known = String(img.title || '').split(' · ')[0].trim();
        if (birth && /^\S+$/.test(known) && !FAMILY.test(known) && !/^\d+$/.test(known)) {
          const n = dayOctave(birth.inputs.day);
          if (n && !has(`${known} ${n}`, birth.inputs)) opts.push({ kind: `One Name With the Day (${Number(birth.inputs.day) === n ? n : `${birth.inputs.day} → ${n}`})`, name: `${known} ${n}`, inputs: birth.inputs });
          if (!has(`${known} 0`, birth.inputs)) opts.push({ kind: 'One Name With 0', name: `${known} 0`, inputs: birth.inputs });
        }
        const bg = h('div', { class: 'sheet-bg', onclick: (e) => { if (e.target === bg) close(); } });
        const close = () => { bg.remove(); untrackOverlay(bg); };
        const save = async (o, $b) => {
          count('viewer.add_chart_save');
          $b.disabled = true; $b.querySelector('.pc-go').textContent = 'Saving…';
          const inp = { day: o.inputs.day, month: o.inputs.month, year: o.inputs.year, name: o.name };
          const date = `${inp.year}-${String(inp.month).padStart(2, '0')}-${String(inp.day).padStart(2, '0')}`;
          const $tmp = h('div', { class: 'rs-offscreen' }); document.body.append($tmp);
          try {
            const svg = drawnChart(inp); fill($tmp, svg);
            const png = await chartPng(svg);
            await api(`/api/quick/save?name=${encodeURIComponent(o.name)}&date=${date}&person=${img.id}`, { method: 'PUT', headers: { 'content-type': 'image/png' }, body: png });
            toast(`Saved “${o.name}” to ${img.title}'s charts`);
            close(); personList = null;
            api(`/api/images/${img.id}/charts`).then((r) => { personList = r.charts; drawCharts(personList); }).catch(() => {});
          } catch (err) { toast(err.message, true); $b.disabled = false; $b.querySelector('.pc-go').textContent = 'Add'; }
          finally { $tmp.remove(); }
        };
        const optRow = (o) => { const $b = h('button', { type: 'button', class: 'pchart', onclick: () => save(o, $b) }, h('span', { class: 'pc-main' }, h('span', { class: 'pc-name' }, o.name), h('span', { class: 'pc-kind' }, o.kind)), h('span', { class: 'pc-go' }, 'Add')); return $b; };
        const other = h('button', { type: 'button', class: 'pchart', onclick: () => { count('viewer.add_chart_other'); close(); toQuick(); } },
          h('span', { class: 'pc-main' }, h('span', { class: 'pc-name' }, 'Another Name or Spelling'), h('span', { class: 'pc-kind' }, 'Opens the Quick Chart with their name and date. Save to Vault adds it here.')), h('span', { class: 'pc-go' }, 'Open ›'));
        bg.append(h('div', { class: 'sheet' }, h('h3', {}, `Add a Chart for ${img.title}`),
          opts.length ? h('p', { class: 'muted small', style: 'margin:0 0 8px' }, 'Saved under the same name, with their tags.') : null,
          h('div', { class: 'pcharts' }, ...opts.map(optRow), other),
          h('button', { type: 'button', onclick: close, style: 'margin-top:10px' }, 'Cancel')));
        document.body.append(bg); trackOverlay(bg, close);
      };
      // My Notes (owner 2026-12-10): the owner's own words about this person, one note shared by every chart of theirs
      // (server/notes.js). Under the person's charts; not searchable on purpose. Tap the note, or Edit, to change it.
      const $note = h('div', { class: 'vsec vnotes' });
      const shortDay = (iso) => { const d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); };
      const editNote = () => { count('viewer.note_edit'); noteEditing = true; drawNote(); };
      const drawNote = () => {
        if (!note) { fill($note); return; }
        const shared = personList && personList.length > 1;
        if (noteEditing) {
          const $text = h('textarea', { class: 'vnote-text', rows: 5, maxlength: 5000, placeholder: 'What stands out about this person…', 'aria-label': 'My note' });
          $text.value = noteDraft ?? note.text;
          const grow = () => { $text.style.height = 'auto'; $text.style.height = `${Math.min($text.scrollHeight + 2, 420)}px`; };
          $text.addEventListener('input', () => { noteDraft = $text.value; grow(); });
          const $msg = h('p', { class: 'err small', style: 'margin:0' });
          const save = async ($b) => {
            $b.disabled = true;
            try {
              const had = !!note.text;
              note = await api(`/api/images/${img.id}/note`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: $text.value }) });
              count('viewer.note_save'); noteEditing = false; noteDraft = null; drawNote();
              toast(note.text ? 'Note saved' : had ? 'Note removed' : 'Nothing to save');
            } catch (err) { $msg.textContent = err.message; $b.disabled = false; }
          };
          fill($note, slabel('My Notes', shared ? `Shared by all ${personList.length} of their charts` : ''),
            h('div', { class: 'vnote-edit stack' }, $text, $msg,
              h('div', { class: 'row vnote-btns' },
                h('button', { type: 'button', class: 'btn-primary', onclick: (e) => save(e.currentTarget) }, 'Save'),
                h('button', { type: 'button', onclick: () => { noteEditing = false; noteDraft = null; drawNote(); } }, 'Cancel'))));
          setTimeout(() => { grow(); $text.focus(); $text.setSelectionRange($text.value.length, $text.value.length); }, 30);
          return;
        }
        if (!note.text) { fill($note, slabel('My Notes'), h('button', { type: 'button', class: 'vnote-add', onclick: editNote }, '+ Add a Note')); return; }
        fill($note, slabel('My Notes', note.updated_at ? `Edited ${shortDay(note.updated_at)}` : ''),
          h('button', { type: 'button', class: 'vnote', 'aria-label': 'Edit my note', onclick: editNote },
            h('span', { class: 'vnote-body' }, note.text),
            h('span', { class: 'vnote-foot' }, shared ? `On all ${personList.length} of their charts` : '', h('span', { class: 'vnote-go' }, 'Edit'))));
      };
      drawNote();
      if (!note) api(`/api/images/${img.id}/note`).then((r) => { note = r; drawNote(); }).catch((err) => fill($note, slabel('My Notes'), h('p', { class: 'err small' }, `The note could not load: ${err.message}`)));
      drawCharts(personList);
      if (!personList && img.inputs && img.title) api(`/api/images/${img.id}/charts`).then((r) => { personList = r.charts; drawCharts(personList); if (!noteEditing) drawNote(); }).catch(() => {});

      // The other tabs, each built once (their numbers only change with an edit, which empties `built`).
      // A Watch Out row opens that number's page: from the drawn number when it is on the chart, else from the spot.
      const openSpot = (p) => {
        if (!meaningUi || !p) return;
        const el = $img && $img.tagName === 'svg' ? [...$img.querySelectorAll('text[data-pos]')].find((t) => t.getAttribute('data-pos') === `${p.chart}.${p.position}` && Number(t.getAttribute('data-num')) === p.sum) : null;
        meaningUi.open(el ? meaningUi.fromEl(el) : { chart: p.chart, position: p.position, sum: p.sum, n: 0, inputs: img.inputs });
      };
      const openSet = picksUi ? (parts) => picksUi.openSet(parts) : null;
      if (!built.insights && tab === 'insights') built.insights = readingUi ? readingUi.insights(img, { showNumber, openSpot, openSet }) : h('p', { class: 'muted' }, 'Not available.');
      if (!built.ai && tab === 'ai') built.ai = readingUi ? readingUi.section(img) : h('p', { class: 'muted' }, 'Not available.');
      if (tab === 'overview') fill($panel, editing ? editForm() : $charts, editing ? null : $note, $tags, peopleUi ? peopleUi.section(img, { compact: true }) : null);
      else fill($panel, built[tab]);
      fill($sheetBody, h('div', { class: 'vsheet2' }, $head, $phBig, $guess, $tools, $tabs, $panel));
    };
    draw();
  };

  // ---------- compare two charts ----------
  // Two panes, side by side or one above the other, each pinch-zoomable.
  // "Together" makes both follow the same zoom and position.
  routes.compare = function compareView(arg) {
    const [aId, bId] = arg.split('/');
    if (!/^\d+$/.test(aId || '') || !/^\d+$/.test(bId || '')) return swap('#/');
    const pref = { layout: 'side', linked: true, ...(readStore(CMPVIEW_KEY) || {}) };
    const savePref = () => writeStore(CMPVIEW_KEY, pref);
    // Like the viewer, it lies over the screen underneath. Opened from the viewer, Back returns to it;
    // opened from a link or a fresh load, the home screen is drawn underneath and Back goes there.
    const fromApp = compareReturn !== null;
    const back = () => (fromApp ? history.back() : swap('#/'));
    if (!fromApp) routes['']('', new URLSearchParams());
    document.body.classList.add('fullscreen');

    const pane = (id) => {
      const p = { id };
      p.img = h('img', { class: 'vimg', alt: '', draggable: 'false' });
      p.label = h('a', { class: 'cplabel', href: `#/chart/${id}` }, '');
      p.box = h('div', { class: 'cpane' }, p.img, p.label);
      return p;
    };
    const A = pane(aId), B = pane(bId);
    const $link = h('button', { type: 'button', class: 'vbtn', onclick: () => {
      pref.linked = !pref.linked; savePref(); drawBar(); count(pref.linked ? 'compare.together' : 'compare.apart');
      if (pref.linked && A.z && B.z) B.z.set(A.z.view());
      toast(pref.linked ? 'Together: both charts zoom and move as one.' : 'Apart: each chart zooms on its own.');
    } });
    const $layout = h('button', { type: 'button', class: 'iconbtn', onclick: () => {
      pref.layout = pref.layout === 'side' ? 'stack' : 'side'; savePref(); drawBar(); count('compare.layout');
      toast(pref.layout === 'side' ? 'Side by side' : 'One above the other');
    } });
    const $swap = h('button', { type: 'button', class: 'iconbtn', 'aria-label': 'Swap the two charts', title: 'Swap', onclick: () => { count('compare.swap'); swap(`#/compare/${bId}/${aId}`); } }, '⇄');
    const $hint = h('div', { class: 'cphint' }, 'Pinch to zoom · double-tap to zoom in or out');
    const $root = h('div', { class: 'viewer compare' },
      h('div', { class: 'cpanes' }, A.box, B.box),
      h('div', { class: 'vtop' }, h('button', { type: 'button', class: 'iconbtn', 'aria-label': 'Back', onclick: back }, '‹'), h('span', { class: 'vname' }, 'Compare'), $link, $layout, $swap),
      $hint);
    const drawBar = () => {
      $root.classList.toggle('stacked', pref.layout === 'stack');
      $link.classList.toggle('go', pref.linked);
      $link.textContent = pref.linked ? '🔗 Together' : 'Apart';
      $link.setAttribute('aria-label', pref.linked ? 'Zoom together is on' : 'Zoom together is off');
      $layout.textContent = pref.layout === 'side' ? '⬒' : '◫';
      $layout.setAttribute('aria-label', pref.layout === 'side' ? 'Put one above the other' : 'Put side by side');
    };
    drawBar();
    document.body.append($root);
    setTimeout(() => $hint.classList.add('gone'), 3500);

    const follow = (from, to) => () => { if (pref.linked && to.z && from.z) to.z.set(from.z.view()); };
    const keys = (e) => { if (e.key === 'Escape') back(); };
    window.addEventListener('keydown', keys);
    viewerCleanup = () => { $root.remove(); document.body.classList.remove('fullscreen'); window.removeEventListener('keydown', keys); if (A.z) A.z.destroy(); if (B.z) B.z.destroy(); };

    // Each pane shows the app's drawing when the chart's name and date are known, else the screenshot.
    for (const [p, other] of [[A, B], [B, A]]) {
      api(`/api/images/${p.id}`).then((img) => {
        learnTags(img.tags);
        p.label.textContent = imgName(img) || img.filename;
        const on = { change: follow(p, other), load: () => { if (pref.linked && other.z && p.z) p.z.set(other.z.view()); } };
        if (img.inputs) { const el = drawnChart(img.inputs); el.classList.add('vimg', 'drawn'); p.box.classList.add('drawn'); fill(p.box, el, p.label); trimDrawn(el); p.z = zoomable(p.box, el, on); }
        else if (img.has_file) { p.img.src = `/img/${img.id}`; p.z = zoomable(p.box, p.img, on); }
        else fill(p.box, h('p', { class: 'cpmsg' }, 'No picture for this chart yet.'), p.label);
      }).catch((err) => { fill(p.box, h('p', { class: 'cpmsg err' }, `Could not open this chart: ${err.message}`)); });
    }
  };

  // ---------- import tags ----------
  routes.import = async function importView() {
    const $file = h('input', { type: 'file', id: 'tagfile' });
    const $pick = h('button', { type: 'button', class: 'btn-primary btn-block', onclick: () => $file.click() }, 'Choose UserTag.backup');
    const $result = h('div', {});
    const $hist = h('div', { class: 'card' }, h('p', { class: 'muted' }, 'Loading history…'));
    $file.addEventListener('change', async () => {
      const f = $file.files[0]; if (!f) return;
      $pick.textContent = 'Importing…'; $pick.disabled = true;
      fill($result, h('p', { class: 'muted' }, `Reading ${f.name} (${fmtBytes(f.size)})…`));
      try {
        const s = await api('/api/import?filename=' + encodeURIComponent(f.name), { method: 'POST', body: f });
        fill($result, h('div', { class: 'card' }, h('h2', { class: 'ok', style: 'margin-top:0' }, 'Import done'),
          stat('Entries in file', s.rows), stat('Images in file', s.images_in_file), stat('Tags in file', s.tags_in_file),
          stat('New images', s.new_images), stat('New tags', s.new_tags), stat('New image–tag links', s.new_links),
          s.skipped_removed ? stat('Skipped (removed by you in the app)', s.skipped_removed) : null,
          h('p', { class: 'muted small' }, s.new_images ? 'Next: go to Upload to add the screenshots for the new images.' : 'Nothing was deleted. Importing the same file again is always safe.')));
        loadHist();
      } catch (err) { fill($result, h('div', { class: 'card' }, h('p', { class: 'err' }, err.message), h('p', { class: 'muted small' }, 'Nothing was changed.'))); }
      $pick.textContent = 'Choose UserTag.backup'; $pick.disabled = false; $file.value = '';
    });
    async function loadHist() {
      try {
        const rows = await api('/api/imports');
        fill($hist, h('h2', { style: 'margin-top:0' }, 'Past imports'), rows.length ? null : h('p', { class: 'muted' }, 'None yet.'),
          ...rows.map((r) => h('div', { class: 'stat small' }, h('span', {}, `${fmtDate(r.imported_at)}`), h('span', { class: 'muted' }, `+${r.new_images} images, +${r.new_tags} tags, +${r.new_links} links`))));
      } catch (err) { fill($hist, h('p', { class: 'err' }, err.message)); }
    }
    render(h('div', { class: 'screen stack' }, pageTop('Import Tags'),
      h('div', { class: 'card stack' },
        h('p', {}, 'Pick the UserTag.backup file from your Smart Switch backup. Safe to repeat: new tags are added, nothing is ever deleted.'),
        $file, $pick),
      $result, $hist));
    loadHist();
  };
  const stat = (label, value) => h('div', { class: 'stat' }, h('span', {}, label), h('b', {}, fmtN(value)));
  // Header for pages that hang off Settings: back arrow + title.
  const pageTop = (title, backTo = '#/settings') => h('div', { class: 'pagetop' }, typeof backTo === 'function' ? h('button', { type: 'button', class: 'btn iconbtn', 'aria-label': 'Back', onclick: backTo }, '‹') : h('a', { class: 'btn iconbtn', href: backTo, 'aria-label': 'Back' }, '‹'), h('h1', {}, title));

  // ---------- upload images ----------
  let activeUpload = null; // the progress card of an upload that is still running
  const warnLeave = (e) => { e.preventDefault(); e.returnValue = 'An upload is still running.'; };
  routes.upload = function uploadView() {
    // No accept filter on purpose: with one, Android opens the photo-gallery picker, which
    // cannot handle thousands of files and has no filename search. Without it, the Files picker opens.
    const $file = h('input', { type: 'file', id: 'imgfiles', multiple: true });
    const $pick = h('button', { type: 'button', class: 'btn-primary btn-block', onclick: () => $file.click() }, 'Choose Screenshots');
    const $plan = h('div', {});
    const $missing = h('div', { class: 'card stack' }, h('p', { class: 'muted' }, 'Checking what is still missing…'));
    // Laptop only: pick a whole folder tree (e.g. DCIM). Gallery album folders
    // become tags with the album's exact name.
    const $dir = h('input', { type: 'file', id: 'dirfiles', multiple: true, webkitdirectory: true });
    const $pickDir = h('button', { type: 'button', class: 'btn-block', onclick: () => $dir.click() }, 'Import Album Folders (Laptop)');
    // Archetype Pics: albums like "15 pics" or "69 and 96 pics". Every picture
    // inside represents the number(s) in the folder name. Not charts.
    const $arch = h('input', { type: 'file', id: 'archfiles', multiple: true, webkitdirectory: true });
    const $pickArch = h('button', { type: 'button', class: 'btn-block', onclick: () => $arch.click() }, 'Import Archetype Pics (Laptop)');
    render(h('div', { class: 'screen stack' }, pageTop('Upload Screenshots'),
      h('div', { class: 'card stack' },
        h('p', {}, 'Only files named in the tag file are sent; everything else is skipped on the phone. Files already here are skipped too, so you can stop and come back any time.'),
        $file, $pick,
        h('p', { class: 'muted small', style: 'margin-top:14px' }, 'On a laptop you can also pick a folder of Gallery albums. Every album folder becomes a tag on the charts inside it: "12 Mind Center" becomes 12mc, any other album keeps its exact name.'),
        $dir, $pickDir,
        h('p', { class: 'muted small', style: 'margin-top:14px' }, 'Archetype Pics are pictures that represent a number, kept apart from charts. Pick the folder that holds albums like "15 pics"; every picture inside gets the number(s) in the album name as tags.'),
        $arch, $pickArch),
      $plan, $missing));
    $file.addEventListener('change', () => plan([...$file.files]));
    $dir.addEventListener('change', () => planFolders([...$dir.files], 'chart'));
    $arch.addEventListener('change', () => planFolders([...$arch.files], 'archetype'));
    if (activeUpload) fill($plan, activeUpload.card); // an upload is still running: show its progress again
    showMissing();

    const IMG_RE = /\.(jpe?g|png|webp)$/i;
    // Album folder name -> tag. "9 Mind Center" is how the owner names the
    // album; "9mc" is how they tag the same thing on a picture.
    const albumTag = (folder) => { const m = /^(\d+)\s*mind\s*cent(er|re)$/i.exec(folder.trim()); return m ? `${m[1]}mc` : folder.trim(); };
    const NOT_ALBUMS = new Set(['Screenshots', 'Camera', 'DCIM', '.thumbnails']);
    // "69 and 96 pics" -> ["69", "96"]; a folder with no number keeps its name as the tag
    const archTags = (folder) => { const nums = folder.match(/\d+/g); return nums && nums.length ? [...new Set(nums)] : [folder.trim()]; };
    async function planFolders(files, kind) {
      const isArch = kind === 'archetype';
      const tagsFor = (folder) => (isArch ? archTags(folder) : [albumTag(folder)]);
      if (!files.length) return;
      const groups = new Map();
      for (const f of files) {
        if (!IMG_RE.test(f.name)) continue;
        const parts = (f.webkitRelativePath || f.name).split('/');
        const folder = parts.length >= 2 ? parts[parts.length - 2] : '(no folder)';
        if (!groups.has(folder)) groups.set(folder, []);
        groups.get(folder).push(f);
      }
      if (!groups.size) { fill($plan, h('div', { class: 'card' }, h('p', { class: 'err' }, 'No pictures found in that folder.'))); return; }
      const rows = [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0], undefined, { numeric: true }));
      const boxes = new Map();
      const $table = h('div', {}, ...rows.map(([folder, list]) => {
        const defaultOn = isArch ? list.length <= 1500 : (!NOT_ALBUMS.has(folder) && list.length <= 1500);
        const cb = h('input', { type: 'checkbox', style: 'width:26px;height:26px', checked: defaultOn });
        boxes.set(folder, cb);
        return h('label', { class: 'stat', style: 'gap:12px;cursor:pointer' }, h('span', { class: 'row', style: 'flex-wrap:nowrap' }, cb, h('span', {}, folder, ' ', ...tagsFor(folder).map((t) => h('span', { class: `chip ${kindOf(t)}`, style: 'min-height:30px;font-size:14px;pointer-events:none;margin-right:4px' }, t)))), h('b', {}, fmtN(list.length)));
      }));
      const $start = h('button', { type: 'button', class: 'btn-primary btn-block', onclick: async () => {
        const albumOf = new Map();
        const todo = [], plain = [];
        for (const [folder, list] of rows) {
          if (boxes.get(folder).checked) for (const f of list) { albumOf.set(f, { album: folder, tags: tagsFor(folder), kind }); todo.push(f); }
          else if (!isArch) plain.push(...list);
        }
        // Unticked chart folders use the normal rule: only files named in the tag file.
        let extra = [];
        if (plain.length) {
          fill($plan, h('div', { class: 'card' }, h('p', {}, `Checking ${fmtN(plain.length)} files from unticked folders against the tag file…`)));
          const byName = new Map(); for (const f of plain) if (!byName.has(f.name)) byName.set(f.name, f);
          const names = [...byName.keys()];
          try {
            for (let i = 0; i < names.length; i += 500) { const r = await postJson('/api/upload/check', { names: names.slice(i, i + 500) }); extra.push(...r.wanted.map((n) => byName.get(n))); }
          } catch (err) { fill($plan, h('div', { class: 'card' }, h('p', { class: 'err' }, err.message))); return; }
        }
        run([...todo, ...extra], albumOf);
      } }, 'Start');
      fill($plan, h('div', { class: 'card stack' },
        h('p', {}, isArch
          ? `Found ${fmtN(rows.length)} albums of archetype pics. Every picture in a ticked album is added as an archetype pic with the tags shown next to it. Unticked albums are skipped.`
          : `Found ${fmtN(rows.length)} folders. Ticked folders are chart albums: every picture in them is added and gets the tag shown next to the folder. "9 Mind Center" becomes 9mc. Unticked folders only contribute files named in the tag file.`),
        $table,
        isArch ? null : h('p', { class: 'muted small' }, 'Screenshots and Camera are unticked on purpose. Untick anything else that is not charts.'),
        $start));
    }

    // The phone's file picker cannot hand over thousands of files at once, so
    // show what is still missing in chunks, with the text to type in the
    // picker's search box to select one chunk at a time.
    async function showMissing() {
      try {
        const s = await api('/api/status');
        if (!s.missing_count) { fill($missing, h('p', { class: 'ok' }, 'Every tagged chart has its screenshot. Nothing is missing.')); return; }
        const groups = new Map();
        for (const m of s.missing) {
          const mt = /^Screenshot_(\d{6})/.exec(m.filename);
          const key = mt ? `Screenshot_${mt[1]}` : 'other';
          groups.set(key, (groups.get(key) || 0) + 1);
        }
        const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const label = (k) => `${MONTHS[Number(k.slice(15, 17)) - 1] || '?'} ${k.slice(11, 15)}`;
        fill($missing, 
          h('h2', { style: 'margin-top:0' }, `${fmtN(s.missing_count)} still missing`),
          h('p', { class: 'muted small' }, 'One month at a time: tap Choose Screenshots, tap the search in the picker, type one code below, select all results, tap Done, then tap Upload. Each code is a year and month.'),
          ...[...groups.entries()].sort().map(([k, n]) => h('div', { class: 'stat' },
            k === 'other' ? h('span', {}, 'Not screenshots (Charts, Camera, WhatsApp folders)') : h('span', {}, h('code', { style: 'font-size:17px' }, k), h('span', { class: 'muted small' }, ` ${label(k)}`)),
            h('b', {}, fmtN(n)))));
      } catch (err) { fill($missing, h('p', { class: 'err' }, err.message)); }
    }

    async function plan(files) {
      if (!files.length) return;
      fill($plan, h('div', { class: 'card' }, h('p', {}, `Checking ${fmtN(files.length)} files against the tag file…`)));
      const byName = new Map(); for (const f of files) if (!byName.has(f.name)) byName.set(f.name, f);
      const names = [...byName.keys()];
      let wanted = [], already = 0, unknown = 0;
      try {
        for (let i = 0; i < names.length; i += 500) {
          const r = await postJson('/api/upload/check', { names: names.slice(i, i + 500) });
          wanted.push(...r.wanted); already += r.already; unknown += r.unknown;
        }
      } catch (err) { fill($plan, h('div', { class: 'card' }, h('p', { class: 'err' }, err.message))); return; }
      const todo = wanted.map((n) => byName.get(n));
      const $start = h('button', { type: 'button', class: 'btn-primary btn-block', disabled: !todo.length, onclick: () => run(todo) }, todo.length ? `Upload ${fmtN(todo.length)} file${todo.length === 1 ? '' : 's'}` : 'Nothing to upload');
      fill($plan, h('div', { class: 'card stack' },
        stat('Files you picked', files.length), stat('Charts to upload now', todo.length), stat('Already uploaded (skipped)', already), stat('Not in the tag file (skipped)', unknown),
        h('p', { class: 'muted small' }, 'Keep this screen open while it runs. If it stops, just pick the files again: it continues where it left off.'),
        $start));
    }

    async function run(todo, albumOf = new Map()) {
      const total = todo.length, totalBytes = todo.reduce((s, f) => s + f.size, 0);
      let doneN = 0, doneBytes = 0, failed = [], skipped = 0, stopped = false;
      const $bar = h('div', { class: 'bar' }, h('div', {}));
      const $line = h('div', {}, 'Starting…');
      const $cur = h('div', { class: 'muted small', style: 'word-break:break-all' });
      const $fails = h('div', { class: 'filelist' });
      const $stop = h('button', { type: 'button', class: 'btn-block', onclick: () => { stopped = true; $stop.disabled = true; $stop.textContent = 'Stopping after the current file…'; } }, 'Stop');
      const card = h('div', { class: 'card stack' }, $line, $bar, $cur, $stop, $fails);
      activeUpload = { card };
      fill($plan, card);
      window.addEventListener('beforeunload', warnLeave);
      let lock = null;
      try { lock = await navigator.wakeLock?.request('screen'); } catch {}
      const update = () => {
        $bar.firstChild.style.width = `${Math.round((doneBytes / Math.max(totalBytes, 1)) * 100)}%`;
        $line.textContent = `${fmtN(doneN)} of ${fmtN(total)} uploaded (${fmtBytes(doneBytes)} of ${fmtBytes(totalBytes)})${failed.length ? `, ${failed.length} failed` : ''}`;
      };
      const waitOnline = () => new Promise((r) => { if (navigator.onLine !== false) return r(); $cur.textContent = 'No connection. Waiting…'; window.addEventListener('online', () => r(), { once: true }); });
      const sha256 = async (f) => { try { const d = await crypto.subtle.digest('SHA-256', await f.arrayBuffer()); return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join(''); } catch { return null; } };
      async function sendOne(f) {
        for (let attempt = 1; attempt <= 6; attempt++) {
          await waitOnline();
          try {
            const hash = await sha256(f);
            const res = await fetch('/api/upload/file?name=' + encodeURIComponent(f.name), { method: 'PUT', credentials: 'same-origin', headers: { 'content-type': f.type || 'application/octet-stream', ...(hash ? { 'x-sha256': hash } : {}) }, body: f });
            if (res.status === 401) { showLogin(); throw new Error('logged out'); }
            const b = await res.json().catch(() => ({}));
            if (res.ok) { if (b.already) skipped++; return; }
            if (res.status === 404 || res.status === 413 || (res.status === 400 && !/damaged|cut off/.test(b.error || ''))) throw Object.assign(new Error(b.error || `Error ${res.status}`), { final: true });
            throw new Error(b.error || `Error ${res.status}`);
          } catch (err) {
            if (err.final || err.message === 'logged out' || attempt === 6) throw err;
            $cur.textContent = `Problem with ${f.name}: ${err.message}. Retrying…`;
            await new Promise((r) => setTimeout(r, Math.min(1000 * 2 ** attempt, 20000)));
          }
        }
      }
      const queue = [...todo];
      async function worker() {
        while (queue.length && !stopped) {
          const f = queue.shift();
          $cur.textContent = `Sending ${f.name} (${fmtBytes(f.size)})`;
          try {
            const album = albumOf.get(f);
            if (album) {
              const m = await postJson('/api/album/mark', { filename: f.name, album: album.album, tags: album.tags, kind: album.kind });
              if (m.has_file) { skipped++; doneN++; doneBytes += f.size; update(); continue; }
            }
            await sendOne(f);
          } catch (err) { failed.push(f); $fails.append(h('div', { class: 'err' }, `${f.name}: ${err.message}`)); if (err.message === 'logged out') return; }
          doneN++; doneBytes += f.size; update();
        }
      }
      update();
      await Promise.all([worker(), worker()]);
      activeUpload = null;
      window.removeEventListener('beforeunload', warnLeave);
      try { await lock?.release(); } catch {}
      const ok = doneN - failed.length;
      $cur.textContent = '';
      $stop.replaceWith(h('div', { class: 'stack' },
        h('p', { class: failed.length ? 'err' : 'ok' }, stopped ? `Stopped. ${fmtN(ok)} uploaded so far.` : failed.length ? `Finished with ${failed.length} failure${failed.length === 1 ? '' : 's'}. ${fmtN(ok)} uploaded.` : `All done: ${fmtN(ok)} uploaded.`),
        failed.length ? h('button', { type: 'button', class: 'btn-primary btn-block', onclick: () => run(failed, albumOf) }, `Retry ${failed.length} failed`) : null,
        h('a', { class: 'btn btn-block', href: '#/' }, 'Go to Browse'),
        h('a', { class: 'btn btn-block', href: '#/status' }, 'See What Is Still Missing')));
      showMissing();
    }
  };

  // ---------- settings ----------
  // Every entry has the words a search may use for it (what the page is called, what is on it, what the owner
  // calls it), so "backup", "key", "trash" or "duplicates" find the right row (owner's ask 2026-10-19).
  const SETTINGS = [
    ['Quick Chart', '#/quick', 'draw a chart, name and date, numeroscope, pyramid'],
    ['All Tags', '#/tags', 'every tag, counts, tag list'],
    ['Kinds of People', '#/people', 'who each person is, musicians, rappers, criminals, athletes, careers, jobs, life events, prison, groups of people, about'],
    ['About Cards to Check', '#/peoplecheck', 'research, facts, birth date differs, worth checking, from memory, wrong, fix, about card'],
    ['Names to Check', '#/names', 'who is this, guessed names, confirm a name, titles'],
    ['Possible Duplicates', '#/duplicates', 'same chart twice, same picture, same name and birth date, repeats'],
    ['Deleted Charts', '#/deleted', 'trash, put back, restore, undelete'],
    ['Charts Still Showing the Screenshot', '#/?drawn=0', 'not drawn yet, no name and date read, photo only'],
    ['Search by Position', '#/position', 'find charts by number in a position, combination, life path, center, diamond'],
    ['Upload Screenshots', '#/upload', 'add pictures, missing files, photos from the phone'],
    ['Import Tags', '#/import', 'UserTag.backup, Smart Switch, gallery tags, tag file'],
    ['My Chart', '#/mychart', 'me, my own chart, my name, my birthday, year rows'],
    ['Notify Me When the AI Is Done', '#/notify', 'notification, notifications, alert, phone, push, ping, buzz, done, finished, paid call, switch apps'],
    ['AI Reading', '#/ai', 'AI key, spend, cost, money, cap, readings, ask the vault, model, social media reader key, Instagram, Facebook, X, Twitter, birthday posts, apify'],
    ['Status and Backup', '#/status', 'backup, back up now, updates, build, version, missing files, recompute, what you use most, usage, space, server'],
    ['Archetype Pics', '#/?kind=archetype', 'pictures for a number, archetype images'],
  ];
  routes.settings = function settingsView() {
    const $q = h('input', { type: 'search', placeholder: 'Search settings', autocomplete: 'off', enterkeyhint: 'search', 'aria-label': 'Search settings' });
    const $list = h('div', { class: 'stack' });
    const $none = h('p', { class: 'muted hidden' }, 'Nothing in Settings matches that.');
    const row = ([label, href]) => h('a', { class: 'btn btn-block', href, style: 'justify-content:space-between' }, label, h('span', { class: 'muted' }, '›'));
    // Look: light, dark, or whatever the phone is set to. A card of its own, found by the search too.
    const LOOK_KEYS = 'look theme style light dark appearance night day mode colors follows the phone system glass color blueprint classic icon';
    const LOOK_NOTES = { null: 'Blueprint Night when the phone is dark, Light when it is light.', glass: 'The icon\'s colors fill the screen, with frosted glass buttons.', blueprint: 'Deep navy with a faint grid; the colors glow in from the top.', light: 'Soft white with the icon\'s colors as a gentle glow.', 'classic-dark': 'The look the app had before, dark.', 'classic-light': 'The look the app had before, light.' };
    const $look = h('div', { class: 'card stack' });
    // Which chart the Search by Position screen shows: names on the spots, or clean (owner 2026-11-25).
    const $pm = positionUi ? positionUi.settingsCard() : null;
    const drawLook = () => {
      const cur = currentLook();
      fill($look, h('div', { class: 'row', style: 'justify-content:space-between' }, h('b', {}, 'Look'), h('span', { class: 'muted small' }, LOOK_NOTES[cur])),
        h('div', { class: 'chips' }, ...LOOKS.map(([v, label]) => h('button', { type: 'button', class: `chip ${cur === v ? 'active' : 'off'}`, onclick: () => { writeStore(LOOK_KEY, v); writeStore(THEME_KEY, null); applyTheme(); count('settings.look'); drawLook(); } }, label))));
    };
    const draw = () => {
      const words = $q.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      const hay = (label, keys) => { const t = `${label} ${keys}`.toLowerCase(); return words.every((w) => t.includes(w)); };
      const hit = words.length ? SETTINGS.filter(([label, , keys]) => hay(label, keys)) : SETTINGS;
      const lookHit = !words.length || hay('Look', LOOK_KEYS);
      $look.classList.toggle('hidden', !lookHit);
      const pmHit = !!$pm && (!words.length || hay('Search by Position Chart', positionUi.SETTINGS_WORDS));
      if ($pm) $pm.classList.toggle('hidden', !pmHit);
      fill($list, ...hit.map(row));
      $none.classList.toggle('hidden', hit.length > 0 || lookHit || pmHit);
    };
    $q.addEventListener('input', () => { count('settings.search'); draw(); });
    render(h('div', { class: 'screen stack' }, pageTop('Settings', '#/'), h('div', { class: 'searchbox' }, $q), $look, $pm, $list, $none));
    drawLook(); draw();
  };

  // ---------- similar charts ----------
  // Charts like this one (owner 2026-10-19): every other chart scored by how many positions hold the same number,
  // per chart. Chips rank by every chart together or by one; each row says "Essence 9 of 11 · Name 3 of 15";
  // tap a row to see the two side by side in Compare.
  routes.similar = async function similarView(id, query) {
    if (!/^\d+$/.test(id || '')) return swap('#/');
    const by = query.get('by') || 'all';
    const $chips = h('div', { class: 'chips' });
    const $list = h('div', { class: 'simlist' }, h('p', { class: 'muted' }, 'Scoring every chart…'));
    const $who = h('h1', {}, 'Similar Charts');
    const size = sizeControl('simCols', { min: 1, max: window.innerWidth >= 700 ? 4 : 2, def: 1, countName: 'similar.size', apply: (c) => $list.style.setProperty('--cols', c) });
    render(h('div', { class: 'screen stack' }, h('div', { class: 'pagetop' }, h('a', { class: 'btn iconbtn', href: `#/chart/${id}`, 'aria-label': 'Back' }, '‹'), $who, size.node),
      h('p', { class: 'muted small' }, 'Charts that hold the same numbers in the same places. Rank by every chart together, or by one chart. Tap a chart to see both side by side.'), $chips, $list));
    let me = null;
    try { me = await api(`/api/images/${id}`); $who.textContent = `Like ${imgName(me) || me.filename}`; } catch {}
    let d;
    try { d = await api(`/api/images/${id}/similar?by=${encodeURIComponent(by)}`); } catch (err) { fill($list, h('p', { class: 'err' }, err.message)); return; }
    const short = { essence: 'Essence', name: 'Name', vocation: 'Vocation', personality: 'Personality', outer: 'Outer Psyche', inner: 'Inner Psyche' };
    fill($chips, ...[{ key: 'all', label: 'Every Chart' }, ...d.charts.filter((c) => d.of[c.key])].map((c) => h('a', { class: `chip ${by === c.key ? 'active' : 'off'}`, href: `#/similar/${id}?by=${c.key}`, onclick: () => count('similar.by') }, short[c.key] || c.label)));
    if (!d.items.length) { fill($list, h('p', { class: 'muted' }, 'No other chart shares a number here yet.')); return; }
    // One line per row naming what is alike, in the course's words (server/similar.js gistOf).
    // A card per chart: the chart drawn at full width so it reads while scrolling, the name, the typed name and
    // date, then what is alike as pills (one per structure); the score last, small, because it is not the point.
    fill($list, ...d.items.map((it) => h('a', { class: 'card simrow', href: `#/compare/${id}/${it.id}`, onclick: () => { count('similar.compare'); compareReturn = location.hash; } },
      it.inputs && it.inputs.name ? h('div', { class: 'thumb drawn simthumb', role: 'img' }, drawnChart(it.inputs)) : it.has_file ? h('img', { class: 'thumb simthumb', src: `/thumb/${it.id}`, loading: 'lazy', alt: '' }) : h('div', { class: 'nofile simthumb' }, 'no picture'),
      h('div', { class: 'simbody' },
        h('div', { class: 'simname' }, it.title || (it.inputs && it.inputs.name) || it.filename),
        it.inputs ? h('div', { class: 'muted small' }, `${it.inputs.name || ''}${it.inputs.day ? ` · ${it.inputs.day}.${it.inputs.month}.${it.inputs.year}` : ''}`) : null,
        h('div', { class: 'simpills' }, ...(it.alike && it.alike.length ? it.alike : ['A few scattered numbers']).map((t) => h('span', { class: `simpill ${/^Same |Nearly the Same$/.test(t) ? 'whole' : ''}` }, t))),
        h('div', { class: 'simscore muted' }, by === 'all' ? `${it.total} of ${d.totalOf} positions alike` : `${it.per[by] || 0} of ${d.of[by] || 0} positions alike`)))));
  };

  // ---------- what this group shares ----------
  // The charts carrying one tag against every other chart (server/group.js): which number sits in which position
  // far more often in the group. A card = the charts that share it, what they share (tap = the position search),
  // how sure it is, and who. Counting only: no meanings, no AI.
  routes.group = async function groupView(_, query) {
    const tag = query.get('tag') || '', kinds = query.getAll('who').filter(Boolean);
    if (!tag && !kinds.length) return swap('#/');
    const groupQ = kinds.length ? new URLSearchParams(kinds.map((w) => ['who', w])) : new URLSearchParams({ tag });
    const $body = h('div', { class: 'stack' }, h('p', { class: 'muted' }, 'Counting every position…'));
    render(h('div', { class: 'screen stack qscreen' }, pageTop('What This Group Shares', '#/?' + groupQ), $body));
    let d;
    try { d = await api('/api/group?' + groupQ); } catch (err) { fill($body, h('p', { class: 'err' }, err.message)); return; }
    const left = d.tagged - d.size;
    const lead = h('div', { class: 'card stack' },
      h('div', { class: 'simname' }, d.display || d.tag),
      h('p', { class: 'muted', style: 'margin:0' }, `${fmtN(d.size)} ${d.size === 1 ? 'person' : 'people'} in this group, compared with the ${fmtN(d.rest)} others in the vault.${left > 0 ? ` ${left} chart${left === 1 ? ' is' : 's are'} left out: no name and date read yet, or the same person twice.` : ''}`));
    if (d.size < 3) { fill($body, lead, h('p', { class: 'muted' }, 'A group needs at least three people whose name and date have been read before anything can be said about it.')); return; }
    fill($body, lead, groupFinds(d));
  };

  // The finds of a group, drawn: What This Group Shares and Research a Group (research.js) show the same cards.
  // `chartHref(c)` is where a person's pill goes (a researched person who is not in the vault has no chart id).
  function groupFinds(d, { chartHref = (c) => `#/chart/${c.id}` } = {}) {
    const $el = h('div', { class: 'stack' });
    const pct = (a, of) => (of ? Math.round((a / of) * 100) : 0);
    const bars = (x) => h('div', { class: 'gbars' },
      h('div', { class: 'gline' }, h('span', { class: 'gbar' }, h('i', { style: `width:${Math.max(pct(x.in_group, x.group_of), 2)}%` })), h('span', { class: 'gnum' }, `${x.in_group} of ${x.group_of} here`)),
      h('div', { class: 'gline rest' }, h('span', { class: 'gbar' }, h('i', { style: `width:${Math.max(pct(x.in_rest, x.rest_of), x.in_rest ? 2 : 0)}%` })), h('span', { class: 'gnum' }, `${fmtN(x.in_rest)} of ${fmtN(x.rest_of)} others`)));
    const who = (charts) => h('div', { class: 'simpills' }, ...charts.map((c) => h('a', { class: 'simpill', href: chartHref(c), onclick: () => count('group.open_chart') }, c.title || 'No name')));
    const find = (title, x, pos) => h('button', { type: 'button', class: 'gfind', onclick: () => { count('group.open_search'); go(positionHash([{ pos, num: x.num }])); } },
      h('span', { class: 'ghead' }, h('b', { class: 'gn' }, x.number), h('span', { class: 'gt' }, title), h('span', { class: 'gchev' }, '›')), bars(x));
    const pill = (strength, luck) => h('div', { class: 'gtop' }, h('span', { class: `gstrength ${strength === 'Strong' ? 'strong' : strength === 'Worth a Look' ? 'look' : ''}` }, strength),
      h('span', { class: 'muted small' }, luck === 0 ? 'no random group did this well' : `${Math.max(1, Math.round(luck * 100))} in 100 random groups do this well`));
    // What luck alone would give stays folded away: one tap shows it, so the page is the real finds first.
    let weak = false;
    const shown = (list) => (weak ? list : list.filter((c) => c.strength !== 'Could Be Chance'));
    const weakOnes = (list) => { const n = list.filter((c) => c.strength === 'Could Be Chance').length; return n && !weak ? h('button', { type: 'button', class: 'btn btn-block showall', onclick: () => { weak = true; count('group.show_weak'); draw(); } }, `Show ${n} More That Could Be Chance`) : null; };
    const draw = () => fill($el,
      h('p', { class: 'muted small', style: 'margin:0' }, `A small group finds patterns by luck, so every find is checked against ${fmtN(d.random_groups)} random groups of the same size. Strong: fewer than 1 random group in 20 does this well. Worth a Look: fewer than half. Could Be Chance: most do. "Any 9" means 9 and its forms: 18/9, 27/9, 36/9. Tap a number to see every chart with it.`),
      // Themes (owner 2026-11-23): one number family in several positions of one part of the chart, shown whole and
      // first, whatever its label; the label still says how often luck does as well.
      (d.themes || []).length ? h('div', { class: 'summary rhead' }, 'Themes') : null,
      ...(d.themes || []).map((t) => h('div', { class: 'card gcard gtheme' }, h('div', { class: 'gtitle' }, t.title), pill(t.strength, t.luck),
        h('div', { class: 'muted small' }, `${t.people} here hold at least one of these.`),
        ...t.items.map((i) => find(i.name, i, i.pos)), t.more ? h('div', { class: 'muted small' }, `and ${t.more} more position${t.more === 1 ? '' : 's'} in this part of the chart`) : null, who(t.charts_of))),
      h('div', { class: 'summary rhead' }, 'Same Number in the Same Position'),
      shown(d.cards).length ? null : h('p', { class: 'muted' }, 'Nothing stands out beyond what luck alone gives.'),
      ...shown(d.cards).map((c) => h('div', { class: 'card gcard' }, pill(c.strength, c.luck), ...c.items.map((i) => find(i.name, i, i.pos)), c.more ? h('div', { class: 'muted small' }, `and ${c.more} more position${c.more === 1 ? '' : 's'} these same charts share`) : null, who(c.charts))),
      weakOnes(d.cards),
      shown(d.anywhere).length ? h('div', { class: 'summary rhead' }, 'A Number Anywhere in the Chart') : null,
      ...shown(d.anywhere).map((a) => h('div', { class: 'card gcard' }, pill(a.strength, a.luck), find('Anywhere in the Chart', a, '*.*'), who(a.charts))));
    draw();
    return $el;
  }

  // ---------- possible duplicates ----------
  // Groups of charts that look like the same chart twice: the very same picture, or the same typed name and
  // birth date (owner 2026-10-19). Only listed: the owner keeps several charts of one person on purpose, so
  // each chart has its own Hold to Delete, and "Keep Them All" hides a group that is fine.
  const when = (iso) => (iso ? String(iso).slice(0, 10) : '');
  routes.duplicates = async function duplicatesView() {
    const $list = h('div', { class: 'stack' }, h('p', { class: 'muted' }, 'Looking…'));
    const size = sizeControl('dupCols', { min: 1, max: window.innerWidth >= 700 ? 6 : 3, def: 2, countName: 'duplicates.size', apply: (c) => $list.style.setProperty('--cols', c) });
    render(h('div', { class: 'screen stack' }, h('div', { class: 'pagetop' }, h('a', { class: 'btn iconbtn', href: '#/settings', 'aria-label': 'Back' }, '‹'), h('h1', {}, 'Possible Duplicates'), size.node),
      h('p', { class: 'muted small' }, 'Charts that may be the same one twice: the same picture, or the same name and birth date. Several charts of one person can be on purpose: delete only what is really a repeat. Tap a picture to open it.'), $list));
    const draw = async () => {
      let d;
      try { d = await api('/api/duplicates'); } catch (err) { fill($list, h('p', { class: 'err' }, err.message)); return; }
      if (!d.groups.length) { fill($list, h('p', { class: 'muted' }, d.kept ? `No possible duplicates left. ${d.kept} group${d.kept === 1 ? '' : 's'} kept on purpose.` : 'No possible duplicates.')); return; }
      fill($list, h('p', { class: 'muted small' }, `${d.groups.length} group${d.groups.length === 1 ? '' : 's'}${d.kept ? `, ${d.kept} kept on purpose` : ''}`), ...d.groups.map((g) => {
        const $cards = h('div', { class: 'dupcards' }, ...g.charts.map((c) => {
          const $card = h('div', { class: 'dupcard' },
            // The screenshot, not the drawing: two charts with the same name and date draw the same, and the
            // screenshots are what tells a real repeat from a second chart kept on purpose.
            h('a', { href: `#/chart/${c.id}`, class: 'dupthumb' }, c.has_file ? h('img', { class: 'thumb', src: `/thumb/${c.id}`, loading: 'lazy', alt: '' }) : c.inputs && c.inputs.name ? h('div', { class: 'thumb drawn', role: 'img', 'aria-label': c.title || c.filename }, drawnChart(c.inputs)) : h('div', { class: 'nofile' }, 'no file yet')),
            h('div', { class: 'small' }, h('b', {}, c.title || '(no name)')),
            h('div', { class: 'muted small' }, `${when(c.taken_at) || 'no date'} · ${c.tag_count} tag${c.tag_count === 1 ? '' : 's'}${c.readings ? ` · ${c.readings} reading${c.readings === 1 ? '' : 's'}` : ''}`),
            h('div', { class: 'muted small wrap' }, c.filename),
            holdButton('Hold to Delete', async () => {
              try { count('duplicates.delete'); await api(`/api/images/${c.id}`, { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ reason: `duplicate (${g.why})` }) }); toast('Deleted. Put it back from Settings → Deleted Charts.'); await draw(); }
              catch (err) { toast(err.message, true); }
            }));
          return $card;
        }));
        return h('div', { class: 'card stack dupgroup' },
          h('div', { class: 'row', style: 'justify-content:space-between;flex-wrap:nowrap' }, h('b', {}, g.why === 'same picture' ? 'Same picture' : `Same name and birth date${g.charts[0].inputs ? `: ${g.charts[0].inputs.name}, ${g.charts[0].inputs.day}.${g.charts[0].inputs.month}.${g.charts[0].inputs.year}` : ''}`),
            h('button', { type: 'button', onclick: async () => { try { count('duplicates.keep'); await postJson('/api/duplicates/keep', { ids: g.charts.map((c) => c.id) }); toast('Kept. This group is not listed again.'); await draw(); } catch (err) { toast(err.message, true); } } }, 'Keep Them All')),
          $cards);
      }));
    };
    await draw();
  };

  // ---------- deleted charts ----------
  // Notify Me When the AI Is Done (owner 2026-12-07; server/push.js): this phone asks for a notification when a paid
  // AI call finishes while the app is not on the screen. One switch, a test that waits 5 seconds, and what the last
  // one sent came to. An iPhone only gets them from the app on the Home Screen: said here, not found out.
  routes.notify = async function notifyView() {
    const $body = h('div', { class: 'stack' }, h('p', { class: 'muted' }, 'Checking this phone…'));
    render(h('div', { class: 'screen stack' }, pageTop('Notify Me When the AI Is Done'), $body));
    const can = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
    const bytes = (b64) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4)), (c) => c.charCodeAt(0));
    const post = (url, body) => api(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
    const draw = async (said = '') => {
      if (!can) return fill($body, h('div', { class: 'card stack' }, h('b', {}, 'This Browser Cannot Get Notifications'), h('p', { class: 'muted' }, 'On an iPhone, add Chart Vault to the Home Screen first (Share, then Add to Home Screen) and open it from there.')));
      let st, reg, sub;
      try { st = await api('/api/push'); reg = await navigator.serviceWorker.ready; sub = await reg.pushManager.getSubscription(); }
      catch (err) { return fill($body, h('p', { class: 'err' }, err.message)); }
      const on = !!sub && Notification.permission === 'granted';
      const blocked = Notification.permission === 'denied';
      const $said = h('div', { class: 'muted small' }, said);
      const $switch = h('button', { type: 'button', class: `btn btn-block ${on ? '' : 'btn-primary'}`, disabled: blocked }, on ? 'Turn Off on This Phone' : 'Turn On Notifications');
      $switch.onclick = async () => {
        $switch.disabled = true;
        try {
          if (on) { await post('/api/push/unsubscribe', { endpoint: sub.endpoint }); await sub.unsubscribe(); count('notify.off'); return draw('Turned off on this phone.'); }
          if ((await Notification.requestPermission()) !== 'granted') return draw('The phone did not allow it.');
          const fresh = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(st.publicKey) });
          await post('/api/push/subscribe', { subscription: fresh.toJSON() });
          count('notify.on'); draw('Turned on. Try the test below.');
        } catch (err) { draw(err.message); }
      };
      const $test = h('button', { type: 'button', class: 'btn btn-block', disabled: !on }, 'Send a Test in 5 Seconds');
      $test.onclick = async () => {
        $test.disabled = true;
        try { await post('/api/push/test'); count('notify.test'); $said.textContent = 'Sent. Switch to another app now: it arrives in 5 seconds.'; }
        catch (err) { $said.textContent = err.message; }
        setTimeout(() => { $test.disabled = false; }, 6000);
      };
      const last = st.last ? `Last one sent ${new Date(st.last.at).toLocaleString()}: reached ${st.last.sent} phone${st.last.sent === 1 ? '' : 's'}${st.last.failed ? `, failed on ${st.last.failed}${st.last.error ? ` (${st.last.error})` : ''}` : ''}.` : 'None sent yet.';
      fill($body,
        h('div', { class: 'card stack' }, h('div', { class: 'row', style: 'justify-content:space-between' }, h('b', {}, on ? 'On for This Phone' : 'Off for This Phone'), h('span', { class: 'muted small' }, `${st.devices} phone${st.devices === 1 ? '' : 's'} on`)),
          h('p', { class: 'muted', style: 'margin:0' }, 'When a paid AI call takes more than a few seconds and you have left the app, the phone gets a notification the moment it is done. Tap it to come back. Free.'),
          blocked ? h('p', { class: 'err', style: 'margin:0' }, 'Notifications are blocked for Chart Vault in the phone\'s settings. Allow them there, then come back.') : null,
          $switch, $test, $said),
        h('p', { class: 'muted small' }, last));
    };
    draw();
  };

  routes.deleted = async function deletedView() {
    const $list = h('div', { class: 'stack' }, h('p', { class: 'muted' }, 'Looking…'));
    render(h('div', { class: 'screen stack' }, pageTop('Deleted Charts'),
      h('p', { class: 'muted small' }, 'Charts deleted in the app. Nothing here is lost: Put Back returns the chart with its picture, tags, name and numbers. A deleted chart is not brought back by importing the tag file.'), $list));
    const draw = async () => {
      let d;
      try { d = await api('/api/deleted'); } catch (err) { fill($list, h('p', { class: 'err' }, err.message)); return; }
      if (!d.items.length) { fill($list, h('p', { class: 'muted' }, 'No deleted charts.')); return; }
      fill($list, ...d.items.map((c) => h('div', { class: 'card dupcard row', style: 'flex-wrap:nowrap;align-items:flex-start' },
        c.has_file ? h('img', { class: 'thumb small', src: `/api/deleted/${c.id}/thumb`, loading: 'lazy', alt: '' }) : c.inputs && c.inputs.name ? h('div', { class: 'thumb drawn small', role: 'img' }, drawnChart(c.inputs)) : h('div', { class: 'nofile small' }, 'no picture'),
        h('div', { class: 'stack', style: 'flex:1;min-width:0;gap:4px' },
          h('b', {}, c.title || '(no name)'),
          h('div', { class: 'muted small' }, `Deleted ${when(c.deleted_at)}${c.reason ? ` · ${c.reason}` : ''}`),
          h('div', { class: 'muted small' }, `${c.tags.length} tag${c.tags.length === 1 ? '' : 's'}${c.inputs && c.inputs.name ? ` · ${c.inputs.name}` : ''}${c.readings ? ` · ${c.readings} reading${c.readings === 1 ? '' : 's'}` : ''}`),
          h('div', { class: 'muted small wrap' }, c.filename),
          h('button', { type: 'button', class: 'btn-primary', onclick: async () => { try { count('deleted.restore'); const r = await postJson(`/api/deleted/${c.id}/restore`, {}); toast('Put back.'); await draw(); go(`#/chart/${r.id}`); } catch (err) { toast(err.message, true); } } }, 'Put Back')))));
    };
    await draw();
  };

  // ---------- names to check ----------
  // Every chart whose name is still a guess or missing: the picture, the name in a box to tweak, the
  // tags and the typed name as hints. ✓ keeps the name in the box and removes the card (owner's pick 3A, 2026-12-23).
  // First + last of the name typed into the chart, without the number of a one-name chart ("MrBeast 16"); Jr/III stays.
  const guessName = (typed) => {
    const w = String(typed || '').split(/\s+/).filter((x) => x && !/^\d+$/.test(x));
    const tail = w.length > 2 && /^(jr|sr|ii|iii|iv)\.?$/i.test(w[w.length - 1]) ? [w.pop()] : [];
    return (w.length > 2 ? [w[0], w[w.length - 1]] : w).concat(tail).join(' ');
  };
  routes.names = async function namesView() {
    const $list = h('div', { class: 'stack' });
    const $head = h('p', { class: 'muted small' }, 'Loading…');
    render(h('div', { class: 'screen stack' }, pageTop('Names to Check'), $head, $list));
    count('screen.names');
    let r;
    try { r = await api('/api/titles/check'); } catch (err) { $head.textContent = err.message; return; }
    const left = () => { const n = $list.querySelectorAll('.who-card').length; $head.textContent = n ? `${fmtN(n)} chart${n === 1 ? '' : 's'} to look at. Type the name to show under the picture, then tap ✓. A dashed name is the app's guess: tap it to use it.` : 'Every chart has a name you have confirmed. Fix any name from the chart itself (open it, swipe up, tap Fix).'; };
    for (const it of r.items) {
      const $in = h('input', { type: 'text', placeholder: 'First and last name', autocomplete: 'off', autocapitalize: 'words', spellcheck: 'false', value: it.title || '', maxlength: 80 });
      const $card = h('div', { class: 'card who-card' });
      const done = (msg) => { $card.remove(); toast(msg); left(); };
      // One ✓: the name left as it was is kept ("names.ok"), a changed one is saved.
      const accept = async () => {
        const v = $in.value.trim();
        if (!v) { toast('Type a name first', true); return; }
        try {
          if (v === (it.title || '')) { count('names.ok'); await postJson(`/api/images/${it.id}/title/ok`, {}); done(`Kept ${v}`); return; }
          count('names.save'); await api(`/api/images/${it.id}/title`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title: v }) }); done(`Named ${v}`);
        } catch (err) { toast(err.message, true); }
      };
      $in.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); accept(); } });
      const guess = it.title ? '' : guessName(it.typed);
      const hint = [it.typed && it.typed !== guess && it.typed !== it.title ? `Typed: ${it.typed}` : '', it.tags.length ? `Tags: ${it.tags.map(pretty).join(', ')}` : ''].filter(Boolean).join(' · ');
      fill($card,
        h('a', { href: `#/chart/${it.id}`, class: 'who-thumb', 'aria-label': 'Open the chart' }, it.typed && it.day ? h('div', { class: 'drawn' }, drawnChart({ name: it.typed, day: it.day, month: it.month, year: it.year })) : it.has_file ? h('img', { src: `/thumb/${it.id}`, loading: 'lazy', alt: '' }) : h('div', { class: 'nofile' }, 'no file')),
        h('div', { class: 'who-mid' },
          h('div', { class: 'who-line' }, $in, h('button', { type: 'button', class: 'btn-primary who-ok', 'aria-label': 'Save this name', onclick: accept }, '✓')),
          guess ? h('button', { type: 'button', class: 'chip who-guess', onclick: () => { $in.value = guess; count('names.guess'); } }, guess) : null,
          hint ? h('div', { class: 'muted small who-hint' }, hint) : null));
      $list.append($card);
    }
    left();
  };

  // ---------- quick chart ----------
  // Type a birth date and a name, see the numeroscope at once. Shapes and
  // positions are copied from the paid tool's screenshots (same proportions);
  // the math is public/numeroscope.js. Number colors come later.
  const SVGNS = 'http://www.w3.org/2000/svg';
  const sv = (tag, attrs = {}, ...children) => {
    const el = document.createElementNS(SVGNS, tag);
    for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined && v !== false) el.setAttribute(k, v);
    for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
    return el;
  };
  // Layout of the quick chart, in drawing units. Every number below was measured on the paid
  // tool's screenshots (the owner's own chart in the vault): the orange diamond's top is y=357,
  // its center x=371, its height 756. Text y values are baselines.
  const L = Numeroscope.LAYOUT;
  // Which part of a chart a number belongs to, from its position name ('c.heartExtra' → center).
  const kindOfSlot = (slot) => { const k = slot.replace(/^(c|v|po|pi)\./, ''); return /^(ul|ur|ll|lr)$/.test(k) ? 'aura' : /^(heart|solar)/.test(k) ? 'center' : /^(first|middle|last)$/.test(k) ? 'line' : k === 'big' ? 'le' : k; };
  // Show sheet: which charts and which parts are drawn. This phone remembers the choice.
  const SHOW_CHARTS = [['ess', 'Essence Chart'], ['psy', 'Psyche Charts'], ['main', 'Name Chart'], ['vow', 'Vocation Chart'], ['con', 'Personality Chart']];
  // The colored shapes are never a switch (owner 2026-12-10: "it just wipes out the shape of the charts we don't want
  // that"): a shown chart always keeps its shape. The names are not one either ("we don't care about the actual names
  // we care about the numbers"): a name on the line goes with its Line Value. An older saved choice for either is ignored.
  const SHOW_KINDS = [['day', 'Day Numbers'], ['aura', 'Auras in the Corners'], ['center', 'Centers'], ['line', 'Line Values'], ['spine', 'Spine'], ['le', 'Life Expressions'], ['pillar', 'Pillars'], ['letters', 'Letter Count']];
  const SHOW_PRESETS = [['All Numbers', null], ['Centers Only', 'center'], ['Auras Only', 'aura'], ['Life Expressions Only', 'le'], ['Pillars Only', 'pillar']];
  // Quick picks for the charts (owner 2026-12-10: "everything except the essence and name chart", "everything off
  // except the subcharts"). The sub-charts are the course's Subnumeroscopes: the vocation and personality charts.
  const CHART_PRESETS = [['All Charts', null], ['Essence + Name Chart', ['ess', 'main']], ['Name Chart Only', ['main']], ['Sub-Charts Only', ['vow', 'con']], ['Psyche Charts Only', ['psy']]];
  const loadShow = () => { try { const s = JSON.parse(localStorage.getItem('quickShow') || 'null'); if (s && s.charts && s.kinds) return s; } catch {} return { charts: {}, kinds: {} }; };
  const saveShow = (show) => { try { localStorage.setItem('quickShow', JSON.stringify(show)); } catch {} };
  const shown = (show, group, key) => show[group][key] !== false;
  const applyShow = (svg, show) => {
    for (const [k] of SHOW_CHARTS) svg.classList.toggle(`hide-c-${k}`, !shown(show, 'charts', k));
    for (const [k] of SHOW_KINDS) svg.classList.toggle(`hide-k-${k}`, !shown(show, 'kinds', k));
    // Trim the blank above and below what is left (a hidden essence chart leaves no empty top), same width.
    if (!svg.isConnected) return;
    const b = svg.getBBox(); if (!b.height) return;
    const y0 = Math.max(20, Math.floor(b.y - 20)), y1 = Math.min(1290, Math.ceil(b.y + b.height + 20));
    // With charts hidden, what is left is also drawn bigger: the sides close in on it (never more than twice the
    // size, so one small chart alone does not fill the whole screen).
    const anyChartOff = SHOW_CHARTS.some(([k]) => !shown(show, 'charts', k));
    const w = anyChartOff ? Math.min(850, Math.max(425, Math.ceil(b.width + 60))) : 850;
    const x0 = Math.min(371 + 425 - w, Math.max(371 - 425, Math.round(b.x + b.width / 2 - w / 2)));
    svg.setAttribute('viewBox', `${x0} ${y0} ${w} ${y1 - y0}`);
  };
  // The sheet itself: tap a chip to show or hide that chart or part; the chart behind updates at once.
  function showSheet(show, onChange) {
    const bg = h('div', { class: 'sheet-bg', onclick: (e) => { if (e.target === bg) close(); } });
    const close = () => { bg.remove(); untrackOverlay(bg); };
    const $chartPicks = h('div', { class: 'chips' }), $charts = h('div', { class: 'chips' });
    const $kindPicks = h('div', { class: 'chips' }), $kinds = h('div', { class: 'chips' });
    const same = (a, b) => a.length === b.length && a.every((k) => b.includes(k));
    const onCharts = () => SHOW_CHARTS.filter(([k]) => shown(show, 'charts', k)).map(([k]) => k);
    const onKinds = () => SHOW_KINDS.filter(([k]) => shown(show, 'kinds', k)).map(([k]) => k);
    const chip = (label, on, run, cls = '') => h('button', { type: 'button', class: `chip ${cls} ${on ? 'active' : 'off'}`, 'aria-pressed': String(on), onclick: run }, label);
    const draw = () => {
      const c = onCharts(), k = onKinds();
      fill($chartPicks, ...CHART_PRESETS.map(([label, only]) => chip(label, same(c, only || SHOW_CHARTS.map(([x]) => x)), () => { show.charts = {}; if (only) for (const [x] of SHOW_CHARTS) show.charts[x] = only.includes(x); change(); }, 'preset')));
      fill($charts, ...SHOW_CHARTS.map(([key, label]) => chip(label, shown(show, 'charts', key), () => { show.charts[key] = !shown(show, 'charts', key); change(); }, 'one')));
      fill($kindPicks, ...SHOW_PRESETS.map(([label, only]) => chip(label, same(k, only ? [only] : SHOW_KINDS.map(([x]) => x)), () => { show.kinds = {}; if (only) for (const [x] of SHOW_KINDS) show.kinds[x] = x === only; change(); }, 'preset')));
      fill($kinds, ...SHOW_KINDS.map(([key, label]) => chip(label, shown(show, 'kinds', key), () => { show.kinds[key] = !shown(show, 'kinds', key); change(); }, 'one')));
    };
    const change = () => { saveShow(show); onChange(); draw(); };
    const label = (text, hint) => h('div', { class: 'slabel' }, h('b', {}, text), hint ? h('span', {}, hint) : null);
    bg.append(h('div', { class: 'sheet showsheet' }, h('h3', {}, 'Show and Hide Parts'),
      h('p', { class: 'muted small', style: 'margin:0' }, 'The chart behind changes as you tap. This phone remembers it for every chart.'),
      label('Charts'), $chartPicks, h('div', { class: 'showsheet-sub muted small' }, 'Or one at a time'), $charts,
      label('Numbers'), $kindPicks, h('div', { class: 'showsheet-sub muted small' }, 'Or one at a time'), $kinds,
      h('div', { class: 'row showsheet-btns' },
        h('button', { type: 'button', onclick: () => { show.charts = {}; show.kinds = {}; change(); } }, 'Show Everything'),
        h('button', { type: 'button', class: 'btn-primary', onclick: close }, 'Done'))));
    draw(); document.body.append(bg); trackOverlay(bg, close);
  }
  // One rhombus with its two circles, white center line, pillar triangle and (optionally) the faded "big" circle.
  function rhombusShape(cx, cy, hw, hh, fill, o) {
    const g = sv('g');
    g.append(sv('polygon', { points: `${cx},${cy - hh} ${cx + hw},${cy} ${cx},${cy + hh} ${cx - hw},${cy}`, fill }));
    g.append(sv('rect', { x: cx - hw, y: cy - o.line / 2, width: hw * 2, height: o.line, fill: '#fff' }));
    const [rx, ry] = Array.isArray(o.r) ? o.r : [o.r, o.r]; // the paid tool's circles are a touch wider than tall
    g.append(sv('ellipse', { cx, cy: cy - o.up, rx, ry, fill: '#fff' }), sv('ellipse', { cx, cy: cy + (o.down || o.up), rx, ry, fill: '#fff' }));
    g.append(sv('polygon', { points: `${cx},${o.tri[0]} ${cx + o.tri[2]},${o.tri[1]} ${cx - o.tri[2]},${o.tri[1]}`, fill }));
    if (o.big) g.append(sv('circle', { cx: o.big[0], cy: o.big[1], r: o.big[2], fill: o.faded }));
    return g;
  }
  function numeroscopeSvg(data) {
    // 850 units across the screen, the drawing centered: the numbers at the far edges keep a thumb's
    // width of white, and the whole set still fits above the fold on a phone.
    const svg = sv('svg', { viewBox: `${371 - 425} 20 850 1270`, class: 'nscope', role: 'img', 'aria-label': 'Numeroscope', 'data-inputs': data.input ? JSON.stringify(data.input) : null });
    const M = L.main, H = L.hex, P = L.psy, S = L.sub;
    // Essence shape: a cube seen from the front, light top and sides, dark front triangle, tinted circles.
    // Every shape and number carries its chart (data-chart) and kind (k-… / data-kind) so the Show sheet can hide parts.
    const grp = (chart, kind, ...nodes) => sv('g', { 'data-chart': chart, 'data-kind': kind || null }, ...nodes.filter(Boolean));
    svg.append(grp('ess', 'shape', sv('polygon', { points: `371,${H.top} ${371 + H.hw},${H.ul} ${371 - H.hw},${H.ul}`, fill: '#ced0e5' }),
      sv('polygon', { points: `${371 - H.hw},${H.ul} ${371 - H.hw},${H.ll} 371,${H.bottom}`, fill: '#ced0e5' }), sv('polygon', { points: `${371 + H.hw},${H.ul} ${371 + H.hw},${H.ll} 371,${H.bottom}`, fill: '#ced0e5' }),
      sv('polygon', { points: `${371 - H.hw},${H.ul} ${371 + H.hw},${H.ul} 371,${H.bottom}`, fill: '#afafd5' }),
      sv('circle', { cx: 371, cy: H.circle[0], r: H.circle[1], fill: '#efeff7' }), sv('circle', { cx: 371, cy: H.small[0], r: H.small[1], fill: '#d6d7eb' })));
    // The two psyche charts are a group each (data-side): with the big charts hidden they move together (app.css).
    const side = (g, s) => { g.setAttribute('data-side', s); return g; };
    svg.append(...[[P.cxL, '#dde6ef', 'l'], [P.cxR, '#c3d5e1', 'r']].map(([cx, fill, s]) => side(grp('psy', 'shape', rhombusShape(cx, P.cy, P.hw, P.hh, fill, { line: P.line, up: P.up, down: P.down, r: P.r, tri: P.tri })), s)));
    svg.append(grp('main', 'shape', rhombusShape(M.cx, M.lineY, M.hw, M.hh, '#eec186', { line: M.line, up: M.circleUp, down: M.circleDown, r: M.r, tri: M.tri, big: M.big, faded: '#f5efe3' }),
      sv('circle', { cx: M.letter[0], cy: M.letter[1], r: M.letter[2], fill: '#fff', stroke: '#a9c3e4', 'stroke-width': 2.5, class: 'k-letters' })));
    svg.append(grp('con', 'shape', rhombusShape(S.left.cx, S.cy, S.hw, S.hh, '#faddd7', { line: S.line, up: S.up, down: S.down, r: S.r, tri: S.tri, big: [S.left.bigX, S.bigY, S.bigR], faded: '#fef0ed' })));
    svg.append(grp('vow', 'shape', rhombusShape(S.right.cx, S.cy, S.hw, S.hh, '#dae7e0', { line: S.line, up: S.up, down: S.down, r: S.r, tri: S.tri, big: [S.right.bigX, S.bigY, S.bigR], faded: '#f6f8f7' })));

    // A number that knows its position (pos = { chart, key, pair, rel, n }) is a tap target: it and an invisible pad
    // behind it carry data-pos / data-num / data-pair / data-rel; the viewer and the Quick Chart outline it on the
    // first tap and open its meaning (public/meaning.js) on the second. Names and the letter count carry none.
    // pair = the numbers sharing a center's circle with it (main and extra vibrations); rel = the diamonds behind it
    // on the same chart ([position, value]), which are not drawn, so the page shows them with the number that makes them.
    const sums = (list) => (list || []).filter((q) => q && q.sum > 0).map((q) => q.sum);
    const posAttrs = (v, pos) => (pos && v && v.sum > 0 ? { 'data-pos': `${pos.chart}.${pos.key}`, 'data-num': String(v.sum), 'data-pair': sums(pos.pair).join(',') || null,
      'data-rel': (pos.rel || []).filter(([, d]) => d && d.sum > 0).map(([k, d]) => `${k}:${d.sum}`).join(',') || null, 'data-n': pos.n || null, 'data-at': pos.at || null, role: 'button', 'aria-label': `What ${v.text} means in this position` } : {});
    const txt = (x, y, v, cls, size, anchor, pos) => (v ? sv('text', { x, y, class: cls + (pos && v.sum > 0 ? ' n-hit' : ''), 'font-size': size, 'text-anchor': anchor || 'middle', ...posAttrs(v, pos) }, typeof v === 'string' ? v : v.text) : null);
    const hit = (x, y, v, cls, size, anchor, pos) => {
      if (!v || !pos || !(v.sum > 0)) return null;
      // Rows of numbers sit close side by side, so the pad is only a little wider than the number; rows are far
      // apart, so it is a good deal taller (about 22 px on a phone for the smallest numbers, more when zoomed in).
      const w = Math.max(size * 2.2, size * 0.62 * String(v.text).length) + 16, hh = size * 1.25 + 24;
      const x0 = anchor === 'start' ? x - 8 : anchor === 'end' ? x - w + 8 : x - w / 2;
      return sv('rect', { x: x0, y: y - size - 12, width: w, height: hh, fill: 'transparent', class: 'n-hit ' + ((/k-\w+/.exec(cls) || [''])[0]), ...posAttrs(v, pos) });
    };
    const num = (x, y, v, cls, size, anchor, pos) => [hit(x, y, v, cls, size, anchor, pos), txt(x, y, v, cls, size, anchor, pos)];
    // Color of one number: the paid tool's choice for that position and value (number-colors.js).
    const words = data.name.words.length; // the paid tool's color rules change with how many words the name has
    const tone = (slot, v, bold) => 'n-' + NumberColors.lookup(slot, typeof v === 'string' ? v : (v ? v.text : ''), words) + (bold ? ' n-bold' : '') + ' k-' + kindOfSlot(slot);
    // x offsets of n items on one row: one at the center, two at the measured pair, more spread evenly across it.
    const spread = (n, pair, i) => (n <= 1 || !pair ? 0 : pair[0] + (pair[1] - pair[0]) * i / (n - 1));
    // The numbers of one rhombus. pre = the position prefix in number-colors.js ('' main, 'c.' consonants,
    // 'v.' vowels, 'po.' / 'pi.' psyche), t = that chart's text layout, cx its center, top the day (or null).
    const numbers = (pre, c, t, cx, top) => {
      const sd = t.sideDx || 0, aL = t.auraL ?? cx - t.auraDx + sd, aR = t.auraR ?? cx + t.auraDx + sd, an = t.auraAnchor;
      const nL = t.nameL ?? cx + t.nameDxL + sd, nR = t.nameR ?? cx + t.nameDxR + sd, lineBold = pre === '';
      const chart = { '': 'name', 'c.': 'personality', 'v.': 'vocation', 'po.': 'outer', 'pi.': 'inner' }[pre];
      const at = (key, pair, n, rel) => ({ chart, key, pair, n, rel });
      // Behind a center's main vibration: its diamond (the auras) and its sub diamonds (main beside each middle name);
      // behind an extra vibration: the sub diamond it is the sum of (owner 2026-10-20).
      const HSD = (c.heartSubDiamond || []).map((d) => ['heartSubDiamond', d]), SSD = (c.solarSubDiamond || []).map((d) => ['solarSubDiamond', d]);
      const MD = [['mindDiamond', c.mindDiamond], ...HSD], ED = [['emotionDiamond', c.emotionDiamond], ...SSD], LD = ['leDiamond', c.leDiamond];
      const PD = ['publicDiamond', Numeroscope.joined(top, c.first && c.first.value)];
      const mx = (i) => (t.middle2 && c.middle.length <= 2 ? cx + spread(c.middle.length, t.middle2, i) : nL + (nR - nL) * (i + 1) / (c.middle.length + 1));
      return [
        // The name chart's day is the ESSENCE day: drawn in its own group below (owner 2026-11-08), not with the name chart.
        ...(pre === '' ? [] : num(cx, t.dvY, top, tone(pre + 'day', top, false), t.day, null, { chart: 'essence', key: 'day', at: chart, rel: [['nexus', data.essence.nexus]] })),
        ...num(aL, t.upY, c.upperLeft, tone(pre + 'ul', c.upperLeft), t.small, an, at('upperLeft', null, 0, MD)), ...num(aR, t.upY, c.upperRight, tone(pre + 'ur', c.upperRight), t.small, an, at('upperRight', null, 0, MD)),
        ...num(cx, t.heartY, c.heart, tone(pre + 'heart', c.heart, true), t.heart, null, at('heart', c.heartExtra, 0, MD)),
        ...c.heartExtra.flatMap((v, i) => num(cx + spread(c.heartExtra.length, t.extra2, i), t.heartY + t.extraUp, v, tone(pre + 'heartExtra', v), t.extra, null, at('heartExtra', [c.heart], i, [HSD[i] || MD[0]]))),
        ...(t.spineX ? num(t.spineX, t.spineY, c.spine, tone(pre + 'spine', c.spine), t.spine || t.small, null, at('spine', null, 0, [['spineDiamond', c.spineDiamond]])) : []),
        c.first && txt(nL, t.nameY, c.first.text, 'n-dark k-name', t.name), ...(c.first ? num(nL, t.lineY, c.first.value, tone(pre + 'first', c.first.value, lineBold), t.lineFont, null, at('first', null, 0, [PD, LD])) : []),
        ...c.middle.flatMap((w, i) => [txt(mx(i), t.nameY, w.text, 'n-dark k-name', t.name), ...num(mx(i), t.lineY, w.value, tone(pre + 'middle', w.value, lineBold), t.lineFont, null, at('middle', null, i))]),
        c.last && txt(nR, t.nameY, c.last.text, 'n-dark k-name', t.name), ...(c.last ? num(nR, t.lineY, c.last.value, tone(pre + 'last', c.last.value, lineBold), t.lineFont, null, at('last', null, 0, [LD])) : []),
        ...num(aL, t.lowY, c.lowerLeft, tone(pre + 'll', c.lowerLeft), t.small, an, at('lowerLeft', null, 0, ED)), ...num(aR, t.lowY, c.lowerRight, tone(pre + 'lr', c.lowerRight), t.small, an, at('lowerRight', null, 0, ED)),
        ...num(cx, t.solarY, c.solar, tone(pre + 'solar', c.solar, true), t.solar || t.heart, null, at('solar', c.solarExtra, 0, ED)),
        ...c.solarExtra.flatMap((v, i) => num(cx + spread(c.solarExtra.length, t.solarExtra2, i), t.solarY + t.extraDown, v, tone(pre + 'solarExtra', v), t.extra, null, at('solarExtra', [c.solar], i, [SSD[i] || ED[0]]))),
        ...(t.bigX !== undefined ? num(t.bigX, t.leY, c.big, tone(pre + 'big', c.big, true), t.le, null, at('big')) : []), ...num(cx, t.leY, c.le, tone(pre + 'le', c.le, true), t.le, null, at('le', null, 0, [LD])),
        ...num(cx, t.pillarY, c.pillar, tone(pre + 'pillar', c.pillar, t.pillarBold !== false), t.pillar, null, at('pillar')),
        // Main chart only: an invisible tap target over each name opens that word's own charts (its value below opens the meaning).
        ...(lineBold ? [c.first && tap(nL, c.first), ...c.middle.map((w, i) => tap(mx(i), w)), c.last && tap(nR, c.last)] : []),
      ];
    };
    const tap = (x, w) => sv('rect', { x: x - 50, y: L.main.text.nameY - 32, width: 100, height: 40, fill: 'transparent', class: 'n-tap k-name', 'data-word': w.text, role: 'button', 'aria-label': `Charts of the name ${w.text}` });
    const day = data.essence.day;
    // The day vibration belongs to the essence chart: it stays drawn while the Essence Chart OR the Name Chart is shown
    // (owner 2026-11-08: "only the essence chart" took the day away). CSS: hidden only when both are hidden.
    svg.append(grp('day', null, ...num(M.cx, M.text.dvY, day, tone('day', day, true), M.text.day, null, { chart: 'essence', key: 'day', at: 'name', rel: [['nexus', data.essence.nexus]] })));
    svg.append(grp('main', null, ...numbers('', data.name, { ...M.text, bigX: M.big[0] }, M.cx, day),
      txt(M.letter[0], M.text.letterY, data.name.letters ? String(data.name.letters) : null, 'n-blue n-bold k-letters', M.text.letterFont)));
    svg.append(grp('con', null, ...numbers('c.', data.consonants, { ...S.text, ...S.left }, S.left.cx, day)), grp('vow', null, ...numbers('v.', data.vowels, { ...S.text, ...S.right }, S.right.cx, day)));
    // Psyche Charts: outer psyche in the left blue diamond, inner in the right (confirmed on vault screenshots).
    const bare = (c) => ({ ...c, big: null, middle: [], heartExtra: [], solarExtra: [], heartSubDiamond: [], solarSubDiamond: [], first: c.first && { text: '', value: c.first.value }, last: c.last && { text: '', value: c.last.value } });
    svg.append(side(grp('psy', null, ...numbers('po.', bare(data.psyche.outer), { ...P.text, sideDx: P.sideDxL }, P.cxL, day)), 'l'), side(grp('psy', null, ...numbers('pi.', bare(data.psyche.inner), { ...P.text, sideDx: P.sideDxR }, P.cxR, day)), 'r'));
    // Essence numbers: top aura inside the top of the shape, month and year outside the upper corners,
    // little and big life path in the circle, outer and inner auras beside it. The small circle stays empty.
    const e = data.essence, T = H.text;
    // little and big life path in the circle, outer and inner auras beside it. All dark in the paid tool.
    const ep = (key, rel) => ({ chart: 'essence', key, rel });
    svg.append(grp('ess', null, ...num(371, T.topAuraY, e.topAura, 'n-dark k-aura', T.corner, null, ep('topAura', [['dharmaDiamond', e.dharmaDiamond], ['target', e.target]])), ...num(T.monthX, T.monthY, e.month, 'n-dark n-bold k-line', T.corner, null, ep('month')), ...num(T.yearX, T.monthY, e.year, 'n-dark n-bold k-line', T.corner, null, ep('year')),
      ...num(T.auraL, T.auraY, e.outerAura, 'n-dark k-aura', T.aura, null, ep('outerAura', [['outerDiamond', e.outerDiamond]])), ...num(T.auraR, T.auraY, e.innerAura, 'n-dark k-aura', T.aura, null, ep('innerAura', [['innerDiamond', e.innerDiamond]])),
      ...num(371, T.lpY, e.littleLp, 'n-dark n-bold k-center', T.lp, null, ep('littleLp', [['nexus', e.nexus]])), ...num(371, T.bigLpY, e.bigLp, 'n-dark n-bold k-center', T.lp, null, ep('bigLp'))));
    return svg;
  }
  // A vault chart drawn by the app from its read name and birth date (the Quick Chart drawing, everything
  // shown): the grid, the viewer and Compare show this instead of the screenshot, so every chart looks the
  // same. The name and date of every chart the list has shown are kept here so the viewer can draw at once.
  // Tap a number once: an outline goes round it. Tap it again: its meaning opens (owner 2026-10-19). A tap on
  // another number moves the outline; a tap anywhere else takes it away.
  const pickKey = (el) => ['data-pos', 'data-n', 'data-num'].map((a) => el.getAttribute(a) || '').join('|');
  function clearPick(svg) { if (!svg) return false; const had = !!svg.querySelector('.n-sel, .n-hl'); svg.querySelectorAll('.n-sel, .n-hl').forEach((r) => r.remove()); delete svg.dataset.sel; return had; }
  // A ring round every number on the chart that reads `num` (the sum, "15" for 15/6); how many were ringed.
  function highlightNumber(svg, num) {
    clearPick(svg);
    if (!svg || svg.tagName !== 'svg') return 0;
    // Only numbers that are drawn (Show and Hide Parts may have hidden some); the ring sits in the number's own group,
    // so it moves and hides with its chart.
    const texts = [...svg.querySelectorAll('text[data-pos]')].filter((t) => t.getAttribute('data-num') === num && t.getBBox().width > 0);
    for (const t of texts) { const b = t.getBBox(), pad = Math.max(6, b.height * 0.28); t.parentNode.append(sv('rect', { x: b.x - pad, y: b.y - pad * 0.6, width: b.width + pad * 2, height: b.height + pad * 1.2, rx: (b.height + pad * 1.2) / 2, class: 'n-hl' })); }
    return texts.length;
  }
  // A dashed ring round each drawn number that makes a diamond holding the number (spots from the facts, `made`).
  function highlightMade(svg, spots) {
    if (!svg || svg.tagName !== 'svg' || !spots.length) return 0;
    const texts = [...svg.querySelectorAll('text[data-pos]')], done = new Set();
    for (const s of spots) for (const t of texts) {
      if (t.getAttribute('data-pos') !== s.pos || t.getBBox().width === 0) continue;
      if (s.n !== null && s.n !== undefined && (t.getAttribute('data-n') || '0') !== String(s.n)) continue;
      if (s.pos === 'essence.day' && (t.getAttribute('data-at') || 'name') !== (s.at || 'name')) continue;
      if (done.has(t)) continue; done.add(t);
      const b = t.getBBox(), pad = Math.max(6, b.height * 0.28);
      t.parentNode.append(sv('rect', { x: b.x - pad, y: b.y - pad * 0.6, width: b.width + pad * 2, height: b.height + pad * 1.2, rx: (b.height + pad * 1.2) / 2, class: 'n-hl made' }));
    }
    return done.size;
  }
  function pickNumber(el, open) {
    const svg = el.ownerSVGElement || el.closest('svg');
    const key = pickKey(el);
    if (svg.dataset.sel === key) { open(); return; }
    clearPick(svg);
    const t = [...svg.querySelectorAll('text[data-pos]')].find((x) => pickKey(x) === key) || el;
    const b = t.getBBox(), pad = Math.max(6, b.height * 0.28);
    t.parentNode.append(sv('rect', { x: b.x - pad, y: b.y - pad * 0.6, width: b.width + pad * 2, height: b.height + pad * 1.2, rx: (b.height + pad * 1.2) / 2, class: 'n-sel' }));
    svg.dataset.sel = key;
  }
  // One tap on a drawn chart that is not in the viewer (the Quick Chart, a Look Up result, its full screen): picking
  // numbers comes first; else a number is outlined, then its page opens; a name opens its own charts.
  function chartTap(target, svg, day, area) {
    if (!target || !target.closest) return;
    const p = target.closest('[data-pos]');
    if (p && picksUi && picksUi.tap(p)) return;
    if (picksUi && picksUi.active()) return;
    if (p && meaningUi) { pickNumber(p, () => { count(`${area}.meaning`); meaningUi.open(meaningUi.fromEl(p)); }); return; }
    if (clearPick(svg)) return;
    const t = target.closest('[data-word]'); if (t) openWord(t.getAttribute('data-word'), day);
  }
  // A chart that is not saved yet, on the whole screen (Look Up, owner 2026-12-29: "go full screen with it and click the
  // positions"): pinch or double tap to zoom, tap and hold work as in the viewer; ×, a swipe down or Back closes it.
  function fullChart(inp, area) {
    const svg = drawnChart(inp); svg.classList.add('vimg', 'drawn');
    const $stage = h('div', { class: 'vstage' }, svg);
    const close = () => { if (picksUi) picksUi.clear(); ro.disconnect(); z.destroy(); $ov.remove(); untrackOverlay($ov); document.body.classList.remove('fullscreen'); window.removeEventListener('keydown', keys); };
    const keys = (e) => { if (e.key === 'Escape' && overlays.length && overlays[overlays.length - 1].el === $ov) close(); };
    const $ov = h('div', { class: 'nsfull nszoom' }, $stage, h('button', { type: 'button', class: 'cbtn nsfull-x', 'aria-label': 'Leave full screen', onclick: close }, '×'));
    trackOverlay($ov, close); document.body.append($ov); document.body.classList.add('fullscreen'); window.addEventListener('keydown', keys);
    trimDrawn(svg);
    const fit = () => { const v = svg.getAttribute('viewBox').split(' ').map(Number), w = Math.min($stage.clientWidth, $stage.clientHeight * v[2] / v[3]); svg.style.width = `${w}px`; svg.style.height = `${w * v[3] / v[2]}px`; };
    const ro = new ResizeObserver(fit); ro.observe($stage); fit(); // before zoomable's own, which measures the fitted size
    const tap = (target) => chartTap(target, svg, dayOf(inp), area);
    const z = zoomable($stage, svg, { tap, tapZoomed: tap, down: close, hold: (target) => { const p = target.closest && target.closest('[data-pos]'); if (!p || !picksUi) return false; picksUi.hold(p); } });
  }
  // The same taps on a chart drawn inside a screen; get() = what is drawn now.
  function chartTaps($box, get, area) {
    if (picksUi) picksUi.watch($box);
    $box.addEventListener('click', (e) => { const { svg, inp } = get(); chartTap(e.target, svg, dayOf(inp), area); });
  }
  // Where a position search matched (owner 2026-12-02), ringed big enough to catch the eye on a small thumbnail while
  // scrolling: a gold ring round each number the search found; a dashed ring round the two numbers that MAKE a
  // diamond it found (diamonds are not drawn). spots come from the server ([{ pos, n, at, made }]). No getBBox: the
  // thumbnail is not on screen yet, so the ring is sized from the number's own place, size and anchor.
  function ringSpots(svg, spots) {
    if (!svg || !spots || !spots.length) return;
    const texts = [...svg.querySelectorAll('text[data-pos]')];
    const done = new Set();
    for (const s of spots) {
      for (const t of texts) {
        if (t.getAttribute('data-pos') !== s.pos) continue;
        if (s.n !== null && s.n !== undefined && (t.getAttribute('data-n') || '0') !== String(s.n)) continue;
        if (s.pos === 'essence.day' && (t.getAttribute('data-at') || 'name') !== (s.at || 'name')) continue;
        const key = t.getAttribute('x') + ',' + t.getAttribute('y');
        if (done.has(key) && !s.made) continue; done.add(key);
        const x = Number(t.getAttribute('x')), y = Number(t.getAttribute('y')), size = Number(t.getAttribute('font-size')) || 30;
        const w = Math.max(size * 0.62 * t.textContent.length, size * 0.8), anchor = t.getAttribute('text-anchor') || 'middle';
        const x0 = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
        const pad = Math.max(24, size * 0.45), hgt = Math.max(size * 1.05 + pad, 64);
        t.parentNode.insertBefore(sv('rect', { x: x0 - pad, y: y - size * 0.35 - hgt / 2, width: w + pad * 2, height: hgt, rx: hgt / 2, class: 'n-spot' + (s.made ? ' made' : '') }), t);
      }
    }
  }
  function drawnChart(inp) { return numeroscopeSvg(Numeroscope.numeroscope({ day: inp.day ?? '', month: inp.month ?? '', year: inp.year ?? '', name: inp.name || '' })); }

  // ---------- share a chart as a picture (owner's ask 2026-10-20) ----------
  // The drawn chart exactly as the Quick Chart draws it, on white, as a PNG (chartPng, the same picture Save to Vault
  // stores): the phone's share sheet when it offers one (navigator.share with a file), else a download. No name or
  // date is written under the chart (owner 2026-10-21: the name line already says who it is); the name is only the
  // share sheet's title and the file name. A chart that is still a screenshot shares the screenshot itself.
  const captionOf = (inp, name) => { const d = Number(inp.day), m = Number(inp.month), y = Number(inp.year); return [name, d && m && y ? `${d} ${MON[m - 1]} ${y}` : ''].filter(Boolean).join(' · '); };
  const fileNameOf = (name, ext = 'png') => (String(name || 'chart').replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'chart') + '.' + ext;
  async function shareFile(blob, filename, title) {
    const file = new File([blob], filename, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title }); return; }
      catch (err) { if (err && err.name === 'AbortError') return; /* the share sheet refused (too late after the tap, or no app for it): save the file instead */ }
    }
    const a = h('a', { href: URL.createObjectURL(blob), download: filename }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    toast('Saved as a picture.');
  }
  async function sharePicture(inp, caption, filename) {
    try { await shareFile(await chartPng(drawnChart(inp), 1612), filename, caption); }
    catch (err) { toast(err.message || 'The picture could not be made.', true); }
  }
  async function sharePhoto(src, title, filename) {
    try { const r = await fetch(src); if (!r.ok) throw new Error('The screenshot could not be read.'); await shareFile(await r.blob(), filename, title); }
    catch (err) { toast(err.message || 'The screenshot could not be shared.', true); }
  }
  // Cut the blank above and below the drawing once it is on the page (same width), so zooming centers on the chart.
  const dayOf = (inp) => (inp ? Numeroscope.numeroscope({ day: inp.day ?? '', month: inp.month ?? '', year: inp.year ?? '', name: inp.name || '' }).essence.day : null);
  const trimDrawn = (svg) => { if (!svg.isConnected) return; const b = svg.getBBox(); if (!b.height) return; const y0 = Math.max(20, Math.floor(b.y - 20)), y1 = Math.min(1290, Math.ceil(b.y + b.height + 20)); svg.setAttribute('viewBox', `${371 - 425} ${y0} 850 ${y1 - y0}`); };
  const inputsById = new Map();
  // One word's own charts (Module 12): the numeroscope with every letter as a name, its vowel
  // (vocation) and consonant (personality) charts, the number pyramid and its tension weight.
  // Drawn in its own 400x440 box; the small charts are the same drawing at a smaller width.
  function singleNameSvg(c, pre, count, day) {
    const cx = 200, cy = 240, hw = 150, hh = 205, up = 80, r = 60, stroke = '#8fb4d9';
    const svg = sv('svg', { viewBox: '0 0 400 540', class: 'nscope single', role: 'img', 'aria-label': 'Single name chart' });
    svg.append(sv('polygon', { points: `${cx},${cy - hh} ${cx + hw},${cy} ${cx},${cy + hh} ${cx - hw},${cy}`, fill: '#fff', stroke, 'stroke-width': 2.5 }),
      sv('line', { x1: cx - hw, y1: cy, x2: cx + hw, y2: cy, stroke, 'stroke-width': 2.5 }),
      sv('circle', { cx, cy: cy - up, r, fill: '#fff', stroke: '#cfe0f0', 'stroke-width': 2 }), sv('circle', { cx, cy: cy + up, r, fill: '#fff', stroke: '#cfe0f0', 'stroke-width': 2 }),
      sv('circle', { cx, cy: cy + hh + 28, r: 25, fill: '#f0f0f4' }), sv('polygon', { points: `${cx},${cy + hh + 56} ${cx + 22},${cy + hh + 86} ${cx - 22},${cy + hh + 86}`, fill: '#dde6ef' }),
      sv('circle', { cx: cx + hw * 0.74, cy: cy - hh + 14, r: 17, fill: '#fff', stroke: '#c7c7cf', 'stroke-width': 2 }));
    const txt = (x, y, v, cls, size, anchor) => (v ? sv('text', { x, y, class: cls, 'font-size': size, 'text-anchor': anchor || 'middle' }, typeof v === 'string' ? v : v.text) : null);
    const tone = (slot, v, bold) => 'n-' + NumberColors.lookup(slot, v ? v.text : '', count) + (bold ? ' n-bold' : '');
    const plain = (vals) => vals.map((v) => String(v.sum)).join('  ');
    const letters = c.words, n = letters.length, span = hw * 0.78;
    const xAt = (i) => (n <= 1 ? cx : cx - span + 2 * span * i / (n - 1));
    const hasX = c.heartExtra.length > 0, hasS = c.solarExtra.length > 0;
    const live = letters.map((w, i) => (w.zero ? -1 : i)).filter((i) => i >= 0), firstI = live[0], lastI = live[live.length - 1];
    svg.append(...[
      day && txt(cx, cy - hh - 14, day, 'n-gray', 21),
      count ? txt(cx + hw * 0.74, cy - hh + 20, String(count), 'n-gray n-bold', 17) : null,
      c.upperLeft && txt(cx - hw * 0.56, cy - hh * 0.46, c.upperLeft, tone(pre + 'ul', c.upperLeft), 21, 'end'), c.upperRight && txt(cx + hw * 0.56, cy - hh * 0.46, c.upperRight, tone(pre + 'ur', c.upperRight), 21, 'start'),
      c.heart && txt(cx, cy - up + (hasX ? -2 : 9), c.heart, tone(pre + 'heart', c.heart, true), 26),
      hasX && txt(cx, cy - up + 22, plain(c.heartExtra), tone(pre + 'heartExtra', c.heartExtra[0]), 14),
      // A price's 0 digit (sequence charts) sits on the line in gray: it is drawn, it adds nothing, it is never the first or last word.
      ...letters.flatMap((w, i) => (w.zero ? [txt(xAt(i), cy + 21, '0', 'n-gray', 20)]
        : [txt(xAt(i), cy - 7, w.text, 'n-dark', 22), txt(xAt(i), cy + 21, String(w.value.sum), 'n-dark' + (i === firstI || i === lastI ? ' n-bold' : ''), 20)])),
      c.lowerLeft && txt(cx - hw * 0.56, cy + hh * 0.46 + 8, c.lowerLeft, tone(pre + 'll', c.lowerLeft), 21, 'end'), c.lowerRight && txt(cx + hw * 0.56, cy + hh * 0.46 + 8, c.lowerRight, tone(pre + 'lr', c.lowerRight), 21, 'start'),
      c.solar && txt(cx, cy + up + (hasS ? -1 : 9), c.solar, tone(pre + 'solar', c.solar, true), 26),
      hasS && txt(cx, cy + up + 23, plain(c.solarExtra), tone(pre + 'solarExtra', c.solarExtra[0]), 14),
      c.le && txt(cx, cy + hh + 36, c.le, tone(pre + 'le', c.le, true), 24),
      c.pillar && txt(cx, cy + hh + 82, c.pillar, 'n-gray', 15),
    ].filter(Boolean));
    return svg;
  }
  const fmtW = (x) => String(Number(x.toFixed(5)));
  function pyramidEl(r) {
    const rows = r.pyramid.slice().reverse();
    const W = r.weight, topCell = W.top;
    const cls = (v, i) => { const t = Numeroscope.TENSION[v.sum]; return 'n-' + (v.sum < 10 ? 'dark' : NumberColors.lookup('first', v.text, 1)) + (t ? (i === 0 ? ' top-tense' : ' tense') : ''); };
    const n = rows.length, wide = n > 8;
    return h('div', { class: 'pyr' + (wide ? ' wide' : ''), style: wide ? `--cell:${Math.max(22, Math.floor((Math.min(innerWidth, 760) - 42) / n))}px` : '' },
      ...rows.map((row, i) => h('div', { class: 'pyr-row' }, ...row.map((v) => h('span', { class: cls(v, i) }, i === rows.length - 1 ? String(v.sum) : v.text)))),
      h('div', { class: 'pyr-row letters' }, ...r.name.words.map((w) => h('span', {}, w.text))),
      topCell && Numeroscope.TENSION[topCell.sum] ? h('p', { class: 'err small', style: 'margin:8px 0 0' }, `The top of the pyramid is ${topCell.text}: ${fmtW(W.penalty)} penalty points added.`) : null);
  }
  function weightEl(W) {
    const row = (label, count, weight) => h('div', { class: 'wrow' + (count ? '' : ' muted') }, h('span', {}, label), h('span', {}, `× ${count}`), h('b', {}, fmtW(weight)));
    return h('div', { class: 'card wtable' },
      h('div', { class: 'wrow head muted small' }, h('span', {}, 'In the pyramid'), h('span', {}, 'Count'), h('span', {}, 'Weight')),
      ...W.numbers.map((x) => row(x.value.text, x.count, x.weight)),
      ...W.combos.map((x) => row(`${x.made.sum} from ${x.a.sum} + ${x.b.sum}`, x.count, x.weight)),
      W.penalty ? row(`${W.top.text} on top, penalty`, 1, W.penalty) : null,
      h('div', { class: 'wrow total' }, h('span', {}, 'Total weight'), h('span', {}), h('b', {}, fmtW(W.total))),
      h('div', { class: 'wrow total' }, h('span', {}, 'Total ratio'), h('span', {}, `${fmtW(W.total)} / ${W.cells}`), h('b', { class: W.approved ? 'ok' : 'err' }, W.ratio.toFixed(3))),
      h('p', { class: 'muted small', style: 'margin:8px 0 0' }, W.approved ? 'Under 0.3: the name is approved.' : '0.3 or over: the name is not approved.'));
  }
  // The popup for one word of the name line: pyramid first with its weight, then the word's own chart,
  // then its vocation and personality charts. The full weight table stays behind "Details".
  // wholeName (owner's ask 2026-10-17): every name run together with no spaces ("MatthewDavidMcConaughey")
  // as one word, so the pyramid of the whole name shows; only the pyramid, the letter charts of a 20-letter
  // "word" would not be readable.
  function openWord(word, day, { wholeName = false } = {}) {
    if (wholeName) word = String(word || '').replace(/\s+/g, '');
    const r = Numeroscope.singleName(word, day);
    if (!r.letters) return;
    day = day && day.text ? day : null;
    const close = () => { $pop.remove(); untrackOverlay($pop); document.body.classList.remove('noscroll'); window.removeEventListener('keydown', keys); };
    const keys = (e) => { if (e.key === 'Escape') close(); };
    const W = r.weight;
    const $table = h('div', { class: 'hidden' }, weightEl(W));
    const $more = h('button', { type: 'button', class: 'linkbtn', onclick: () => { $table.classList.toggle('hidden'); $more.textContent = $table.classList.contains('hidden') ? 'Details' : 'Hide details'; } }, 'Details');
    const small = (title, c, pre) => h('div', { class: 'wcard' }, h('div', { class: 'wlabel' }, title), singleNameSvg(c, pre, c.words.length, day));
    const $pyr = pyramidEl(r);
    const $pop = h('div', { class: 'wordpop' },
      h('div', { class: 'pagetop' }, h('button', { type: 'button', class: 'btn iconbtn', 'aria-label': 'Close', onclick: close }, '‹'), h('h1', { class: wholeName ? 'whole' : '' }, wholeName ? 'Whole Name Pyramid' : word), h('span', { class: 'muted small' }, `${r.letters} letters`)),
      wholeName ? h('p', { class: 'muted small', style: 'margin:0 0 8px;word-break:break-all' }, `All the names together, no spaces: ${word}`) : null,
      h('div', { class: 'wcard' }, h('div', { class: 'wlabel' }, 'Number Pyramid'), $pyr,
        h('div', { class: 'verdict' },
          h('div', {}, h('span', { class: 'muted small' }, 'Weight'), h('b', {}, fmtW(W.total))),
          h('div', {}, h('span', { class: 'muted small' }, 'Ratio'), h('b', { class: W.approved ? 'ok' : 'err' }, W.ratio.toFixed(3))),
          h('div', {}, h('span', { class: 'muted small' }, W.approved ? 'Under 0.3' : '0.3 or over'), h('b', { class: W.approved ? 'ok' : 'err' }, W.approved ? 'Approved' : 'Not approved')),
          $more),
        $table),
      wholeName || day ? null : h('p', { class: 'muted small', style: 'margin:0 0 8px' }, 'Type a birth day to see the top half of the charts and the pillars.'),
      wholeName ? null : h('div', { class: 'wcard' }, h('div', { class: 'wlabel' }, 'Name Chart'), singleNameSvg(r.name, '', r.letters, day)),
      wholeName ? null : h('div', { class: 'two' }, small('Personality', r.consonants, 'c.'), small('Vocation', r.vowels, 'v.')));  // personality on the left (owner 2026-11-07)
    trackOverlay($pop, close); document.body.append($pop); document.body.classList.add('noscroll'); window.addEventListener('keydown', keys);
    // A pyramid wider than the card starts scrolled to its middle, where the top sits, and says it can be swiped.
    if ($pyr.scrollWidth > $pyr.clientWidth) { $pyr.scrollLeft = ($pyr.scrollWidth - $pyr.clientWidth) / 2; $pyr.after(h('p', { class: 'muted small', style: 'margin:2px 6px 0;color:#8a8f9c' }, 'Wider than the screen: swipe the pyramid sideways to see its edges.')); }
  }

  // The chart drawing as a PNG (the app's own styles and font inlined, so the picture is what the screen shows).
  let fontData = null;
  async function chartPng(svg, width = 1612, caption = '') {
    if (!fontData) { const buf = await fetch('/fonts/open-sans.woff2').then((r) => r.arrayBuffer()); fontData = 'data:font/woff2;base64,' + btoa(String.fromCharCode(...new Uint8Array(buf))); }
    const rules = [];
    for (const sheet of document.styleSheets) { try { for (const rule of sheet.cssRules) if (rule.selectorText && rule.selectorText.includes('.nscope')) rules.push(rule.cssText); } catch {} }
    const clone = svg.cloneNode(true);
    clone.querySelectorAll('.n-sel, .n-pick').forEach((r) => r.remove());
    const [vx, vy, vw, vh] = clone.getAttribute('viewBox').split(' ').map(Number);
    const height = Math.round(width * vh / vw);
    clone.setAttribute('width', width); clone.setAttribute('height', height); clone.setAttribute('xmlns', SVGNS);
    clone.prepend(sv('style', {}, `@font-face{font-family:"Open Sans";src:url(${fontData}) format("woff2");font-weight:300 800}\n${rules.join('\n')}`));
    clone.prepend(sv('rect', { x: vx, y: vy, width: vw, height: vh, fill: '#fff' }));
    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml' }));
    try {
      const img = new Image();
      await new Promise((res, rej) => { img.onload = res; img.onerror = () => rej(new Error('Could not draw the chart.')); img.src = url; });
      const cap = caption ? Math.round(width * 0.075) : 0; // room for the name and date under the chart
      const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height + cap;
      const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, width, height + cap); ctx.drawImage(img, 0, 0, width, height);
      if (caption) { ctx.fillStyle = '#303030'; ctx.font = `600 ${Math.round(width * 0.028)}px "Open Sans", system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(caption, width / 2, height + cap * 0.42); }
      return await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Could not make the picture.'))), 'image/png'));
    } finally { URL.revokeObjectURL(url); }
  }

  routes.quick = function quickView(_, query) {
    const field = (ph, attrs = {}) => h('input', { type: 'text', inputmode: 'numeric', placeholder: ph, autocomplete: 'off', ...attrs });
    const $day = field('day', { maxlength: 2 }), $month = field('month', { maxlength: 2 }), $year = field('year', { maxlength: 4 });
    const $name = h('input', { type: 'text', placeholder: 'Full name', autocomplete: 'off', autocapitalize: 'words', spellcheck: 'false' });
    const $chart = h('div', { class: 'nscope-box' });
    let data = null, svg = null;
    const show = loadShow();
    // Augmentation (the course rule that lifts a one-digit name value: Sj 4 -> 13/4) is on unless switched
    // off in the menu to see the raw values. Remembered per phone.
    let augment = true; try { augment = localStorage.getItem('quickAugment') !== 'off'; } catch {}
    const input = () => ({ day: $day.value, month: $month.value, year: $year.value, name: $name.value, augment });
    // What was typed stays on this device: back out, come back, and it is still there (owner's rule 2026-10-16).
    const DRAFT = 'quickDraft';
    // Opened from a person's chart: Save to Vault adds to their charts while the date is still theirs (owner 2026-12-08).
    let person = null;
    const $for = h('div', { class: 'qfor hidden' });
    const linked = () => person && String(person.day) === $day.value.trim() && String(person.month) === $month.value.trim() && String(person.year) === $year.value.trim() ? person : null;
    const drawFor = () => {
      const p = linked();
      $for.classList.toggle('hidden', !p);
      if (p) fill($for, h('span', {}, `Saves to ${p.title}'s charts`), h('button', { type: 'button', class: 'iconbtn', 'aria-label': 'Save as a new person instead', onclick: () => { count('quick.unlink'); person = null; saveDraft(); drawFor(); } }, '×'));
    };
    const saveDraft = () => { try { localStorage.setItem(DRAFT, JSON.stringify({ day: $day.value, month: $month.value, year: $year.value, name: $name.value, person })); } catch {} };
    const loadDraft = () => { try { const d = JSON.parse(localStorage.getItem(DRAFT) || 'null'); if (d) { $day.value = d.day || ''; $month.value = d.month || ''; $year.value = d.year || ''; $name.value = d.name || ''; person = d.person && d.person.id ? d.person : null; } } catch {} };
    const draw = () => {
      data = Numeroscope.numeroscope(input());
      if (picksUi) picksUi.clear();
      svg = numeroscopeSvg(data); fill($chart, svg); applyShow(svg, show);
    };
    if (picksUi) picksUi.watch($chart); // press and hold a number: pick numbers to read together
    $chart.addEventListener('click', (e) => chartTap(e.target, svg, data && data.essence.day, 'quick'));
    for (const el of [$day, $month, $year, $name]) el.addEventListener('input', () => { saveDraft(); draw(); drawFor(); });
    // The ⋮ menu sits beside the name field, never on the chart: Full screen and Save to Vault. Taps outside close it.
    const $full = h('button', { type: 'button', class: 'cmenu-item' }, 'Full screen');
    const $save = h('button', { type: 'button', class: 'cmenu-item' }, 'Save to Vault');
    const $showBtn = h('button', { type: 'button', class: 'cmenu-item', onclick: () => { count('quick.show_parts'); $menu.classList.add('hidden'); showSheet(show, () => applyShow(svg, show)); } }, 'Show and Hide Parts');
    const $rows = h('button', { type: 'button', class: 'cmenu-item', onclick: () => { count('quick.year_rows'); $menu.classList.add('hidden'); openForecast(input()); } }, 'Year Rows and Day Vibrations');
    const $share = h('button', { type: 'button', class: 'cmenu-item', onclick: () => { count('quick.share'); $menu.classList.add('hidden'); const inp = input(); if (!inp.name.trim()) { toast('Type a name first.', true); $name.focus(); return; } sharePicture(inp, captionOf(inp, inp.name.trim()), fileNameOf(inp.name.trim())); } }, 'Share Picture');
    const $pyrItem = h('button', { type: 'button', class: 'cmenu-item', onclick: () => { $menu.classList.add('hidden'); if (!$name.value.trim()) { toast('Type a name first.', true); $name.focus(); return; } count('quick.whole_pyramid'); openWord($name.value, data && data.essence.day, { wholeName: true }); } }, 'Whole Name Pyramid');
    const augmentLabel = () => (augment ? 'Augmentation On' : 'Augmentation Off');
    const $augment = h('button', { type: 'button', class: 'cmenu-item', role: 'menuitemcheckbox', 'aria-checked': String(augment), onclick: () => {
      count('quick.augment'); augment = !augment; try { localStorage.setItem('quickAugment', augment ? 'on' : 'off'); } catch {}
      $augment.textContent = augmentLabel(); $augment.setAttribute('aria-checked', String(augment)); $menu.classList.add('hidden'); draw();
    } }, augmentLabel());
    const $menu = h('div', { class: 'cmenu hidden', role: 'menu' }, $full, $showBtn, $rows, $pyrItem, $share, $augment, $save);
    const $dots = h('button', { type: 'button', class: 'iconbtn', 'aria-label': 'More', title: 'More', onclick: (e) => { e.stopPropagation(); $menu.classList.toggle('hidden'); } }, '⋮');
    // Clear (owner 2026-12-14): one tap empties day, month, year and name. The × then becomes "Undo" in the same spot
    // until anything is typed; no pop-up (owner: the Undo bar covered the boxes). A swipe on the boxes was turned down:
    // the phone uses it to move the cursor.
    let undoWas = null;
    const $clearAll = h('button', { type: 'button', class: 'iconbtn', 'aria-label': 'Clear everything', title: 'Clear everything', onclick: () => {
      count('quick.clear');
      undoWas = { day: $day.value, month: $month.value, year: $year.value, name: $name.value, person };
      $day.value = $month.value = $year.value = $name.value = ''; person = null;
      saveDraft(); draw(); drawFor(); drawClear(); $day.focus();
    } }, '×');
    const $undo = h('button', { type: 'button', class: 'iconbtn qundo hidden', 'aria-label': 'Undo the clear', onclick: () => {
      count('quick.clear_undo');
      const w = undoWas; undoWas = null; if (!w) return;
      $day.value = w.day; $month.value = w.month; $year.value = w.year; $name.value = w.name; person = w.person;
      saveDraft(); draw(); drawFor(); drawClear();
    } }, 'Undo');
    const drawClear = () => {
      const typed = [$day, $month, $year, $name].some((el) => el.value.trim());
      if (typed) undoWas = null;
      $clearAll.classList.toggle('hidden', !typed);
      $undo.classList.toggle('hidden', typed || !undoWas);
    };
    for (const el of [$day, $month, $year, $name]) el.addEventListener('input', drawClear);
    document.addEventListener('click', (e) => { if (!$menu.contains(e.target)) $menu.classList.add('hidden'); });
    const $home = h('div', { class: 'nscope-home' }, $chart);
    // Full screen: the chart alone, edge to edge, until the X is tapped. The chart element moves into the
    // overlay and back, so what was typed stays. Leaving the screen closes it (route() clears overlays).
    $full.onclick = () => {
      count('quick.full_screen');
      $menu.classList.add('hidden');
      const close = () => { $ov.remove(); untrackOverlay($ov); document.body.classList.remove('fullscreen'); $home.prepend($chart); window.removeEventListener('keydown', keys); };
      const keys = (e) => { if (e.key === 'Escape') close(); };
      const $ov = h('div', { class: 'nsfull' }, h('button', { type: 'button', class: 'cbtn nsfull-x', 'aria-label': 'Leave full screen', onclick: close }, '×'), $chart);
      trackOverlay($ov, close); document.body.append($ov); document.body.classList.add('fullscreen'); window.addEventListener('keydown', keys);
    };
    // Save to Vault: the drawing becomes a chart picture tagged with the typed name, then opens with its tags.
    $save.onclick = async () => {
      count('quick.save');
      const name = $name.value.trim();
      const d = Number($day.value), m = Number($month.value), y = Number($year.value);
      const date = d && m && y >= 1000 ? `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` : '';
      // No name is fine when the date is there (owner 2026-11-07): the chart page opens next to add tags.
      if (!name && !date) { toast('Type a name or the whole birth date first.', true); $name.focus(); return; }
      $save.disabled = true; $save.textContent = 'Saving…'; $menu.classList.remove('hidden');
      try {
        const png = await chartPng(svg);
        const p = linked();
        const r = await api(`/api/quick/save?name=${encodeURIComponent(name)}&date=${date}${p ? `&person=${p.id}` : ''}`, { method: 'PUT', headers: { 'content-type': 'image/png' }, body: png });
        if (p) { person = null; saveDraft(); drawFor(); }
        toast(name ? `Saved “${name}” to the vault` : 'Saved to the vault. Add its tags.');
        // The chart opens OVER this screen, which stays drawn underneath: put the button back first, or
        // Back shows "Saving…" stuck forever (owner 2026-11-07).
        $save.disabled = false; $save.textContent = 'Save to Vault'; $menu.classList.add('hidden');
        go(`#/chart/${r.id}?sheet=1`);
      } catch (err) { toast(err.message, true); $save.disabled = false; $save.textContent = 'Save to Vault'; $menu.classList.add('hidden'); }
    };
    // The whole screen is white like the chart card, the fields are small, the chart runs edge to edge:
    // the chart is what this screen is for. The light look is undone when another screen takes over.
    document.documentElement.classList.add('light');
    viewerCleanup = () => document.documentElement.classList.remove('light');
    render(h('div', { class: 'screen qscreen' },
      h('div', { class: 'row qfields' }, h('a', { class: 'btn iconbtn', href: '#/', 'aria-label': 'Back' }, '‹'), $day, $month, $year),
      h('div', { class: 'row qfields qname' }, $name, $clearAll, $undo, $dots, $menu), $for, $home));
    // Opened from the home screen's "My Chart" button: the saved name and birth date fill the boxes.
    const me = query && query.get('me') && toolsUi ? toolsUi.myChart() : null;
    if (me && me.day) { $day.value = String(me.day); $month.value = String(me.month); $year.value = String(me.year); $name.value = me.name || ''; person = null; saveDraft(); }
    else loadDraft();
    draw(); drawFor(); drawClear();
    if (!$name.value) setTimeout(() => $name.focus(), 50);
  };

  // ---------- all tags ----------
  // Every tag there is, three ways: the words (people and topics), the position codes grouped by
  // position, and everything grouped by number. Tap a tag to search it. Groups open on tap.
  // ---------- search by position ----------
  // The screen itself (the blank chart to tap, the sheets, the list) is public/positionmap.js.
  // The rows of positions to tap, one chart at a time ("Any chart" lists the charts themselves): the picker's list
  // and the combination screen's position sheet draw the same rows. counts = the counts endpoint's answer (null =
  // no number typed yet, so no counts); isCombo = two numbers meeting, so only centers and diamonds are listed.
  // An "Anywhere" row notes that its charts come most-first.
  function posRows(chart, counts, isCombo, pick) {
    const cnt = (pos) => (counts ? (pos.endsWith('.*') ? (pos === '*.*' ? counts.total : counts.perChart[pos.split('.')[0]] || 0) : counts.counts[pos] || 0) : null);
    const row = (pos, label, note) => { const c = cnt(pos); return h('button', { type: 'button', class: `posrow ${c === 0 ? 'none' : ''}`, onclick: () => pick(pos) }, h('span', { class: 'pl' }, h('span', {}, label), note ? h('span', { class: 'muted small' }, note) : null), h('b', {}, c === null ? '' : fmtN(c))); };
    const most = isCombo ? '' : ' · the charts with it the most first';
    if (chart === '*') return [row('*.*', 'Anywhere', 'Any position of any chart' + most), ...catalog.charts.map((c) => row(`${c.key}.*`, `Anywhere in the ${c.label.toLowerCase()}`, c.note + most))];
    const c = catalog.charts.find((x) => x.key === chart);
    // isCombo 'made': the two parts making one number side by side, which only a diamond does.
    const list = catalog.positions.filter((p) => p.chart === chart && (!isCombo || (isCombo === 'made' ? p.made : p.combo)));
    return [row(`${chart}.*`, `Anywhere in the ${c.label.toLowerCase()}`, isCombo === 'made' ? 'Any diamond of it' : isCombo ? 'Any center or diamond of it' : c.note + most), ...list.map((p) => row(`${chart}.${p.key}`, p.label))];
  }

  routes.tags = async function tagsView() {
    const VIEWS = [['words', 'Words'], ['position', 'By position'], ['number', 'By number']];
    let view = 'words'; try { view = localStorage.getItem('tagsView') || 'words'; } catch {}
    if (!VIEWS.some(([k]) => k === view)) view = 'words';
    const $tabs = h('div', { class: 'chips tabs' });
    const $body = h('div', { class: 'stack' }, h('p', { class: 'muted' }, 'Loading…'));
    render(h('div', { class: 'screen' }, pageTop('All Tags', '#/'), $tabs, $body));
    let all;
    try { all = await api('/api/tags/all'); } catch (err) { fill($body, h('p', { class: 'err' }, err.message)); return; }
    learnTags(all);
    const used = all.filter((t) => t.count > 0);
    const n = (t) => t.charts || t.archetypes;
    const search = (t) => `#/?${!t.charts && t.archetypes ? 'kind=archetype&' : ''}tag=${encodeURIComponent(t.name)}`;
    const tagLink = (t, label) => h('a', { class: `chip ${t.kind}`, href: search(t), title: t.name }, h('span', { class: 't' }, label || pretty(t.name)), h('span', { class: 'count' }, fmtN(n(t))));
    const sumOf = (list) => list.reduce((a, t) => a + n(t), 0);
    const charts = (list) => `${fmtN(list.length)} tag${list.length === 1 ? '' : 's'} · ${fmtN(sumOf(list))} chart${sumOf(list) === 1 ? '' : 's'}`;
    const group = (title, list, chips, open = false) => {
      const $chips = h('div', { class: 'chips tchips' }, ...chips);
      $chips.hidden = !open;
      const $arrow = h('span', { class: 'arrow' }, open ? '⌃' : '⌄');
      const $btn = h('button', { type: 'button', class: 'tgroup', onclick: () => { $chips.hidden = !$chips.hidden; $arrow.textContent = $chips.hidden ? '⌄' : '⌃'; } },
        h('span', { class: 'tg-title' }, title), h('span', { class: 'muted small' }, charts(list)), $arrow);
      return [$btn, $chips];
    };
    const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
    const byCount = (a, b) => n(b) - n(a) || byName(a, b);
    const parsed = (t) => TagCodes.parse(t.name);
    const draw = () => {
      fill($tabs, ...VIEWS.map(([k, label]) => h('button', { type: 'button', class: `chip ${view === k ? 'active' : 'off'}`, onclick: () => { view = k; try { localStorage.setItem('tagsView', k); } catch {} draw(); } }, label)));
      const out = [];
      if (view === 'words') {
        const words = used.filter((t) => t.kind === 'name');
        const most = words.filter((t) => n(t) >= 3).sort(byCount);
        if (most.length) out.push(...group('Used the most', most, most.map((t) => tagLink(t)), true));
        const letters = new Map();
        for (const t of words.slice().sort(byName)) { const c = t.name[0].toUpperCase(); const key = /[A-Z]/.test(c) ? c : '#'; if (!letters.has(key)) letters.set(key, []); letters.get(key).push(t); }
        for (const [letter, list] of letters) out.push(...group(letter, list, list.map((t) => tagLink(t))));
        if (!words.length) out.push(h('p', { class: 'muted' }, 'No word tags yet.'));
      } else if (view === 'position') {
        const groups = new Map();
        for (const t of used.filter((t) => t.kind === 'position')) {
          const p = parsed(t);
          const key = p ? (p.label || 'Two numbers together') : 'Other codes';
          if (!groups.has(key)) groups.set(key, []);
          groups.get(key).push(t);
        }
        const order = [...groups.entries()].sort((a, b) => sumOf(b[1]) - sumOf(a[1]) || a[0].localeCompare(b[0]));
        for (const [label, list] of order) {
          list.sort((a, b) => { const pa = parsed(a), pb = parsed(b); return (pa && pb ? pa.numbers[0] - pb.numbers[0] : 0) || byName(a, b); });
          out.push(...group(label, list, list.map((t) => { const p = parsed(t); return tagLink(t, p ? p.numbers.map((x) => (x < 10 ? String(x) : `${x}/${TagCodes.digitSum(x)}`)).join(' + ') : t.name); })));
        }
        if (!groups.size) out.push(h('p', { class: 'muted' }, 'No position tags yet.'));
      } else {
        const groups = new Map();
        for (const t of used.filter((t) => t.kind !== 'name')) {
          const p = parsed(t);
          const key = p ? p.numbers[0] : 'other';
          if (!groups.has(key)) groups.set(key, []);
          groups.get(key).push(t);
        }
        const order = [...groups.entries()].sort((a, b) => (a[0] === 'other') - (b[0] === 'other') || a[0] - b[0]);
        for (const [num, list] of order) {
          list.sort(byCount);
          const title = num === 'other' ? 'Other' : `${num < 10 ? num : `${num}/${TagCodes.digitSum(num)}`}${TagCodes.NAMES[num] ? ' · ' + TagCodes.NAMES[num] : ''}`;
          out.push(...group(title, list, list.map((t) => {
            const p = parsed(t);
            const label = !p ? t.name : p.numbers.length > 1 ? TagCodes.pretty(t.name) : p.label || (t.archetypes && !t.charts ? 'archetype pics' : 'the number itself');
            return tagLink(t, label);
          })));
        }
        if (!groups.size) out.push(h('p', { class: 'muted' }, 'No number tags yet.'));
      }
      fill($body, ...out);
    };
    draw();
  };

  // ---------- year rows and day vibrations (forecasting, Module 17) ----------
  // From the quick chart's date and name: the destiny periods, one year's rows (main column, aura, shadow
  // column) and the day vibrations of one date. Math: Numeroscope.yearRows / dayRows (public/numeroscope.js).
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const rowText = (v) => (v ? (v.sum < 10 ? String(v.sum) : v.text) : '–');
  // What a number in the rows means: the course's one line, the archetype name, a known combination.
  function meaningSheet(v, vertical) {
    if (!v) return;
    const bg = h('div', { class: 'sheet-bg', onclick: (e) => { if (e.target === bg) close(); } });
    const close = () => { bg.remove(); untrackOverlay(bg); };
    const line = (x) => (x ? h('p', { style: 'margin:0 0 10px' }, h('b', {}, rowText(x)), TagCodes.NAMES[x.sum] ? ` ${TagCodes.NAMES[x.sum]}` : '', h('br'), Numeroscope.MEANINGS[x.sum] || Numeroscope.MEANINGS[x.ds] || '', Numeroscope.combos(x) ? h('span', { class: 'muted' }, h('br'), Numeroscope.combos(x)) : null) : null);
    bg.append(h('div', { class: 'sheet' }, h('h3', {}, 'What it means'), line(v), vertical ? h('p', { class: 'muted small', style: 'margin:0 0 6px' }, 'Read with the two rows above it (vertical):') : null, vertical ? line(vertical) : null,
      h('button', { type: 'button', onclick: close }, 'Close')));
    document.body.append(bg); trackOverlay(bg, close);
  }
  // The owner's clock: Safford, Arizona (no daylight saving). "Today" and "now" in the rows are read there,
  // whatever the phone's own clock says.
  const TZ = 'America/Phoenix';
  const nowIn = (tz) => {
    const p = {}; for (const x of new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(new Date())) p[x.type] = Number(x.value);
    return { y: p.year, m: p.month, d: p.day, minutes: (p.hour % 24) * 60 + p.minute };
  };
  const clock = (mins) => { const h = Math.floor(mins / 60) % 24, m = mins % 60; return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
  // "12:00–2:40 AM", "10:40 AM–1:20 PM"; the last period ends at 11:59 PM.
  const span = (a, b) => { const end = Math.min(b, 1439), ca = clock(a), cb = clock(end); return ca.slice(-2) === cb.slice(-2) ? `${ca.slice(0, -3)}–${cb}` : `${ca}–${cb}`; };
  // One table like the paid tool's, shared by the Year Rows popup and Plan With Year Rows: period and formula, then
  // the human self (name chart) and the psychic self, each as value, aura, shadow. Source rows show a plain digit,
  // sums and auras always "n/ds". mark(row, index) names a row's extra class ('now' = the row we are in) or, as an
  // object, { row: 'hit', cells: ['main', 'ps.shadow', ...] } to ring the cells a search found.
  const FORMULA_WORDS = { year: 'Year digit sum', day: 'Birth day digit sum', sum: 'Sum of two prev.', le: 'Life expression', age: 'Age digit sum', last: 'Last period', this: 'This period', leaving: 'Leaving this period', pillar: 'Pillar digit sum', date: 'Date digit sum', month: 'Month digit sum' };
  const yearRowLabel = (x) => `${MON[x.month - 1]} ${x.day} – ${MON[x.until.month - 1]} ${x.until.day}`;
  // What a number in the rows means (owner 2026-11-08), read the way the Forecasting book reads the rows: DOWN, the two
  // rows above a sum row and the sum as one number (5-1-6 = 51/6 "Advancement"); ACROSS, number, aura and shadow as one
  // number (8-5-6 = 86/5); the human self = outside events, the psychic self = the inner experience. Each number shows its
  // number-book name and, when the Forecasting book lists the combination, its words there (Numeroscope.ROW_COMBOS);
  // buttons open the number's own section in the number books and the Forecasting book's chapter. No AI, no new words.
  const FORECAST_CHAPTER = (words) => (/^Karmic/.test(words) ? 'Karmic periods' : /^World conqueror/i.test(words) ? 'The World Conqueror' : /^Money triad/i.test(words) ? 'The Money Triad'
    : /^Stress/.test(words) ? 'Stress and fatigue' : /love|attraction|family|remembered/i.test(words) ? 'Love combinations' : /media|speech|leader|CEO/i.test(words) ? 'Career combinations' : 'EXAMPLES OF THE KNOWN NUMBER COMBINATIONS');
  const SELF_PLANE = { human: 'Human self: the outside events and concrete results', psychic: 'Psychic self: the inner experience, feelings and thoughts' };
  function rowSheet(rows, i, self, col, label) {
    const x = rows[i]; if (!x) return;
    const of = (r) => (self === 'psychic' ? r.psyche : r);
    const v = of(x)[col];
    if (!v) return;
    count('rows.meaning');
    const bg = h('div', { class: 'sheet-bg', onclick: (e) => { if (e.target === bg) close(); } });
    const close = () => { bg.remove(); untrackOverlay(bg); };
    const plain = (n) => (n && n.sum < 10 && (n.ds === n.sum) ? String(n.sum) : n ? n.text : '–');
    const docBtn = (text, p) => (meaningUi && meaningUi.openDoc ? h('button', { type: 'button', class: 'mdocbtn', onclick: () => meaningUi.openDoc(p) }, text) : null);
    // One read number: the three numbers it is made of, the number, its names and the books.
    const read = (title, parts, made) => {
      const combo = Numeroscope.ROW_COMBOS[made.sum];
      return h('div', { class: 'rread' },
        h('div', { class: 'wlabel tl' }, title),
        h('div', { class: 'rmade' }, h('span', { class: 'muted' }, parts.map(plain).join(' · ') + ' = '), h('b', {}, made.text)),
        TagCodes.NAMES[made.sum] ? h('div', {}, h('span', { class: 'muted small' }, 'Number book: '), h('b', {}, TagCodes.NAMES[made.sum])) : null,
        combo ? h('div', {}, h('span', { class: 'muted small' }, 'Forecasting book: '), h('b', {}, combo)) : null,
        h('div', { class: 'row', style: 'gap:4px 16px;flex-wrap:wrap' }, made.sum >= 10 ? docBtn(`Open ${made.text} in the Number Book ›`, { number: made.sum }) : null,
          combo ? docBtn('Open the Forecasting Book ›', { source: 'forecasting-book', heading: FORECAST_CHAPTER(combo) }) : null));
    };
    // Down: every vertical the tapped cell is part of (a sum row and the two rows above it), in its own column.
    const downs = col === 'aura' ? [] : [i, i + 1, i + 2].filter((j) => rows[j] && rows[j].source === 'sum' && j - 2 >= 0 && j - 2 <= i)
      .map((j) => ({ j, parts: [of(rows[j - 2])[col], of(rows[j - 1])[col], of(rows[j])[col]], made: col === 'main' ? of(rows[j]).vertical : of(rows[j]).verticalShadow }))
      .filter((d) => d.made && d.parts.every(Boolean));
    // Across: number, aura and shadow of this row: the number's and the shadow's digit sums side by side (8 and 6 = 86/5).
    const r = of(x), across = r.main && r.shadow && r.aura ? Numeroscope.val(r.main.ds * 10 + r.shadow.ds) : null;
    bg.append(h('div', { class: 'sheet rsheet' },
      h('h3', { style: 'margin-bottom:2px' }, `${plain(v)}${TagCodes.NAMES[v.sum] ? ` · ${TagCodes.NAMES[v.sum]}` : ''}`),
      h('div', { class: 'muted small' }, `${label(x)} · ${FORMULA_WORDS[x.source] || ''}`),
      h('div', { class: 'muted small', style: 'margin-bottom:8px' }, SELF_PLANE[self]),
      Numeroscope.MEANINGS[v.sum] || Numeroscope.MEANINGS[v.ds] ? h('p', { style: 'margin:0 0 8px' }, Numeroscope.MEANINGS[v.sum] || Numeroscope.MEANINGS[v.ds]) : null,
      ...downs.map((d) => read(downs.length > 1 ? `Read Down (ending ${label(rows[d.j])})` : 'Read Down', d.parts, d.made)),
      across ? read('Read Across', [r.main, r.aura, r.shadow], across) : null,
      h('button', { type: 'button', class: 'btn-block', style: 'margin-top:10px', onclick: close }, 'Close')));
    document.body.append(bg); trackOverlay(bg, close);
  }
  // A destiny period's own words (owner 2026-11-09): the Forecasting Book's chapter "Destiny Rhythms, planets and their
  // significance", one entry per planet number (public/destiny-words.js, GENERATED by tools/make-destiny-words.mjs).
  function destinySheet(p, birthYear, nowYear, onShow) {
    const D = window.DestinyWords, w = D && D.periods[p.number];
    if (!w) { toast('The words for this period are not loaded. Reload the app.', true); return; }
    count('rows.destiny_period');
    const bg = h('div', { class: 'sheet-bg', onclick: (e) => { if (e.target === bg) close(); } });
    const close = () => { bg.remove(); untrackOverlay(bg); };
    const isNow = nowYear >= p.start && nowYear <= p.end;
    const ages = p.years === 1 ? `age ${p.start - birthYear}` : `age ${p.start - birthYear}–${p.end - birthYear}`;
    const part = (label, text) => h('div', { class: 'dpart' }, h('div', { class: 'wlabel tl' }, label), h('p', {}, text));
    bg.append(h('div', { class: 'sheet rsheet' },
      h('h3', { style: 'margin-bottom:2px' }, `${p.number} · ${w.planet} ${p.years} Year Destiny Period`),
      h('div', { class: 'muted small' }, `${p.years === 1 ? p.start : `${p.start}–${p.end}`} · ${ages}${isNow ? ' · now' : ''}`),
      h('p', { class: 'muted small', style: 'margin:6px 0 4px' }, D.general.ruled),
      p.start === nowYear ? h('p', { class: 'small', style: 'margin:0 0 4px' }, h('b', {}, 'A destiny year: '), D.general.years) : null,
      part('Balanced', w.balanced), part('Unbalanced', w.unbalanced), part('The Lessons', w.lessons),
      h('div', { class: 'muted small' }, `Forecasting Book, from page ${w.page}`),
      h('div', { class: 'row', style: 'gap:4px 16px;flex-wrap:wrap' },
        meaningUi && meaningUi.openDoc ? h('button', { type: 'button', class: 'mdocbtn', onclick: () => meaningUi.openDoc({ source: 'forecasting-book', text: w.find }) }, 'Open the Forecasting Book ›') : null,
        onShow ? h('button', { type: 'button', class: 'mdocbtn', onclick: () => { close(); onShow(); } }, 'Show Its Year Rows ›') : null),
      h('button', { type: 'button', class: 'btn-block', style: 'margin-top:10px', onclick: close }, 'Close')));
    document.body.append(bg); trackOverlay(bg, close);
  }
  function rowsTable(rows, label, mark) {
    const text = (v, plain) => (v ? (plain && v.sum < 10 ? String(v.sum) : v.text) : '–');
    let at = null; // the row being drawn: a tap opens the sheet for that row, self and column
    const cell = (v, cls, plain) => { const where = at; return h('div', { class: `yv ${cls || ''}`, onclick: () => (v ? rowSheet(rows, where.i, where.self(cls), where.col(cls), label) : null) }, text(v, plain)); };
    const head = () => [h('div', { class: 'yh yg' }, ''), h('div', { class: 'yh yg' }, 'Human self'), h('div', { class: 'yh yg' }, 'Psychic self'),
      h('div', { class: 'yh' }, 'Period'), h('div', { class: 'yh' }, 'Num.'), h('div', { class: 'yh' }, 'Aura'), h('div', { class: 'yh' }, 'Shad.'), h('div', { class: 'yh ps' }, 'Num.'), h('div', { class: 'yh ps' }, 'Aura'), h('div', { class: 'yh ps' }, 'Shad.')];
    const six = (x, now, hit, i) => { const plain = x.source !== 'sum', p = x.psyche, c = (k) => (hit.includes(k) ? ' hit' : '');
      at = { i, self: (cls) => (/\bps\b/.test(cls) ? 'psychic' : 'human'), col: (cls) => (/\bnum\b/.test(cls) ? 'main' : /\baura\b/.test(cls) ? 'aura' : 'shadow') };
      return [
      cell(x.main, `num ${now}${c('main')}`, plain, x.vertical), cell(x.aura, `aura ${now}${c('aura')}`), cell(x.shadow, `${now}${c('shadow')}`, plain, x.verticalShadow),
      cell(p.main, `ps num ${now}${c('ps.main')}`, plain, p.vertical), cell(p.aura, `ps aura ${now}${c('ps.aura')}`), cell(p.shadow, `ps ${now}${c('ps.shadow')}`, plain, p.verticalShadow)]; };
    return h('div', { class: 'yrows' }, ...head(), ...rows.flatMap((x, i) => {
      const m = mark ? mark(x, i) || '' : '', n = typeof m === 'string' ? m : m.row || '', hit = typeof m === 'string' ? [] : m.cells || [];
      return [h('div', { class: `ydate ${n}` }, /\bnow\b/.test(n) ? h('i', { class: 'nowtag' }, /\bevrow\b/.test(n) ? 'Event' : /\bdaterow\b/.test(n) ? 'Date' : 'Now') : null, h('b', {}, label(x)), h('span', {}, FORMULA_WORDS[x.source])), ...six(x, n, hit, i)]; }));
  }
  // Life events (owner 2026-12-04): a known person's turning points beside their year rows. A dated event moves the whole
  // popup to its day (period, year row, day rows); a month-only one marks the rows of that month; a year-only one opens the year.
  const evDate = (ev) => { const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(ev.date || ''); return m ? { y: Number(m[1]), m: Number(m[2]), d: m[3] ? Number(m[3]) : null } : { y: ev.year, m: null, d: null }; };
  const evLabel = (ev) => { const t = evDate(ev); return t.d ? `${MON[t.m - 1]} ${t.d}, ${t.y}` : t.m ? `${MON[t.m - 1]} ${t.y}` : String(t.y || ''); };
  // Year Rows for a vault chart: its own name and date, the person's life events beside the rows (none for a friend, or
  // when the server does not answer), and, from a tapped life event, straight to that moment.
  function yearRowsFor(img, event = null) {
    const inp = img && img.inputs;
    if (!inp || !(inp.day && inp.month && inp.year)) { toast('This chart has no full birth date yet. Swipe up, tap More, then Edit Name and Date.', true); return; }
    // The person's events as ONE list (researched, the owner's own, the web's) and who may get more: server/person-events.js.
    const open = (r) => openForecast({ day: inp.day, month: inp.month, year: inp.year, name: inp.name || '', augment: true }, { events: (r && r.events) || [], event, person: r ? { image: img.id, title: r.title, known: r.known, find_usd: r.find_usd } : null });
    api(`/api/images/${img.id}/events`).then(open, () => open(null));
  }
  function openForecast(input, opts = {}) {
    const e = Numeroscope.essence(input.day, input.month, input.year);
    if (!(e.day && e.month && e.year)) { toast('Type the whole birth date first: day, month and year.', true); return; }
    const birthYear = Number(input.year);
    const now = nowIn(TZ);
    let year = Math.max(now.y, birthYear);
    let date = { y: now.y, m: now.m, d: now.d }; // the day the year rows and day vibrations are marked at
    const close = () => { $pop.remove(); untrackOverlay($pop); document.body.classList.remove('noscroll'); window.removeEventListener('keydown', keys); };
    const keys = (ev) => { if (ev.key === 'Escape') close(); };
    const iso = (d) => `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`;
    const longDay = (d) => `${MON[d.m - 1]} ${d.d}, ${d.y}`;
    const ageOn = (d) => d.y - birthYear - (d.m < e.month.sum || (d.m === e.month.sum && (d.d || 31) < e.day.sum) ? 1 : 0);
    // Periods never run out: the rhythm repeats, so a chart centuries old (a country, a company) has one for any year.
    const periodOf = (y) => { const ps = Numeroscope.periodsThrough(birthYear, y); return ps[ps.length - 1]; };
    const planet = (p) => (window.DestinyWords && DestinyWords.periods[p.number] ? DestinyWords.periods[p.number].planet : '');
    // The drawn charts of a date (the same as Today's full-screen day), opened over this popup.
    const dayCharts = (d) => { if (toolsUi && toolsUi.dayFull) { count('rows.day_charts'); toolsUi.dayFull({ y: d.y, m: d.m, d: d.d }); } };
    const inRow = (x, d) => (d.m > x.month || (d.m === x.month && d.d >= x.day)) && (d.m < x.until.month || (d.m === x.until.month && d.d <= x.until.day));
    // A row that touches a month (an event known only to the month): it starts before the month ends and ends after it starts.
    const inMonth = (x, m) => x.month <= m && x.until.month >= m;
    // Life events (owner 2026-12-04, "what destiny rhythm was he in, what was the situation in the yearly rows"): a tap goes
    // straight to the destiny period and the year rows of that moment, the row marked Event; the day's drawn charts are one tap.
    const person = opts.person && opts.person.title ? opts.person : null; // a chart with a name under its picture: events can be added
    let events = (opts.events || []).filter((ev) => ev.year && ev.year >= birthYear);
    // The event to open at. One the record does not list (the day of death, from Find -> Events) joins the list; a
    // researched day the list lacks (the death known to the day) is taken over.
    let openAt = null;
    if (opts.event && opts.event.year >= birthYear) {
      openAt = events.find((x) => x.what === opts.event.what && x.year === opts.event.year);
      if (!openAt) { openAt = { year: opts.event.year, what: opts.event.what, date: opts.event.date }; events.push(openAt); }
      else if (opts.event.date && (!openAt.date || openAt.date.length < opts.event.date.length)) openAt.date = opts.event.date;
    }
    let evPick = null;
    const $periods = h('div', { class: 'periods' }), $yearTitle = h('div', { class: 'wlabel' }), $yearNote = h('p', { class: 'muted small ynote' }), $year = h('div', {});
    const $evBanner = h('div', { class: 'evbanner hidden' });
    const drawBanner = () => {
      if (!evPick) { $evBanner.classList.add('hidden'); return; }
      const t = evPick, p = periodOf(t.y), when = t.d ? longDay(t) : t.m ? `${MON[t.m - 1]} ${t.y}` : String(t.y);
      $evBanner.classList.remove('hidden');
      fill($evBanner,
        h('div', { class: 'evb-what' }, evPick.ev.what),
        h('div', { class: 'evb-when' }, `${when} · age ${ageOn({ y: t.y, m: t.m || 12, d: t.d })}${p ? ` · ${p.number} ${planet(p)} period` : ''}`),
        h('div', { class: 'muted small' }, t.d ? 'The year row of that day is marked Event.' : t.m ? `Only the month is known: every row touching ${MON[t.m - 1]} is marked Event.` : 'Only the year is known: no row is marked.'),
        from(evPick.ev),
        t.d ? h('button', { type: 'button', class: 'btn evb-btn', onclick: () => dayCharts(t) }, `Charts of ${longDay(t)} ›`) : null,
        person && (evPick.ev.id || evPick.ev.day_id) ? holdButton(evPick.ev.id ? 'Hold to Remove' : 'Hold to Remove This Day', () => removeEvent(evPick.ev), { cls: 'btn-danger evb-btn' }) : null,
        h('button', { type: 'button', class: 'linkbtn', onclick: () => { evPick = null; drawEvents(); drawBanner(); drawYear(); } }, 'Clear'));
    };
    const $evList = h('div', { class: 'evlist' });
    // An event the owner added or the web search found (owner 2026-12-25, design A): it says so, shows its page, and can
    // be removed by holding. A researched one cannot; a day the web gave a researched event can.
    const SRC = { owner: 'Added by You', web: 'Found on the Web' };
    const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
    const from = (ev) => { const web = ev.source === 'web' || ev.day_from === 'web', mine = ev.source === 'owner' || ev.day_from === 'owner';
      if (!web && !mine) return null;
      const what = ev.source === 'record' ? (web ? 'Day found on the web' : 'Day added by you') : SRC[ev.source];
      return h('div', { class: 'muted small evb-from' }, ev.url && hostOf(ev.url) ? [`${what}: `, h('a', { href: ev.url, target: '_blank', rel: 'noopener' }, hostOf(ev.url))] : what); };
    const drawEvents = () => fill($evList, ...(events.length ? events.map((ev) => { const t = evDate(ev), p = periodOf(t.y), on = evPick && evPick.ev === ev;
      return h('button', { type: 'button', class: `evrowbtn ${on ? 'on' : ''}`, onclick: () => pickEvent(ev) },
        h('b', {}, evLabel(ev)), h('span', {}, ev.what), p ? h('i', { class: 'evper' }, `${p.number} ${planet(p)}`) : null,
        SRC[ev.source] ? h('i', { class: 'evsrc' }, SRC[ev.source]) : null); }) : [h('p', { class: 'muted small', style: 'margin:4px 6px' }, 'No events yet.')]));
    // After an add, a web find or a removal: the list again from the server. An event this popup was opened at that the
    // record does not list (the day of death) stays; the picked one stays picked when it is still there.
    const takeEvents = (list) => {
      const same = (a, b) => a.year === b.year && a.what === b.what;
      const fresh = (list || []).filter((ev) => ev.year && ev.year >= birthYear);
      if (openAt && !fresh.some((x) => same(x, openAt))) fresh.push(openAt);
      const was = evPick && evPick.ev; events = fresh;
      const now2 = was && events.find((x) => same(x, was));
      evPick = now2 ? { ...evDate(now2), ev: now2 } : null;
      drawEvents(); drawBanner(); drawYear();
    };
    const removeEvent = async (ev) => {
      try { count('rows.event_remove'); await api(`/api/person-events/${ev.id || ev.day_id}`, { method: 'DELETE' }); const r = await api(`/api/images/${person.image}/events`); if (ev.id) evPick = null; takeEvents(r.events); toast(ev.id ? 'Removed.' : 'The day is removed.'); }
      catch (err) { toast(err.message, true); }
    };
    const money = (usd) => { const c = Math.round(usd * 100); return usd < 0.005 ? 'under a cent' : c === 1 ? '1 cent' : usd < 1 ? `${c} cents` : `$${usd.toFixed(2)}`; };
    const addSheet = () => {
      count('rows.event_add');
      const bg = h('div', { class: 'sheet-bg', onclick: (e) => { if (e.target === bg) shut(); } });
      const shut = () => { bg.remove(); untrackOverlay(bg); };
      const $what = h('input', { type: 'text', maxlength: '200', placeholder: 'Moved to Arizona', 'aria-label': 'What happened', enterkeyhint: 'next' });
      const $y = h('input', { type: 'text', inputmode: 'numeric', maxlength: '4', placeholder: 'Year', 'aria-label': 'Year' });
      const $m = h('select', { class: 'pickbox', 'aria-label': 'Month' }, h('option', { value: '' }, 'Month'), ...MON.map((n, i) => h('option', { value: String(i + 1) }, n)));
      const $d = h('input', { type: 'text', inputmode: 'numeric', maxlength: '2', placeholder: 'Day', 'aria-label': 'Day' });
      const $save = h('button', { type: 'button', class: 'btn-primary', onclick: async () => {
        if (!$what.value.trim()) { toast('Say what happened, in a few words.', true); $what.focus(); return; }
        if (!/^\d{4}$/.test($y.value.trim())) { toast('Type the year, four digits.', true); $y.focus(); return; }
        if ($d.value.trim() && !$m.value) { toast('Pick the month too, or leave the day empty.', true); return; }
        $save.disabled = true;
        try { const r = await postJson(`/api/images/${person.image}/events`, { what: $what.value, year: $y.value.trim(), month: $m.value, day: $d.value.trim() });
          shut(); takeEvents(r.events); const mine = events.find((x) => x.id === r.id); if (mine) pickEvent(mine); toast(r.added ? 'Added.' : 'That event is already on the list.'); }
        catch (err) { toast(err.message, true); $save.disabled = false; }
      } }, 'Save');
      bg.append(h('div', { class: 'sheet evform' }, h('h3', {}, 'Add an Event'),
        h('label', {}, 'What happened'), $what,
        h('label', {}, 'When'), h('div', { class: 'evwhen' }, $y, $m, $d),
        h('p', { class: 'muted small', style: 'margin:8px 2px 0' }, 'Only the year is needed. With the day, the event gets its year row.'),
        $save, h('button', { type: 'button', onclick: shut }, 'Cancel')));
      document.body.append(bg); trackOverlay(bg, shut); setTimeout(() => $what.focus(), 60);
    };
    // Find More on the Web: ONE paid search for this person (the price is on the button). Only what a page states is kept.
    const $find = person && person.known ? h('button', { type: 'button', class: 'btn', onclick: async () => {
      count('rows.event_find'); $find.disabled = true; const label = [...$find.childNodes]; fill($find, 'Searching the Web…', h('small', {}, 'About half a minute. You can keep reading.'));
      try { const r = await api(`/api/images/${person.image}/events/find`, { method: 'POST' });
        takeEvents(r.events); const got = [r.added ? `${r.added} new event${r.added === 1 ? '' : 's'}` : '', r.dated ? `${r.dated} got ${r.dated === 1 ? 'its' : 'their'} day` : ''].filter(Boolean).join(', ');
        toast(`${got || 'Nothing new that a page states'}. Cost ${money(r.usd)}.`); }
      catch (err) { toast(err.message, true); }
      fill($find, ...label); $find.disabled = false;
    } }, 'Find More on the Web', h('small', {}, `About ${money(person.find_usd || 0.02)} · each one with its page`)) : null;
    const $evMore = person ? h('div', { class: 'evmore' }, h('button', { type: 'button', class: 'btn', onclick: addSheet }, '+ Add an Event'), $find) : null;
    const pickEvent = (ev) => {
      count('rows.life_event');
      const t = evDate(ev); evPick = { ...t, ev };
      year = Math.max(t.y, birthYear);
      if (t.d) date = { y: t.y, m: t.m, d: t.d };
      drawEvents(); drawPeriods(); drawYear(); drawBanner(); if ($dayWrap.open) drawDay();
      $periodsCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    const drawPeriods = () => {
      // A life: every period up to age 99. Past that (a country, a company): the twelve around the year shown.
      const n = Numeroscope.periodsThrough(birthYear, year).length, at = Math.floor((n - 1) / 12) * 12;
      const ps = year <= birthYear + 99 ? Numeroscope.periodsThrough(birthYear, birthYear + 99) : Numeroscope.destinyPeriods(birthYear, at + 12).slice(at);
      // The period shown in the rows is gold; the one today falls in says "Now". Tapping the gold one opens its words
      // (like a number on a chart: the first tap picks, the next opens); another period moves the rows there.
      const show = (p) => { year = Math.max(p.start, birthYear); drawYear(); drawPeriods(); };
      fill($periods, ...ps.map((p) => { const on = year >= p.start && year <= p.end, cur = now.y >= p.start && now.y <= p.end;
        return h('button', { type: 'button', class: `period ${on ? 'active' : ''} ${cur ? 'cur' : ''}`, onclick: () => (on ? destinySheet(p, birthYear, now.y) : show(p)) },
          cur ? h('i', { class: 'nowtag' }, 'Now') : null,
          h('b', {}, String(p.number)), h('span', {}, p.years === 1 ? String(p.start) : `${p.start}–${p.end}`), h('span', { class: 'muted' }, p.years === 1 ? `age ${p.start - birthYear}` : `age ${p.start - birthYear}–${p.end - birthYear}`)); }),
        h('p', { class: 'muted small', style: 'margin:4px 2px 0;width:100%' }, 'Tap the gold period for what it means; tap another to see its year rows.'));
    };
    const drawYear = () => {
      const r = Numeroscope.yearRows(input, year);
      $yearTitle.textContent = `Year Rows ${year}`;
      if (!r) { fill($year, h('p', { class: 'muted' }, 'Before the birth year.')); $yearNote.textContent = ''; return; }
      $yearNote.textContent = `Age ${r.formula.age} · ${r.formula.words}${r.hasName ? '' : ' · type a name to fill the life expression and pillar rows'}`;
      const isToday = (x) => year === now.y && inRow(x, now);
      const isEvent = (x) => evPick && evPick.y === year && (evPick.d ? inRow(x, evPick) : evPick.m ? inMonth(x, evPick.m) : false);
      const isDate = (x) => !evPick && year === date.y && !(date.y === now.y && date.m === now.m && date.d === now.d) && inRow(x, date);
      fill($year, rowsTable(r.rows, yearRowLabel, (x) => (isEvent(x) ? 'now evrow' : isDate(x) ? 'now daterow' : !evPick && isToday(x) ? 'now' : '')));
    };
    // Day vibrations and charts for any date: folded, opened on a tap (owner 2026-12-04: "rarely use ... adding to the confusion").
    const $dayTitle = h('div', { class: 'wlabel' }), $dayNote = h('p', { class: 'muted small ynote', style: 'padding:0 2px 6px' }), $day = h('div', {});
    const drawDay = () => {
      const r = Numeroscope.dayRows(input, date.y, date.m, date.d);
      $dayTitle.textContent = `Day Vibrations ${longDay(date)}`;
      const today = date.y === now.y && date.m === now.m && date.d === now.d;
      fill($dayNote, today ? `Now ${clock(now.minutes)} in Arizona · ` : '', r.fulfillment ? h('span', { onclick: () => meaningSheet(r.fulfillment), style: 'cursor:pointer' }, `Fulfillment number ${rowText(r.fulfillment)}`) : 'Type a name to fill the life expression row and the fulfillment number');
      fill($day, rowsTable(r.rows, (x) => span(x.from, x.until), (x) => (today && now.minutes >= x.from && now.minutes < x.until ? 'now' : '')));
    };
    const $dayWrap = h('details', { class: 'wcard fold' }, h('summary', { onclick: () => { count('rows.day_open'); setTimeout(() => { if ($dayWrap.open) drawDay(); }); } }, 'Day Vibrations'), $dayTitle, $dayNote, $day,
      h('p', { class: 'muted small', style: 'margin:8px 0 0' }, 'Arizona time. Nine periods of 2 h 40 min from midnight, as in the course book.'));
    const $date = h('input', { type: 'date', class: 'datebox', value: iso(date) });
    const pickDate = () => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec($date.value); if (!m) return null; return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) }; };
    $date.addEventListener('change', () => { const d = pickDate(); if (!d) return; count('rows.on_date'); date = d; evPick = null; if (d.y >= birthYear) year = d.y; drawEvents(); drawBanner(); drawPeriods(); drawYear(); if ($dayWrap.open) drawDay(); });
    const $dateWrap = h('details', { class: 'wcard fold' }, h('summary', {}, 'Any Date'),
      h('div', { class: 'row', style: 'gap:8px;align-items:center;flex-wrap:wrap' }, $date,
        h('button', { type: 'button', class: 'btn', onclick: () => { const d = pickDate(); if (d) dayCharts(d); } }, 'Open Its Charts ›')),
      h('p', { class: 'muted small', style: 'margin:6px 2px 0' }, 'A date also moves the destiny periods and the year rows above to it (marked Date).'));
    const name = String(input.name || '').trim();
    const $periodsCard = h('div', { class: 'wcard' }, h('div', { class: 'wlabel' }, 'Destiny Periods'), $periods);
    const $pop = h('div', { class: 'wordpop' },
      h('div', { class: 'pagetop yrtop' }, h('button', { type: 'button', class: 'btn iconbtn', 'aria-label': 'Close', onclick: close }, '‹'), h('h1', {}, name || 'Year Rows'), h('span', { class: 'muted small' }, `${e.day.sum} ${MON[e.month.sum - 1]} ${birthYear}`)),
      events.length || person ? h('div', { class: 'wcard' }, h('div', { class: 'wlabel' }, 'Life Events'), $evList, h('p', { class: 'muted small', style: 'margin:6px 2px 0' }, 'Tap one: the destiny period and the year rows below go to that moment.'), $evMore) : null,
      $evBanner,
      $periodsCard,
      h('div', { class: 'wcard' }, $yearTitle,
        h('div', { class: 'row ynav' }, h('button', { type: 'button', class: 'cbtn', 'aria-label': 'Previous year', onclick: () => { if (year > birthYear) { year--; drawYear(); drawPeriods(); } } }, '‹'), $yearNote, h('button', { type: 'button', class: 'cbtn', 'aria-label': 'Next year', onclick: () => { year++; drawYear(); drawPeriods(); } }, '›')),
        $year, h('p', { class: 'muted small', style: 'margin:8px 0 0' }, 'Tap a number for what it means; a sum also shows the two rows above it read as one number.')),
      $dateWrap, $dayWrap);
    trackOverlay($pop, close); document.body.append($pop); document.body.classList.add('noscroll'); window.addEventListener('keydown', keys);
    drawEvents(); drawPeriods(); drawYear();
    // Opened from a life event elsewhere (the chart sheet's About card): go straight to it.
    if (openAt) setTimeout(() => pickEvent(openAt), 50);
  }

  // ---------- status ----------
  routes.status = async function statusView() {
    const $body = h('div', { class: 'stack' }, h('p', { class: 'muted' }, 'Loading…'));
    render(h('div', { class: 'screen' }, pageTop('Status'), $body));
    let s;
    try { s = await api('/api/status'); } catch (err) { fill($body, h('p', { class: 'err' }, err.message)); return; }
    const $backupMsg = h('p', { class: 'muted small' }, s.last_backup ? `Last backup: ${fmtDate(s.last_backup)} (${s.last_backup_result})` : 'No backup made yet. One runs automatically every day.');
    const $missing = h('div', { class: 'filelist hidden' }, ...s.missing.map((m) => h('div', {}, m.filename, m.taken_at ? h('span', { class: 'muted' }, `  ${niceDate(m.taken_at)}`) : null)));
    fill($body, 
      h('div', { class: 'card' },
        stat('Charts with tags', s.images), stat('Screenshots uploaded', s.uploaded),
        s.archetypes ? stat('Archetype Pics', s.archetypes) : null,
        h('div', { class: 'stat' }, h('span', {}, 'Tagged but no screenshot yet'), h('b', { class: s.missing_count ? 'err' : 'ok' }, fmtN(s.missing_count))),
        stat('Distinct tags', s.tags), stat('Tags added in the app', s.added_in_app), stat('Tags removed in the app', s.removed_in_app),
        h('div', { class: 'stat' }, h('span', {}, 'Space used by screenshots'), h('b', {}, fmtBytes(s.bytes))),
        s.disk ? h('div', { class: 'stat' }, h('span', {}, 'Free space on server'), h('b', {}, fmtBytes(s.disk.free_bytes))) : null),
      s.lost_files.length ? h('div', { class: 'card' }, h('p', { class: 'err' }, `${s.lost_files.length} file(s) are recorded but missing on disk. Tell Claude about this.`), h('div', { class: 'filelist' }, ...s.lost_files.map((f) => h('div', {}, f)))) : null,
      s.missing_count ? h('div', { class: 'card stack' },
        h('button', { type: 'button', class: 'btn-block', onclick: (e) => { $missing.classList.toggle('hidden'); e.target.textContent = $missing.classList.contains('hidden') ? `Show the ${fmtN(s.missing_count)} Missing Filenames` : 'Hide the List'; } }, `Show the ${fmtN(s.missing_count)} Missing Filenames`),
        $missing, h('a', { class: 'btn btn-primary btn-block', href: '#/upload' }, 'Upload Screenshots')) : null,
      h('div', { class: 'card stack' }, h('h2', { style: 'margin-top:0' }, 'Backup'), $backupMsg,
        h('button', { type: 'button', class: 'btn-block', onclick: async (e) => { count('status.backup'); e.target.disabled = true; e.target.textContent = 'Backing up…'; try { const r = await api('/api/backup/run', { method: 'POST' }); $backupMsg.textContent = `Last backup: ${fmtDate(r.at)} (${r.result})`; toast('Backup done'); } catch (err) { toast(err.message, true); } e.target.disabled = false; e.target.textContent = 'Back Up Now'; } }, 'Back Up Now'),
        h('a', { class: 'btn btn-block', href: '/api/backup/download', download: '' }, `Download Everything (${fmtBytes(s.bytes)})`),
        h('a', { class: 'btn btn-block', href: '/api/export/tags.json', download: '' }, 'Download Tags Only')),
      s.positions ? h('div', { class: 'card stack' }, h('h2', { style: 'margin-top:0' }, 'Search by Position'),
        stat('Charts with a name and date', s.positions.with_inputs), stat('Charts with a full birth date', s.positions.with_date),
        h('div', { class: 'stat' }, h('span', {}, 'Charts not read yet'), h('b', { class: s.positions.without_inputs ? 'err' : 'ok' }, fmtN(s.positions.without_inputs))),
        s.positions.check ? h('div', { class: 'stat' }, h('span', {}, 'Your position tags that agree with the computed charts'), h('b', {}, `${fmtN(s.positions.check.agree)} of ${fmtN(s.positions.check.tags)}`)) : null,
        h('p', { class: 'muted small' }, 'A tag that disagrees usually means the name or date was misread: open the chart, tap "Wrong? Fix". Charts not read yet get their name and date the same way.'),
        h('button', { type: 'button', class: 'btn-block', onclick: async (e) => { count('status.recompute'); e.target.disabled = true; e.target.textContent = 'Recomputing…'; try { const r = await api('/api/positions/recompute', { method: 'POST' }); toast(`Recomputed ${fmtN(r.recomputed)} charts`); } catch (err) { toast(err.message, true); } e.target.disabled = false; e.target.textContent = 'Recompute Every Chart'; } }, 'Recompute Every Chart')) : null,
      s.ai ? h('div', { class: 'card stack' }, h('h2', { style: 'margin-top:0' }, 'AI Reading'),
        h('div', { class: 'stat' }, h('span', {}, 'AI key'), h('b', { class: s.ai.key_set ? 'ok' : 'err' }, s.ai.key_set ? 'Set' : 'Not set')),
        h('div', { class: 'stat' }, h('span', {}, 'Spent this month'), h('b', {}, `$${Number(s.ai.spent).toFixed(2)} of $${Number(s.ai.cap).toFixed(2)}`)),
        h('a', { class: 'btn btn-block', href: '#/ai' }, 'AI Reading Settings')) : null,
      s.usage && s.usage.length ? h('div', { class: 'card stack' }, h('h2', { style: 'margin-top:0' }, 'What You Use Most'),
        ...s.usage.slice(0, 20).map((u) => stat(USAGE_LABELS[u.name] || u.name, u.count))) : null,
      h('div', { class: 'card stack' },
        s.last_import ? h('p', { class: 'muted small' }, `Last tag import: ${fmtDate(s.last_import.imported_at)}, ${fmtN(s.last_import.images_in_file)} images in file`) : h('p', { class: 'muted small' }, 'No tag file imported yet.'),
        h('p', { class: 'muted small' }, `Chart Vault version ${s.version}, build ${s.commit}`),
        s.updates ? h('p', { class: `small ${s.updates.ok ? 'muted' : 'err'}` }, s.updates.note) : null,
        h('button', { type: 'button', class: 'btn-block', onclick: async () => { count('status.logout'); await api('/api/logout', { method: 'POST' }).catch(() => {}); showLogin(); } }, 'Log Out')));
  };

  // ---------- new version notice ----------
  // The build this page was loaded from; a different one on the server means a new version.
  let knownCommit = window.APP_VERSION && window.APP_VERSION !== '__V__' ? window.APP_VERSION : null;
  async function checkVersion() {
    try {
      const hResp = await fetch('/api/health', { credentials: 'same-origin', cache: 'no-store' });
      const hb = await hResp.json();
      if (knownCommit === null) knownCommit = hb.commit;
      else if (hb.commit !== knownCommit && !document.getElementById('newver') && !activeUpload) {
        document.body.append(h('button', { id: 'newver', type: 'button', class: 'btn-primary', onclick: () => fetch('/', { credentials: 'same-origin', cache: 'no-store' }).catch(() => {}).then(() => location.reload()) }, `Updated to build ${hb.commit}, tap to reload`));
      }
    } catch {}
  }
  setInterval(checkVersion, 15_000);
  window.addEventListener('hashchange', checkVersion);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkVersion(); });

  // ---------- coming back after a while (owner 2026-11-20) ----------
  // "I'm in somebody's whole name pyramid, I close the app, and next time I have to back out a million times to
  // get to Quick Chart." Away longer than AWAY_MS (the app hidden, or the phone closed it and brought it back):
  // the whole Back history is rewound to the step the app started on and home opens, so Quick Chart is one tap
  // and Back closes the app. Nothing typed is lost: the Quick Chart keeps its draft (quickDraft).
  const AWAY_MS = 15 * 60 * 1000;
  function seen() { try { localStorage.setItem('lastSeen', String(Date.now())); } catch {} }
  const awayTooLong = () => { try { const t = Number(localStorage.getItem('lastSeen')); return t > 0 && Date.now() - t > AWAY_MS; } catch { return false; } };
  function backToStart() {
    if (pendingBack || activeUpload) return;
    const atHome = () => (location.hash || '#/') === '#/';
    if (depth <= 0 && !overlays.length && atHome()) return;
    count('app.back_to_start');
    const land = () => { rewinding = false; closeOverlays(); markDepth(0); if (!atHome()) { replacing = true; location.replace('#/'); } };
    if (depth <= 0) { land(); return; }
    rewinding = true;
    let landed = false;
    const once = () => { if (landed) return; landed = true; window.removeEventListener('popstate', once); land(); };
    window.addEventListener('popstate', once);
    setTimeout(once, 1000); // a history shorter than it says: land where we are
    history.go(-depth);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) seen(); else if (awayTooLong()) {
    // A word shared from another app, or the icon's own menu, opens its screen a moment after the app shows: that
    // screen wins over going home (owner 2026-12-27).
    const was = location.href;
    setTimeout(() => { if (location.href === was) backToStart(); else seen(); }, 300);
  } else seen(); });
  window.addEventListener('pagehide', seen);

  // ---------- number tools (public/tools.js) ----------
  // Today, Coming Days, Number Fun, Price Tool, Relationship, Karmic Connections, My Chart: their screens
  // live in tools.js and get the plumbing here (screens, drawing, counting). A bottom sheet for a number's words.
  // A sheet of words over the screen (owner 2026-10-19: a number's words pop up from the bottom, never a new
  // screen): a grip on top, swipe down on it (or anywhere while the words are scrolled to the top) closes it,
  // so does the phone's Back and a tap outside. Returns close.
  const wordsSheet = (content) => {
    const bg = h('div', { class: 'sheet-bg', onclick: (e) => { if (e.target === bg) close(); } });
    const close = () => { bg.remove(); untrackOverlay(bg); };
    const $sheet = h('div', { class: 'sheet wsheet' }, h('div', { class: 'sheet-grip' }, h('span', {})), content, h('button', { type: 'button', onclick: close }, 'Close'));
    let startY = null, scroller = null;
    $sheet.addEventListener('pointerdown', (e) => { scroller = e.target.closest('.numsheet, .sheet'); startY = !scroller || scroller.scrollTop <= 0 ? e.clientY : null; });
    $sheet.addEventListener('pointerup', (e) => { if (startY !== null && e.clientY - startY > 60 && (!scroller || scroller.scrollTop <= 0)) close(); startY = null; });
    bg.append($sheet);
    document.body.append(bg); trackOverlay(bg, close);
    return close;
  };
  const toolsUi = window.Tools ? window.Tools.install({ lookupNumber: (n) => meaningUi && meaningUi.lookup(n), extraTools: () => (peopleUi ? [peopleUi.homeButton()] : []), routes, h, sv, fill, render, count, toast, api, go, numeroscopeSvg, singleNameSvg, openWord, rowsTable, yearRowLabel, meaningSheet, sheet: wordsSheet, overlay: trackOverlay, overlayGone: untrackOverlay, setCleanup: (fn) => { viewerCleanup = fn; } }) : null;
  if (toolsUi) Object.assign(USAGE_LABELS, toolsUi.USAGE_LABELS);
  // Reading a chart (facts, AI reading, questions) and the AI settings live in reading.js.
  // Find (public/find.js, owner 2026-12-21): the title and two tabs over Look Up and Ask, and the Answer screen.
  const findUi = window.Find ? window.Find.install({ routes, h, fill, api, toast, count, go, swap, render, drawnChart, holdButton, sizeControl, research: () => researchUi, openEvent: (img, e) => yearRowsFor(img, e) }) : null;
  if (findUi) Object.assign(USAGE_LABELS, findUi.USAGE_LABELS);
  const findTop = findUi ? findUi.top : null;
  const readingUi = window.Reading ? window.Reading.install({ routes, h, fill, api, toast, count, go, render, pageTop, sizeControl, holdButton, drawnChart, findTop }) : null;
  if (readingUi) Object.assign(USAGE_LABELS, readingUi.USAGE_LABELS);
  // Archetype lines and the Archetype Words tool (public/archetypes.js); the position sheet is the picker's rows.
  const archUi = window.Archetypes ? window.Archetypes.install({ routes, h, fill, api, toast, count, go, render, pageTop, posRows, loadCatalog, catalog: () => catalog, posLabel, numLabel, overlay: trackOverlay, overlayGone: untrackOverlay }) : null;
  if (archUi) Object.assign(USAGE_LABELS, archUi.USAGE_LABELS);
  // What a number means where it sits (public/meaning.js): a tap on a number of a drawn chart.
  // Look Up Someone (say a name, the web finds the birth name and date, the chart is drawn): lookup.js.
  lookupUi = window.Lookup ? window.Lookup.install({ routes, h, fill, api, toast, count, go, render, pageTop, drawnChart, chartPng, chartTaps, fullChart, dropPicks: (svg) => { if (picksUi && svg && svg.querySelector('.n-pick')) picksUi.clear(); }, holdButton, findTop, overlay: trackOverlay, overlayGone: untrackOverlay }) : null;
  if (lookupUi) Object.assign(USAGE_LABELS, lookupUi.USAGE_LABELS);
  // Research a Group (a category searched on the web, the charts drawn, what the group shares): research.js.
  const researchUi = window.Research ? window.Research.install({ routes, h, fill, api, toast, count, go, swap, render, pageTop, drawnChart, chartPng, holdButton, sizeControl, groupFinds, fmtN, findTop }) : null;
  if (researchUi) Object.assign(USAGE_LABELS, researchUi.USAGE_LABELS);
  peopleUi = window.People ? window.People.install({ routes, h, fill, api, count, go, render, pageTop, fmtN, openEvent: (img, ev) => yearRowsFor(img, ev) }) : null;
  if (peopleUi) Object.assign(USAGE_LABELS, peopleUi.USAGE_LABELS);
  // Search by Position: the blank chart to tap (public/positionmap.js).
  positionUi = window.PositionMap ? window.PositionMap.install({ routes, h, sv, fill, api, toast, count, go, swap, render, pageTop, fmtN, numeroscopeSvg, loadCatalog, catalog: () => catalog, numLabel, condsOf, condsQuery, positionHash, leaveFlow, afterOverlayClosed, showPositionResults, takePositionReturn, overlay: trackOverlay, overlayGone: untrackOverlay }) : null;
  if (positionUi) Object.assign(USAGE_LABELS, positionUi.USAGE_LABELS);
  meaningUi = window.Meaning ? window.Meaning.install({ h, fill, api, count, go, positionHash, overlay: trackOverlay, overlayGone: untrackOverlay }) : null;
  picksUi = window.Picks && meaningUi ? window.Picks.install({ h, sv, api, count, toast, comboCard: meaningUi.comboCard, subScreen: meaningUi.subScreen, askPanel: meaningUi.askPanel, wordsBody: meaningUi.wordsBody, openDoc: meaningUi.openDoc, cardWrite: meaningUi.cardWrite, howMade: meaningUi.howMade, pillOf: meaningUi.pillOf, openNumber: meaningUi.open, numberOf: meaningUi.fromEl }) : null;
  if (picksUi) Object.assign(USAGE_LABELS, picksUi.USAGE_LABELS);

  // ---------- a word handed over by the phone (owner 2026-12-27) ----------
  // Highlight a word in any app, Share, Chart Vault (manifest share_target: /?shared=...), or copy it and press and
  // hold the app icon, "Chart What I Copied" (/?paste=1). It lands in the Quick Chart's name box, the date empty.
  const handed = new URLSearchParams(location.search);
  const isShare = ['shared', 'shared_title', 'shared_url'].some((k) => handed.has(k)), isPaste = handed.has('paste');
  const chartWord = (text, title) => {
    const w = NumberTools.sharedWord(text, title);
    if (!w.name) return false;
    try { localStorage.setItem('quickDraft', JSON.stringify({ day: '', month: '', year: '', name: w.name, person: null })); } catch {}
    if (w.cut) toast('That was long: only the first words were charted.', true);
    return true;
  };
  let shareFailed = false;
  if (isShare || isPaste) {
    history.replaceState(history.state, '', '/#/quick');
    if (isShare) shareFailed = !chartWord(handed.get('shared'), handed.get('shared_title'));
  }
  async function pasteCopied() {
    count('quick.copied');
    try {
      // The phone only lets a page that is in front read the clipboard; a page just opened may not be yet.
      if (!document.hasFocus()) await new Promise((res) => { window.addEventListener('focus', res, { once: true }); setTimeout(res, 1500); });
      const text = await navigator.clipboard.readText();
      if (location.hash !== '#/quick') return;
      if (!chartWord(text)) { toast('Nothing to chart: no words were copied.', true); return; }
      route();
    } catch { toast('The phone did not let the app read what you copied. Press and hold the name box and tap Paste.', true); }
  }

  // ---------- start ----------
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js?v=' + (window.APP_VERSION || '0'), { updateViaCache: 'none' }).catch(() => {});
  (async () => {
    try {
      const me = await (window.ME || fetch('/api/me', { credentials: 'same-origin' }).then((r) => r.json()));
      if (!me.loggedIn) return showLogin();
      const wasAway = awayTooLong();
      route(); checkVersion();
      if (isShare) { count('quick.shared'); if (shareFailed) toast('Nothing to chart: no words came with that share.', true); }
      else if (isPaste) pasteCopied();
      else if (wasAway) backToStart();
    } catch { render(h('div', { class: 'screen center' }, h('p', { class: 'err' }, 'Cannot reach the server. Check your connection and reload.'))); }
  })();
})();
