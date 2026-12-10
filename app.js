/* CSE 2231 final prep: vanilla JS, no build step. */
'use strict';

/* ============================================================
   Storage (every localStorage call is wrapped)
   ============================================================ */
const store = {
  get(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw == null ? fallback : JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* blocked or full */ }
  },
  remove(key) {
    try { localStorage.removeItem(key); } catch (e) { /* blocked */ }
  },
};

const KEY = {
  settings: 'cse2231.settings',
  progress: (p) => 'cse2231.progress.' + p,
  run: 'cse2231.run',
  timer: 'cse2231.timer',
  theme: 'cse2231.theme',
  panel: 'cse2231.guidePanel',
  lastQ: 'cse2231.lastQ',
};
const APP_ID = 'cse2231-final-prep';
const DEFAULT_NAMES = ['Mustafa', 'Friend'];
const LETTERS = 'ABCDEFGH';
const WIDE = '(min-width: 1280px)';
const STATUS_LABEL = { none: 'not started', started: 'in progress', done: 'done', shaky: 'shaky', missed: 'missed' };

/* ============================================================
   State
   ============================================================ */
const D = { exam: null, plan: null, qs: [], byId: {}, order: [], parts: [], sections: [], bySection: {}, guideIntro: '' };

function asObject(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
let settings = loadSettings();
const progress = [asObject(store.get(KEY.progress(0), {})), asObject(store.get(KEY.progress(1), {}))];
let run = store.get(KEY.run, null);
let timer = store.get(KEY.timer, null);
const ui = {
  view: 'home', qid: store.get(KEY.lastQ, null), slug: null, filter: 'all',
  drawer: false, menu: false, tutorFor: null, confirm: null, modal: null,
  panel: store.get(KEY.panel, true) !== false, escTab: false,
};

function loadSettings() {
  const s = store.get(KEY.settings, null);
  if (!s || !Array.isArray(s.names)) return null;
  return { names: [s.names[0] || DEFAULT_NAMES[0], s.names[1] || DEFAULT_NAMES[1]], active: s.active === 1 ? 1 : 0, pair: s.pair !== false };
}
function saveSettings() { store.set(KEY.settings, settings); }
function saveProgress(p) { store.set(KEY.progress(p), progress[p]); }

/* ============================================================
   Small helpers
   ============================================================ */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC[c]); }
function plain(html) { const d = document.createElement('div'); d.innerHTML = html; return d.textContent.replace(/\s+/g, ' ').trim(); }
function slugify(s) { return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); }
function norm(s) { return String(s == null ? '' : s).trim().toLowerCase().replace(/\s+/g, ''); }
function clamp(n, lo, hi) { return Math.min(hi, Math.max(lo, n)); }
function nameOf(p) { return (settings && settings.names[p]) || DEFAULT_NAMES[p]; }
function peopleShown() { return settings.pair ? [0, 1] : [settings.active]; }
function cur() { return D.byId[ui.qid] || D.qs[0]; }
function hrs(min) { const h = Math.floor(min / 60), m = min % 60; return h ? `${h} h${m ? ' ' + m + ' min' : ''}` : `${m} min`; }
function compactIds(ids) { return ids.length > 6 ? `${ids[0]}–${ids[ids.length - 1]}` : ids.join(', '); }
function fmtTime(ms) {
  const s = Math.ceil(ms / 1000), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0');
}

/* ============================================================
   Progress model
   Entry: { choice, text, blanks[], locked, revealed, rubric[], override, flag, t }
   ============================================================ */
function ent(p, id) { return progress[p][id] || {}; }
function patch(p, id, obj) {
  progress[p][id] = Object.assign({}, ent(p, id), obj, { t: Date.now() });
  saveProgress(p);
}
function viewRevealed(id) {
  return settings.pair ? !!(ent(0, id).revealed && ent(1, id).revealed) : !!ent(settings.active, id).revealed;
}
function revealFor(ps, id) { ps.forEach((p) => patch(p, id, { locked: true, revealed: true })); }
function lockIn(p, id) {
  patch(p, id, { locked: true });
  if (!settings.pair) revealFor([p], id);
  else if (ent(0, id).locked && ent(1, id).locked) revealFor([0, 1], id);
}
function blankChecks(p, q) {
  const vals = ent(p, q.id).blanks || [];
  return q.blanks.map((b, i) => b.accept.some((a) => norm(a) === norm(vals[i])));
}
function autoScore(p, q) {
  const e = ent(p, q.id);
  if (q.type === 'mc') return e.choice === q.answerIndex ? q.points : 0;
  const r = e.rubric || [];
  const n = q.rubric.length;
  const checked = q.rubric.filter((_, i) => r[i]).length;
  return n ? Math.round((q.points * checked) / n) : 0;
}
function score(p, q) {
  const e = ent(p, q.id);
  if (!e.revealed) return null;
  if (q.type === 'written' && Number.isFinite(e.override)) return clamp(e.override, 0, q.points);
  return autoScore(p, q);
}
function autoMissed(p, q) {
  const s = score(p, q);
  return s == null ? false : s < 0.7 * q.points || blankChecks(p, q).some((ok) => !ok);
}
function hasInput(e) {
  return e.choice != null || !!(e.text && e.text.trim()) || (e.blanks || []).some((v) => v && v.trim()) || !!e.locked;
}
function status(p, q) {
  const e = ent(p, q.id);
  if (e.flag === 'got') return 'done';
  if (e.flag === 'shaky' || e.flag === 'missed') return e.flag;
  if (e.revealed) return autoMissed(p, q) ? 'missed' : 'done';
  return hasInput(e) ? 'started' : 'none';
}
function finished(p, q) { return ['done', 'shaky', 'missed'].includes(status(p, q)); }
function matchesFilter(q) {
  if (ui.filter === 'all') return true;
  const ss = peopleShown().map((p) => status(p, q));
  if (ui.filter === 'none') return ss.some((s) => s === 'none' || s === 'started');
  return ss.includes(ui.filter);
}
function redoIds() {
  return D.order.filter((id) => [0, 1].some((p) => ['missed', 'shaky'].includes(status(p, D.byId[id]))));
}

/* ============================================================
   Navigation
   ============================================================ */
function navList() {
  if (run && run.ids.includes(ui.qid)) return run.ids;
  const filtered = D.order.filter((id) => matchesFilter(D.byId[id]));
  return filtered.includes(ui.qid) ? filtered : D.order;
}
function prevId() { const l = navList(); return l[l.indexOf(ui.qid) - 1] || null; }
function nextId() { const l = navList(); const i = l.indexOf(ui.qid); return i >= 0 ? l[i + 1] || null : null; }

function parseHash() {
  let h = '';
  try { h = decodeURIComponent(location.hash.slice(1)); } catch (e) { h = ''; }
  if (!h || h === 'home') return { view: 'home' };
  if (h === 'scores' || h === 'people' || h === 'guide') return { view: h };
  if (h.startsWith('guide/')) return { view: 'guide', slug: h.slice(6) };
  const id = h.toUpperCase();
  if (D.byId[id]) return { view: 'q', qid: id };
  return { view: 'home' };
}
function go(hash) {
  if (location.hash === '#' + hash) route();
  else location.hash = hash;
}
function route() {
  const r = parseHash();
  if (!settings) {
    ui.view = 'people';
  } else {
    ui.view = r.view;
    ui.slug = r.slug || null;
    if (r.qid) { ui.qid = r.qid; store.set(KEY.lastQ, r.qid); }
  }
  if (!D.byId[ui.qid]) ui.qid = D.order[0];
  ui.drawer = false; ui.menu = false; ui.confirm = null; ui.tutorFor = null;
  render({ routed: true });
}

