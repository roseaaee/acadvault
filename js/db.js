/**
 * AcadVault — local database (IndexedDB) + in-memory copy.
 *
 * Every record has: id, createdAt, updatedAt (ms). Deleted ids are remembered
 * ("tombstones") so a delete on one device also deletes on the other after sync.
 */
import { seedRecords } from './seed.js';

export const TYPES = ['settings', 'terms', 'courses', 'schedules', 'activities', 'assessments', 'attendance', 'folders', 'notes', 'files'];

const DB_NAME = 'acadvault';
let idb = null;
const mem = Object.fromEntries(TYPES.map((t) => [t, new Map()]));
let deleted = {};
const listeners = new Set();

/* ------------------------------------------------------------------ IndexedDB helpers */
function openDb() {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
            const db = req.result;
            db.createObjectStore('records', { keyPath: 'id' });
            db.createObjectStore('blobs');
            db.createObjectStore('thumbs');
            db.createObjectStore('meta');
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}

function tx(store, mode, fn) {
    return new Promise((resolve, reject) => {
        const t = idb.transaction(store, mode);
        const s = t.objectStore(store);
        let result;
        Promise.resolve(fn(s)).then((r) => { result = r; });
        t.oncomplete = () => resolve(result);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error);
    });
}
const reqP = (req) => new Promise((resolve, reject) => { req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error); });

/* ------------------------------------------------------------------ ids & time */
export function uid() {
    if (crypto.randomUUID) return crypto.randomUUID();
    return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}
const nowIso = () => {
    const d = new Date(), p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};

/* ------------------------------------------------------------------ change events */
export function onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit(detail) { listeners.forEach((fn) => { try { fn(detail); } catch (e) { console.error(e); } }); }

/* ------------------------------------------------------------------ load */
export async function load() {
    idb = await openDb();
    const rows = await tx('records', 'readonly', (s) => reqP(s.getAll()));
    rows.forEach((r) => { if (mem[r._t]) mem[r._t].set(r.id, r); });
    deleted = (await getMeta('deleted')) || {};
    if (!mem.terms.size) await seed();
}

/** Add the starting curriculum + schedule (safe to run on two devices: same ids). */
export async function seed() {
    const data = seedRecords();
    await tx('records', 'readwrite', (s) => {
        for (const [type, list] of Object.entries(data)) {
            for (const r of list) {
                if (deleted[r.id] || mem[type].has(r.id)) continue;
                const rec = { ...r, _t: type };
                mem[type].set(r.id, rec);
                s.put(rec);
            }
        }
    });
}

/* ------------------------------------------------------------------ read */
export const list = (type) => Array.from(mem[type].values());
export const get = (type, id) => (id ? mem[type].get(id) || null : null);
export const where = (type, fn) => list(type).filter(fn);

/* ------------------------------------------------------------------ write */
export async function save(type, data) {
    const old = data.id ? mem[type].get(data.id) : null;
    const rec = {
        ...(old || {}),
        ...data,
        id: data.id || uid(),
        _t: type,
        createdAt: (old && old.createdAt) || data.createdAt || nowIso(),
        updatedAt: Date.now(),
    };
    mem[type].set(rec.id, rec);
    await tx('records', 'readwrite', (s) => s.put(rec));
    emit({ type, id: rec.id, op: 'save' });
    return rec;
}

/** Delete records: [[type, id], …] */
export async function removeMany(pairs, { silent = false } = {}) {
    if (!pairs.length) return;
    const ts = Date.now();
    const trash = (await getMeta('trashQueue')) || [];
    const fileIds = [];
    await tx('records', 'readwrite', (s) => {
        for (const [type, id] of pairs) {
            const r = mem[type].get(id);
            if (type === 'files') {
                fileIds.push(id);
                if (r && r.driveId) trash.push(r.driveId);
            }
            mem[type].delete(id);
            deleted[id] = ts;
            s.delete(id);
        }
    });
    await setMeta('deleted', deleted);
    if (trash.length) await setMeta('trashQueue', trash);
    for (const id of fileIds) { await delBlob(id); await delThumb(id); }
    if (!silent) emit({ op: 'delete', pairs });
}
export const remove = (type, id) => removeMany([[type, id]]);

