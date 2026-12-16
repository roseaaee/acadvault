/**
 * AcadVault — Google Drive sync.
 *
 * Everything lives in an "AcadVault" folder in YOUR Google Drive:
 *   AcadVault/acadvault-data.json      ← all your records (classes, quizzes, attendance…)
 *   AcadVault/Files/<subject>/…        ← every uploaded file and photo
 * The app only asks for "drive.file" access: it can see the files it created, nothing else.
 */
import * as db from './db.js';
import { CONFIG } from './config.js';

const SCOPE = 'https://www.googleapis.com/auth/drive.file';
const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';

const state = { status: 'local', message: '', lastSync: null, pending: 0 };
const listeners = new Set();
export const onStatus = (fn) => { listeners.add(fn); fn(state); return () => listeners.delete(fn); };
function setStatus(patch) { Object.assign(state, patch); listeners.forEach((fn) => fn({ ...state })); }
export const status = () => ({ ...state });

/* ------------------------------------------------------------------ settings */
export function clientId() {
    return (localStorage.getItem('av_client_id') || CONFIG.GOOGLE_CLIENT_ID || '').trim();
}
export function setClientId(id) { localStorage.setItem('av_client_id', (id || '').trim()); }
export const isConfigured = () => /\.apps\.googleusercontent\.com$/.test(clientId());
export const isConnected = () => localStorage.getItem('av_drive') === 'on';

/* ------------------------------------------------------------------ token (lasts ~1 hour) */
function readToken() {
    try { return JSON.parse(localStorage.getItem('av_token') || 'null'); } catch (e) { return null; }
}
export function tokenValid() {
    const t = readToken();
    return !!(t && t.exp - 60000 > Date.now());
}
const token = () => (readToken() || {}).token;

let gisPromise = null;
function loadGis() {
    if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
    if (!gisPromise) {
        gisPromise = new Promise((resolve, reject) => {
            const s = document.createElement('script');
            s.src = 'https://accounts.google.com/gsi/client';
            s.async = true;
            s.onload = resolve;
            s.onerror = () => { gisPromise = null; reject(new Error('Could not reach Google. Check your connection.')); };
            document.head.appendChild(s);
        });
    }
    return gisPromise;
}

function requestToken(prompt) {
    return new Promise((resolve, reject) => {
        const client = google.accounts.oauth2.initTokenClient({
            client_id: clientId(),
            scope: SCOPE,
            prompt,
            callback: (resp) => {
                if (resp.error) return reject(new Error(resp.error_description || resp.error));
                localStorage.setItem('av_token', JSON.stringify({ token: resp.access_token, exp: Date.now() + (resp.expires_in || 3600) * 1000 }));
                resolve();
            },
            error_callback: (err) => reject(new Error(err && err.type === 'popup_closed' ? 'Sign-in window was closed.' : 'Google sign-in was blocked. Allow pop-ups for this site and try again.')),
        });
        client.requestAccessToken();
    });
}

/** Call from a button tap: signs in (first time asks for permission) and syncs. */
export async function connect() {
    if (!isConfigured()) throw new Error('Add your Google Client ID in Settings first.');
    await loadGis();
    await requestToken(isConnected() ? '' : 'consent');
    localStorage.setItem('av_drive', 'on');
    return sync({ force: true });
}

export async function disconnect() {
    const t = token();
    localStorage.removeItem('av_drive');
    localStorage.removeItem('av_token');
    await db.setMeta('driveIds', null);
    if (t && window.google && google.accounts) google.accounts.oauth2.revoke(t, () => {});
    setStatus({ status: 'local', message: '' });
}