/* ============================================================
   Rendering
   ============================================================ */
const VIEWS = { home: viewHome, q: viewQuestion, guide: viewGuide, scores: viewScores, people: viewPeople };

function render(opts = {}) {
  const focus = saveFocus();
  const keep = opts.routed ? null : { y: window.scrollY, sb: scrollOf('#sidebar'), gp: scrollOf('#gpanel') };
  renderHeader();
  $('#app').innerHTML = VIEWS[ui.view]();
  $('#modal-root').innerHTML = modalHtml();
  $$('textarea[data-in="text"]').forEach(autogrow);
  if (keep) {
    window.scrollTo(0, keep.y);
    setScroll('#sidebar', keep.sb);
    setScroll('#gpanel', keep.gp);
  } else {
    afterRoute();
  }
  restoreFocus(focus);
  focusModal();
  updateTutorContext();
  document.title = pageTitle();
}
function scrollOf(sel) { const el = $(sel); return el ? el.scrollTop : null; }
function setScroll(sel, v) { const el = $(sel); if (el && v != null) el.scrollTop = v; }
function afterRoute() {
  if (ui.view === 'guide' && ui.slug) {
    const el = document.getElementById('g-' + ui.slug);
    if (el) { el.scrollIntoView(); return; }
  }
  window.scrollTo(0, 0);
  const sb = $('#sidebar'), item = $('.sq.cur');
  if (sb && item) sb.scrollTop = Math.max(0, item.offsetTop - sb.clientHeight / 2);
}
function saveFocus() {
  const a = document.activeElement;
  if (!a || !a.dataset || !a.dataset.k) return null;
  let s = null, e = null;
  try { s = a.selectionStart; e = a.selectionEnd; } catch (err) { /* not a text field */ }
  return { k: a.dataset.k, s, e };
}
function restoreFocus(f) {
  if (!f) return;
  const el = document.querySelector(`[data-k="${f.k}"]`);
  if (!el || el.disabled) return;
  el.focus({ preventScroll: true });
  try { if (f.s != null && el.setSelectionRange) el.setSelectionRange(f.s, f.e); } catch (err) { /* number inputs */ }
}
function focusModal() {
  const m = $('.modal');
  if (m && !m.contains(document.activeElement)) { const b = $('.modal button'); if (b) b.focus(); }
}
function pageTitle() {
  if (ui.view === 'q') return `${cur().id} · CSE 2231 final prep`;
  const names = { home: 'Study plan', guide: 'Study guide', scores: 'Scoreboard', people: 'People and data' };
  return `${names[ui.view] || ''} · CSE 2231 final prep`;
}
function autogrow(ta) {
  ta.style.height = 'auto';
  ta.style.height = ta.scrollHeight + 2 + 'px';
}
function refreshSidebar() { const sb = $('#sidebar'); if (sb) { const y = sb.scrollTop; sb.innerHTML = sidebarHtml(); sb.scrollTop = y; } }

/* ---------- header ---------- */
function renderHeader() {
  const qHref = '#' + (ui.qid || D.order[0] || '');
  const tabs = [['home', 'Plan', '#home'], ['q', 'Questions', qHref], ['guide', 'Guide', '#guide'], ['scores', 'Scores', '#scores']];
  const links = tabs.map(([v, label, href]) => `<a href="${href}"${ui.view === v ? ' aria-current="page"' : ''}>${label}</a>`).join('');
  const who = settings ? `
      <div class="segs" role="group" aria-label="Active person">${[0, 1].map((p) => `<button type="button" class="seg${settings.active === p ? ' on' : ''}" data-act="person" data-p="${p}" aria-pressed="${settings.active === p}">${esc(nameOf(p))}</button>`).join('')}</div>
      <button type="button" class="chip pair-chip${settings.pair ? ' on' : ''}" data-act="pair" aria-pressed="${settings.pair}" title="Pair mode: two answer boxes per question">Pair</button>` : '';
  $('#top').innerHTML = `
  <div class="hdr">
    <a class="brand" href="#home"><span class="mark">2231</span><span>Final prep</span></a>
    ${settings ? `<nav class="tabs" aria-label="Main">${links}</nav>` : ''}
    <div class="tools">
      ${timerHtml()}
      ${who}
      <button type="button" class="icon" data-act="theme" aria-label="Theme: ${themePref()}. Change theme" title="Theme: ${themePref()}">${{ auto: '◐', light: '☀', dark: '☾' }[themePref()]}</button>
      ${settings ? '<a class="icon" href="#people" aria-label="People and data" title="People and data">⚙</a>' : ''}
    </div>
  </div>`;
}
function timerHtml() {
  if (!timer) return '';
  const paused = !timer.endAt;
  const label = timer.kind === 'break' ? 'Break' : 'S' + timer.session;
  return `<div class="timer ${timer.kind}" role="timer" aria-label="${timer.kind === 'break' ? 'Break' : 'Session ' + timer.session} time left">
    <span class="tlabel">${label}</span><span id="timer-text" class="ttext">${fmtTime(timerLeft())}</span>
    <button type="button" class="icon sm" data-act="${paused ? 'timer-resume' : 'timer-pause'}" aria-label="${paused ? 'Resume' : 'Pause'} timer" title="${paused ? 'Resume' : 'Pause'}">${paused ? '▶' : '❚❚'}</button>
    <button type="button" class="icon sm" data-act="timer-stop" aria-label="Stop timer" title="Stop">■</button>
  </div>`;
}

/* ---------- plan (home) ---------- */
function viewHome() {
  const work = D.plan.sessions.reduce((a, s) => a + s.minutes, 0);
  return `<div class="page">
    <header class="pagehead">
      <p class="kicker">CSE 2231 · Software II · Final exam</p>
      <h1>Study plan</h1>
      <p class="lede">${D.plan.sessions.length} sessions, about ${hrs(work)} of work plus ${D.plan.breakMinutesBetweenSessions}-minute breaks. Write every answer on paper or in the box before you reveal it, since the exam is on paper.</p>
      ${runBanner()}
    </header>
    <ol class="sessions">${D.plan.sessions.map(sessionCard).join('')}</ol>
  </div>`;
}
function runBanner() {
  if (!run) return '';
  return `<div class="banner"><p>You're in <strong>Session ${run.session}</strong>.</p>
    <button type="button" class="btn primary" data-act="session-resume">Resume</button>
    <button type="button" class="btn" data-act="session-exit">End session</button></div>`;
}
function sessionCard(s) {
  const redo = !s.questionIds.length;
  const ids = redo ? redoIds() : s.questionIds;
  const active = run && run.session === s.session;
  const meta = redo ? `${s.minutes} min · ${ids.length} question${ids.length === 1 ? '' : 's'} marked missed or shaky right now`
    : `${s.minutes} min · ${ids.length} question${ids.length === 1 ? '' : 's'}: ${compactIds(ids)}`;
  const bars = redo ? '' : `<ul class="sprog">${[0, 1].map((p) => {
    const n = ids.filter((id) => finished(p, D.byId[id])).length;
    return `<li><span class="who">${esc(nameOf(p))}</span><div class="bar${n === ids.length ? ' ok' : ''}" role="img" aria-label="${esc(nameOf(p))}: ${n} of ${ids.length} done"><span style="width:${(100 * n / ids.length).toFixed(1)}%"></span></div><span>${n}/${ids.length}</span></li>`;
  }).join('')}</ul>`;
  const btns = active
    ? `<button type="button" class="btn primary" data-act="session-resume">Resume</button><button type="button" class="btn" data-act="session-start" data-n="${s.session}">Restart timer</button>`
    : `<button type="button" class="btn${run ? '' : ' primary'}" data-act="session-start" data-n="${s.session}"${redo && !ids.length ? ' disabled' : ''}>Start</button>`;
  return `<li class="session${active ? ' current' : ''}">
    <div class="snum" aria-hidden="true">${s.session}</div>
    <div><h2>${esc(s.title)}</h2><p class="meta">${meta}</p><p class="note">${esc(s.note)}</p>${bars}</div>
    <div class="sact">${btns}</div>
  </li>`;
}

