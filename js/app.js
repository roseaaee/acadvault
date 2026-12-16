/**
 * AcadVault — app start-up, page routing and shared button handlers.
 */
import * as db from './db.js';
import * as drive from './drive.js';
import * as M from './model.js';
import * as V from './views.js';
import * as F from './forms.js';
import { classPage, openActivity, openNote } from './course.js';
import { esc, toast, hydrateThumbs, viewPhotos, openFile, ago, ymd, closeAllModals, busy } from './ui.js';

const main = document.getElementById('main');
let unmount = null;

/* ------------------------------------------------------------------ routing (#/page?x=y) */
function route() {
    const [path, qs] = (location.hash.slice(1) || '/').split('?');
    const q = Object.fromEntries(new URLSearchParams(qs || ''));
    const parts = path.split('/').filter(Boolean);
    return { page: parts[0] || 'home', parts, q };
}
export function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }
function withQuery(patch) {
    const { parts, q } = route();
    const next = { ...q, ...patch };
    Object.keys(next).forEach((k) => (next[k] === '' || next[k] == null) && delete next[k]);
    const s = new URLSearchParams(next).toString();
    return '#/' + parts.join('/') + (s ? '?' + s : '');
}

const TITLES = { home: 'Dashboard', schedule: 'Schedule', classes: 'Classes', grades: 'Grades', search: 'Search', settings: 'Settings' };
function render({ keepScroll = false } = {}) {
    const y = window.scrollY;
    const { page, parts, q } = route();
    if (unmount) { try { unmount(); } catch (e) { /* ignore */ } unmount = null; }
    F.ctx.courseId = null;
    F.ctx.folderId = null;
    F.ctx.termId = (db.get('terms', q.term) || M.currentTerm() || {}).id || null;
    let html = '', mount = null, title = TITLES[page] || 'AcadVault';
    if (page === 'class') {
        ({ html, mount } = classPage(parts[1], parts[2] || 'overview', q));
        const c = db.get('courses', parts[1]);
        title = c ? c.code : 'Class';
    } else if (page === 'schedule') html = V.schedule(q);
    else if (page === 'classes') html = V.classes(q);
    else if (page === 'grades') html = V.grades(q);
    else if (page === 'search') html = V.search(q);
    else if (page === 'settings') html = V.settings(q);
    else html = V.dashboard(q);
    main.innerHTML = html;
    document.title = title + ' · AcadVault';
    const navKey = page === 'class' ? 'classes' : page;
    document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('on', a.dataset.nav === navKey));
    if (mount) unmount = mount(main) || null;
    hydrateThumbs(main);
    applyFilters();
    if (keepScroll) window.scrollTo(0, y); else window.scrollTo(0, 0);
    const active = main.querySelector('.tabs a.on');
    if (active) active.scrollIntoView({ block: 'nearest', inline: 'center' });
}

/* ------------------------------------------------------------------ live filters on lists */
function applyFilters() {
    const list = main.querySelector('[data-list]');
    if (!list) return;
    const text = (main.querySelector('[data-filter]') || {}).value || '';
    const cat = (main.querySelector('[data-filter-cat]') || {}).value || '';
    const t = text.trim().toLowerCase();
    list.querySelectorAll('[data-s]').forEach((el) => {
        const show = (!t || el.dataset.s.includes(t)) && (!cat || el.dataset.cat === cat);
        el.style.display = show ? '' : 'none';
    });
}

/* ------------------------------------------------------------------ sync chip */
function syncChip(st) {
    const chip = document.getElementById('sync');
    if (!chip) return;
    const label = !drive.isConnected() ? 'Not synced'
        : { synced: 'Synced ' + ago(st.lastSync), syncing: st.message || 'Syncing…', 'needs-auth': 'Tap to sync', offline: 'Offline', error: 'Sync problem', local: 'Not synced' }[st.status] || 'Sync';
    chip.className = 'sync-chip ' + (drive.isConnected() ? st.status : 'local');
    chip.innerHTML = `<span class="dot"></span>${esc(label)}${st.pending ? ` · ${st.pending}⏳` : ''}`;
    chip.title = st.status === 'error' ? st.message : 'Google Drive sync';
}
async function syncTap() {
    if (!drive.isConfigured() || !drive.isConnected()) { go('#/settings'); return; }
    try {
        if (!drive.tokenValid()) await drive.connect();
        else await drive.sync({ force: true });
        const st = drive.status();
        if (st.status === 'synced') toast('Synced ✓');
        else if (st.status === 'error') toast(st.message, true);
    } catch (e) { toast(e.message, true); }
}

