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
  sbHidden: 'cse2231.sidebarHidden',
  mcOrder: 'cse2231.mcOrder',
  room: 'cse2231.room', // { code, me }: the joined room and which person this laptop is
  roomMe: 'cse2231.roomMe', // { <code>: 0|1 }: remembered per room, so rejoining doesn't ask again
};
const ROOM_CODE = /^[A-Za-z0-9]{20}$/;
const APP_ID = 'cse2231-final-prep';
// Version tag from index.html (app.js?v=...): new deploys load fresh files instead of the browser's cached copies.
const ASSET_V = (document.currentScript && new URL(document.currentScript.src).searchParams.get('v')) || '';
// questions.json v2 reordered the practice-final MC options; picks saved before that point at the old order.
const MC_ORDER = 2;
const FINAL_MC_IDS = Array.from({ length: 32 }, (_, i) => 'A' + (i + 1));
const DEFAULT_NAMES = ['Mustafa', 'Friend'];
const LETTERS = 'ABCDEFGH';
const WIDE = '(min-width: 1280px)';
const STATUS_LABEL = { none: 'not started', started: 'in progress', done: 'done', shaky: 'shaky', missed: 'missed' };

/* ============================================================
   State
   ============================================================ */
// qs/order/parts: practice final. rqs/rOrder/units: catch-up review. byId covers both.
const D = {
  exam: null, plan: null, qs: [], byId: {}, order: [], parts: [], sections: [], bySection: {}, guideIntro: '',
  rExam: null, rPlan: null, rqs: [], rOrder: [], rParts: [], units: {},
  starters: {}, // { <questionId>: { starter, examples[], note } } from starters.json
};