/* ---------- question view ---------- */
function viewQuestion() {
  const q = cur();
  return `<div class="layout${ui.panel ? ' with-panel' : ''}">
    <aside class="sidebar${ui.drawer ? ' open' : ''}" id="sidebar" aria-label="Question list">${sidebarHtml()}</aside>
    <main class="qmain" id="main">
      <button type="button" class="btn drawer-btn" data-act="drawer" aria-expanded="${ui.drawer}" aria-controls="sidebar">${ui.drawer ? 'Hide' : 'Show'} question list</button>
      ${runStrip(q)}
      ${questionHtml(q)}
    </main>
    ${ui.panel ? panelHtml(q) : ''}
  </div>`;
}
function sidebarHtml() {
  const filters = [['all', 'All'], ['none', 'Not started'], ['missed', 'Missed'], ['shaky', 'Shaky']];
  const chips = filters.map(([f, l]) => `<button type="button" class="chip${ui.filter === f ? ' on' : ''}" data-act="filter" data-f="${f}" aria-pressed="${ui.filter === f}">${l}</button>`).join('');
  const legend = `<p class="legend" aria-hidden="true">${settings.pair ? `<span>Dots: ${esc(nameOf(0))}, then ${esc(nameOf(1))}</span>` : ''}<span><i class="dot"></i>new</span><span><i class="dot done"></i>done</span><span><i class="dot shaky"></i>shaky</span><span><i class="dot missed"></i>missed</span></p>`;
  const parts = D.parts.map((part) => {
    const qs = D.qs.filter((q) => q.part === part.id && matchesFilter(q));
    if (!qs.length) return '';
    return `<div class="spart"><h3>${part.id}. ${esc(part.title)}</h3><ul>${qs.map(sideItem).join('')}</ul></div>`;
  }).join('');
  return `<div class="filters" role="group" aria-label="Filter questions">${chips}</div>${legend}${parts || '<p class="empty">Nothing matches this filter.</p>'}`;
}
function sideItem(q) {
  const isCur = q.id === ui.qid;
  const inRun = run && run.ids.includes(q.id);
  const dots = peopleShown().map((p) => {
    const s = status(p, q);
    return `<span class="dot ${s}" title="${esc(nameOf(p))}: ${STATUS_LABEL[s]}"></span>`;
  }).join('');
  const sr = peopleShown().map((p) => `${nameOf(p)}: ${STATUS_LABEL[status(p, q)]}`).join(', ');
  return `<li><a href="#${q.id}" class="sq${isCur ? ' cur' : ''}${inRun ? ' inrun' : ''}"${isCur ? ' aria-current="true"' : ''}>
    <span class="sid">${q.id}</span><span class="stitle">${esc(q.type === 'mc' ? q.topic : q.title)}</span>
    <span class="dots" aria-hidden="true">${dots}</span><span class="sr-only">${esc(sr)}</span></a></li>`;
}
function runStrip(q) {
  if (!run) return '';
  const i = run.ids.indexOf(q.id);
  if (i < 0) {
    return `<div class="runstrip"><span>Session ${run.session} is running. This question isn't in it.</span><button type="button" class="btn sm" data-act="session-resume">Back to session</button></div>`;
  }
  const done = run.ids.filter((id) => peopleShown().every((p) => finished(p, D.byId[id]))).length;
  return `<div class="runstrip"><span><strong>Session ${run.session}</strong> · question ${i + 1} of ${run.ids.length}</span>
    <div class="bar" role="img" aria-label="${done} of ${run.ids.length} finished"><span style="width:${(100 * done / run.ids.length).toFixed(1)}%"></span></div>
    <button type="button" class="link" data-act="session-exit">Leave session</button></div>`;
}
function questionHtml(q) {
  const part = D.parts.find((p) => p.id === q.part) || { id: q.part, title: '' };
  const revealed = viewRevealed(q.id);
  const ps = peopleShown();
  const pairCls = ps.length > 1 ? ' pair' : '';
  const sect = D.bySection[q.guideSection];
  const next = nextId(), prev = prevId();
  const inRun = run && run.ids.includes(q.id);
  const nextBtn = next ? `<button type="button" class="btn primary" data-act="next" data-k="next">Next →</button>`
    : inRun ? `<button type="button" class="btn primary" data-act="session-finish" data-k="next">Finish session</button>`
      : `<button type="button" class="btn" disabled>Next →</button>`;
  return `<article class="question" aria-labelledby="qh">
    <div class="qtop">
      <p class="qmeta"><span class="qid">${q.id}</span>Part ${part.id}: ${esc(part.title)} · ${q.points} pts · about ${q.minutes} min · ${D.order.indexOf(q.id) + 1} of ${D.order.length}</p>
      <div class="qtop-actions">${ui.panel || !sect ? '' : '<button type="button" class="btn ghost wide-only" data-act="panel-toggle">Show guide panel</button>'}${tutorBtn()}</div>
    </div>
    <h1 id="qh">${q.type === 'mc' ? 'Question ' + q.id : esc(q.title)}</h1>
    <p class="topic">${esc(q.topic)}</p>
    <div class="prose prompt">${q.promptHtml}</div>
    ${q.type === 'mc' ? optionsHtml(q, revealed) : ''}
    <div class="cols${pairCls}">${ps.map((p) => personCol(p, q, revealed)).join('')}</div>
    ${revealed ? keyHtml(q) : revealBar(q)}
    ${revealed && q.type === 'written' ? `<h2 class="sub">Grade yourself against the checklist</h2><div class="cols${pairCls}">${ps.map((p) => gradeCol(p, q)).join('')}</div>` : ''}
    <footer class="qfoot">
      <button type="button" class="btn" data-act="prev" data-k="prev"${prev ? '' : ' disabled'}>← Previous</button>
      <div class="mid">
        <a class="btn ghost" href="#guide${sect ? '/' + sect.slug : ''}" data-act="guide-link">Open study guide section</a>
        ${revealed ? retryHtml() : ''}
      </div>
      ${nextBtn}
    </footer>
  </article>`;
}
function optionsHtml(q, revealed) {
  const solo = !settings.pair;
  const items = q.options.map((o, i) => {
    const pickers = peopleShown().filter((p) => ent(p, q.id).choice === i);
    let cls = '';
    if (revealed) cls = i === q.answerIndex ? 'right' : pickers.length ? 'wrong' : '';
    else if (pickers.length) cls = 'picked';
    const tags = [];
    if (settings.pair) pickers.forEach((p) => tags.push(`<span class="badge">${esc(nameOf(p))}</span>`));
    if (revealed && i === q.answerIndex) tags.push('<span class="badge okb">Correct</span>');
    const inner = `<span class="letter">${LETTERS[i]}</span><span class="otext">${o}</span><span class="tags">${tags.join('')}</span>`;
    if (solo) {
      const p = settings.active;
      return `<li><button type="button" class="opt ${cls}" data-act="mc-pick" data-p="${p}" data-i="${i}" data-k="opt-${i}" aria-pressed="${pickers.length > 0}"${revealed ? ' disabled' : ''}>${inner}</button></li>`;
    }
    return `<li><div class="opt ${cls}">${inner}</div></li>`;
  }).join('');
  return `<ol class="opts">${items}</ol>`;
}
function statusPill(p, q) {
  const s = status(p, q), e = ent(p, q.id);
  let label = STATUS_LABEL[s];
  if (s === 'started') label = e.locked ? 'locked in' : 'working';
  const sc = viewRevealed(q.id) ? score(p, q) : null;
  return `<span class="pill ${s}">${label[0].toUpperCase() + label.slice(1)}${sc != null ? ` · ${sc}/${q.points}` : ''}</span>`;
}
function personCol(p, q, revealed) {
  const e = ent(p, q.id);
  const name = esc(nameOf(p));
  let body = '';
  if (q.type === 'mc') {
    if (settings.pair) {
      body += `<div class="letters" role="group" aria-label="${name}'s answer">${q.options.map((_, i) => {
        let cls = e.choice === i ? ' on' : '';
        if (revealed) cls = i === q.answerIndex ? ' right' : e.choice === i ? ' wrong' : '';
        return `<button type="button" class="lbtn${cls}" data-act="mc-pick" data-p="${p}" data-i="${i}" data-k="l-${p}-${i}" aria-pressed="${e.choice === i}" aria-label="${name}: option ${LETTERS[i]}"${revealed ? ' disabled' : ''}>${LETTERS[i]}</button>`;
      }).join('')}</div>`;
    }
    if (revealed) body += mcResult(p, q);
    else if (e.choice != null) body += `<p class="hint">Locked in ${LETTERS[e.choice]}. You can still change it until the answer shows.</p>`;
    else body += `<p class="hint">${settings.pair ? 'Pick a letter to lock it in.' : 'Click an option to lock it in.'}</p>`;
  } else {
    const ro = !!e.locked && !revealed;
    body += `<label class="sr-only" for="ta-${p}">${name}'s answer</label>
      <textarea id="ta-${p}" class="code" data-in="text" data-p="${p}" data-k="ta-${p}" spellcheck="false" autocapitalize="off" autocomplete="off"${ro ? ' readonly' : ''} placeholder="Write your answer here. Tab inserts 4 spaces; press Esc, then Tab, to leave the box.">${esc(e.text || '')}</textarea>`;
    if (q.blanks.length) body += blanksHtml(p, q, e, revealed, ro);
    if (!revealed) {
      body += e.locked
        ? `<div class="row"><span class="hint">Locked in.</span><button type="button" class="btn sm" data-act="unlock" data-p="${p}" data-k="unlock-${p}">Change answer</button></div>`
        : `<div class="row"><button type="button" class="btn primary" data-act="lock" data-p="${p}" data-k="lock-${p}">Lock in</button></div>`;
    }
  }
  body += flagsHtml(p, q);
  return `<section class="col" aria-label="${name}"><div class="colhead"><h2>${name}</h2>${statusPill(p, q)}</div>${body}</section>`;
}
function mcResult(p, q) {
  const e = ent(p, q.id);
  if (e.choice == null) return '<p class="result bad">No answer · 0/3</p>';
  const right = e.choice === q.answerIndex;
  return `<p class="result ${right ? 'ok' : 'bad'}">${right ? '✓ Right' : '✗ Picked ' + LETTERS[e.choice]} · ${right ? q.points : 0}/${q.points}</p>`;
}
function blanksHtml(p, q, e, revealed, ro) {
  const checks = revealed ? blankChecks(p, q) : [];
  const rows = q.blanks.map((b, i) => {
    const id = `b-${p}-${i}`;
    const v = (e.blanks || [])[i] || '';
    const mark = revealed ? (checks[i] ? '<span class="bmark ok" role="img" aria-label="correct">✓</span>' : '<span class="bmark bad" role="img" aria-label="wrong">✗</span>') : '';
    const expect = revealed && !checks[i] ? `<span class="expect">Key: <code>${esc(b.accept[0])}</code></span>` : '';
    return `<div class="blank"><label for="${id}">${esc(b.label)}</label>
      <div class="binput"><input id="${id}" type="text" data-in="blank" data-p="${p}" data-i="${i}" data-k="${id}" value="${esc(v)}" autocomplete="off" autocapitalize="off" spellcheck="false"${ro ? ' readonly' : ''}>${mark}</div>${expect}</div>`;
  }).join('');
  return `<div class="blanks"><h3>Short answers ${revealed ? '' : '<span class="hint">(checked when the answer shows)</span>'}</h3>${rows}</div>`;
}
function flagsHtml(p, q) {
  const f = ent(p, q.id).flag || null;
  const opts = [['got', 'Got it'], ['shaky', 'Shaky'], ['missed', 'Missed']];
  return `<div class="flags" role="group" aria-label="Mark this question for ${esc(nameOf(p))}">${opts.map(([v, l]) => `<button type="button" class="flag ${v}${f === v ? ' on' : ''}" data-act="flag" data-p="${p}" data-f="${v}" data-k="f-${p}-${v}" aria-pressed="${f === v}">${l}</button>`).join('')}</div>`;
}
function revealBar(q) {
  if (settings.pair) {
    const waiting = [0, 1].filter((p) => !ent(p, q.id).locked).map((p) => esc(nameOf(p)));
    const msg = waiting.length ? `The answer shows once you both lock in. Waiting on ${waiting.join(' and ')}.` : 'You both locked in.';
    return `<div class="revealbar"><p>${msg}</p><button type="button" class="btn" data-act="reveal" data-k="reveal">${waiting.length ? 'Reveal anyway' : 'Show answer'}</button></div>`;
  }
  return `<div class="revealbar"><p>${q.type === 'mc' ? 'Pick an option to see the answer.' : 'Lock in to see the answer.'}</p><button type="button" class="btn" data-act="reveal" data-k="reveal">Show answer anyway</button></div>`;
}
function keyHtml(q) {
  if (q.type === 'mc') {
    return `<section class="key"><h2>Answer: ${LETTERS[q.answerIndex]}</h2><div class="prose">${q.options[q.answerIndex]}</div><div class="prose expl">${q.explanationHtml}</div></section>`;
  }
  return `<section class="key"><h2>Answer key</h2><div class="prose">${q.answerHtml}</div></section>`;
}
function gradeCol(p, q) {
  const e = ent(p, q.id);
  const r = e.rubric || [];
  const auto = autoScore(p, q);
  const hasOv = Number.isFinite(e.override);
  const missed = autoMissed(p, q);
  const items = q.rubric.map((item, i) => `<li><label><input type="checkbox" data-in="rubric" data-p="${p}" data-i="${i}" data-k="r-${p}-${i}"${r[i] ? ' checked' : ''}><span>${esc(item)}</span></label></li>`).join('');
  return `<section class="col grade" aria-label="${esc(nameOf(p))}'s grade">
    <div class="colhead"><h3>${esc(nameOf(p))}</h3><span class="score ${missed ? 'bad' : 'ok'}">${score(p, q)} / ${q.points}</span></div>
    <ul class="rubric">${items}</ul>
    <div class="override">
      <label for="ov-${p}">Override score</label>
      <input id="ov-${p}" type="number" inputmode="numeric" min="0" max="${q.points}" step="1" data-in="override" data-p="${p}" data-k="ov-${p}" value="${hasOv ? e.override : ''}" placeholder="${auto}">
      <span class="hint">From the checklist: ${auto} of ${q.points}.${hasOv ? ` <button type="button" class="link" data-act="clear-override" data-p="${p}">Use checklist score</button>` : ''}</span>
    </div>
    ${missed ? `<p class="hint bad">Counts as missed${e.flag ? ' (but your flag wins)' : ''}: under 70% of the points, or a short answer is wrong.</p>` : ''}
  </section>`;
}
function retryHtml() {
  if (ui.confirm === 'retry') {
    return `<span class="confirm"><span>Clear ${settings.pair ? 'both answers' : 'your answer'} and try again?</span>
      <button type="button" class="btn sm danger" data-act="retry-yes">Clear</button><button type="button" class="btn sm" data-act="confirm-no" data-k="retry">Cancel</button></span>`;
  }
  return '<button type="button" class="btn ghost" data-act="retry" data-k="retry">Try again</button>';
}
function tutorBtn() {
  const forP = ui.tutorFor != null ? ui.tutorFor : settings.active;
  const modes = [['hint', 'Hint', 'One nudge, no answer'], ['check', 'Check my answer', 'Grades it against the key'], ['explain', 'Explain', 'Walks through the answer'], ['similar', 'Similar question', 'A fresh question on the same idea']];
  const who = settings.pair ? `<div class="tm-who"><span>Ask as</span><div class="segs" role="group" aria-label="Ask as">${[0, 1].map((p) => `<button type="button" class="seg${forP === p ? ' on' : ''}" data-act="tutor-for" data-p="${p}" aria-pressed="${forP === p}">${esc(nameOf(p))}</button>`).join('')}</div></div>` : '';
  const menu = ui.menu ? `<div class="tmenu" role="menu" aria-label="Tutor mode">${who}${modes.map(([m, l, d]) => `<button type="button" role="menuitem" data-act="tutor" data-mode="${m}" data-k="tm-${m}"><strong>${l}</strong><span>${d}</span></button>`).join('')}</div>` : '';
  return `<div class="tmenu-wrap"><button type="button" class="btn tutor" data-act="tutor-menu" data-k="tutor-btn" aria-haspopup="menu" aria-expanded="${ui.menu}">Ask tutor ▾</button>${menu}</div>`;
}
function panelHtml(q) {
  const s = D.bySection[q.guideSection];
  return `<aside class="gpanel" id="gpanel" aria-label="Study guide section" tabindex="-1">
    <div class="gphead"><p class="kicker">Study guide</p><div>
      ${s ? `<a class="btn sm" href="#guide/${s.slug}">Full view</a>` : ''}
      <button type="button" class="btn sm" data-act="panel-toggle">Hide</button></div></div>
    <div class="prose guide">${s ? s.html : '<p>No matching section.</p>'}</div>
  </aside>`;
}

