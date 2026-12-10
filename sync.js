/* Live sync between laptops through Cloud Firestore.
   Loaded by app.js with import() only when a room is joined, so solo use never loads Firebase.

   Data model:
     rooms/{code}                 { names: [..], updatedAt }
     rooms/{code}/people/{0|1}    { entries: { <questionId>: <entry> }, updatedAt }
   Merge rule everywhere: the entry with the newer `t` wins. */

import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js';
import { getAuth, signInAnonymously } from 'https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js';
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager,
  doc, getDoc, setDoc, updateDoc, onSnapshot, FieldPath,
} from 'https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js';
import { firebaseConfig } from './firebase-config.js';

const TYPING_DEBOUNCE_MS = 800;
let fb = null; // one Firebase app + Firestore per page

function firebase() {
  if (!fb) {
    const app = initializeApp(firebaseConfig);
    const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
    fb = { app, db, auth: getAuth(app) };
  }
  return fb;
}

// Firestore rejects `undefined` (array holes from blanks[i] = v); a JSON round trip turns them into null.
function clean(entry) { return JSON.parse(JSON.stringify(entry || {})); }

/**
 * Join a room and keep it in sync.
 * api: { code, getEntries(p), applyRemote(p, entries), getNames(), applyNames(names), setStatus(s) }
 * Returns { push(p, id, typing), pushNames(), leave() }.
 */
export async function connect(api) {
  const { db, auth } = firebase();
  if (!auth.currentUser) await signInAnonymously(auth);

  const roomRef = doc(db, 'rooms', api.code);
  const personRef = [doc(db, 'rooms', api.code, 'people', '0'), doc(db, 'rooms', api.code, 'people', '1')];
  const exists = [false, false];
  const meta = { pending: [false, false, false], fromCache: [true, true, true] };
  const timers = new Map(); // `${p}:${id}` -> debounce timer
  const unsubs = [];
  let closed = false;

  function status() {
    if (!navigator.onLine) return api.setStatus('offline');
    if (timers.size || meta.pending.some(Boolean)) return api.setStatus('syncing');
    if (meta.fromCache.some(Boolean)) return api.setStatus('syncing');
    api.setStatus('synced');
  }
  const onNet = () => status();
  window.addEventListener('online', onNet);
  window.addEventListener('offline', onNet);

  async function writeEntries(p, map) {
    const ids = Object.keys(map);
    if (!ids.length) return;
    const now = Date.now();
    if (!exists[p]) {
      // First write to this person's doc: setDoc with merge creates it without touching other entries.
      await setDoc(personRef[p], { entries: map, updatedAt: now }, { merge: true });
      exists[p] = true;
      return;
    }
    // updateDoc with FieldPath replaces each entry whole, and handles IDs like R3-W1.
    const args = [];
    ids.forEach((id) => { args.push(new FieldPath('entries', id), map[id]); });
    args.push('updatedAt', now);
    await updateDoc(personRef[p], ...args);
  }
  function send(p, id) {
    const map = {};
    map[id] = clean(api.getEntries(p)[id]);
    writeEntries(p, map).catch((err) => { console.warn('sync write failed', err); api.setStatus('error', err.message); });
    status();
  }

  // ---- first join: merge both ways with the newer-t rule ----
  api.setStatus('syncing');
  const roomSnap = await getDoc(roomRef).catch(() => null);
  const remoteNames = roomSnap && roomSnap.exists() ? roomSnap.data().names : null;
  if (Array.isArray(remoteNames) && remoteNames.length === 2) api.applyNames(remoteNames);
  else await setDoc(roomRef, { names: api.getNames(), updatedAt: Date.now() }, { merge: true });

  for (const p of [0, 1]) {
    const snap = await getDoc(personRef[p]).catch(() => null);
    exists[p] = !!(snap && snap.exists());
    const remote = (exists[p] && snap.data().entries) || {};
    api.applyRemote(p, remote);
    const local = api.getEntries(p);
    const up = {};
    Object.keys(local).forEach((id) => {
      if (!remote[id] || (local[id].t || 0) > (remote[id].t || 0)) up[id] = clean(local[id]);
    });
    await writeEntries(p, up).catch((err) => console.warn('initial sync failed', err));
  }

  // ---- live listeners ----
  unsubs.push(onSnapshot(roomRef, { includeMetadataChanges: true }, (snap) => {
    meta.pending[2] = snap.metadata.hasPendingWrites;
    meta.fromCache[2] = snap.metadata.fromCache;
    const names = snap.exists() ? snap.data().names : null;
    if (Array.isArray(names) && names.length === 2 && !snap.metadata.hasPendingWrites) api.applyNames(names);
    status();
  }, (err) => api.setStatus('error', err.message)));
  [0, 1].forEach((p) => {
    unsubs.push(onSnapshot(personRef[p], { includeMetadataChanges: true }, (snap) => {
      meta.pending[p] = snap.metadata.hasPendingWrites;
      meta.fromCache[p] = snap.metadata.fromCache;
      if (snap.exists()) { exists[p] = true; api.applyRemote(p, snap.data().entries || {}); }
      status();
    }, (err) => api.setStatus('error', err.message)));
  });
  status();

  return {
    // Typing is debounced; clicks, locks, flags, and rubric ticks go right away.
    push(p, id, typing) {
      if (closed) return;
      const key = p + ':' + id;
      clearTimeout(timers.get(key));
      timers.delete(key);
      if (typing) {
        timers.set(key, setTimeout(() => { timers.delete(key); send(p, id); }, TYPING_DEBOUNCE_MS));
        status();
      } else {
        send(p, id);
      }
    },
    pushMany(p, ids) {
      if (closed) return;
      const map = {};
      const entries = api.getEntries(p);
      ids.forEach((id) => { map[id] = clean(entries[id]); });
      writeEntries(p, map).catch((err) => api.setStatus('error', err.message));
    },
    pushNames() {
      if (closed) return;
      setDoc(roomRef, { names: api.getNames(), updatedAt: Date.now() }, { merge: true }).catch((err) => api.setStatus('error', err.message));
    },
    leave() {
      // Flush pending typing before leaving.
      timers.forEach((t, key) => { clearTimeout(t); const [p, id] = key.split(':'); send(+p, id); });
      timers.clear();
      closed = true;
      unsubs.forEach((u) => u());
      window.removeEventListener('online', onNet);
      window.removeEventListener('offline', onNet);
    },
  };
}