function asObject(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
let settings = loadSettings();
const progress = [asObject(store.get(KEY.progress(0), {})), asObject(store.get(KEY.progress(1), {}))];
let run = store.get(KEY.run, null);
let timer = store.get(KEY.timer, null);
const ui = {
  view: 'home', qid: store.get(KEY.lastQ, null), slug: null, filter: 'all',
  drawer: false, menu: false, tutorFor: null, confirm: null, modal: null,
  panel: store.get(KEY.panel, true) !== false, panelKind: 'guide', escTab: false,
  unit: null, unitOpen: {},
  sbHidden: store.get(KEY.sbHidden, false) === true,
};
// Live sync: null when studying on this laptop only (the default, and exactly the old behavior).
let room = loadRoom();
let sync = null; // the object sync.js returns once connected
let syncConnecting = false;
const syncQueue = new Set(); // "p:id" changes made while connecting
const syncState = { status: 'off', error: '' };

function loadRoom() {
  const r = store.get(KEY.room, null);
  if (!r || !ROOM_CODE.test(r.code)) return null;
  return { code: r.code, me: r.me === 0 || r.me === 1 ? r.me : null };
}
function saveRoom() { if (room) store.set(KEY.room, room); else store.remove(KEY.room); }
// In a room, a laptop edits only its own person; the other person's answers are read-only.
function canEdit(p) { return !room || room.me === p; }

function loadSettings() {
  const s = store.get(KEY.settings, null);
  if (!s || !Array.isArray(s.names)) return null;
  return { names: [s.names[0] || DEFAULT_NAMES[0], s.names[1] || DEFAULT_NAMES[1]], active: s.active === 1 ? 1 : 0, pair: s.pair !== false, quick: s.quick === true };
}
function migrateMcPicks() {
  if (store.get(KEY.mcOrder, 0) >= MC_ORDER) return;
  [0, 1].forEach((p) => {
    let changed = false;
    FINAL_MC_IDS.forEach((id) => {
      const e = progress[p][id];
      if (e && e.choice != null) {
        const keep = Object.assign({}, e);
        delete keep.choice; delete keep.locked; delete keep.revealed;
        progress[p][id] = keep;
        changed = true;
      }
    });
    if (changed) saveProgress(p);
  });
  store.set(KEY.mcOrder, MC_ORDER);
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
// Pair: both people answer and the answer shows once both lock in. Solo: just you, and the answer
// shows as soon as you lock in. A room starts in pair mode; either laptop can switch itself to solo.
function pairView() { return !!(settings && settings.pair); }
function peopleShown() { return pairView() ? [0, 1] : [settings.active]; }
function cur() { return D.byId[ui.qid] || D.qs[0]; }
function isReview(q) { return q.sec === 'review'; }
// In quick mode only core review questions count; the practice final always counts.
function countable(q) { return !isReview(q) || !settings || !settings.quick || q.core; }
function unitQs(u) { return D.rqs.filter((q) => q.part === u && countable(q)); }
function partOf(q) { return isReview(q) ? D.units[q.part] : D.parts.find((p) => p.id === q.part) || { id: q.part, title: '' }; }
function reviewSteps(units) {
  const out = [];
  units.forEach((u) => { out.push(u); unitQs(u).forEach((q) => out.push(q.id)); out.push(u + '/done'); });
  return out;
}
function curHash() {
  if (ui.view === 'notes') return ui.unit;
  if (ui.view === 'summary') return ui.unit + '/done';
  return ui.qid;
}
function reviewMinutes(units, quick) {
  return units.reduce((a, u) => a + D.units[u].notesMinutes + D.rqs.filter((q) => q.part === u && (!quick || q.core)).reduce((b, q) => b + q.minutes, 0), 0);
}
function sessionLabel(id) { return typeof id === 'number' ? 'S' + id : id; }
function nextSessionOf(id) {
  if (typeof id === 'string') {
    const i = D.rPlan.sessions.findIndex((s) => s.session === id);
    return i >= 0 && i + 1 < D.rPlan.sessions.length ? D.rPlan.sessions[i + 1].session : D.plan.sessions[0].session;
  }
  return D.plan.sessions.some((s) => s.session === id + 1) ? id + 1 : null;
}
function findSession(id) { return (typeof id === 'string' ? D.rPlan.sessions : D.plan.sessions).find((s) => s.session === id); }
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
// Every change goes through here: localStorage first, then (in a room) Firestore.
function patch(p, id, obj, opts) {
  if (!canEdit(p)) return;
  progress[p][id] = Object.assign({}, ent(p, id), obj, { t: Date.now() });
  saveProgress(p);
  pushEntry(p, id, !!(opts && opts.typing));
}
// Replace an entry with an empty one (a newer empty entry wins the sync merge, so clears propagate).
function clearEntry(p, id) {
  if (!canEdit(p)) return;
  progress[p][id] = { t: Date.now() };
  saveProgress(p);
  pushEntry(p, id, false);
}
function pushEntry(p, id, typing) {
  if (!room) return;
  if (sync) sync.push(p, id, typing);
  else syncQueue.add(p + ':' + id);
}
// Whether this screen may show person p's answer to question id.
// Two laptops: you see the other person's answer only after you've locked in your own.
// One laptop (pair mode): both people share the screen, so multiple-choice picks stay hidden
// until the answer is revealed (both locked in, or "reveal anyway").
function canSeeAnswer(p, id) {
  // The other laptop's answer stays hidden until you've locked in yours, in solo mode too.
  if (room && !canEdit(p)) return bothLocked(id) || !!ent(room.me, id).locked;
  if (!pairView() || viewRevealed(id)) return true;
  return false;
}
function bothLocked(id) { return !!(ent(0, id).locked && ent(1, id).locked); }
function viewRevealed(id) {
  if (!pairView()) return !!ent(settings.active, id).revealed;
  const a = ent(0, id), b = ent(1, id);
  // In a room each laptop also marks itself revealed, but the screen doesn't wait for that
  // to sync back: once both have locked in, the answer shows on both laptops.
  return !!(a.revealed && b.revealed) || (!!room && !!a.locked && !!b.locked);
}
// In a room only this laptop's person is revealed here; the other laptop reveals its own when it sees both locks.
function revealFor(ps, id) { ps.filter(canEdit).forEach((p) => patch(p, id, { locked: true, revealed: true })); }
function lockIn(p, id) {
  patch(p, id, { locked: true });
  if (!pairView()) revealFor([p], id);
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
  if (!e.revealed && !(room && viewRevealed(q.id))) return null;
  if (q.type === 'written' && Number.isFinite(e.override)) return clamp(e.override, 0, q.points);
  return autoScore(p, q);
}
function autoMissed(p, q) {
  const s = score(p, q);
  return s == null ? false : s < 0.7 * q.points || blankChecks(p, q).some((ok) => !ok);
}
// Text that is still just the starter code doesn't count as an answer.
function wroteSomething(q, text) {
  const t = (text || '').trim();
  return !!t && !(q.starter && t === q.starter.trim());
}
function hasInput(e, q) {
  return e.choice != null || wroteSomething(q, e.text) || (e.blanks || []).some((v) => v && v.trim()) || !!e.locked;
}
// What the answer box shows: the saved text, or the starter code until this person types.
// (text === null means "reset to starter".)
function boxText(p, q) {
  const e = ent(p, q.id);
  if (e.text != null) return e.text;
  return q.starter && canEdit(p) ? q.starter : '';
}
function status(p, q) {
  const e = ent(p, q.id);
  if (e.flag === 'got') return 'done';
  if (e.flag === 'shaky' || e.flag === 'missed') return e.flag;
  if (e.revealed) return autoMissed(p, q) ? 'missed' : 'done';
  return hasInput(e, q) ? 'started' : 'none';
}
function finished(p, q) { return ['done', 'shaky', 'missed'].includes(status(p, q)); }
function matchesFilter(q) {
  if (!countable(q)) return false;
  if (ui.filter === 'all') return true;
  const ss = peopleShown().map((p) => status(p, q));
  if (ui.filter === 'none') return ss.some((s) => s === 'none' || s === 'started');
  return ss.includes(ui.filter);
}
function redoIds() {
  return D.rOrder.concat(D.order).filter((id) => [0, 1].some((p) => ['missed', 'shaky'].includes(status(p, D.byId[id]))));
}

/* ============================================================
   Navigation (lists of hashes: question IDs, unit notes "R3", unit summaries "R3/done")
   ============================================================ */
function navList() {
  const h = curHash();
  if (run && run.steps.includes(h)) return run.steps;
  if (ui.view !== 'q' || isReview(cur())) {
    const steps = reviewSteps(D.rParts.map((p) => p.id));
    if (!steps.includes(h)) return D.rOrder;
    if (ui.filter === 'all' || ui.view !== 'q') return steps;
    const filtered = D.rOrder.filter((id) => matchesFilter(D.byId[id]));
    return filtered.includes(h) ? filtered : steps;
  }
  const filtered = D.order.filter((id) => matchesFilter(D.byId[id]));
  return filtered.includes(h) ? filtered : D.order;
}
function prevId() { const l = navList(); return l[l.indexOf(curHash()) - 1] || null; }
function nextId() { const l = navList(); const i = l.indexOf(curHash()); return i >= 0 ? l[i + 1] || null : null; }
function stepLabel(h) {
  if (!h) return '';
  if (D.units[h]) return `${h} notes`;
  if (h.endsWith('/done')) return `${h.split('/')[0]} summary`;
  return h;
}

function parseHash() {
  let h = '';
  try { h = decodeURIComponent(location.hash.slice(1)); } catch (e) { h = ''; }
  if (!h || h === 'home') return { view: 'home' };
  if (h === 'scores' || h === 'people' || h === 'guide' || h === 'together') return { view: h };
  if (h.startsWith('guide/')) return { view: 'guide', slug: h.slice(6) };
  if (h.startsWith('room-')) return { view: 'together', join: h.slice(5) };
  const id = h.toUpperCase();
  if (D.byId[id]) return { view: 'q', qid: id };
  if (D.units[id]) return { view: 'notes', unit: id };
  const m = id.match(/^(R\d+)\/DONE$/);
  if (m && D.units[m[1]]) return { view: 'summary', unit: m[1] };
  return { view: 'home' };
}
function go(hash) {
  if (location.hash === '#' + hash) route();
  else location.hash = hash;
}
function route() {
  const r = parseHash();
  if (r.join != null) {
    // A room link (#room-<code>): join, then take the code out of the address bar.
    history.replaceState(null, '', location.pathname + location.search + '#together');
    if (!settings) { settings = { names: DEFAULT_NAMES.slice(), active: 0, pair: true, quick: false }; saveSettings(); }
    if (!joinRoom(r.join)) toast('That room link has a bad code.');
  }
  if (!settings) {
    ui.view = 'people';
  } else {
    ui.view = r.view;
    ui.slug = r.slug || null;
    if (r.unit) ui.unit = r.unit;
    if (r.qid) { ui.qid = r.qid; store.set(KEY.lastQ, r.qid); }
  }
  if (!D.byId[ui.qid]) ui.qid = D.order[0];
  ui.drawer = false; ui.menu = false; ui.confirm = null; ui.tutorFor = null;
  render({ routed: true });
}

/* ============================================================
   Rendering
   ============================================================ */
const VIEWS = { home: viewHome, q: viewQuestion, notes: viewNotes, summary: viewSummary, guide: viewGuide, scores: viewScores, people: viewPeople, together: viewTogether };

function render(opts = {}) {
  // Joined a room but this laptop hasn't said who it is yet: ask once.
  if (room && room.me == null && settings && !ui.modal) ui.modal = { type: 'whoami' };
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
  if (ui.view === 'notes') return `${ui.unit} notes · CSE 2231 final prep`;
  if (ui.view === 'summary') return `${ui.unit} summary · CSE 2231 final prep`;
  const names = { home: 'Study plan', guide: 'Study guide', scores: 'Scoreboard', people: 'People and data', together: 'Study together' };
  return `${names[ui.view] || ''} · CSE 2231 final prep`;
}
function autogrow(ta) {
  // Measuring with height:auto briefly shrinks the box, which makes the page shorter and lets the
  // browser pull the scroll position up. Keep the page where it was, and keep the box from
  // scrolling inside itself (it is always tall enough to show every line).
  const y = window.scrollY;
  ta.style.height = 'auto';
  ta.style.height = ta.scrollHeight + 2 + 'px';
  if (window.scrollY !== y) window.scrollTo(window.scrollX, y);
  if (ta.scrollTop) ta.scrollTop = 0;
  paintCode(ta);
}
/* ---------- Java coloring, Eclipse style ---------- */
// Coding answer boxes are a transparent textarea over a <pre> showing the same text, colored.
function hlFor(ta) { return ta.dataset && ta.dataset.k ? $(`[data-hl="${ta.dataset.k}"]`) : null; }
function paintScroll(ta) {
  const code = hlFor(ta);
  if (code) code.parentNode.scrollLeft = ta.scrollLeft;
}
function paintCode(ta) {
  const code = hlFor(ta);
  if (!code) return;
  code.innerHTML = highlightJava(ta.value) + '\n';
  code.parentNode.scrollLeft = ta.scrollLeft;
}
// Mimics Eclipse JDT's default Java coloring (SemanticHighlightings.java and JavaUIPreferenceInitializer.java;
// dark values from e4-dark_jdt_syntaxhighlighting.css). Eclipse resolves names with the compiler; this works
// from the text in the box, so it follows the same rules on the declarations it can see.
const JAVA_KW = new Set(('abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while true false null var record yield sealed permits non-sealed').split(' '));
const JAVA_PRIM = new Set('boolean byte char double float int long short void'.split(' '));
const JAVA_MODS = new Set('private protected public static final abstract transient volatile synchronized native strictfp default'.split(' '));
// OSU components and JDK names that are interfaces; *Secondary are abstract classes; everything else is a class.
const JAVA_IFACES = new Set('Queue Stack Map Set Sequence Tree BinaryTree SortingMachine NaturalNumber Statement Program Comparable Comparator Iterator Iterable List Collection Deque SimpleReader SimpleWriter XMLTree Standard Runnable CharSequence Pair Entry Kernel'.split(' '));
const JAVA_TOKEN = /(\/\*[\s\S]*?(?:\*\/|$))|(\/\/[^\n]*)|("(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)|(@[A-Za-z_][\w.]*)|(\b\d[\w.]*)|([A-Za-z_$][\w$]*)|([^\sA-Za-z0-9_$])/g;
const CONST_NAME = /^[A-Z][A-Z0-9_]*[A-Z0-9]$|^[A-Z]{2,}$/;
function typeKind(name, typeVars) {
  if (typeVars.has(name) || /^[A-Z]$/.test(name)) return 'j-tvar';
  if (JAVA_PRIM.has(name)) return '';
  if (/Secondary$/.test(name)) return 'j-aclass';
  if (JAVA_IFACES.has(name) || /Kernel$/.test(name)) return 'j-iface';
  return 'j-class';
}
function javadocHtml(t) {
  // @tags (bold), {@link ...} (link color), <html> tags, and task tags, like Eclipse's Javadoc scanner.
  return esc(t).replace(/(\{@(?:link|linkplain)\b[^}]*\})|(&lt;\/?[A-Za-z][^&]*?&gt;)|((?:^|(?<=[\s*{]))@\w+)|\b(TODO|FIXME|XXX)\b/g,
    (m, link, html, tag) => `<span class="${link ? 'j-doclink' : html ? 'j-dochtml' : tag ? 'j-doctag' : 'j-task'}">${m}</span>`);
}
function highlightJava(src) {
  src = String(src || '');
  const toks = [];
  for (const m of src.matchAll(JAVA_TOKEN)) {
    const [t, block, line, str, anno, num, id] = m;
    const kind = block ? (block.startsWith('/**') && block !== '/**/' ? 'doc' : 'com') : line ? 'com' : str ? 'str' : anno ? 'ann' : num ? 'num' : id ? 'id' : 'op';
    toks.push({ t, kind, at: m.index });
  }
  const code = toks.filter((k) => k.kind !== 'com' && k.kind !== 'doc');
  const isTypeName = (k) => k && k.kind === 'id' && !JAVA_KW.has(k.t) && /^[A-Z]/.test(k.t) && !CONST_NAME.test(k.t);
  const isType = (k) => k && k.kind === 'id' && (JAVA_PRIM.has(k.t) || isTypeName(k));
  // Does code[i] end a type? (Node, int, int[], Queue<String>, Map<K, Set<V>>)
  const endsType = (i) => {
    const k = code[i];
    if (!k) return false;
    if (isType(k)) return true;
    if (k.t === ']' && code[i - 1] && code[i - 1].t === '[') return endsType(i - 2);
    if (k.t === '>') {
      let depth = 0;
      for (let j = i; j >= 0; j--) {
        const c = code[j];
        if (c.t === '>') depth++;
        else if (c.t === '<') { depth--; if (!depth) return isType(code[j - 1]); }
        else if (!(c.kind === 'id' || /^[,?[\]&.]$/.test(c.t))) return false;
      }
    }
    return false;
  };
  // Modifiers in front of the declaration whose type ends at code[i - 1].
  const modsBefore = (i) => {
    const mods = new Set();
    let j = i - 1, depth = 0;
    while (j >= 0) {
      const c = code[j];
      if (c.t === '>') depth++;
      else if (c.t === '<') depth--;
      else if (!depth && JAVA_MODS.has(c.t)) mods.add(c.t);
      else if (!depth && c.kind === 'ann') { /* annotations sit among modifiers */ }
      else if (!depth && !(c.kind === 'id' || /^[[\]?,.&]$/.test(c.t))) break;
      j--;
    }
    return mods;
  };
  const typeVars = new Set(), fields = new Map(), locals = new Set(), params = new Set(), staticMethods = new Set();
  const role = new Map();
  // Type parameters: <T ...> right after a class/interface name, or after modifiers in front of a method's return type.
  code.forEach((k, i) => {
    if (k.t !== '<') return;
    const p = code[i - 1];
    const generic = p && ((code[i - 2] && /^(class|interface|record|enum)$/.test(code[i - 2].t)) || JAVA_MODS.has(p.t));
    if (!generic) return;
    let depth = 0;
    for (let j = i; j < code.length; j++) {
      if (code[j].t === '<') depth++;
      else if (code[j].t === '>' && !--depth) break;
      else if (depth === 1 && code[j].kind === 'id' && (code[j - 1].t === '<' || code[j - 1].t === ',')) typeVars.add(code[j].t);
    }
  });
  // Declarations: fields (with their modifiers), locals, parameters, methods.
  const parens = [];
  code.forEach((k, i) => {
    if (k.t === '(') { parens.push(role.get(code[i - 1]) === 'mdecl' || (code[i - 1] && code[i - 1].t === 'catch')); return; }
    if (k.t === ')') { parens.pop(); return; }
    if (k.kind !== 'id' || JAVA_KW.has(k.t)) return;
    const next = code[i + 1], prev = code[i - 1];
    if (prev && prev.t === '.') return;
    if (next && next.t === '(' && !(prev && prev.t === 'new') && endsType(i - 1)) {
      role.set(k, 'mdecl');
      if (modsBefore(i - 1).has('static')) staticMethods.add(k.t);
      return;
    }
    if (endsType(i - 1) && next && /^[=;,):]$/.test(next.t)) {
      const inParams = parens.length && parens[parens.length - 1];
      const mods = modsBefore(i - 1);
      if (inParams) { params.add(k.t); role.set(k, 'param'); }
      else if (mods.has('private') || mods.has('protected') || mods.has('public') || mods.has('static')) {
        const kind = mods.has('static') ? (mods.has('final') ? 'const' : 'sfield') : 'field';
        fields.set(k.t, kind); role.set(k, kind);
      } else { locals.add(k.t); role.set(k, 'ldecl'); }
    } else if (prev && prev.t === ',' && next && next.t === '=' && !parens.length) {
      locals.add(k.t); role.set(k, 'ldecl'); // Node a = ..., b = ...;
    }
  });
  const inImport = new Set();
  code.forEach((k, i) => {
    if (k.t !== 'import' && k.t !== 'package') return;
    for (let j = i + 1; j < code.length && code[j].t !== ';'; j++) inImport.add(code[j]);
  });
  const fieldCls = (kind) => (kind === 'const' ? 'j-const' : kind === 'sfield' ? 'j-sfield' : 'j-field');
  const span = (cls, text) => (cls ? `<span class="${cls}">${esc(text)}</span>` : esc(text));
  let out = '', last = 0, ci = -1;
  for (const k of toks) {
    out += esc(src.slice(last, k.at));
    last = k.at + k.t.length;
    const t = k.t;
    if (k.kind === 'doc') { out += `<span class="j-doc">${javadocHtml(t)}</span>`; continue; }
    if (k.kind === 'com') { out += `<span class="j-com">${esc(t).replace(/\b(TODO|FIXME|XXX)\b/g, '<span class="j-task">$1</span>')}</span>`; continue; }
    ci++;
    if (k.kind === 'str') out += span('j-str', t);
    else if (k.kind === 'ann') out += span('j-ann', t);
    else if (k.kind === 'num') out += span('j-num', t);
    else if (k.kind === 'op') out += span(/^[{}()[\]]$/.test(t) ? 'j-br' : /^[;,.]$/.test(t) ? '' : 'j-op', t);
    else if (JAVA_KW.has(t)) out += span(t === 'return' ? 'j-kw j-return' : 'j-kw', t);
    else if (inImport.has(k)) out += span(isTypeName(k) ? typeKind(t, typeVars) : '', t);
    else {
      const prev = code[ci - 1], next = code[ci + 1], recv = code[ci - 2];
      const r = role.get(k);
      const afterDot = prev && prev.t === '.';
      if (r === 'mdecl') out += span('j-mdecl', t);
      else if (next && next.t === '(' && !(prev && prev.t === 'new')) {
        // method call: static if called on a type name (Math.max) or an unqualified call to a static method here
        const isStatic = afterDot ? isTypeName(recv) : staticMethods.has(t);
        out += span(isStatic ? 'j-call j-scall' : 'j-call', t);
      } else if (afterDot) {
        // x.y that isn't a call is a field; on a type name (System.out, Integer.MAX_VALUE) a static one
        if (isTypeName(k) && next && next.t === '.') out += span(typeKind(t, typeVars), t);
        else if (isTypeName(recv) || CONST_NAME.test(t)) out += span(fields.get(t) === 'sfield' ? 'j-sfield' : 'j-const', t);
        else out += span(fieldCls(fields.get(t)), t);
      } else if (r === 'param') out += span('j-param', t);
      else if (r === 'ldecl') out += span('j-ldecl', t);
      else if (r) out += span(fieldCls(r), t);
      else if (isType(k)) out += span(typeKind(t, typeVars), t);
      else if (params.has(t)) out += span('j-param', t);
      else if (locals.has(t)) out += span('j-local', t);
      else if (fields.has(t)) out += span(fieldCls(fields.get(t)), t);
      else if (CONST_NAME.test(t)) out += span('j-const', t);
      else out += esc(t);
    }
  }
  return out + esc(src.slice(last));
}
// Code blocks in prompts, answer keys and notes: color the ones that look like Java.
const LOOKS_JAVA = /\b(public|private|protected|void|return|class|interface|boolean|int|new|static|final|import|extends|implements)\b|;\s*$|^\s*(\/\/|\/\*)/m;
function colorCodeBlocks(html) {
  if (!html || html.indexOf('<pre') < 0) return html;
  const box = document.createElement('div');
  box.innerHTML = html;
  $$('pre', box).forEach((pre) => {
    if (pre.classList.contains('hl') || pre.classList.contains('exbody')) return;
    const el = pre.querySelector('code') || pre;
    const lang = (el.className.match(/language-(\w+)/) || [])[1];
    const text = el.textContent;
    if (lang ? lang !== 'java' : !LOOKS_JAVA.test(text)) return;
    el.innerHTML = highlightJava(text);
    pre.classList.add('java');
  });
  return box.innerHTML;
}
function refreshSidebar() { const sb = $('#sidebar'); if (sb) { const y = sb.scrollTop; sb.innerHTML = sidebarHtml(); sb.scrollTop = y; } }

/* ---------- header ---------- */
function renderHeader() {
  const qHref = '#' + (ui.qid || D.order[0] || '');
  const tabs = [['home', 'Plan', '#home'], ['q', 'Questions', qHref], ['guide', 'Guide', '#guide'], ['scores', 'Scores', '#scores']];
  const tabView = ['notes', 'summary'].includes(ui.view) ? 'q' : ui.view;
  const links = tabs.map(([v, label, href]) => `<a href="${href}"${tabView === v ? ' aria-current="page"' : ''}>${label}</a>`).join('');
  // In a room the person is fixed to this laptop's; the other name is shown but can't be picked.
  const lockedTitle = room && room.me != null ? `This laptop is ${nameOf(room.me)}` : '';
  const who = settings ? `
      <div class="segs" role="group" aria-label="Active person">${[0, 1].map((p) => `<button type="button" class="seg${settings.active === p ? ' on' : ''}" data-act="person" data-p="${p}" aria-pressed="${settings.active === p}"${room && p !== room.me ? (room.me != null ? ` disabled aria-label="${esc(nameOf(p))} (other laptop)" title="${esc(lockedTitle)}"` : ' disabled') : ''}>${esc(nameOf(p))}</button>`).join('')}</div>
      <div class="segs mode-segs" role="group" aria-label="Study mode">${[['solo', 'Solo', 'Solo: just you. The answer shows as soon as you lock in.'], ['pair', 'Pair', 'Pair: both answer. The answer shows once you both lock in.']].map(([m, label, tip]) => `<button type="button" class="seg${(m === 'pair') === pairView() ? ' on' : ''}" data-act="mode" data-m="${m}" aria-pressed="${(m === 'pair') === pairView()}" title="${tip}">${label}</button>`).join('')}</div>` : '';
  const together = !settings ? '' : room ? syncPillHtml()
    : '<a class="icon" href="#together" aria-label="Study together on two laptops" title="Study together on two laptops">⇄</a>';
  $('#top').innerHTML = `
  <div class="hdr">
    <a class="brand" href="#home"><span class="mark">2231</span><span>Final prep</span></a>
    ${settings ? `<nav class="tabs" aria-label="Main">${links}</nav>` : ''}
    <div class="tools">
      ${timerHtml()}
      ${together}
      ${who}
      <button type="button" class="icon" data-act="theme" aria-label="Theme: ${themePref()}. Change theme" title="Theme: ${themePref()}">${{ auto: '◐', light: '☀', dark: '☾' }[themePref()]}</button>
      ${settings ? '<a class="icon" href="#people" aria-label="People and data" title="People and data">⚙</a>' : ''}
    </div>
  </div>`;
}
const SYNC_LABEL = { off: 'Sync off', connecting: 'Connecting…', syncing: 'Syncing…', synced: 'Synced', offline: 'Offline: changes will sync', error: 'Sync error' };
function syncPillHtml() {
  const s = syncState.status;
  return `<a id="syncpill" class="syncpill s-${s}" href="#together" title="${esc(s === 'error' ? syncState.error : 'Study together room')}"><span class="sdot" aria-hidden="true"></span><span class="slabel">${SYNC_LABEL[s] || s}</span></a>`;
}
function setSyncStatus(s, err) {
  syncState.status = s;
  syncState.error = err || '';
  const pill = $('#syncpill');
  if (pill) pill.outerHTML = syncPillHtml();
  const st = $('#room-status');
  if (st) st.textContent = SYNC_LABEL[s] + (err ? `: ${err}` : '');
}
function timerHtml() {
  if (!timer) return '';
  const paused = !timer.endAt;
  const label = timer.kind === 'break' ? 'Break' : sessionLabel(timer.session);
  return `<div class="timer k-${timer.kind}" role="timer" aria-label="${timer.kind === 'break' ? 'Break' : 'Session ' + timer.session} time left">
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
      <p class="lede">Write every answer on paper or in the box before you reveal it, since the exam is on paper.</p>
      ${runBanner()}
    </header>
    ${reviewBlock()}
    <section class="planblock" aria-labelledby="final-h">
      <p class="kicker">Then</p>
      <h2 id="final-h">Practice final</h2>
      <p class="lede">${D.plan.sessions.length} sessions, about ${hrs(work)} of work plus ${D.plan.breakMinutesBetweenSessions}-minute breaks.</p>
      <ol class="sessions">${D.plan.sessions.map(sessionCard).join('')}</ol>
    </section>
  </div>`;
}
function reviewBlock() {
  const units = D.rParts.map((p) => p.id);
  const hours = (quick) => (reviewMinutes(units, quick) / 60).toFixed(1);
  const mode = (quick, label) => `<button type="button" class="seg${settings.quick === quick ? ' on' : ''}" data-act="quick" data-v="${quick ? 1 : 0}" aria-pressed="${settings.quick === quick}">${label} · about ${hours(quick)} hours</button>`;
  return `<section class="planblock review-block" aria-labelledby="review-h">
    <p class="kicker">Start here</p>
    <h2 id="review-h">Catch-up review</h2>
    <p class="lede">Everything before Midterm 2 in ${units.length} short units. Each unit opens with a few minutes of notes, then its questions.</p>
    <div class="segs modes" role="group" aria-label="Review length">${mode(false, 'Full review')}${mode(true, 'Quick review')}</div>
    <p class="hint">${settings.quick ? `Quick review: only the core questions (all multiple choice plus ${D.rqs.filter((q) => q.core && q.type === 'written').length} written), ${D.rqs.filter((q) => q.core).reduce((a, q) => a + q.points, 0)} points.` : `Full review: all ${D.rqs.length} questions, ${D.rExam.totalPoints} points.`}</p>
    <ol class="sessions">${D.rPlan.sessions.map(sessionCard).join('')}</ol>
    <p class="overlap">If you did the review, sessions 4 and 6 of the main plan overlap with it. Do only their written questions.</p>
  </section>`;
}
function sessionIds(s) {
  if (s.units) return s.units.flatMap((u) => unitQs(u).map((q) => q.id));
  return s.questionIds.length ? s.questionIds : redoIds();
}
function runBanner() {
  if (!run) return '';
  return `<div class="banner"><p>You're in <strong>Session ${run.session}</strong>.</p>
    <button type="button" class="btn primary" data-act="session-resume">Resume</button>
    <button type="button" class="btn" data-act="session-exit">End session</button></div>`;
}
function sessionCard(s) {
  const review = !!s.units;
  const redo = !review && !s.questionIds.length;
  const ids = sessionIds(s);
  const active = run && run.session === s.session;
  const minutes = review ? Math.round(reviewMinutes(s.units, settings.quick)) : s.minutes;
  const plural = ids.length === 1 ? '' : 's';
  const meta = redo ? `${minutes} min · ${ids.length} question${plural} marked missed or shaky right now (review and final)`
    : review ? `${minutes} min · units ${s.units.join(', ')} · ${ids.length} question${plural}`
      : `${minutes} min · ${ids.length} question${plural}: ${compactIds(ids)}`;
  const bars = redo ? '' : `<ul class="sprog">${[0, 1].map((p) => {
    const n = ids.filter((id) => finished(p, D.byId[id])).length;
    return `<li><span class="who">${esc(nameOf(p))}</span><div class="bar${n === ids.length ? ' ok' : ''}" role="img" aria-label="${esc(nameOf(p))}: ${n} of ${ids.length} done"><span style="width:${(100 * n / ids.length).toFixed(1)}%"></span></div><span>${n}/${ids.length}</span></li>`;
  }).join('')}</ul>`;
  const btns = active
    ? `<button type="button" class="btn primary" data-act="session-resume">Resume</button><button type="button" class="btn" data-act="session-start" data-n="${s.session}">Restart timer</button>`
    : `<button type="button" class="btn${run ? '' : ' primary'}" data-act="session-start" data-n="${s.session}"${redo && !ids.length ? ' disabled' : ''}>Start</button>`;
  return `<li class="session${active ? ' current' : ''}">
    <div class="snum${review ? ' r' : ''}" aria-hidden="true">${s.session}</div>
    <div><h2>${esc(s.title)}</h2><p class="meta">${meta}</p><p class="note">${esc(s.note)}</p>${bars}</div>
    <div class="sact">${btns}</div>
  </li>`;
}

/* ---------- question, notes, and summary views (share the sidebar layout) ---------- */
function shell(main, panel) {
  return `<div class="layout${panel ? ' with-panel' : ''}${ui.sbHidden ? ' sb-hidden' : ''}">
    <aside class="sidebar${ui.drawer ? ' open' : ''}" id="sidebar" aria-label="Question list">
      <button type="button" class="btn sm ghost sb-toggle sb-hide" data-act="sb-toggle" aria-controls="sidebar" aria-expanded="true" title="Hide question list ( [ )">« Hide list</button>
      ${sidebarHtml()}</aside>
    <main class="qmain" id="main">
      ${ui.sbHidden ? `<button type="button" class="btn sm ghost sb-toggle sb-show" data-act="sb-toggle" aria-controls="sidebar" aria-expanded="false" title="Show question list ( [ )">☰ Show question list</button>` : ''}
      <button type="button" class="btn drawer-btn" data-act="drawer" aria-expanded="${ui.drawer}" aria-controls="sidebar">${ui.drawer ? 'Hide' : 'Show'} question list</button>
      ${runStrip()}
      ${main}
    </main>
    ${panel}
  </div>`;
}
function viewQuestion() {
  const q = cur();
  return shell(questionHtml(q), ui.panel ? panelHtml(q) : '');
}
function stepButtons(finishLabel) {
  const next = nextId(), prev = prevId();
  const inRun = run && run.steps.includes(curHash());
  const nextBtn = next ? `<button type="button" class="btn primary" data-act="next" data-k="next">${D.byId[next] ? 'Next →' : `Next: ${esc(stepLabel(next))} →`}</button>`
    : inRun ? `<button type="button" class="btn primary" data-act="session-finish" data-k="next">Finish session</button>`
      : `<button type="button" class="btn" disabled>${finishLabel || 'Next →'}</button>`;
  return { prevBtn: `<button type="button" class="btn" data-act="prev" data-k="prev"${prev ? '' : ' disabled'}>← Previous</button>`, nextBtn };
}
function viewNotes() {
  const u = D.units[ui.unit];
  const first = unitQs(u.id)[0];
  const sect = D.bySection[u.guideSection];
  const { prevBtn } = stepButtons();
  const startHref = first ? '#' + first.id : '#' + u.id + '/done';
  return shell(`<article class="notes" aria-labelledby="qh">
    <div class="qtop">
      <p class="qmeta"><span class="qid">${u.id}</span>Catch-up review · unit ${D.rParts.indexOf(u) + 1} of ${D.rParts.length} · about ${u.notesMinutes} min read</p>
      <a class="link-btn" href="${startHref}" data-k="skip">Skip notes →</a>
    </div>
    <h1 id="qh">${esc(u.title)}</h1>
    <p class="topic">${esc(u.meetings)}</p>
    <div class="prose guide unit-notes">${u.notesHtml}</div>
    <footer class="qfoot">
      ${prevBtn}
      <div class="mid">${sect ? `<a class="btn ghost" href="#guide/${sect.slug}">Study guide: ${esc(sect.title)}</a>` : ''}</div>
      <a class="btn primary" href="${startHref}" data-k="next">Start questions →</a>
    </footer>
  </article>`, '');
}
function unitTally(p, u) {
  const qs = unitQs(u);
  let got = 0, tried = 0;
  qs.forEach((q) => { const s = score(p, q); if (s != null) { got += s; tried += q.points; } });
  return { qs, got, tried, total: qs.reduce((a, q) => a + q.points, 0), missed: qs.filter((q) => status(p, q) === 'missed'), shaky: qs.filter((q) => status(p, q) === 'shaky') };
}
function viewSummary() {
  const u = D.units[ui.unit];
  const { prevBtn, nextBtn } = stepButtons('Done');
  const cards = peopleShown().map((p) => {
    const t = unitTally(p, u.id);
    const list = (qs, label) => qs.length ? `<p class="hint">${label}</p><ul class="mlist">${qs.map((q) => `<li><a href="#${q.id}">${q.id}: ${esc(q.label)}</a></li>`).join('')}</ul>` : '';
    return `<section class="col">
      <div class="colhead"><h2>${esc(nameOf(p))}</h2><span class="score">${t.got} / ${t.total}</span></div>
      <div class="bar${t.got === t.total ? ' ok' : ''}" role="img" aria-label="${t.got} of ${t.total} points"><span style="width:${t.total ? (100 * t.got / t.total).toFixed(1) : 0}%"></span></div>
      ${t.tried < t.total ? `<p class="hint">${t.total - t.tried} points not revealed yet.</p>` : ''}
      ${list(t.missed, 'Missed:')}${list(t.shaky, 'Shaky:')}
      ${!t.missed.length && !t.shaky.length ? '<p class="result ok">Nothing missed in this unit.</p>' : ''}
    </section>`;
  }).join('');
  return shell(`<article class="summary" aria-labelledby="qh">
    <p class="qmeta"><span class="qid">${u.id}</span>Unit summary${settings.quick ? ' · quick review' : ''}</p>
    <h1 id="qh">${esc(u.title)}: done</h1>
    <div class="cols${peopleShown().length > 1 ? ' pair' : ''}">${cards}</div>
    <footer class="qfoot">${prevBtn}<div class="mid"><a class="btn ghost" href="#${u.id}">Reread notes</a></div>${nextBtn}</footer>
  </article>`, '');
}
function toggleSidebar() {
  ui.sbHidden = !ui.sbHidden;
  store.set(KEY.sbHidden, ui.sbHidden);
  render();
  const b = $(ui.sbHidden ? '.sb-show' : '.sb-hide');
  if (b && b.offsetParent) b.focus();
}
function sidebarHtml() {
  const filters = [['all', 'All'], ['none', 'Not started'], ['missed', 'Missed'], ['shaky', 'Shaky']];
  const chips = filters.map(([f, l]) => `<button type="button" class="chip${ui.filter === f ? ' on' : ''}" data-act="filter" data-f="${f}" aria-pressed="${ui.filter === f}">${l}</button>`).join('');
  const legend = `<p class="legend" aria-hidden="true">${pairView() ? `<span>Dots: ${esc(nameOf(0))}, then ${esc(nameOf(1))}</span>` : ''}<span><i class="dot"></i>new</span><span><i class="dot done"></i>done</span><span><i class="dot shaky"></i>shaky</span><span><i class="dot missed"></i>missed</span></p>`;
  const units = D.rParts.map(unitGroup).join('');
  const parts = D.parts.map((part) => {
    const qs = D.qs.filter((q) => q.part === part.id && matchesFilter(q));
    if (!qs.length) return '';
    return `<div class="spart"><h3>${part.id}. ${esc(part.title)}</h3><ul>${qs.map(sideItem).join('')}</ul></div>`;
  }).join('');
  return `<div class="filters" role="group" aria-label="Filter questions">${chips}</div>${legend}
    <h2 class="sgroup">Review${settings.quick ? ' <span>(quick)</span>' : ''}</h2>${units || '<p class="empty">Nothing matches this filter.</p>'}
    <h2 class="sgroup">Practice final</h2>${parts || '<p class="empty">Nothing matches this filter.</p>'}`;
}
function unitGroup(u) {
  const all = unitQs(u.id);
  const qs = all.filter(matchesFilter);
  if (ui.filter !== 'all' && !qs.length) return '';
  const here = (['notes', 'summary'].includes(ui.view) && ui.unit === u.id) || (ui.view === 'q' && cur().part === u.id);
  const open = ui.unitOpen[u.id] != null ? ui.unitOpen[u.id] : here || ui.filter !== 'all';
  const done = all.filter((q) => finished(settings.active, q)).length;
  const notesCur = ui.view === 'notes' && ui.unit === u.id;
  const sumCur = ui.view === 'summary' && ui.unit === u.id;
  return `<details class="unit" data-unit="${u.id}"${open ? ' open' : ''}>
    <summary><span class="sid">${u.id}</span><span class="stitle">${esc(u.title)}</span><span class="ucount" title="${esc(nameOf(settings.active))}: ${done} of ${all.length} done">${done}/${all.length}</span></summary>
    <ul>
      <li><a href="#${u.id}" class="sq sub${notesCur ? ' cur' : ''}"${notesCur ? ' aria-current="true"' : ''}><span class="sid">≡</span><span class="stitle">Notes</span><span></span></a></li>
      ${qs.map(sideItem).join('')}
      ${sumCur ? `<li><a href="#${u.id}/done" class="sq sub cur" aria-current="true"><span class="sid">✓</span><span class="stitle">Summary</span><span></span></a></li>` : ''}
    </ul>
  </details>`;
}
function sideItem(q) {
  const isCur = ui.view === 'q' && q.id === ui.qid;
  const inRun = run && run.ids.includes(q.id);
  const dots = peopleShown().map((p) => {
    const s = status(p, q);
    return `<span class="dot ${s}" title="${esc(nameOf(p))}: ${STATUS_LABEL[s]}"></span>`;
  }).join('');
  const sr = peopleShown().map((p) => `${nameOf(p)}: ${STATUS_LABEL[status(p, q)]}`).join(', ');
  const sid = isReview(q) ? q.id.split('-')[1] : q.id;
  return `<li><a href="#${q.id}" class="sq${isReview(q) ? ' sub' : ''}${isCur ? ' cur' : ''}${inRun ? ' inrun' : ''}"${isCur ? ' aria-current="true"' : ''}>
    <span class="sid">${sid}</span><span class="stitle">${esc(q.label)}</span>
    <span class="dots" aria-hidden="true">${dots}</span><span class="sr-only">${esc(q.id + '. ' + sr)}</span></a></li>`;
}
function runStrip() {
  if (!run) return '';
  const h = curHash();
  const i = run.steps.indexOf(h);
  const name = `Session ${run.session}`;
  if (i < 0) {
    return `<div class="runstrip"><span>${name} is running. This page isn't in it.</span><button type="button" class="btn sm" data-act="session-resume">Back to session</button></div>`;
  }
  const done = run.ids.filter((id) => peopleShown().every((p) => finished(p, D.byId[id]))).length;
  let where;
  if (run.units) {
    const u = h.split(/[-/]/)[0];
    const uq = run.ids.filter((id) => D.byId[id].part === u);
    where = `unit ${u} (${run.units.indexOf(u) + 1} of ${run.units.length}) · ${D.units[h] ? 'notes' : h.endsWith('/done') ? 'summary' : `question ${uq.indexOf(h) + 1} of ${uq.length}`}`;
  } else {
    where = `question ${run.ids.indexOf(h) + 1} of ${run.ids.length}`;
  }
  return `<div class="runstrip"><span><strong>${name}</strong> · ${where}</span>
    <div class="bar" role="img" aria-label="${done} of ${run.ids.length} questions finished"><span style="width:${(100 * done / Math.max(1, run.ids.length)).toFixed(1)}%"></span></div>
    <button type="button" class="link" data-act="session-exit">Leave session</button></div>`;
}
function questionHtml(q) {
  const part = partOf(q);
  const review = isReview(q);
  const revealed = viewRevealed(q.id);
  const ps = peopleShown();
  const pairCls = ps.length > 1 ? ' pair' : '';
  const sect = D.bySection[q.guideSection];
  const { prevBtn, nextBtn } = stepButtons();
  const order = review ? D.rOrder : D.order;
  const where = review ? `Review ${part.id}: ${esc(part.title)}` : `Part ${part.id}: ${esc(part.title)}`;
  return `<article class="question" aria-labelledby="qh">
    <div class="qtop">
      <p class="qmeta"><span class="qid">${q.id}</span>${where} · ${q.points} pts · about ${q.minutes} min · ${order.indexOf(q.id) + 1} of ${order.length}${review && !q.core ? ' · extra' : ''}</p>
      <div class="qtop-actions">${ui.panel || !sect ? '' : '<button type="button" class="btn ghost wide-only" data-act="panel-toggle">Show side panel</button>'}${tutorBtn()}</div>
    </div>
    <h1 id="qh">${q.type === 'mc' ? 'Question ' + q.id : esc(q.title)}</h1>
    <p class="topic">${esc(q.topic)}</p>
    <div class="prose prompt">${q.promptHtml}</div>
    ${examplesHtml(q)}
    ${q.type === 'mc' ? optionsHtml(q, revealed) : ''}
    <div class="cols${pairCls}${q.starter ? ' stack' : ''}">${ps.map((p) => personCol(p, q, revealed)).join('')}</div>
    ${revealed ? keyHtml(q) : revealBar(q)}
    ${revealed && q.type === 'written' ? `<h2 class="sub">Grade yourself against the checklist</h2><div class="cols${pairCls}">${ps.map((p) => gradeCol(p, q)).join('')}</div>` : ''}
    <footer class="qfoot">
      ${prevBtn}
      <div class="mid">
        ${review ? `<a class="btn ghost" href="#${q.part}" data-act="notes-link">Notes for this unit</a>` : ''}
        <a class="btn ghost" href="#guide${sect ? '/' + sect.slug : ''}" data-act="guide-link">Open study guide section</a>
        ${revealed ? retryHtml() : ''}
      </div>
      ${nextBtn}
    </footer>
  </article>`;
}
function optionsHtml(q, revealed) {
  const solo = !pairView();
  const items = q.options.map((o, i) => {
    const pickers = peopleShown().filter((p) => ent(p, q.id).choice === i && canSeeAnswer(p, q.id));
    let cls = '';
    if (revealed) cls = i === q.answerIndex ? 'right' : pickers.length ? 'wrong' : '';
    else if (pickers.length) cls = 'picked';
    const tags = [];
    if (pairView()) pickers.forEach((p) => tags.push(`<span class="badge">${esc(nameOf(p))}</span>`));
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
  const mine = canEdit(p);
  let body = '';
  if (q.type === 'mc') {
    const show = canSeeAnswer(p, q.id);
    if (pairView()) {
      body += `<div class="letters" role="group" aria-label="${name}'s answer">${q.options.map((_, i) => {
        let cls = e.choice === i && show ? ' on' : '';
        if (revealed) cls = i === q.answerIndex ? ' right' : e.choice === i ? ' wrong' : '';
        return `<button type="button" class="lbtn${cls}" data-act="mc-pick" data-p="${p}" data-i="${i}" data-k="l-${p}-${i}" aria-pressed="${e.choice === i && show}" aria-label="${name}: option ${LETTERS[i]}"${revealed || !mine ? ' disabled' : ''}>${LETTERS[i]}</button>`;
      }).join('')}</div>`;
    }
    if (revealed) body += mcResult(p, q);
    else if (!mine) body += `<p class="hint">${e.choice == null ? `Waiting for ${name} to pick.` : show ? `${name} locked in ${LETTERS[e.choice]}.` : `🔒 ${name} has locked in. You'll see their pick once you lock in yours.`}</p>`;
    else if (e.choice != null && !show) body += `<p class="hint">🔒 Locked in (hidden until you both answer). Pick another letter to change it.</p>`;
    else if (e.choice != null) body += `<p class="hint">Locked in ${LETTERS[e.choice]}. You can still change it until the answer shows.</p>`;
    else body += `<p class="hint">${pairView() ? 'Pick a letter to lock it in.' : 'Click an option to lock it in.'}</p>`;
  } else {
    const ro = (!!e.locked && !revealed) || !mine;
    if (!canSeeAnswer(p, q.id) && !mine) {
      // Rendered without the textarea on purpose: live sync can't fill in what isn't there.
      body += `<div class="hiddenans" role="note">🔒 ${name}'s answer is hidden until you lock in yours.<br><span class="hint">${e.locked ? `${name} has locked in.` : hasInput(e, q) ? `${name} is writing.` : `${name} hasn't started.`}</span></div>`;
      body += flagsHtml(p, q);
      return `<section class="col remote" aria-label="${name} (other laptop)"><div class="colhead"><h2>${name} <span class="other">other laptop</span></h2>${statusPill(p, q)}</div>${body}</section>`;
    }
    body += codeBoxHead(p, q, ro) + `<label class="sr-only" for="ta-${p}">${name}'s answer</label>
      ${q.starter ? `<div class="cwrap"><pre class="hl" aria-hidden="true"><code data-hl="ta-${p}">${highlightJava(boxText(p, q))}\n</code></pre>` : ''}<textarea id="ta-${p}" class="code${q.starter ? ' editor' : ''}" data-in="text" data-p="${p}" data-k="ta-${p}" spellcheck="false" autocapitalize="off" autocomplete="off"${ro ? ' readonly' : ''} placeholder="${mine ? 'Write your answer here. Tab inserts 4 spaces; press Esc, then Tab, to leave the box.' : 'Nothing written yet.'}">${esc(boxText(p, q))}</textarea>${q.starter ? '</div>' : ''}`;
    if (q.blanks.length) body += blanksHtml(p, q, e, revealed, ro);
    if (!revealed && !mine) {
      body += `<p class="hint">${e.locked ? `${name} locked in.` : `${name} is answering on the other laptop.`}</p>`;
    } else if (!revealed) {
      body += e.locked
        ? `<div class="row"><span class="hint">Locked in.</span><button type="button" class="btn sm" data-act="unlock" data-p="${p}" data-k="unlock-${p}">Change answer</button></div>`
        : `<div class="row"><button type="button" class="btn primary" data-act="lock" data-p="${p}" data-k="lock-${p}">Lock in</button></div>`;
    }
  }
  body += flagsHtml(p, q);
  return `<section class="col${mine ? '' : ' remote'}" aria-label="${name}${mine ? '' : ' (other laptop)'}"><div class="colhead"><h2>${name}${mine ? '' : ' <span class="other">other laptop</span>'}</h2>${statusPill(p, q)}</div>${body}</section>`;
}
// LeetCode-style "Example 1 / Input / Output / Explanation" blocks.
function examplesHtml(q) {
  if (!q.examples || !q.examples.length) return '';
  const items = q.examples.map((x, i) => `<div class="example">
      <p class="exh">Example ${i + 1}</p>
      <pre class="exbody"><b>Input:</b> ${esc(x.input)}
<b>Output:</b> ${esc(x.output)}${x.explain ? `\n<b>Explanation:</b> ${esc(x.explain)}` : ''}</pre>
    </div>`).join('');
  return `<section class="examples" aria-label="Examples">${items}${q.starterNote ? `<p class="hint">${esc(q.starterNote)}</p>` : ''}</section>`;
}
// The bar above a code answer: language, and a way back to the starter code.
function codeBoxHead(p, q, ro) {
  if (!q.starter) return '';
  let action = '';
  if (canEdit(p) && !ro) {
    action = ui.confirm === 'starter-' + p
      ? `<span class="confirm"><span>Replace your code with the starter?</span><button type="button" class="btn sm danger" data-act="starter-yes" data-p="${p}">Replace</button><button type="button" class="btn sm" data-act="confirm-no" data-k="starter-${p}">Cancel</button></span>`
      : `<button type="button" class="btn sm ghost" data-act="starter-reset" data-p="${p}" data-k="starter-${p}">Reset to starter</button>`;
  }
  return `<div class="codehead"><span class="lang">Java</span><span class="hint">${canEdit(p) ? 'Starter code: fill in the TODOs' : 'Their code'}</span>${action}</div>`;
}
function mcResult(p, q) {
  const e = ent(p, q.id);
  if (e.choice == null) return `<p class="result bad">No answer · 0/${q.points}</p>`;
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
  return `<div class="flags" role="group" aria-label="Mark this question for ${esc(nameOf(p))}">${opts.map(([v, l]) => `<button type="button" class="flag ${v}${f === v ? ' on' : ''}" data-act="flag" data-p="${p}" data-f="${v}" data-k="f-${p}-${v}" aria-pressed="${f === v}"${canEdit(p) ? '' : ' disabled'}>${l}</button>`).join('')}</div>`;
}
function revealBar(q) {
  if (pairView()) {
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
  const items = q.rubric.map((item, i) => `<li><label><input type="checkbox" data-in="rubric" data-p="${p}" data-i="${i}" data-k="r-${p}-${i}"${r[i] ? ' checked' : ''}${canEdit(p) ? '' : ' disabled'}><span>${esc(item)}</span></label></li>`).join('');
  return `<section class="col grade" aria-label="${esc(nameOf(p))}'s grade">
    <div class="colhead"><h3>${esc(nameOf(p))}</h3><span class="score ${missed ? 'bad' : 'ok'}">${score(p, q)} / ${q.points}</span></div>
    <ul class="rubric">${items}</ul>
    <div class="override">
      <label for="ov-${p}">Override score</label>
      <input id="ov-${p}" type="number" inputmode="numeric" min="0" max="${q.points}" step="1" data-in="override" data-p="${p}" data-k="ov-${p}" value="${hasOv ? e.override : ''}" placeholder="${auto}"${canEdit(p) ? '' : ' readonly'}>
      <span class="hint">From the checklist: ${auto} of ${q.points}.${hasOv && canEdit(p) ? ` <button type="button" class="link" data-act="clear-override" data-p="${p}">Use checklist score</button>` : ''}</span>
    </div>
    ${missed ? `<p class="hint bad">Counts as missed${e.flag ? ' (but your flag wins)' : ''}: under 70% of the points, or a short answer is wrong.</p>` : ''}
  </section>`;
}
function retryHtml() {
  if (ui.confirm === 'retry') {
    return `<span class="confirm"><span>Clear ${settings.pair && !room ? 'both answers' : 'your answer'} and try again?</span>
      <button type="button" class="btn sm danger" data-act="retry-yes">Clear</button><button type="button" class="btn sm" data-act="confirm-no" data-k="retry">Cancel</button></span>`;
  }
  return '<button type="button" class="btn ghost" data-act="retry" data-k="retry">Try again</button>';
}
function tutorBtn() {
  const forP = ui.tutorFor != null ? ui.tutorFor : settings.active;
  const modes = [['hint', 'Hint', 'One nudge, no answer'], ['check', 'Check my answer', 'Grades it against the key'], ['explain', 'Explain', 'Walks through the answer'], ['similar', 'Similar question', 'A fresh question on the same idea']];
  const who = pairView() ? `<div class="tm-who"><span>Ask as</span><div class="segs" role="group" aria-label="Ask as">${[0, 1].map((p) => `<button type="button" class="seg${forP === p ? ' on' : ''}" data-act="tutor-for" data-p="${p}" aria-pressed="${forP === p}">${esc(nameOf(p))}</button>`).join('')}</div></div>` : '';
  const menu = ui.menu ? `<div class="tmenu" role="menu" aria-label="Tutor mode">${who}${modes.map(([m, l, d]) => `<button type="button" role="menuitem" data-act="tutor" data-mode="${m}" data-k="tm-${m}"><strong>${l}</strong><span>${d}</span></button>`).join('')}</div>` : '';
  return `<div class="tmenu-wrap"><button type="button" class="btn tutor" data-act="tutor-menu" data-k="tutor-btn" aria-haspopup="menu" aria-expanded="${ui.menu}">Ask tutor ▾</button>${menu}</div>`;
}
function panelHtml(q) {
  const s = D.bySection[q.guideSection];
  const notes = ui.panelKind === 'notes' && isReview(q);
  const u = notes ? D.units[q.part] : null;
  const switchBtn = isReview(q)
    ? `<button type="button" class="btn sm" data-act="panel-kind" data-v="${notes ? 'guide' : 'notes'}">${notes ? 'Study guide' : 'Unit notes'}</button>` : '';
  const full = notes ? `<a class="btn sm" href="#${u.id}">Full view</a>` : s ? `<a class="btn sm" href="#guide/${s.slug}">Full view</a>` : '';
  const body = notes ? `<h2>${u.id}. ${esc(u.title)}</h2><p class="topic">${esc(u.meetings)}</p>${u.notesHtml}` : s ? s.html : '<p>No matching section.</p>';
  return `<aside class="gpanel" id="gpanel" aria-label="${notes ? 'Unit notes' : 'Study guide section'}" tabindex="-1">
    <div class="gphead"><p class="kicker">${notes ? 'Unit notes' : 'Study guide'}</p><div>${switchBtn}${full}
      <button type="button" class="btn sm" data-act="panel-toggle">Hide</button></div></div>
    <div class="prose guide">${body}</div>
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
    <p class="lede">Points from revealed questions. Written questions use your checklist score or your override.${settings.quick ? ' The review counts only core questions while quick review is on.' : ''}</p></header>
    <div class="scards">${[0, 1].map(scoreCard).join('')}</div>
  </div>`;
}
// Tally one section (groups = units or parts) for one person; topics lost go into the shared `lost` map.
function sectionTally(p, groups, qsOf, lost, missed) {
  let earned = 0, revealed = 0, tried = 0, total = 0, count = 0;
  const bars = groups.map((g) => {
    const qs = qsOf(g.id);
    const gTotal = qs.reduce((a, q) => a + q.points, 0);
    let got = 0;
    qs.forEach((q) => {
      const s = score(p, q);
      if (s != null) { got += s; revealed++; tried += q.points; lost[q.topic] = (lost[q.topic] || 0) + (q.points - s); }
      if (status(p, q) === 'missed') missed.push(q);
    });
    earned += got; total += gTotal; count += qs.length;
    return `<li><div class="bl"><span>${g.id}. ${esc(g.title)}</span><span>${got} / ${gTotal}</span></div>
      <div class="bar" role="img" aria-label="${got} of ${gTotal} points"><span style="width:${gTotal ? (100 * got / gTotal).toFixed(1) : 0}%"></span></div></li>`;
  }).join('');
  return { earned, revealed, tried, total, count, bars };
}
function totalHtml(label, t) {
  return `<div class="total"><p class="tlabel">${label}</p><p class="big">${t.earned}<small> / ${t.total}</small></p>
    <p class="hint">${t.revealed} of ${t.count} revealed${t.tried ? ` · ${Math.round(100 * t.earned / t.tried)}% of the points tried` : ''}</p></div>`;
}
function scoreCard(p) {
  const lost = {}, missedR = [], missedF = [];
  const rev = sectionTally(p, D.rParts, unitQs, lost, missedR);
  // The review total comes from the JSON (all questions) or from the core questions in quick mode.
  rev.total = settings.quick ? D.rqs.filter((q) => q.core).reduce((a, q) => a + q.points, 0) : D.rExam.totalPoints;
  const fin = sectionTally(p, D.parts, (id) => D.qs.filter((q) => q.part === id), lost, missedF);
  fin.total = D.exam.totalPoints;
  const topics = Object.entries(lost).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 6);
  const topicHtml = topics.length ? `<ol class="tlist">${topics.map(([t, v]) => `<li>${esc(t)}: <strong>${v}</strong> point${v === 1 ? '' : 's'} lost</li>`).join('')}</ol>` : '<p class="hint">No points lost yet.</p>';
  const list = (qs) => `<ul class="mlist">${qs.map((q) => `<li><a href="#${q.id}">${q.id}: ${esc(q.label)}</a>${score(p, q) != null ? ` <span class="hint">(${score(p, q)}/${q.points})</span>` : ''}</li>`).join('')}</ul>`;
  const missedHtml = missedR.length || missedF.length
    ? `${missedR.length ? `<p class="hint">Review</p>${list(missedR)}` : ''}${missedF.length ? `<p class="hint">Practice final</p>${list(missedF)}` : ''}`
    : '<p class="hint">Nothing missed yet.</p>';
  return `<section class="scard">
    <h2>${esc(nameOf(p))}</h2>
    <div class="totals">${totalHtml(`Catch-up review${settings.quick ? ' (quick)' : ''}`, rev)}${totalHtml('Practice final', fin)}</div>
    <h3>Review: points by unit</h3><ul class="pbars">${rev.bars}</ul>
    <h3>Practice final: points by part</h3><ul class="pbars">${fin.bars}</ul>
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
      <fieldset class="field"><legend>Studying as</legend>${[0, 1].map((p) => `<label class="radio"><input type="radio" name="active" value="${p}"${s.active === p ? ' checked' : ''}${room ? ' disabled' : ''}> Person ${p + 1}</label>`).join('')}${room ? '<p class="hint">Set by the study room: this laptop is always the same person.</p>' : ''}</fieldset>
      <label class="check"><input type="checkbox" name="pair"${s.pair ? ' checked' : ''}><span><strong>Pair mode</strong>: one laptop, two answer boxes on every question. The answer shows once you both lock in.</span></label>
      <button type="submit" class="btn primary">${first ? 'Start studying' : 'Save'}</button>
    </form>
    ${first ? '' : togetherCard() + dataHtml()}
  </div>`;
}
function togetherCard() {
  return `<section class="data">
    <h2>Study together</h2>
    <p class="hint">${room ? `This laptop is in a study room as <strong>${esc(nameOf(room.me))}</strong>. Progress syncs live with the other laptop.` : 'Use two laptops and see each other’s answers live. One of you creates a room and sends the link.'}</p>
    <div class="row"><a class="btn${room ? '' : ' primary'}" href="#together">${room ? 'Room settings' : 'Study together'}</a></div>
  </section>`;
}
/* ---------- study together (live sync room) ---------- */
function roomLink() { return `${location.origin}${location.pathname}#room-${room.code}`; }
function viewTogether() {
  const head = `<header class="pagehead"><p class="kicker">Two laptops</p><h1>Study together</h1>
    <p class="lede">Join the same room on both laptops. Each laptop is one person; locks, picks, typing, rubric ticks, and flags show up on the other laptop within a second or two. Everything is still saved on this laptop first, so a Wi-Fi drop loses nothing.</p></header>`;
  if (!room) {
    return `<div class="page narrow">${head}
      <section class="data first"><h2>Start a room</h2>
        <p class="hint">Makes a private room code and a link to send to the other laptop. Your progress on this laptop comes with you.</p>
        <div class="row"><button type="button" class="btn primary" data-act="room-create">Create room</button></div></section>
      <section class="data"><h2>Join a room</h2>
        <form class="joinform" data-form="join"><label for="room-code">Room code or link</label>
          <div class="row"><input id="room-code" name="code" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Paste the code or the #room- link" data-k="room-code"><button type="submit" class="btn primary">Join room</button></div></form></section>
    </div>`;
  }
  const me = room.me;
  return `<div class="page narrow">${head}
    <section class="data first">
      <h2>Room</h2>
      <p class="roomstatus">Status: <strong id="room-status">${SYNC_LABEL[syncState.status]}${syncState.error ? ': ' + esc(syncState.error) : ''}</strong>
        ${syncState.status === 'error' || syncState.status === 'off' ? '<button type="button" class="btn sm" data-act="room-retry">Retry</button>' : ''}</p>
      <label class="fieldlabel" for="room-code-out">Room code</label>
      <div class="row"><input id="room-code-out" class="mono" type="text" readonly value="${room.code}"><button type="button" class="btn" data-act="room-copy" data-v="code">Copy code</button></div>
      <label class="fieldlabel" for="room-link-out">Link for the other laptop</label>
      <div class="row"><input id="room-link-out" class="mono" type="text" readonly value="${esc(roomLink())}"><button type="button" class="btn" data-act="room-copy" data-v="link">Copy link</button></div>
      <p class="hint">Anyone with this code can see and change the room's progress, so only send it to your study partner.</p>
    </section>
    <section class="data">
      <h2>This laptop is</h2>
      <div class="segs whoami" role="group" aria-label="This laptop is">${[0, 1].map((p) => `<button type="button" class="seg${me === p ? ' on' : ''}" data-act="room-me" data-p="${p}" aria-pressed="${me === p}">${esc(nameOf(p))}</button>`).join('')}</div>
      <p class="hint">You can only edit your own answers here. The other person's answers show live and read-only. Change names on the <a href="#people">people page</a>; they sync too.</p>
    </section>
    <section class="data">
      <h2>Leave</h2>
      <p class="hint">Stops syncing. Everything stays on this laptop, and rejoining later catches up.</p>
      <div class="row"><button type="button" class="btn danger" data-act="room-leave">Leave room</button></div>
    </section>
  </div>`;
}
function dataHtml() {
  const resets = [0, 1].map((p) => ui.confirm === 'reset-' + p
    ? `<span class="confirm"><span>Erase all of ${esc(nameOf(p))}'s progress? This can't be undone.</span><button type="button" class="btn sm danger" data-act="reset-yes" data-p="${p}">Erase</button><button type="button" class="btn sm" data-act="confirm-no" data-k="reset-${p}">Cancel</button></span>`
    : `<button type="button" class="btn danger" data-act="reset" data-p="${p}" data-k="reset-${p}"${canEdit(p) ? '' : ` disabled title="Only ${esc(nameOf(p))}'s laptop can reset their progress"`}>Reset ${esc(nameOf(p))}</button>`).join('');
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
    const nid = nextSessionOf(m.session);
    const next = nid != null ? findSession(nid) : null;
    const mins = next ? (next.units ? Math.round(reviewMinutes(next.units, settings.quick)) : next.minutes) : 0;
    title = 'Break’s over';
    body = next ? `<p>Next up: <strong>Session ${next.session}</strong>, ${esc(next.title)} (${mins} min).</p>` : '<p>That was the last session. Good luck on the exam.</p>';
    btns = next ? `<button type="button" class="btn primary" data-act="next-session">Start Session ${next.session}</button><button type="button" class="btn" data-act="modal-close">Not yet</button>`
      : '<button type="button" class="btn primary" data-act="modal-close">Close</button>';
  } else if (m.type === 'whoami') {
    title = 'Which one are you?';
    body = '<p>This laptop will edit only your answers. The other person’s answers show up live, read-only.</p>';
    btns = [0, 1].map((p) => `<button type="button" class="btn primary" data-act="room-me" data-p="${p}">I’m ${esc(nameOf(p))}</button>`).join('');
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
  let s = wroteSomething(q, e.text) ? e.text.replace(/\s+$/, '') : q.starter ? '(only the starter code so far)' : '(nothing written yet)';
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
  lines.push(`Active person: ${nameOf(settings.active)}`, `Mode: ${pairView() ? 'pair (both people answer)' : 'solo'}`);
  if (room) lines.push(`Live sync: two laptops; this laptop is ${room.me != null ? nameOf(room.me) : 'not chosen yet'}. Status: ${SYNC_LABEL[syncState.status]}.`);
  if (run) lines.push(`Study session: ${run.session}`);
  if (ui.view === 'q') {
    const q = cur();
    lines.push(`Current question: ${q.id} (${q.type === 'mc' ? 'multiple choice' : 'written'}, ${q.points} points, part ${q.part})`);
    lines.push(`Question: ${questionLine(q)}`);
    lines.push(`Answer revealed: ${viewRevealed(q.id) ? 'yes' : 'no'}`);
    peopleShown().forEach((p) => {
      const e = ent(p, q.id);
      // The person at this screen always sees their own; the other's follows canSeeAnswer.
      const hidden = p !== (room ? room.me : settings.active) && !canSeeAnswer(p, q.id);
      lines.push('', `${nameOf(p)}'s answer${e.locked ? ' (locked in)' : ''}:`, hidden ? (room ? `(hidden: ${nameOf(room.me)} hasn't locked in their own answer yet)` : '(hidden until the answer is revealed)') : answerText(p, q));
    });
  } else if (ui.view === 'notes' || ui.view === 'summary') {
    const u = D.units[ui.unit];
    lines.push(`View: catch-up review unit ${u.id} (${u.title}), ${ui.view === 'notes' ? 'reading the notes' : 'unit summary'}. No question open.`);
  } else {
    lines.push(`View: ${ui.view} (no question open)`);
  }
  el.textContent = lines.join('\n');
}
function copyTutor(mode) {
  const q = cur();
  const p = pairView() && ui.tutorFor != null ? ui.tutorFor : settings.active;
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
  const s = n == null ? null : findSession(n);
  if (!s) { toast('That was the last session.'); go('home'); return; }
  ui.modal = null;
  if (s.units) {
    const steps = reviewSteps(s.units);
    run = { session: n, units: s.units.slice(), steps, ids: steps.filter((h) => D.byId[h]) };
    store.set(KEY.run, run);
    startTimer('session', Math.round(reviewMinutes(s.units, settings.quick)), n);
    go(steps[0]);
    return;
  }
  const ids = sessionIds(s).slice();
  if (!ids.length) { toast('Nothing is marked missed or shaky yet.'); return; }
  run = { session: n, ids, steps: ids };
  store.set(KEY.run, run);
  startTimer('session', s.minutes, n);
  go(firstOpen(ids, !s.questionIds.length));
}
function firstOpen(ids, redo) {
  if (redo) return ids[0];
  return ids.find((id) => !peopleShown().every((p) => finished(p, D.byId[id]))) || ids[0];
}
function resumeSession() {
  if (!run) return;
  if (run.units) {
    const open = run.ids.find((id) => !peopleShown().every((p) => finished(p, D.byId[id])));
    if (!open) { go(run.steps[run.steps.length - 1]); return; }
    const u = D.byId[open].part;
    const startedUnit = unitQs(u).some((q) => peopleShown().some((p) => finished(p, q)));
    go(startedUnit ? open : u);
    return;
  }
  const s = findSession(run.session);
  go(firstOpen(run.ids, !!s && !s.questionIds.length));
}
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
  // progress holds both sections: practice-final IDs (A1, C2...) and review IDs (R3-W1...).
  const data = { app: APP_ID, version: 2, mcOrder: MC_ORDER, sections: ['review', 'final'], exportedAt: new Date().toISOString(), names: settings.names, progress };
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
  const oldMcOrder = !(data.mcOrder >= MC_ORDER);
  [0, 1].forEach((p) => {
    const incoming = Object.assign({}, asObject(data.progress[p]));
    if (oldMcOrder) {
      FINAL_MC_IDS.forEach((id) => {
        const b = incoming[id];
        if (b && typeof b === 'object' && b.choice != null) {
          // Exported before the options were reordered: the pick points at the old order.
          const keep = Object.assign({}, b);
          delete keep.choice; delete keep.locked; delete keep.revealed;
          incoming[id] = keep;
        }
      });
    }
    const ids = mergeEntries(p, incoming).map((c) => c.id);
    changed += ids.length;
    // An import into a room goes to the room too.
    if (room && sync && ids.length) sync.pushMany(p, ids);
  });
  return changed;
}
// The one merge rule for import and live sync: per entry, the newer `t` wins.
// Returns [{ id, before }] for the entries that changed.
function mergeEntries(p, incoming) {
  const changed = [];
  Object.keys(asObject(incoming)).forEach((id) => {
    const b = incoming[id], a = progress[p][id];
    if (!D.byId[id] || !b || typeof b !== 'object') return;
    if (!a || (b.t || 0) > (a.t || 0)) { changed.push({ id, before: a || {} }); progress[p][id] = b; }
  });
  if (changed.length) saveProgress(p);
  return changed;
}

/* ============================================================
   Live sync glue (Firestore code lives in sync.js, loaded only in a room)
   ============================================================ */
function newRoomCode() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = crypto.getRandomValues(new Uint8Array(20));
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}
function parseRoomCode(text) {
  const s = String(text || '').trim();
  const m = s.match(/room-([A-Za-z0-9]{20})(?![A-Za-z0-9])/);
  if (m) return m[1];
  return ROOM_CODE.test(s) ? s : null;
}
function joinRoom(text, me) {
  const code = parseRoomCode(text);
  if (!code) return false;
  if (room && room.code === code) return true;
  leaveRoom(true);
  const remembered = store.get(KEY.roomMe, {})[code];
  room = { code, me: me != null ? me : remembered === 0 || remembered === 1 ? remembered : null };
  if (room.me != null) settings.active = room.me;
  settings.pair = true;
  saveRoom();
  saveSettings();
  startSync();
  return true;
}
function setMode(pair) {
  if (settings.pair === pair) return;
  settings.pair = pair;
  ui.tutorFor = null;
  saveSettings();
  render();
  toast(pair ? 'Pair mode: the answer shows once you both lock in' : 'Solo mode: the answer shows as soon as you lock in');
}
function setRoomMe(p) {
  room.me = p;
  saveRoom();
  const map = store.get(KEY.roomMe, {});
  map[room.code] = p;
  store.set(KEY.roomMe, map);
  settings.active = p;
  ui.tutorFor = null;
  saveSettings();
}
function leaveRoom(quiet) {
  if (sync) sync.leave();
  sync = null;
  syncConnecting = false;
  syncQueue.clear();
  room = null;
  saveRoom();
  syncState.status = 'off';
  if (!quiet) toast('Left the room. Progress stays on this laptop.');
}
async function startSync() {
  if (!room || sync || syncConnecting) return;
  syncConnecting = true;
  const code = room.code;
  setSyncStatus('connecting');
  try {
    const mod = await import('./sync.js?v=' + ASSET_V);
    const conn = await mod.connect({
      code,
      getEntries: (p) => progress[p],
      applyRemote: (p, entries) => applyRemote(p, entries),
      getNames: () => settings.names.slice(),
      applyNames,
      setStatus: setSyncStatus,
    });
    syncConnecting = false;
    if (!room || room.code !== code) { conn.leave(); return; }
    sync = conn;
    // Push changes made while connecting.
    [0, 1].forEach((p) => {
      const ids = [...syncQueue].filter((k) => k.startsWith(p + ':')).map((k) => k.slice(2));
      if (ids.length) sync.pushMany(p, ids);
    });
    syncQueue.clear();
  } catch (err) {
    syncConnecting = false;
    console.warn('sync failed to start', err);
    setSyncStatus(navigator.onLine ? 'error' : 'offline', navigator.onLine ? (err && err.message) || String(err) : '');
  }
}
// Remote entries arrive here (from the first join and from every snapshot).
function applyRemote(p, entries) {
  const changes = mergeEntries(p, entries);
  if (!changes.length) return;
  const me = room ? room.me : null;
  if (me != null && p !== me) {
    // Reveal on this laptop when both are locked, or when the other laptop pressed "reveal anyway".
    changes.forEach(({ id }) => {
      const mine = ent(me, id), other = ent(p, id);
      if (mine.revealed) return;
      if ((mine.locked && other.locked) || (other.revealAnyway && other.revealed)) {
        patch(me, id, { locked: true, revealed: true });
      }
    });
  }
  refreshAfterRemote(p, changes);
}
// Re-render only what changed, and never rebuild the text box this person is typing in.
function refreshAfterRemote(p, changes) {
  updateTutorContext();
  if (!settings || ui.modal) return;
  const here = changes.find((c) => ui.view === 'q' && c.id === ui.qid);
  if (here) {
    const after = ent(p, here.id);
    const keys = new Set(Object.keys(after).concat(Object.keys(here.before)));
    keys.delete('t');
    const onlyTyping = [...keys].every((k) => ['text', 'blanks'].includes(k) || JSON.stringify(after[k]) === JSON.stringify(here.before[k]));
    if (onlyTyping && !canEdit(p) && $(`[data-k="ta-${p}"]`)) {
      const ta = $(`[data-k="ta-${p}"]`);
      ta.value = after.text || '';
      autogrow(ta);
      (after.blanks || []).forEach((v, i) => { const b = $(`[data-k="b-${p}-${i}"]`); if (b) b.value = v || ''; });
      refreshSidebar();
      return;
    }
    render();
    return;
  }
  if (['q', 'notes', 'summary'].includes(ui.view)) { refreshSidebar(); return; }
  if (['home', 'scores'].includes(ui.view)) render();
}
function applyNames(names) {
  if (!settings || !Array.isArray(names) || names.length !== 2) return;
  const clean = names.map((n, i) => String(n || '').trim().slice(0, 24) || DEFAULT_NAMES[i]);
  if (clean[0] === settings.names[0] && clean[1] === settings.names[1]) return;
  settings.names = clean;
  saveSettings();
  // Don't rebuild a form someone is typing in.
  if (isTyping(document.activeElement)) renderHeader();
  else render();
}
function copyRoom(which) {
  const text = which === 'link' ? roomLink() : room.code;
  const ok = () => toast(which === 'link' ? 'Link copied. Send it to the other laptop.' : 'Room code copied.');
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok, () => (fallbackCopy(text) ? ok() : toast('Copy blocked. Select the text and copy it.')));
  else if (fallbackCopy(text)) ok();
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
  person(ev, t, p) { if (room) return; settings.active = p; ui.tutorFor = null; saveSettings(); render(); },
  pair() { setMode(!settings.pair); },
  mode(ev, el) { setMode(el.dataset.m === "pair"); },
  theme() {
    const order = ['auto', 'light', 'dark'];
    store.set(KEY.theme, order[(order.indexOf(themePref()) + 1) % 3]);
    applyTheme();
    render();
  },
  filter(ev, t) { ui.filter = t.dataset.f; render(); },
  drawer() { ui.drawer = !ui.drawer; render(); },
  'sb-toggle'() { toggleSidebar(); },
  'mc-pick'(ev, t, p, i) {
    const q = cur();
    if (viewRevealed(q.id)) return;
    patch(p, q.id, { choice: i });
    lockIn(p, q.id);
    render();
  },
  lock(ev, t, p) { lockIn(p, cur().id); render(); },
  unlock(ev, t, p) { patch(p, cur().id, { locked: false }); render(); },
  reveal() {
    // In a room this laptop reveals its own entry; the flag tells the other laptop to reveal too.
    if (room) patch(room.me, cur().id, { locked: true, revealed: true, revealAnyway: true });
    else revealFor(peopleShown(), cur().id);
    render();
  },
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
    peopleShown().filter(canEdit).forEach((p) => clearEntry(p, id));
    ui.confirm = null;
    render();
    const ta = $('textarea[data-in="text"]');
    if (ta) ta.focus();
  },
  'confirm-no'() { ui.confirm = null; render(); },
  'tutor-menu'() { ui.menu = !ui.menu; render(); if (ui.menu) { const b = $('.tmenu [role="menuitem"]'); if (b) b.focus(); } },
  'tutor-for'(ev, t, p) { ui.tutorFor = p; ui.menu = true; render(); },
  tutor(ev, t) { copyTutor(t.dataset.mode); ui.menu = false; render(); const b = $('[data-k="tutor-btn"]'); if (b) b.focus(); },
  'session-start'(ev, t) { const v = t.dataset.n; startSession(/^\d+$/.test(v) ? +v : v); },
  quick(ev, t) {
    settings.quick = t.dataset.v === '1';
    saveSettings();
    if (run && run.units) { const s = findSession(run.session); run.steps = reviewSteps(s.units); run.ids = run.steps.filter((h) => D.byId[h]); store.set(KEY.run, run); }
    render();
  },
  'panel-kind'(ev, t) { ui.panelKind = t.dataset.v; render(); const g = $('#gpanel'); if (g) g.scrollTop = 0; },
  'session-resume'() { resumeSession(); },
  'session-exit'() { endRun(); render(); },
  'session-finish'() { const n = run ? run.session : 0; endRun(); toast(`Session ${n} done.`); go('home'); },
  'timer-pause'() { if (timer && timer.endAt) { timer.remainingMs = timerLeft(); timer.endAt = null; store.set(KEY.timer, timer); render(); } },
  'timer-resume'() { if (timer && !timer.endAt) { timer.endAt = Date.now() + timer.remainingMs; store.set(KEY.timer, timer); render(); } },
  'timer-stop'() { timer = null; store.remove(KEY.timer); render(); },
  'break-start'() { const n = ui.modal ? ui.modal.session : 0; ui.modal = null; startTimer('break', D.plan.breakMinutesBetweenSessions, n); render(); },
  'next-session'() { const n = ui.modal ? nextSessionOf(ui.modal.session) : null; ui.modal = null; startSession(n); },
  'modal-close'() { ui.modal = null; render(); },
  'panel-toggle'() { ui.panel = !ui.panel; store.set(KEY.panel, ui.panel); render(); },
  'guide-link'(ev) {
    if (!window.matchMedia(WIDE).matches || !D.bySection[cur().guideSection]) return; // normal navigation
    openPanel(ev, 'guide');
  },
  'notes-link'(ev) {
    if (!window.matchMedia(WIDE).matches) return; // narrow screens go to the unit's notes page
    openPanel(ev, 'notes');
  },
  'room-create'() {
    joinRoom(newRoomCode(), settings.active);
    setRoomMe(settings.active);
    render();
  },
  'room-copy'(ev, t) { copyRoom(t.dataset.v); },
  'room-me'(ev, t, p) {
    setRoomMe(p);
    if (ui.modal && ui.modal.type === 'whoami') ui.modal = null;
    toast(`This laptop is ${nameOf(p)}.`);
    render();
  },
  'room-leave'() { leaveRoom(); render(); },
  'room-retry'() { if (room && !sync) startSync(); },
  'starter-reset'(ev, t, p) {
    const e = ent(p, cur().id);
    if (e.text == null || e.text === cur().starter) { toast('Already the starter code.'); return; }
    ui.confirm = 'starter-' + p;
    render();
  },
  'starter-yes'(ev, t, p) {
    patch(p, cur().id, { text: null }); // null = show the starter again
    ui.confirm = null;
    render();
    const ta = $(`[data-k="ta-${p}"]`);
    if (ta) ta.focus();
  },
  export() { exportProgress(); },
  import() { $('#import-file').click(); },
  reset(ev, t, p) { ui.confirm = 'reset-' + p; render(); },
  'reset-yes'(ev, t, p) {
    if (!canEdit(p)) return;
    if (room) {
      // Empty entries with a newer t replace the room's copies.
      const ids = Object.keys(progress[p]);
      const now = Date.now();
      ids.forEach((id) => { progress[p][id] = { t: now }; });
      saveProgress(p);
      if (sync) sync.pushMany(p, ids); else ids.forEach((id) => syncQueue.add(p + ':' + id));
    } else {
      progress[p] = {};
      saveProgress(p);
    }
    if (run) { endRun(); }
    ui.confirm = null;
    toast(`Reset ${nameOf(p)}'s progress.`);
    render();
  },
};