/* ---------- guide view ---------- */
function viewGuide() {
  const open = window.matchMedia('(min-width: 901px)').matches ? ' open' : '';
  const toc = D.sections.map((s) => `<li><a href="#guide/${s.slug}"${ui.slug === s.slug ? ' aria-current="true"' : ''}>${esc(s.title)}</a></li>`).join('');
  const back = ui.qid ? `<a class="btn" href="#${ui.qid}">← Back to ${ui.qid}</a>` : '';
  return `<div class="guide-layout">
    <nav class="toc" aria-label="Study guide contents"><details${open}><summary>Contents</summary><ol>${toc}</ol></details>${back}</nav>
    <main class="guide-main prose guide" id="main">${D.guideIntro}${D.sections.map((s) => `<section class="gsec" id="g-${s.slug}">${s.html}</section>`).join('')}</main>
  </div>`;
}

/* ---------- scoreboard ---------- */
function viewScores() {
  return `<div class="page">
    <header class="pagehead"><p class="kicker">Results</p><h1>Scoreboard</h1>
    <p class="lede">Points from revealed questions, out of ${D.exam.totalPoints}. Written questions use your checklist score or your override.</p></header>
    <div class="scards">${[0, 1].map(scoreCard).join('')}</div>
  </div>`;
}
function scoreCard(p) {
  let earned = 0, revealed = 0;
  const lost = {}, missed = [];
  const bars = D.parts.map((part) => {
    const qs = D.qs.filter((q) => q.part === part.id);
    const total = qs.reduce((a, q) => a + q.points, 0);
    let got = 0;
    qs.forEach((q) => {
      const s = score(p, q);
      if (s != null) { got += s; revealed++; lost[q.topic] = (lost[q.topic] || 0) + (q.points - s); }
      if (status(p, q) === 'missed') missed.push(q);
    });
    earned += got;
    return `<li><div class="bl"><span>${part.id}. ${esc(part.title)}</span><span>${got} / ${total}</span></div>
      <div class="bar" role="img" aria-label="${got} of ${total} points"><span style="width:${total ? (100 * got / total).toFixed(1) : 0}%"></span></div></li>`;
  }).join('');
  const topics = Object.entries(lost).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const topicHtml = topics.length ? `<ol class="tlist">${topics.map(([t, v]) => `<li>${esc(t)}: <strong>${v}</strong> point${v === 1 ? '' : 's'} lost</li>`).join('')}</ol>` : '<p class="hint">No points lost yet.</p>';
  const missedHtml = missed.length ? `<ul class="mlist">${missed.map((q) => `<li><a href="#${q.id}">${q.id}: ${esc(q.type === 'mc' ? q.topic : q.title)}</a>${score(p, q) != null ? ` <span class="hint">(${score(p, q)}/${q.points})</span>` : ''}</li>`).join('')}</ul>` : '<p class="hint">Nothing missed yet.</p>';
  return `<section class="scard">
    <h2>${esc(nameOf(p))}</h2>
    <p class="big">${earned}<small> / ${D.exam.totalPoints}</small></p>
    <p class="hint">${revealed} of ${D.qs.length} questions revealed${revealed ? ` · ${Math.round(100 * earned / Math.max(1, D.qs.filter((q) => score(p, q) != null).reduce((a, q) => a + q.points, 0)))}% of the points tried` : ''}</p>
    <h3>Points by part</h3><ul class="pbars">${bars}</ul>
    <h3>Most points lost by topic</h3>${topicHtml}
    <h3>Missed questions</h3>${missedHtml}
  </section>`;
}