/* ---- cascades ---- */
export function folderTreeIds(folderId) {
    const ids = [folderId];
    for (let i = 0; i < ids.length; i++) {
        list('folders').forEach((f) => { if (f.parentId === ids[i]) ids.push(f.id); });
    }
    return ids;
}
export function pairsForFolder(folderId) {
    const ids = new Set(folderTreeIds(folderId));
    return [
        ...[...ids].map((id) => ['folders', id]),
        ...where('notes', (n) => ids.has(n.folderId)).map((n) => ['notes', n.id]),
        ...where('files', (f) => f.ownerType === 'drive' && ids.has(f.folderId)).map((f) => ['files', f.id]),
    ];
}
export function pairsForOwner(ownerType, ownerId) {
    return where('files', (f) => f.ownerType === ownerType && f.ownerId === ownerId).map((f) => ['files', f.id]);
}
export function pairsForCourse(courseId) {
    const pairs = [['courses', courseId]];
    for (const type of ['schedules', 'activities', 'assessments', 'attendance', 'folders', 'notes', 'files']) {
        where(type, (r) => r.courseId === courseId).forEach((r) => pairs.push([type, r.id]));
    }
    return pairs;
}
export function pairsForTerm(termId) {
    return [['terms', termId], ...where('courses', (c) => c.termId === termId).flatMap((c) => pairsForCourse(c.id))];
}

/* ------------------------------------------------------------------ file contents (stay on this device) */
export const putBlob  = (id, blob) => tx('blobs', 'readwrite', (s) => s.put(blob, id));
export const getBlob  = (id) => tx('blobs', 'readonly', (s) => reqP(s.get(id)));
export const delBlob  = (id) => tx('blobs', 'readwrite', (s) => s.delete(id));
export const putThumb = (id, url) => tx('thumbs', 'readwrite', (s) => s.put(url, id));
export const getThumb = (id) => tx('thumbs', 'readonly', (s) => reqP(s.get(id)));
export const delThumb = (id) => tx('thumbs', 'readwrite', (s) => s.delete(id));
export async function blobKeys() { return tx('blobs', 'readonly', (s) => reqP(s.getAllKeys())); }

/* ------------------------------------------------------------------ meta (device-only settings) */
export const getMeta = (key) => tx('meta', 'readonly', (s) => reqP(s.get(key)));
export const setMeta = (key, val) => tx('meta', 'readwrite', (s) => s.put(val, key));

/* ------------------------------------------------------------------ sync helpers */
export function snapshot() {
    const records = {};
    for (const t of TYPES) records[t] = list(t).map(({ _t, ...r }) => r);
    return { app: 'AcadVault', version: 1, savedAt: Date.now(), records, deleted: { ...deleted } };
}

/** Merge two snapshots: newest edit wins, deletes win over older edits. */
export function merge(a, b) {
    const del = { ...(a.deleted || {}) };
    for (const [id, ts] of Object.entries(b.deleted || {})) del[id] = Math.max(del[id] || 0, ts);
    const records = {};
    for (const t of TYPES) {
        const m = new Map();
        for (const src of [a.records?.[t] || [], b.records?.[t] || []]) {
            for (const r of src) {
                const cur = m.get(r.id);
                if (!cur || (r.updatedAt || 0) > (cur.updatedAt || 0)) m.set(r.id, r);
            }
        }
        records[t] = [...m.values()].filter((r) => !(del[r.id] && del[r.id] >= (r.updatedAt || 0)));
    }
    return { app: 'AcadVault', version: 1, savedAt: Date.now(), records, deleted: del };
}

/** Replace local data with a merged snapshot (only writes what changed). Returns number of changes. */
export async function applySnapshot(snap) {
    let changes = 0;
    const removedFiles = [];
    await tx('records', 'readwrite', (s) => {
        for (const t of TYPES) {
            const incoming = new Map((snap.records[t] || []).map((r) => [r.id, r]));
            for (const [id, r] of incoming) {
                const cur = mem[t].get(id);
                if (!cur || (cur.updatedAt || 0) !== (r.updatedAt || 0)) {
                    const rec = { ...r, _t: t };
                    mem[t].set(id, rec);
                    s.put(rec);
                    changes++;
                }
            }
            for (const id of [...mem[t].keys()]) {
                if (!incoming.has(id)) {
                    mem[t].delete(id);
                    s.delete(id);
                    if (t === 'files') removedFiles.push(id);
                    changes++;
                }
            }
        }
    });
    deleted = { ...snap.deleted };
    await setMeta('deleted', deleted);
    for (const id of removedFiles) { await delBlob(id); await delThumb(id); }
    if (changes) emit({ op: 'sync' });
    return changes;
}

/** Wipe everything on this device (used by Settings → reset). */
export async function wipe() {
    for (const store of ['records', 'blobs', 'thumbs', 'meta']) await tx(store, 'readwrite', (s) => s.clear());
    TYPES.forEach((t) => mem[t].clear());
    deleted = {};
}