/* ------------------------------------------------------------------ Drive REST helpers */
async function api(url, opts = {}) {
    const res = await fetch(url, { ...opts, headers: { ...(opts.headers || {}), Authorization: 'Bearer ' + token() } });
    if (res.status === 401) {
        localStorage.removeItem('av_token');
        const err = new Error('auth');
        err.auth = true;
        throw err;
    }
    if (!res.ok) {
        let msg = res.status + ' ' + res.statusText;
        try { const j = await res.json(); msg = (j.error && j.error.message) || msg; } catch (e) { /* ignore */ }
        const err = new Error(msg);
        err.status = res.status;
        throw err;
    }
    return res;
}
const q = (s) => encodeURIComponent(s);
async function findOne(query) {
    const res = await api(`${API}/files?q=${q(query + ' and trashed=false')}&spaces=drive&fields=files(id,name,modifiedTime)&pageSize=1`);
    const j = await res.json();
    return j.files && j.files[0] ? j.files[0] : null;
}
async function createFolder(name, parent, appProperties) {
    const res = await api(`${API}/files?fields=id`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, mimeType: 'application/vnd.google-apps.folder', parents: parent ? [parent] : undefined, appProperties }),
    });
    return (await res.json()).id;
}

function multipartBody(meta, blob, mime) {
    const boundary = 'acadvault' + Math.random().toString(36).slice(2);
    const body = new Blob([
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n`,
        `--${boundary}\r\nContent-Type: ${mime || 'application/octet-stream'}\r\n\r\n`,
        blob,
        `\r\n--${boundary}--`,
    ]);
    return { body, type: `multipart/related; boundary=${boundary}` };
}

async function uploadBlob(meta, blob, onProgress) {
    const mime = blob.type || meta.mimeType || 'application/octet-stream';
    if (blob.size <= 4 * 1024 * 1024) {
        const { body, type } = multipartBody(meta, blob, mime);
        const res = await api(`${UPLOAD}/files?uploadType=multipart&fields=id`, { method: 'POST', headers: { 'Content-Type': type }, body });
        if (onProgress) onProgress(1);
        return (await res.json()).id;
    }
    // Big files: resumable upload
    const start = await api(`${UPLOAD}/files?uploadType=resumable&fields=id`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': mime, 'X-Upload-Content-Length': String(blob.size) },
        body: JSON.stringify(meta),
    });
    const location = start.headers.get('Location');
    if (!location) throw new Error('Google did not accept the upload.');
    const res = await fetch(location, { method: 'PUT', headers: { 'Content-Type': mime }, body: blob });
    if (!res.ok) throw new Error('Upload failed (' + res.status + ')');
    if (onProgress) onProgress(1);
    return (await res.json()).id;
}

/* ------------------------------------------------------------------ folders in Drive */
async function ensureIds() {
    let ids = (await db.getMeta('driveIds')) || {};
    if (!ids.root) {
        const root = await findOne("appProperties has { key='acadvault' and value='root' }");
        ids.root = root ? root.id : await createFolder('AcadVault', null, { acadvault: 'root' });
    }
    if (!ids.files) {
        const f = await findOne("appProperties has { key='acadvault' and value='files' }");
        ids.files = f ? f.id : await createFolder('Files', ids.root, { acadvault: 'files' });
    }
    if (!ids.data) {
        const d = await findOne("appProperties has { key='acadvault' and value='data' }");
        if (d) ids.data = d.id;
    }
    ids.courses = ids.courses || {};
    await db.setMeta('driveIds', ids);
    return ids;
}

async function courseFolder(ids, courseId) {
    if (!courseId) return ids.files;
    if (ids.courses[courseId]) return ids.courses[courseId];
    const found = await findOne(`appProperties has { key='courseId' and value='${courseId.replace(/'/g, '')}' }`);
    let id = found && found.id;
    if (!id) {
        const c = db.get('courses', courseId);
        const name = c ? `${c.code} – ${c.title}`.replace(/[\\/:*?"<>|]/g, '-').slice(0, 120) : 'Other';
        id = await createFolder(name, ids.files, { courseId });
    }
    ids.courses[courseId] = id;
    await db.setMeta('driveIds', ids);
    return id;
}

/* ------------------------------------------------------------------ sync */
let running = null, again = false, timer = null;

export function pendingUploads() {
    return db.where('files', (f) => !f.driveId).length;
}

/** Sync soon (after edits). */
export function scheduleSync(ms = 2500) {
    clearTimeout(timer);
    timer = setTimeout(() => sync(), ms);
}

export async function sync({ force = false } = {}) {
    setStatus({ pending: pendingUploads() });
    if (!isConfigured() || !isConnected()) { setStatus({ status: 'local' }); return; }
    if (!navigator.onLine) { setStatus({ status: 'offline' }); return; }
    if (!tokenValid()) { setStatus({ status: 'needs-auth' }); return; }
    if (running) { again = true; return running; }
    running = (async () => {
        setStatus({ status: 'syncing', message: '' });
        try {
            const ids = await ensureIds();
            // 1) bring in changes from the other device
            if (ids.data) {
                const res = await api(`${API}/files/${ids.data}?alt=media`, { cache: 'no-store' });
                const remote = await res.json().catch(() => null);
                if (remote && remote.records) await db.applySnapshot(db.merge(db.snapshot(), remote));
            }
            // 2) upload files that are only on this device
            const pending = db.where('files', (f) => !f.driveId);
            let done = 0;
            for (const f of pending) {
                const blob = await db.getBlob(f.id);
                if (!blob) continue;
                setStatus({ message: `Uploading ${++done} of ${pending.length}…` });
                const parent = await courseFolder(ids, f.courseId);
                const driveId = await uploadBlob({ name: f.name, parents: [parent], appProperties: { fileId: f.id } }, blob);
                const fresh = db.get('files', f.id);
                if (fresh) await db.save('files', { ...fresh, driveId });
            }
            // 3) move deleted files to Drive's trash (you can still restore them there for 30 days)
            const trash = (await db.getMeta('trashQueue')) || [];
            for (const id of trash) {
                try {
                    await api(`${API}/files/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true }) });
                } catch (e) { if (e.auth) throw e; }
            }
            if (trash.length) await db.setMeta('trashQueue', []);
            // 4) save the merged records back to Drive
            const body = JSON.stringify(db.snapshot());
            if (ids.data) {
                await api(`${UPLOAD}/files/${ids.data}?uploadType=media`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body });
            } else {
                const { body: mp, type } = multipartBody({ name: 'acadvault-data.json', parents: [ids.root], appProperties: { acadvault: 'data' }, mimeType: 'application/json' }, new Blob([body], { type: 'application/json' }), 'application/json');
                const res = await api(`${UPLOAD}/files?uploadType=multipart&fields=id`, { method: 'POST', headers: { 'Content-Type': type }, body: mp });
                ids.data = (await res.json()).id;
                await db.setMeta('driveIds', ids);
            }
            const now = Date.now();
            localStorage.setItem('av_last_sync', String(now));
            setStatus({ status: 'synced', lastSync: now, message: '', pending: pendingUploads() });
        } catch (e) {
            console.error(e);
            if (e.auth) setStatus({ status: 'needs-auth', message: '' });
            else if (e.status === 404) { await db.setMeta('driveIds', null); setStatus({ status: 'error', message: 'Drive folder changed — tap to sync again.' }); }
            else setStatus({ status: navigator.onLine ? 'error' : 'offline', message: e.message });
        } finally {
            running = null;
            if (again) { again = false; scheduleSync(500); }
        }
    })();
    return running;
}

/** Get a file's contents: from this device, or download it from Drive once and keep it. */
export async function fileBlob(rec) {
    const local = await db.getBlob(rec.id);
    if (local) return local;
    if (!rec.driveId) throw new Error('This file is still on the other device. Open AcadVault there to finish uploading it.');
    if (!isConnected() || !tokenValid()) throw new Error('Tap the sync button to connect Google Drive first.');
    const res = await api(`${API}/files/${rec.driveId}?alt=media`);
    const blob = await res.blob();
    const typed = rec.mime && blob.type !== rec.mime ? new Blob([blob], { type: rec.mime }) : blob;
    await db.putBlob(rec.id, typed);
    return typed;
}

export const driveViewUrl = (rec) => (rec.driveId ? `https://drive.google.com/file/d/${rec.driveId}/view` : null);

// Keep in sync automatically
if (typeof window !== 'undefined') {
    window.addEventListener('online', () => scheduleSync(500));
    window.addEventListener('offline', () => setStatus({ status: isConnected() ? 'offline' : 'local' }));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') scheduleSync(800); });
    setInterval(() => { if (document.visibilityState === 'visible') sync(); }, 5 * 60 * 1000);
    const last = Number(localStorage.getItem('av_last_sync') || 0);
    if (last) state.lastSync = last;
}