/* ---------- people and data ---------- */
function viewPeople() {
  const first = !settings;
  const s = settings || { names: DEFAULT_NAMES.slice(), active: 0, pair: true };
  return `<div class="page narrow">
    <header class="pagehead"><p class="kicker">CSE 2231 final prep</p>
      <h1>${first ? 'Who’s studying?' : 'People and data'}</h1>
      <p class="lede">Progress is saved in this browser, separately for each person.</p></header>
    <form class="setup" data-form="setup">
      <div class="names">${[0, 1].map((p) => `<div class="field"><label for="name${p}">Person ${p + 1}</label><input id="name${p}" name="name${p}" type="text" value="${esc(s.names[p])}" maxlength="24" autocomplete="off" required></div>`).join('')}</div>
      <fieldset class="field"><legend>Studying as</legend>${[0, 1].map((p) => `<label class="radio"><input type="radio" name="active" value="${p}"${s.active === p ? ' checked' : ''}> Person ${p + 1}</label>`).join('')}</fieldset>
      <label class="check"><input type="checkbox" name="pair"${s.pair ? ' checked' : ''}><span><strong>Pair mode</strong>: one laptop, two answer boxes on every question. The answer shows once you both lock in.</span></label>
      <button type="submit" class="btn primary">${first ? 'Start studying' : 'Save'}</button>
    </form>
    ${first ? '' : dataHtml()}
  </div>`;
}
function dataHtml() {
  const resets = [0, 1].map((p) => ui.confirm === 'reset-' + p
    ? `<span class="confirm"><span>Erase all of ${esc(nameOf(p))}'s progress? This can't be undone.</span><button type="button" class="btn sm danger" data-act="reset-yes" data-p="${p}">Erase</button><button type="button" class="btn sm" data-act="confirm-no" data-k="reset-${p}">Cancel</button></span>`
    : `<button type="button" class="btn danger" data-act="reset" data-p="${p}" data-k="reset-${p}">Reset ${esc(nameOf(p))}</button>`).join('');
  return `<section class="data">
    <h2>Sync and backup</h2>
    <p class="hint">Export downloads both people's progress as a JSON file. Import merges a file back in, keeping whichever answer is newer, so you can move progress between laptops.</p>
    <div class="row"><button type="button" class="btn" data-act="export">Export progress</button><button type="button" class="btn" data-act="import">Import progress</button></div>
    <div class="row">${resets}</div>
  </section>`;
}