/* ------------------------------------------------------------------ backup */
const blobToDataUrl = (b) => new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b); });
async function exportBackup() {
    const b = busy('Preparing backup…');
    try {
        const snap = db.snapshot();
        const blobs = {};
        const ids = await db.blobKeys();
        for (let i = 0; i < ids.length; i++) {
            const blob = await db.getBlob(ids[i]);
            if (blob) blobs[ids[i]] = await blobToDataUrl(blob);
            b.set((i + 1) / Math.max(1, ids.length));
        }
        const file = new Blob([JSON.stringify({ ...snap, blobs })], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(file);
        a.download = `acadvault-backup-${ymd()}.json`;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
        toast('Backup downloaded');
    } finally { b.done(); }
}
async function importBackup(file) {
    let data;
    try { data = JSON.parse(await file.text()); } catch (e) { return toast('That is not an AcadVault backup file.', true); }
    if (!data || data.app !== 'AcadVault' || !data.records) return toast('That is not an AcadVault backup file.', true);
    if (!confirm('Merge this backup into AcadVault? Newer edits win; nothing newer is lost.')) return;
    const b = busy('Restoring…');
    try {
        await db.applySnapshot(db.merge(db.snapshot(), data));
        const entries = Object.entries(data.blobs || {});
        for (let i = 0; i < entries.length; i++) {
            const [id, url] = entries[i];
            if (db.get('files', id)) await db.putBlob(id, await (await fetch(url)).blob());
            b.set((i + 1) / entries.length);
        }
    } finally { b.done(); }
    toast('Backup restored');
    drive.scheduleSync(500);
    render();
}

/* ------------------------------------------------------------------ shared button handlers */
const FORMS = { assessmentForm: F.assessmentForm, activityForm: F.activityForm, noteForm: F.noteForm, attendanceForm: F.attendanceForm, uploadForm: F.uploadForm, termForm: F.termForm, courseForm: F.courseForm, scheduleForm: F.scheduleForm };

document.addEventListener('click', async (e) => {
    if (e.target.closest('[data-quick]')) { F.quickMenu(); return; }
    if (e.target.closest('#sync')) { syncTap(); return; }
    const el = e.target.closest('[data-act]');
    if (!el || el.tagName === 'FORM' || el.tagName === 'SELECT') return;
    const act = el.dataset.act, id = el.dataset.id;
    switch (act) {
        case 'form': {
            const fn = FORMS[el.dataset.form];
            if (!fn) return;
            if (el.dataset.type) { const rec = db.get(el.dataset.type, id); if (rec) fn(rec); return; }
            if (el.dataset.form === 'uploadForm') { fn(); return; }
            fn(el.dataset.rec ? JSON.parse(el.dataset.rec) : {});
            return;
        }
        case 'open-activity': openActivity(id); return;
        case 'open-note': openNote(id); return;
        case 'open-file': openFile(id); return;
        case 'view': {
            const scope = el.closest('.modal-b') || el.closest('[data-list]') || el.closest('.att-grid') || main;
            const ids = [...scope.querySelectorAll(`[data-act="view"][data-group="${el.dataset.group}"]`)].filter((x) => x.offsetParent !== null).map((x) => x.dataset.id);
            viewPhotos(ids.length ? ids : [id], Math.max(0, ids.indexOf(id)));
            return;
        }
        case 'file-remove': {
            if (!confirm('Remove this file?')) return;
            await db.removeMany([['files', id]]);
            const cell = el.closest('.att-cell, .row');
            if (cell) cell.remove();
            toast('Removed');
            return;
        }
        case 'att': {
            const { course, date, status } = el.dataset;
            const ex = db.where('attendance', (a) => a.courseId === course && a.date === date)[0];
            if (ex && ex.status === status) { await db.remove('attendance', ex.id); toast('Cleared'); }
            else { await db.save('attendance', { ...(ex || {}), courseId: course, date, status, reason: ex ? ex.reason || '' : '' }); toast(status === 'Class suspended' ? 'Marked no class' : 'Marked ' + status.toLowerCase()); }
            return;
        }
        case 'assess-status': {
            const a = db.get('assessments', id);
            if (a) { await db.save('assessments', { ...a, status: el.dataset.status }); toast('Saved as ' + el.dataset.status.toLowerCase()); }
            return;
        }
        case 'grade': { const c = db.get('courses', id); if (c) F.gradeForm(c); return; }
        case 'gwa': { const t = db.get('terms', id); if (t) F.gwaForm(t); return; }
        case 'drive-view': localStorage.setItem('av_view', localStorage.getItem('av_view') === 'list' ? 'grid' : 'list'); render({ keepScroll: true }); return;
        case 'sync-now': syncTap(); return;
        case 'drive-connect': {
            const inp = main.querySelector('[data-client-id]');
            if (inp) drive.setClientId(inp.value);
            if (!drive.isConfigured()) { toast('Paste a valid Client ID (ends with .apps.googleusercontent.com)', true); return; }
            try { await drive.connect(); toast('Google Drive connected ✓'); } catch (err) { toast(err.message, true); }
            render({ keepScroll: true });
            return;
        }
        case 'drive-disconnect':
            if (confirm('Stop syncing on this device? Your data stays here and in Google Drive.')) { await drive.disconnect(); render({ keepScroll: true }); }
            return;
        case 'save-name': {
            const v = main.querySelector('[data-name]').value.trim();
            await db.save('settings', { ...(db.get('settings', 'settings') || {}), id: 'settings', name: v });
            toast('Saved');
            return;
        }
        case 'export': exportBackup(); return;
        case 'wipe':
            if (confirm('Erase ALL AcadVault data on this device? (Your Google Drive copy is not touched.)') && confirm('Are you sure? This cannot be undone.')) {
                await db.wipe(); localStorage.removeItem('av_drive'); localStorage.removeItem('av_token'); location.hash = '#/'; location.reload();
            }
            return;
        case 'welcome-done': {
            const name = (document.querySelector('[data-welcome-name]') || {}).value || '';
            await db.save('settings', { id: 'settings', name: name.trim() });
            showApp();
            return;
        }
        default:
    }
});

document.addEventListener('change', (e) => {
    const el = e.target;
    if (el.matches('[data-act="term-switch"]')) go(withQuery({ term: el.value }));
    else if (el.matches('[data-act="drive-sort"]')) go(withQuery({ sort: el.value }));
    else if (el.matches('[data-import]') && el.files[0]) { importBackup(el.files[0]); el.value = ''; }
    else if (el.matches('[data-filter-cat]')) applyFilters();
});
document.addEventListener('input', (e) => { if (e.target.matches('[data-filter]')) applyFilters(); });
document.addEventListener('submit', (e) => {
    const f = e.target;
    if (f.matches('[data-act="search-form"]')) { e.preventDefault(); go('#/search?q=' + encodeURIComponent(f.q.value.trim())); }
    if (f.matches('[data-act="drive-search"]')) { e.preventDefault(); go(withQuery({ q: f.q.value.trim(), folder: f.q.value.trim() ? '' : route().q.folder })); }
});

/* ------------------------------------------------------------------ start */
function showApp() {
    document.getElementById('welcome').innerHTML = '';
    document.getElementById('app').classList.remove('hidden');
    render();
}

let rerenderTimer = null;
async function start() {
    try {
        await db.load();
    } catch (e) {
        main.innerHTML = `<div class="empty">This browser blocked local storage (private/incognito mode?). AcadVault needs it to save your data.<br><small>${esc(e.message)}</small></div>`;
        return;
    }
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    window.addEventListener('hashchange', () => { closeAllModals(); render(); });
    db.onChange((d) => {
        if (d.op !== 'sync') drive.scheduleSync();
        clearTimeout(rerenderTimer);
        rerenderTimer = setTimeout(() => {
            const typing = document.activeElement && main.contains(document.activeElement) && /INPUT|TEXTAREA/.test(document.activeElement.tagName) && document.activeElement.type !== 'checkbox';
            if (!typing || d.op !== 'sync') render({ keepScroll: true });
        }, 120);
    });
    drive.onStatus(syncChip);
    setInterval(() => syncChip(drive.status()), 60000);
    if (!db.get('settings', 'settings') && !localStorage.getItem('av_welcomed')) {
        localStorage.setItem('av_welcomed', '1');
        document.getElementById('welcome').innerHTML = V.welcome();
        document.getElementById('app').classList.add('hidden');
    } else {
        showApp();
    }
    drive.sync();
    if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
}
start();