function openPanel(ev, kind) {
  ev.preventDefault();
  if (!ui.panel || ui.panelKind !== kind) { ui.panel = true; ui.panelKind = kind; store.set(KEY.panel, true); render(); }
  const g = $('#gpanel');
  if (g) { g.scrollTop = 0; g.focus({ preventScroll: true }); }
}
function onClick(ev) {
  const sum = ev.target.closest('details.unit > summary');
  if (sum) { const d = sum.parentElement; ui.unitOpen[d.dataset.unit] = !d.open; }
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
    patch(p, q.id, { text: t.value }, { typing: true });
    autogrow(t);
  } else {
    const arr = (ent(p, q.id).blanks || []).slice();
    arr[+t.dataset.i] = t.value;
    patch(p, q.id, { blanks: arr }, { typing: true });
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
  if (!['q', 'notes', 'summary'].includes(ui.view) || ui.modal || isTyping(t) || ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
  if (ev.key === '[') { ev.preventDefault(); toggleSidebar(); return; }
  if (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
    const id = ev.key === 'ArrowLeft' ? prevId() : nextId();
    if (id) { ev.preventDefault(); go(id); }
  }
}
function onSubmit(ev) {
  const form = ev.target;
  if (form.dataset.form === 'join') {
    ev.preventDefault();
    const text = new FormData(form).get('code');
    if (joinRoom(text)) render();
    else toast('That doesn’t look like a room code. It is 20 letters and digits.');
    return;
  }
  if (form.dataset.form !== 'setup') return;
  ev.preventDefault();
  const fd = new FormData(form);
  const first = !settings;
  settings = {
    names: [0, 1].map((p) => String(fd.get('name' + p) || '').trim().slice(0, 24) || DEFAULT_NAMES[p]),
    // In a room the person is fixed to this laptop's.
    active: room && room.me != null ? room.me : fd.get('active') === '1' ? 1 : 0,
    pair: fd.get('pair') === 'on',
    quick: !!(settings && settings.quick), // keep the review mode; this form doesn't show it
  };
  saveSettings();
  if (sync) sync.pushNames();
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
function prepQuestion(q, sec) {
  const out = Object.assign({}, q, { sec, blanks: q.blanks || [], rubric: q.rubric || [] });
  ['promptHtml', 'answerHtml', 'explanationHtml'].forEach((k) => { if (out[k]) out[k] = colorCodeBlocks(out[k]); });
  const st = D.starters[q.id];
  if (st && q.type === 'written') {
    out.starter = st.starter;
    out.examples = st.examples || [];
    out.starterNote = st.note || '';
  }
  // Sidebar label: written questions use their title; MC uses the topic (final) or the start of the prompt (review).
  out.label = q.type === 'written' ? q.title : sec === 'final' ? q.topic : plain(q.promptHtml).slice(0, 70);
  return out;
}
function buildData(exam, plan, rExam, rPlan) {
  D.exam = exam;
  D.plan = plan;
  D.parts = exam.parts;
  D.qs = exam.questions.map((q) => prepQuestion(q, 'final'));
  D.order = D.qs.map((q) => q.id);
  D.rExam = rExam;
  D.rPlan = rPlan;
  D.rParts = rExam.parts.map((p) => Object.assign({}, p, { notesHtml: mdToHtml(p.notesMd) }));
  D.rParts.forEach((p) => { D.units[p.id] = p; });
  D.rqs = rExam.questions.map((q) => prepQuestion(q, 'review'));
  D.rOrder = D.rqs.map((q) => q.id);
  D.qs.concat(D.rqs).forEach((q) => { D.byId[q.id] = q; });
}
// One markdown renderer for the study guide and the review notes.
function mdToHtml(md) {
  const html = window.marked && typeof window.marked.parse === 'function' ? window.marked.parse(md) : `<pre>${esc(md)}</pre>`;
  const box = document.createElement('div');
  box.innerHTML = html;
  $$('[id]', box).forEach((el) => el.removeAttribute('id'));
  return colorCodeBlocks(box.innerHTML);
}
function buildGuide(md) {
  const box = document.createElement('div');
  box.innerHTML = mdToHtml(md);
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
  document.addEventListener('scroll', (ev) => { const t = ev.target; if (t && t.matches && t.matches('textarea.editor')) paintScroll(t); }, true);
  document.addEventListener('change', onChange);
  document.addEventListener('keydown', onKey);
  document.addEventListener('submit', onSubmit);
  document.addEventListener('focusin', (ev) => { if (ev.target.matches && ev.target.matches('textarea[data-in="text"]')) ui.escTab = false; });
  $('#import-file').addEventListener('change', onImportFile);
  if (window.ResizeObserver) {
    const top = $('#top');
    // On phones the header scrolls away (static), so nothing needs to clear it.
    new ResizeObserver(() => document.documentElement.style.setProperty('--hdr-h', (getComputedStyle(top).position === 'sticky' ? top.offsetHeight : 0) + 'px')).observe(top);
  }
  try {
    const [exam, plan, md, rExam, rPlan] = await Promise.all([
      fetchOk('questions.json', 'json'), fetchOk('plan.json', 'json'), fetchOk('study-guide.md', 'text'),
      fetchOk('review-questions.json', 'json'), fetchOk('review-plan.json', 'json'),
    ]);
    // Starter code is optional: without it the coding boxes just start empty.
    D.starters = await fetchOk('starters.json', 'json').catch(() => ({}));
    buildData(exam, plan, rExam, rPlan);
    buildGuide(md);
  } catch (err) {
    showLoadError(err);
    return;
  }
  migrateMcPicks();
  if (run && !(Array.isArray(run.ids) && run.ids.every((id) => D.byId[id]))) { run = null; store.remove(KEY.run); }
  if (run && !Array.isArray(run.steps)) { run.steps = run.ids.slice(); store.set(KEY.run, run); }
  window.addEventListener('hashchange', route);
  // If the first connect failed offline, try again when the network is back.
  window.addEventListener('online', () => { if (room && !sync) startSync(); });
  setInterval(tick, 1000);
  if (room && settings) startSync();
  route();
  tick();
}
init();