/* ---------- modal ---------- */
function modalHtml() {
  const m = ui.modal;
  if (!m) return '';
  const brk = D.plan.breakMinutesBetweenSessions;
  let title = '', body = '', btns = '';
  if (m.type === 'break') {
    title = `Session ${m.session}: time's up`;
    body = `<p>Take a ${brk}-minute break. Stand up, get water, look at something far away.</p>`;
    btns = `<button type="button" class="btn primary" data-act="break-start">Start ${brk}-minute break</button><button type="button" class="btn" data-act="modal-close">Keep working</button>`;
  } else if (m.type === 'breakover') {
    const next = D.plan.sessions.find((s) => s.session === m.session + 1);
    title = 'Break’s over';
    body = next ? `<p>Next up: <strong>Session ${next.session}</strong>, ${esc(next.title)} (${next.minutes} min).</p>` : '<p>That was the last session. Good luck on the exam.</p>';
    btns = next ? `<button type="button" class="btn primary" data-act="next-session">Start Session ${next.session}</button><button type="button" class="btn" data-act="modal-close">Not yet</button>`
      : '<button type="button" class="btn primary" data-act="modal-close">Close</button>';
  } else if (m.type === 'copy') {
    title = 'Copy this into the Claude tab';
    body = `<p class="hint">The clipboard was blocked. Select all of this and copy it.</p><textarea class="code" readonly>${esc(m.text)}</textarea>`;
    btns = '<button type="button" class="btn primary" data-act="modal-close">Done</button>';
  }
  return `<div class="scrim"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="mt"><h2 id="mt">${title}</h2>${body}<div class="mbtns">${btns}</div></div></div>`;
}

/* ============================================================
   Tutor hook (Claude in Chrome)
   ============================================================ */
function questionLine(q) { return q.type === 'mc' ? plain(q.promptHtml).slice(0, 80) : q.title; }
function answerText(p, q) {
  const e = ent(p, q.id);
  if (q.type === 'mc') return e.choice != null ? LETTERS[e.choice] : '(no option chosen yet)';
  let s = (e.text || '').replace(/\s+$/, '') || '(nothing written yet)';
  if (q.blanks.length) s += '\n' + q.blanks.map((b, i) => `${b.label}: ${(e.blanks || [])[i] || ''}`).join('\n');
  return s;
}
function tutorText(mode, p, q) {
  return `[TUTOR] ${q.id} | Person: ${nameOf(p)} | Mode: ${mode}\nQuestion: ${questionLine(q)}\nMy answer so far:\n${answerText(p, q)}\nStuck on:\n`;
}
function updateTutorContext() {
  const el = $('#tutor-context');
  if (!el) return;
  const lines = ['CSE 2231 study site, tutor context.'];
  if (!settings || !D.qs.length) { el.textContent = lines.concat('View: setup').join('\n'); return; }
  lines.push(`Active person: ${nameOf(settings.active)}`, `Mode: ${settings.pair ? 'pair (both people answer)' : 'solo'}`);
  if (run) lines.push(`Study session: ${run.session}`);
  if (ui.view === 'q') {
    const q = cur();
    lines.push(`Current question: ${q.id} (${q.type === 'mc' ? 'multiple choice' : 'written'}, ${q.points} points, part ${q.part})`);
    lines.push(`Question: ${questionLine(q)}`);
    lines.push(`Answer revealed: ${viewRevealed(q.id) ? 'yes' : 'no'}`);
    [0, 1].forEach((p) => {
      const e = ent(p, q.id);
      lines.push('', `${nameOf(p)}'s answer${e.locked ? ' (locked in)' : ''}:`, answerText(p, q));
    });
  } else {
    lines.push(`View: ${ui.view} (no question open)`);
  }
  el.textContent = lines.join('\n');
}
function copyTutor(mode) {
  const q = cur();
  const p = settings.pair && ui.tutorFor != null ? ui.tutorFor : settings.active;
  const text = tutorText(mode, p, q);
  const done = () => toast('Copied, paste it in the Claude tab');
  const fail = () => { ui.modal = { type: 'copy', text }; render(); };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done, () => (fallbackCopy(text) ? done() : fail()));
  } else if (fallbackCopy(text)) done();
  else fail();
}
function fallbackCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.className = 'offscreen';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
  ta.remove();
  return ok;
}

/* ============================================================
   Sessions and timer
   ============================================================ */
function startSession(n) {
  const s = D.plan.sessions.find((x) => x.session === n);
  if (!s) { toast('That was the last session.'); go('home'); return; }
  const ids = s.questionIds.length ? s.questionIds.slice() : redoIds();
  if (!ids.length) { toast('Nothing is marked missed or shaky yet.'); return; }
  run = { session: n, ids };
  store.set(KEY.run, run);
  startTimer('session', s.minutes, n);
  ui.modal = null;
  go(firstOpen(ids, !s.questionIds.length));
}
function firstOpen(ids, redo) {
  if (redo) return ids[0];
  return ids.find((id) => !peopleShown().every((p) => finished(p, D.byId[id]))) || ids[0];
}
function resumeSession() { if (run) go(firstOpen(run.ids, !(D.plan.sessions.find((s) => s.session === run.session) || {}).questionIds?.length)); }
function endRun() {
  run = null;
  store.remove(KEY.run);
  if (timer && timer.kind === 'session') { timer = null; store.remove(KEY.timer); }
}
function startTimer(kind, minutes, session) {
  const ms = minutes * 60000;
  timer = { kind, session, endAt: Date.now() + ms, remainingMs: ms };
  store.set(KEY.timer, timer);
}
function timerLeft() { if (!timer) return 0; return timer.endAt ? Math.max(0, timer.endAt - Date.now()) : timer.remainingMs; }
function tick() {
  if (!timer) return;
  const left = timerLeft();
  const el = $('#timer-text');
  if (el) el.textContent = fmtTime(left);
  if (timer.endAt && left <= 0) {
    const t = timer;
    timer = null;
    store.remove(KEY.timer);
    ui.modal = { type: t.kind === 'break' ? 'breakover' : 'break', session: t.session };
    render();
  }
}

/* ============================================================
   Export / import / theme / toast
   ============================================================ */
function exportProgress() {
  const data = { app: APP_ID, version: 1, exportedAt: new Date().toISOString(), names: settings.names, progress };
  const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const d = new Date();
  const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}-${String(d.getHours()).padStart(2, '0')}${String(d.getMinutes()).padStart(2, '0')}`;
  a.href = url;
  a.download = `cse2231-progress-${stamp}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  toast('Progress exported.');
}
function mergeProgress(data) {
  if (!data || data.app !== APP_ID || !Array.isArray(data.progress)) throw new Error('not an export');
  let changed = 0;
  [0, 1].forEach((p) => {
    const incoming = asObject(data.progress[p]);
    Object.keys(incoming).forEach((id) => {
      const b = incoming[id], a = progress[p][id];
      if (!D.byId[id] || !b || typeof b !== 'object') return;
      if (!a || (b.t || 0) > (a.t || 0)) { progress[p][id] = b; changed++; }
    });
    saveProgress(p);
  });
  return changed;
}
function onImportFile(ev) {
  const file = ev.target.files && ev.target.files[0];
  ev.target.value = '';
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const n = mergeProgress(JSON.parse(reader.result));
      toast(`Imported. ${n} answer${n === 1 ? '' : 's'} updated.`);
      render();
    } catch (e) {
      toast('That file isn’t a progress export from this site.');
    }
  };
  reader.onerror = () => toast('Couldn’t read that file.');
  reader.readAsText(file);
}
function themePref() { const t = store.get(KEY.theme, 'auto'); return ['light', 'dark'].includes(t) ? t : 'auto'; }
function applyTheme() {
  const t = themePref();
  if (t === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = t;
}
let toastTimer = 0;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2800);
}

/* ============================================================
   Events
   ============================================================ */
const ACTIONS = {
  person(ev, t, p) { settings.active = p; ui.tutorFor = null; saveSettings(); render(); },
  pair() { settings.pair = !settings.pair; saveSettings(); render(); },
  theme() {
    const order = ['auto', 'light', 'dark'];
    store.set(KEY.theme, order[(order.indexOf(themePref()) + 1) % 3]);
    applyTheme();
    render();
  },
  filter(ev, t) { ui.filter = t.dataset.f; render(); },
  drawer() { ui.drawer = !ui.drawer; render(); },
  'mc-pick'(ev, t, p, i) {
    const q = cur();
    if (viewRevealed(q.id)) return;
    patch(p, q.id, { choice: i });
    lockIn(p, q.id);
    render();
  },
  lock(ev, t, p) { lockIn(p, cur().id); render(); },
  unlock(ev, t, p) { patch(p, cur().id, { locked: false }); render(); },
  reveal() { revealFor(peopleShown(), cur().id); render(); },
  flag(ev, t, p) {
    const q = cur(), f = t.dataset.f;
    patch(p, q.id, { flag: ent(p, q.id).flag === f ? null : f });
    render();
  },
  'clear-override'(ev, t, p) { patch(p, cur().id, { override: null }); render(); },
  prev() { const id = prevId(); if (id) go(id); },
  next() { const id = nextId(); if (id) go(id); },
  retry() { ui.confirm = 'retry'; render(); },
  'retry-yes'() {
    const id = cur().id;
    peopleShown().forEach((p) => { delete progress[p][id]; saveProgress(p); });
    ui.confirm = null;
    render();
    const ta = $('textarea[data-in="text"]');
    if (ta) ta.focus();
  },
  'confirm-no'() { ui.confirm = null; render(); },
  'tutor-menu'() { ui.menu = !ui.menu; render(); if (ui.menu) { const b = $('.tmenu [role="menuitem"]'); if (b) b.focus(); } },
  'tutor-for'(ev, t, p) { ui.tutorFor = p; ui.menu = true; render(); },
  tutor(ev, t) { copyTutor(t.dataset.mode); ui.menu = false; render(); const b = $('[data-k="tutor-btn"]'); if (b) b.focus(); },
  'session-start'(ev, t) { startSession(+t.dataset.n); },
  'session-resume'() { resumeSession(); },
  'session-exit'() { endRun(); render(); },
  'session-finish'() { const n = run ? run.session : 0; endRun(); toast(`Session ${n} done.`); go('home'); },
  'timer-pause'() { if (timer && timer.endAt) { timer.remainingMs = timerLeft(); timer.endAt = null; store.set(KEY.timer, timer); render(); } },
  'timer-resume'() { if (timer && !timer.endAt) { timer.endAt = Date.now() + timer.remainingMs; store.set(KEY.timer, timer); render(); } },
  'timer-stop'() { timer = null; store.remove(KEY.timer); render(); },
  'break-start'() { const n = ui.modal ? ui.modal.session : 0; ui.modal = null; startTimer('break', D.plan.breakMinutesBetweenSessions, n); render(); },
  'next-session'() { const n = ui.modal ? ui.modal.session + 1 : 1; ui.modal = null; startSession(n); },
  'modal-close'() { ui.modal = null; render(); },
  'panel-toggle'() { ui.panel = !ui.panel; store.set(KEY.panel, ui.panel); render(); },
  'guide-link'(ev) {
    if (!window.matchMedia(WIDE).matches || !D.bySection[cur().guideSection]) return; // normal navigation
    ev.preventDefault();
    if (!ui.panel) { ui.panel = true; store.set(KEY.panel, true); render(); }
    const g = $('#gpanel');
    if (g) { g.scrollTop = 0; g.focus({ preventScroll: true }); }
  },
  export() { exportProgress(); },
  import() { $('#import-file').click(); },
  reset(ev, t, p) { ui.confirm = 'reset-' + p; render(); },
  'reset-yes'(ev, t, p) {
    progress[p] = {};
    saveProgress(p);
    if (run) { endRun(); }
    ui.confirm = null;
    toast(`Reset ${nameOf(p)}'s progress.`);
    render();
  },
};

function onClick(ev) {
  const t = ev.target.closest('[data-act]');
  if (ui.menu && !ev.target.closest('.tmenu-wrap')) {
    ui.menu = false;
    if (!t) { render(); return; }
  }
  if (!t || t.disabled) return;
  const fn = ACTIONS[t.dataset.act];
  if (fn) fn(ev, t, +t.dataset.p, +t.dataset.i);
}
function onInput(ev) {
  const t = ev.target, kind = t.dataset && t.dataset.in;
  if (kind !== 'text' && kind !== 'blank') return;
  const q = cur(), p = +t.dataset.p;
  const before = status(p, q);
  if (kind === 'text') {
    patch(p, q.id, { text: t.value });
    autogrow(t);
  } else {
    const arr = (ent(p, q.id).blanks || []).slice();
    arr[+t.dataset.i] = t.value;
    patch(p, q.id, { blanks: arr });
  }
  if (status(p, q) !== before) refreshSidebar();
  updateTutorContext();
}
function onChange(ev) {
  const t = ev.target, kind = t.dataset && t.dataset.in;
  if (!kind) return;
  const q = cur(), p = +t.dataset.p;
  if (kind === 'rubric') {
    const r = (ent(p, q.id).rubric || []).slice();
    r[+t.dataset.i] = t.checked;
    patch(p, q.id, { rubric: r });
    render();
  } else if (kind === 'override') {
    const v = t.value.trim();
    const n = Number(v);
    patch(p, q.id, { override: v === '' || !Number.isFinite(n) ? null : clamp(Math.round(n), 0, q.points) });
    render();
  } else if (kind === 'blank' && viewRevealed(q.id)) {
    render();
  }
}
function isTyping(el) { return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)); }
function insertSpaces(ta) {
  const ok = document.execCommand && document.execCommand('insertText', false, '    ');
  if (!ok) {
    ta.setRangeText('    ', ta.selectionStart, ta.selectionEnd, 'end');
    ta.dispatchEvent(new Event('input', { bubbles: true }));
  }
}
function onKey(ev) {
  const t = ev.target;
  if (t && t.matches && t.matches('textarea[data-in="text"]')) {
    if (ev.key === 'Escape') { ui.escTab = true; return; }
    if (ev.key === 'Tab' && !ev.shiftKey && !ev.ctrlKey && !ev.altKey && !ev.metaKey && !ui.escTab && !t.readOnly) {
      ev.preventDefault();
      insertSpaces(t);
      return;
    }
    if (ev.key !== 'Tab') ui.escTab = false;
    return;
  }
  if (ev.key === 'Escape') {
    if (ui.modal) { ui.modal = null; render(); return; }
    if (ui.menu) { ui.menu = false; render(); const b = $('[data-k="tutor-btn"]'); if (b) b.focus(); return; }
    if (ui.drawer) { ui.drawer = false; render(); return; }
  }
  if (ui.view !== 'q' || ui.modal || isTyping(t) || ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
  if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
    const id = ev.key === 'ArrowLeft' ? prevId() : nextId();
    if (id) { ev.preventDefault(); go(id); }
  }
}
function onSubmit(ev) {
  const form = ev.target;
  if (form.dataset.form !== 'setup') return;
  ev.preventDefault();
  const fd = new FormData(form);
  const first = !settings;
  settings = {
    names: [0, 1].map((p) => String(fd.get('name' + p) || '').trim().slice(0, 24) || DEFAULT_NAMES[p]),
    active: fd.get('active') === '1' ? 1 : 0,
    pair: fd.get('pair') === 'on',
  };
  saveSettings();
  if (!first) { toast('Saved.'); render(); return; }
  const r = parseHash();
  if (r.view === 'people' || r.view === 'home') go('home');
  else route();
}

/* ============================================================
   Loading
   ============================================================ */
async function fetchOk(url, as) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return as === 'json' ? res.json() : res.text();
}
function buildData(exam, plan) {
  D.exam = exam;
  D.plan = plan;
  D.parts = exam.parts;
  D.qs = exam.questions.map((q) => Object.assign({}, q, { blanks: q.blanks || [], rubric: q.rubric || [] }));
  D.qs.forEach((q) => { D.byId[q.id] = q; });
  D.order = D.qs.map((q) => q.id);
}
function buildGuide(md) {
  const html = window.marked && typeof window.marked.parse === 'function' ? window.marked.parse(md) : `<pre>${esc(md)}</pre>`;
  const box = document.createElement('div');
  box.innerHTML = html;
  $$('[id]', box).forEach((el) => el.removeAttribute('id'));
  let intro = '', sec = null;
  Array.from(box.childNodes).forEach((node) => {
    const out = node.nodeType === 1 ? node.outerHTML : node.nodeType === 3 ? esc(node.textContent) : '';
    if (node.nodeType === 1 && node.tagName === 'H2') {
      const title = node.textContent.trim();
      sec = { title, slug: slugify(title), html: '' };
      D.sections.push(sec);
      D.bySection[title] = sec;
    }
    if (sec) sec.html += out; else intro += out;
  });
  D.guideIntro = intro;
}
function showLoadError(err) {
  const fromDisk = location.protocol === 'file:';
  $('#top').innerHTML = '<div class="hdr"><span class="brand"><span class="mark">2231</span><span>Final prep</span></span></div>';
  $('#app').innerHTML = `<div class="page narrow error">
    <h1>Couldn't load the study files</h1>
    <p>${fromDisk ? 'This page was opened straight from disk, and browsers block it from reading <code>questions.json</code> that way.' : 'The question files didn’t load.'} Run a small local server from this folder, then open <a href="http://localhost:8000/">http://localhost:8000/</a>:</p>
    <pre><code>python3 -m http.server 8000</code></pre>
    <p class="hint">On Windows the command may be <code>py -m http.server 8000</code>. Error: ${esc(err && err.message)}</p>
  </div>`;
}
async function init() {
  applyTheme();
  document.addEventListener('click', onClick);
  document.addEventListener('input', onInput);
  document.addEventListener('change', onChange);
  document.addEventListener('keydown', onKey);
  document.addEventListener('submit', onSubmit);
  document.addEventListener('focusin', (ev) => { if (ev.target.matches && ev.target.matches('textarea[data-in="text"]')) ui.escTab = false; });
  $('#import-file').addEventListener('change', onImportFile);
  if (window.ResizeObserver) {
    new ResizeObserver(() => document.documentElement.style.setProperty('--hdr-h', $('#top').offsetHeight + 'px')).observe($('#top'));
  }
  try {
    const [exam, plan, md] = await Promise.all([fetchOk('questions.json', 'json'), fetchOk('plan.json', 'json'), fetchOk('study-guide.md', 'text')]);
    buildData(exam, plan);
    buildGuide(md);
  } catch (err) {
    showLoadError(err);
    return;
  }
  if (run && !(Array.isArray(run.ids) && run.ids.every((id) => D.byId[id]))) { run = null; store.remove(KEY.run); }
  window.addEventListener('hashchange', route);
  setInterval(tick, 1000);
  route();
  tick();
}
init();
