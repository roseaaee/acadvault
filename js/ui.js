/**
 * AcadVault — shared helpers: constants, formatting, modals, toasts,
 * photo shrinking, file picker, photo viewer and flashcards.
 */
import * as db from './db.js';
import * as drive from './drive.js';

/* ------------------------------------------------------------------ option lists */
export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const SEMESTERS = ['1st Semester', '2nd Semester', 'Summer'];
export const YEAR_LEVELS = ['1st Year', '2nd Year', '3rd Year', '4th Year', '5th Year'];
export const ACT_CATS = ['Lab Activity', 'Assignment', 'Project', 'Essay', 'Presentation', 'Reporting', 'Research', 'Seatwork', 'Other'];
export const ACT_STATUSES = ['Not Started', 'In Progress', 'Ready', 'Submitted', 'Returned', 'Missed'];
export const ACT_LABELS = { 'Not Started': 'Not started', 'In Progress': 'In progress', Ready: 'Ready to submit', Submitted: 'Submitted', Returned: 'Checked / returned', Missed: 'Missed' };
export const ASSESS_CATS = ['Quiz', 'Long Quiz', 'Prelim Exam', 'Midterm Exam', 'Final Exam', 'Recitation', 'Seatwork', 'Lab Exercise', 'Presentation', 'Reporting', 'Oral Exam', 'Other'];
export const ASSESS_STATUSES = ['Upcoming', 'Done', 'Missed', 'Made up', 'Cancelled'];
export const PARTICIPATION = ['Answered', 'Volunteered', "Called – couldn't answer", 'Not called', 'Absent'];
export const ATT_STATUSES = ['Present', 'Late', 'Absent', 'Excused', 'Class suspended', 'No class', 'School activity', 'Holiday'];
export const NO_CLASS = ['Class suspended', 'No class', 'School activity', 'Holiday'];
export const NOTE_KINDS = ['Note', 'Link', 'Reviewer'];
export const PALETTE = ['#E11D48', '#2563EB', '#EA580C', '#059669', '#7C3AED', '#0891B2', '#CA8A04', '#DB2777', '#4F46E5', '#16A34A'];
export const DONE_ACTS = ['Submitted', 'Returned'];

/* ------------------------------------------------------------------ text */
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const attr = (obj) => esc(JSON.stringify(obj));
export const num = (v) => (v === null || v === undefined || v === '' ? '' : String(+v));

/** Small, safe markdown: # headings, - lists, 1. lists, **bold**, *italic*, `code`, ```blocks```, links */
export function md(text) {
    if (!text || !String(text).trim()) return '';
    const blocks = [];
    let src = String(text).replace(/\r\n/g, '\n').replace(/```[a-z]*\n?([\s\S]*?)```/g, (_, code) => {
        blocks.push('<pre><code>' + esc(code.replace(/\s+$/, '')) + '</code></pre>');
        return '\n@@B' + (blocks.length - 1) + '@@\n';
    });
    const inline = (s) => esc(s)
        .replace(/`([^`]+)`/g, '<code>$1</code>')
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/(^|[^*\w])\*(?!\s)(.+?)(?<!\s)\*(?!\w)/g, '$1<em>$2</em>')
        .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
        .replace(/(^|[\s(])(https?:\/\/[^\s<]+)/g, '$1<a href="$2" target="_blank" rel="noopener">$2</a>');
    let html = '', list = null;
    const close = () => { if (list) { html += `</${list}>`; list = null; } };
    for (const raw of src.split('\n')) {
        const t = raw.trim();
        let m;
        if ((m = t.match(/^@@B(\d+)@@$/))) { close(); html += blocks[+m[1]]; continue; }
        if (!t) { close(); continue; }
        if ((m = t.match(/^#{1,3}\s+(.*)$/))) { close(); html += `<h4>${inline(m[1])}</h4>`; continue; }
        if ((m = t.match(/^[-*]\s+(.*)$/))) { if (list !== 'ul') { close(); html += '<ul>'; list = 'ul'; } html += `<li>${inline(m[1])}</li>`; continue; }
        if ((m = t.match(/^\d+[.)]\s+(.*)$/))) { if (list !== 'ol') { close(); html += '<ol>'; list = 'ol'; } html += `<li>${inline(m[1])}</li>`; continue; }
        close();
        html += `<p style="margin:4px 0">${inline(t)}</p>`;
    }
    close();
    return html;
}

/* ------------------------------------------------------------------ dates (all local time) */
const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const nowLocal = (d = new Date()) => `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
export const addDays = (n, d = new Date()) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const parseLocal = (s) => {
    if (!s) return null;
    const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
    return m ? new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0)) : null;
};
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WD = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const weekday = (d = new Date()) => WD[d.getDay()];
export const fmtDate = (s) => { const d = parseLocal(s); return d ? `${MON[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}` : '—'; };
export const fmtShort = (s) => { const d = parseLocal(s); return d ? `${WD[d.getDay()].slice(0, 3)}, ${MON[d.getMonth()]} ${d.getDate()}` : '—'; };
export function fmtTime(t) {
    if (!t) return '';
    const [h, m] = String(t).split(':').map(Number);
    return `${((h + 11) % 12) + 1}:${pad(m)} ${h < 12 ? 'AM' : 'PM'}`;
}
export const fmtDateTime = (s) => { const d = parseLocal(s); return d ? `${fmtDate(s)} · ${fmtTime(pad(d.getHours()) + ':' + pad(d.getMinutes()))}` : '—'; };
export function relDay(s) {
    const d = parseLocal(s);
    if (!d) return 'No date';
    const key = ymd(d), today = ymd();
    if (key === today) return 'Today';
    if (key === ymd(addDays(1))) return 'Tomorrow';
    if (key === ymd(addDays(-1))) return 'Yesterday';
    if (key > today && key <= ymd(addDays(6))) return WD[d.getDay()];
    return fmtShort(s);
}
export function ago(ms) {
    if (!ms) return 'never';
    const s = Math.round((Date.now() - ms) / 1000);
    if (s < 60) return 'just now';
    if (s < 3600) return Math.floor(s / 60) + 'm ago';
    if (s < 86400) return Math.floor(s / 3600) + 'h ago';
    return Math.floor(s / 86400) + 'd ago';
}
export function duration(ms) {
    let s = Math.floor(Math.abs(ms) / 1000);
    const d = Math.floor(s / 86400); s %= 86400;
    const h = Math.floor(s / 3600); s %= 3600;
    const m = Math.floor(s / 60);
    if (d) return `${d}d ${h}h`;
    if (h) return `${h}h ${m}m`;
    return `${Math.max(m, 1)}m`;
}
export function deadlineStatus(deadline, submittedAt, status) {
    if (status === 'Missed') return { label: 'Missed', cls: 'b-rose' };
    if (submittedAt) {
        if (!deadline) return { label: 'Submitted', cls: 'b-green' };
        const diff = parseLocal(deadline) - parseLocal(submittedAt);
        if (diff >= 864e5) return { label: 'Submitted early', cls: 'b-green' };
        if (diff >= 0) return { label: 'On time', cls: 'b-sky' };
        return { label: 'Late by ' + duration(diff), cls: 'b-rose' };
    }
    if (!deadline) return { label: 'No deadline', cls: '' };
    const left = parseLocal(deadline) - Date.now();
    if (left < 0) return { label: 'Overdue by ' + duration(left), cls: 'b-rose' };
    if (left < 864e5) return { label: 'Due in ' + duration(left), cls: 'b-amber' };
    return { label: duration(left) + ' left', cls: '' };
}

/* ------------------------------------------------------------------ small UI bits */
export const badge = (text, cls = '') => `<span class="badge ${cls}">${esc(text)}</span>`;
const STATUS_CLS = { 'Not Started': '', 'In Progress': 'b-amber', Ready: 'b-violet', Submitted: 'b-sky', Returned: 'b-green', Missed: 'b-rose', Upcoming: 'b-indigo', Done: 'b-green', 'Made up': 'b-teal', Cancelled: 'b-strike' };
export const statusBadge = (s) => badge(ACT_LABELS[s] || s, STATUS_CLS[s] || '');
export const attClass = (s) => ({ Present: 'b-green', Late: 'b-amber', Absent: 'b-rose', Excused: 'b-violet', 'Class suspended': 'b-gray' }[s] || 'b-sky');
export function catIcon(c) {
    if (/Exam/.test(c)) return '📝';
    if (c === 'Quiz' || c === 'Long Quiz') return '✏️';
    if (c === 'Recitation') return '🙋';
    if (c === 'Presentation' || c === 'Reporting') return '🎤';
    if (/Lab/.test(c)) return '🧪';
    if (c === 'Project') return '🛠️';
    if (c === 'Essay' || c === 'Research') return '📄';
    return '📌';
}
export function fileIcon(name = '') {
    const ext = name.split('.').pop().toLowerCase();
    return ({ pdf: '📕', doc: '📘', docx: '📘', ppt: '📙', pptx: '📙', xls: '📗', xlsx: '📗', csv: '📗', zip: '🗜️', rar: '🗜️', mp4: '🎬', mov: '🎬', mp3: '🎵', m4a: '🎵' })[ext]
        || (/^(png|jpe?g|webp|gif|heic)$/.test(ext) ? '🖼️' : '📄');
}
export const noteIcon = (k) => ({ Link: '🔗', Note: '📝', Reviewer: '🃏' }[k] || '📝');
export const isImage = (mime = '') => /^image\/(png|jpe?g|webp|gif)$/.test(mime);
export function fmtBytes(b) {
    if (b >= 1073741824) return (b / 1073741824).toFixed(2) + ' GB';
    if (b >= 1048576) return (b / 1048576).toFixed(1) + ' MB';
    if (b >= 1024) return Math.round(b / 1024) + ' KB';
    return (b || 0) + ' B';
}
export function textOn(hex = '#4f46e5') {
    const h = hex.replace('#', '');
    if (h.length !== 6) return '#fff';
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
    return (r * 299 + g * 587 + b * 114) / 1000 > 160 ? '#0f172a' : '#ffffff';
}
export function gradeClass(g) {
    if (!g) return 'b-gray';
    if (isNaN(+g)) return ['INC', 'DRP', 'UD', 'W', 'NFE'].includes(String(g).toUpperCase()) ? 'b-amber' : 'b-gray';
    if (+g <= 1.75) return 'b-green';
    if (+g <= 2.5) return 'b-sky';
    if (+g <= 3) return 'b-amber';
    return 'b-rose';
}
export const options = (values, selected, labels = {}) =>
    values.map((v) => `<option value="${esc(v)}"${String(selected ?? '') === String(v) ? ' selected' : ''}>${esc(labels[v] ?? v)}</option>`).join('');
export const seg = (name, values, checked, labels = {}) =>
    `<div class="seg">${values.map((v, i) => `<label><input type="radio" name="${esc(name)}" value="${esc(v)}"${(checked === undefined ? i === 0 : String(checked ?? '') === String(v)) ? ' checked' : ''}><span>${esc(labels[v] ?? v)}</span></label>`).join('')}</div>`;
export function shade(hex, alpha) { return hex + Math.round(alpha * 255).toString(16).padStart(2, '0'); }

/* ------------------------------------------------------------------ toast */
export function toast(msg, isError = false) {
    const el = document.createElement('div');
    el.className = 'toast' + (isError ? ' err' : '');
    el.textContent = msg;
    document.body.appendChild(el);
    setTimeout(() => { el.style.opacity = '0'; }, 2400);
    setTimeout(() => el.remove(), 2800);
}

/* ------------------------------------------------------------------ modals */
const stack = [];
export function openModal({ title, body, wide = false, onMount }) {
    const wrap = document.createElement('div');
    wrap.className = 'modal-wrap';
    wrap.innerHTML = `<div class="modal${wide ? ' wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
        <div class="modal-h"><h3>${esc(title)}</h3><button type="button" class="icon-btn" data-close aria-label="Close">
        <svg width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" d="M6 6l12 12M18 6L6 18"/></svg></button></div>
        <div class="modal-b">${body}</div></div>`;
    const close = () => {
        wrap.remove();
        const i = stack.indexOf(api);
        if (i >= 0) stack.splice(i, 1);
        if (!stack.length) document.body.style.overflow = '';
    };
    const api = { el: wrap, body: wrap.querySelector('.modal-b'), close };
    wrap.addEventListener('click', (e) => { if (e.target === wrap || e.target.closest('[data-close]')) close(); });
    document.body.appendChild(wrap);
    document.body.style.overflow = 'hidden';
    stack.push(api);
    if (onMount) onMount(api.body, api);
    return api;
}
export const closeTopModal = () => { const m = stack[stack.length - 1]; if (m) { m.close(); return true; } return false; };
export const closeAllModals = () => { while (stack.length) stack[stack.length - 1].close(); };
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !document.querySelector('.lightbox')) closeTopModal();
});

/** Show/hide parts of a form: data-show="field:val1|val2" or data-hide="…" */
export function wireConditional(form) {
    const value = (name) => {
        const els = form.querySelectorAll(`[name="${name}"]`);
        if (!els.length) return '';
        if (els[0].type === 'radio') { const c = [...els].find((x) => x.checked); return c ? c.value : ''; }
        return els[0].value;
    };
    const sync = () => form.querySelectorAll('[data-show],[data-hide]').forEach((el) => {
        const [name, vals] = (el.dataset.show || el.dataset.hide).split(':');
        const match = vals.split('|').includes(value(name));
        el.classList.toggle('hidden', el.dataset.show ? !match : match);
    });
    form.addEventListener('change', sync);
    sync();
}

/* ------------------------------------------------------------------ photos: shrink + thumbnails */
const MAX_SIDE = 1800, QUALITY = 0.82;
function loadImage(blob) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad image')); };
        img.src = url;
    });
}
export async function compressImage(file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type) || file.size < 400 * 1024) return file;
    try {
        const img = await loadImage(file);
        const scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', QUALITY));
        if (!blob || blob.size >= file.size) return file;
        return new File([blob], file.name.replace(/\.(png|webp|jpe?g)$/i, '') + '.jpg', { type: 'image/jpeg' });
    } catch (e) { return file; }
}
export async function makeThumb(blob, size = 320) {
    try {
        const img = await loadImage(blob);
        const s = size / Math.min(img.width, img.height);
        const c = document.createElement('canvas');
        c.width = size; c.height = size;
        const ctx = c.getContext('2d');
        const w = img.width * s, h = img.height * s;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        return c.toDataURL('image/jpeg', 0.7);
    } catch (e) { return null; }
}

/** Save picked files as attachments. Returns the new file records. */
export async function saveFiles(files, { courseId, folderId = null, ownerType = 'drive', ownerId = null }, onEach) {
    const out = [];
    for (let i = 0; i < files.length; i++) {
        const f = await compressImage(files[i]);
        const id = db.uid();
        await db.putBlob(id, f);
        if (isImage(f.type)) { const t = await makeThumb(f); if (t) await db.putThumb(id, t); }
        const rec = await db.save('files', { id, courseId, folderId, ownerType, ownerId, name: f.name || 'file', mime: f.type || '', size: f.size, driveId: null });
        out.push(rec);
        if (onEach) onEach(i + 1, files.length);
    }
    drive.scheduleSync(800);
    return out;
}

/** Fill <img data-thumb="fileId"> elements: local thumbnail, or download once from Drive when visible. */
// Hidden <img> tags have no size, so we watch their visible box instead.
const io = typeof IntersectionObserver !== 'undefined' ? new IntersectionObserver((entries) => {
    entries.forEach((en) => { if (en.isIntersecting) { io.unobserve(en.target); loadThumb(en.target._img); } });
}, { rootMargin: '200px' }) : null;
async function loadThumb(img) {
    const id = img.dataset.thumb;
    let url = await db.getThumb(id);
    if (!url) {
        const rec = db.get('files', id);
        if (!rec) return;
        try {
            const blob = (await db.getBlob(id)) || (rec.driveId && drive.isConnected() && drive.tokenValid() && navigator.onLine ? await drive.fileBlob(rec) : null);
            if (blob) { url = await makeThumb(blob); if (url) await db.putThumb(id, url); }
        } catch (e) { /* stays as icon */ }
    }
    if (url) { img.src = url; img.classList.remove('hidden'); const ph = img.nextElementSibling; if (ph && ph.dataset.ph !== undefined) ph.remove(); }
}
export function hydrateThumbs(root = document) {
    root.querySelectorAll('img[data-thumb]:not([data-done])').forEach((img) => {
        img.dataset.done = '1';
        const box = img.parentElement;
        box._img = img;
        if (io) io.observe(box); else loadThumb(img);
    });
}

/* ------------------------------------------------------------------ attachments display */
export function attachmentsHtml(files, { removable = true } = {}) {
    if (!files.length) return '';
    const imgs = files.filter((f) => isImage(f.mime));
    const docs = files.filter((f) => !isImage(f.mime));
    const group = 'g' + (files[0].ownerId || files[0].id);
    let h = '';
    if (imgs.length) {
        h += `<p class="xs muted mb-8">${imgs.length} photo${imgs.length > 1 ? 's' : ''} · tap to view</p><div class="att-grid">`;
        h += imgs.map((f) => `<div class="att-cell"><button type="button" data-act="view" data-id="${f.id}" data-group="${group}" style="width:100%;height:100%;display:grid;place-items:center" aria-label="View ${esc(f.name)}">
            <img data-thumb="${f.id}" alt="" class="hidden"><span data-ph>🖼️</span></button>
            ${!f.driveId ? '<span class="cloud" title="Not uploaded to Drive yet">⏳</span>' : ''}
            ${removable ? `<button type="button" class="x" data-act="file-remove" data-id="${f.id}" aria-label="Remove">✕</button>` : ''}</div>`).join('');
        h += '</div>';
    }
    if (docs.length) {
        h += `<div class="rows card${imgs.length ? ' mt-8' : ''}" style="border-radius:12px">` + docs.map((f) => `<div class="row" style="padding:8px 12px">
            <span>${fileIcon(f.name)}</span><button type="button" class="grow trunc link" style="text-align:left" data-act="open-file" data-id="${f.id}">${esc(f.name)}</button>
            <span class="xs faint">${fmtBytes(f.size)}${!f.driveId ? ' ⏳' : ''}</span>
            ${removable ? `<button type="button" class="btn-g icon-btn" style="width:30px;height:30px" data-act="file-remove" data-id="${f.id}" aria-label="Remove">✕</button>` : ''}</div>`).join('') + '</div>';
    }
    return h;
}

/* ------------------------------------------------------------------ file picker (collect many, remove before saving) */
export function pickerHtml(hint = 'Photos, PDF, Word, PowerPoint, ZIP…') {
    return `<div class="picker" data-picker>
        <div class="picker-btns">
            <label style="background:var(--brand);color:#fff">📷 Take photo<input type="file" accept="image/*" capture="environment" class="sr-only" data-pick></label>
            <label style="background:var(--brand-soft);color:var(--brand-2)">🖼️ Gallery / files<input type="file" multiple class="sr-only" data-pick></label>
        </div>
        <p class="hint">${esc(hint)} — add as many as you need: snap each page one after another, or pick several at once.</p>
        <div class="picker-list" data-picker-list></div>
    </div>`;
}
export function wirePicker(root) {
    root.querySelectorAll('[data-picker]').forEach((p) => {
        p._files = [];
        const list = p.querySelector('[data-picker-list]');
        const render = () => {
            list.innerHTML = '';
            p._files.forEach((f, i) => {
                const cell = document.createElement('div');
                cell.className = 'pick';
                if (f.type.startsWith('image/')) {
                    const img = document.createElement('img');
                    img.src = URL.createObjectURL(f);
                    img.onload = () => URL.revokeObjectURL(img.src);
                    cell.appendChild(img);
                } else {
                    cell.innerHTML = `<span>${fileIcon(f.name)}</span><span class="nm">${esc(f.name)}</span>`;
                }
                const x = document.createElement('button');
                x.type = 'button'; x.className = 'x'; x.textContent = '✕'; x.setAttribute('aria-label', 'Remove ' + f.name);
                x.onclick = () => { p._files.splice(i, 1); render(); };
                const n = document.createElement('span');
                n.className = 'n'; n.textContent = i + 1;
                cell.append(x, n);
                list.appendChild(cell);
            });
        };
        p.querySelectorAll('[data-pick]').forEach((inp) => inp.addEventListener('change', () => {
            p._files.push(...inp.files);
            inp.value = '';
            render();
        }));
    });
}
export const pickedFiles = (root) => [...root.querySelectorAll('[data-picker]')].flatMap((p) => p._files || []);

/* ------------------------------------------------------------------ busy overlay */
export function busy(title) {
    const el = document.createElement('div');
    el.className = 'overlay';
    el.innerHTML = `<div class="box"><p class="bold">${esc(title)}</p><p class="small muted mt-4" data-note>Please keep this page open.</p><div class="bar mt-12"><i style="width:5%"></i></div></div>`;
    document.body.appendChild(el);
    return {
        set(p, note) { el.querySelector('i').style.width = Math.max(5, p * 100) + '%'; if (note) el.querySelector('[data-note]').textContent = note; },
        done() { el.remove(); },
    };
}

/* ------------------------------------------------------------------ opening files */
export async function openFile(id) {
    const rec = db.get('files', id);
    if (!rec) return;
    if (isImage(rec.mime)) return viewPhotos([id], 0);
    let blob = null;
    try { blob = await db.getBlob(id); } catch (e) { /* ignore */ }
    if (!blob && rec.driveId) {
        // Not on this device: Google Drive opens it nicely on phones and laptops
        window.open(drive.driveViewUrl(rec), '_blank', 'noopener');
        return;
    }
    if (!blob) return toast('This file is still on your other device. Open AcadVault there to finish uploading it.', true);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.target = '_blank'; a.rel = 'noopener';
    if (!/pdf|image|text/.test(rec.mime)) a.download = rec.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/* ------------------------------------------------------------------ photo viewer */
export async function viewPhotos(ids, start = 0) {
    let i = start;
    const lb = document.createElement('div');
    lb.className = 'lightbox';
    lb.innerHTML = `<div class="lb-top"><span data-c style="opacity:.7"></span><span data-n class="grow trunc"></span>
        <a data-dl href="#">Download</a><button type="button" data-x aria-label="Close">✕</button></div>
        <div class="lb-img"><img alt=""><span data-l class="hidden" style="position:absolute">Loading…</span>
        <button type="button" class="lb-nav lb-prev" data-p aria-label="Previous">‹</button><button type="button" class="lb-nav lb-next" data-nx aria-label="Next">›</button></div>`;
    document.body.appendChild(lb);
    document.body.style.overflow = 'hidden';
    const img = lb.querySelector('img');
    let urls = {};
    const show = async (k) => {
        i = (k + ids.length) % ids.length;
        const rec = db.get('files', ids[i]);
        lb.querySelector('[data-c]').textContent = ids.length > 1 ? `${i + 1} / ${ids.length}` : '';
        lb.querySelector('[data-n]').textContent = rec ? rec.name : '';
        lb.querySelectorAll('.lb-nav').forEach((b) => b.classList.toggle('hidden', ids.length < 2));
        img.src = (await db.getThumb(ids[i])) || '';
        lb.querySelector('[data-l]').classList.remove('hidden');
        try {
            if (!urls[ids[i]]) urls[ids[i]] = URL.createObjectURL(await drive.fileBlob(rec));
            if (ids[i] === ids[(i + ids.length) % ids.length]) img.src = urls[ids[i]];
            const dl = lb.querySelector('[data-dl]');
            dl.href = urls[ids[i]]; dl.download = rec.name;
        } catch (e) { toast(e.message, true); }
        lb.querySelector('[data-l]').classList.add('hidden');
    };
    const close = () => { lb.remove(); Object.values(urls).forEach(URL.revokeObjectURL); document.body.style.overflow = document.querySelector('.modal-wrap') ? 'hidden' : ''; document.removeEventListener('keydown', key, true); };
    const key = (e) => {
        if (e.key === 'Escape') { e.stopPropagation(); close(); }
        if (e.key === 'ArrowRight') show(i + 1);
        if (e.key === 'ArrowLeft') show(i - 1);
    };
    document.addEventListener('keydown', key, true);
    lb.querySelector('[data-x]').onclick = close;
    lb.querySelector('[data-p]').onclick = () => show(i - 1);
    lb.querySelector('[data-nx]').onclick = () => show(i + 1);
    let sx = null;
    lb.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener('touchend', (e) => { if (sx !== null) { const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) show(i + (dx < 0 ? 1 : -1)); sx = null; } });
    show(i);
}

/* ------------------------------------------------------------------ flashcards / self-quiz */
export function studyCards(cards, title) {
    let deck = cards.map((_, k) => k), i = 0, swap = false, marks = {};
    const m = openModal({
        title: '🃏 ' + title, wide: true,
        body: `<div data-player>
            <div class="flex between small mb-8"><span class="muted">Card <b data-i>1</b> of <b data-t>1</b></span>
            <span class="flex"><button type="button" class="btn btn-o btn-sm" data-sh>🔀 Shuffle</button><button type="button" class="btn btn-o btn-sm" data-sw>⇄ Answer first</button></span></div>
            <div class="bar mb-16"><i data-bar style="width:0"></i></div>
            <div class="flip" data-card role="button" tabindex="0" aria-label="Flip card"><div class="flip-in">
                <div class="face"><div><small data-fl>Question</small><p data-f></p></div></div>
                <div class="face back"><div><small data-bl>Answer</small><p data-b></p></div></div></div></div>
            <p class="center xs faint mt-8">Tap the card to flip</p>
            <div class="flex between mt-16"><button type="button" class="btn btn-o" data-prev>←</button>
            <span class="flex"><button type="button" class="btn" style="background:var(--rose-soft);color:#be123c" data-g="0">✗ Missed</button>
            <button type="button" class="btn" style="background:var(--green-soft);color:#047857" data-g="1">✓ Got it</button></span>
            <button type="button" class="btn btn-o" data-next>→</button></div>
            <p class="center small muted mt-12">Self-quiz: <b data-score>0 / 0</b></p></div>
            <div data-res class="hidden center" style="padding:20px 0"><p style="font-size:44px" data-emo></p><p class="bolder" style="font-size:22px" data-fin></p>
            <p class="small muted mt-4 mb-16" data-fn></p><div class="flex" style="justify-content:center"><button type="button" class="btn btn-o" data-re>Restart</button><button type="button" class="btn btn-p" data-rm>Retry missed</button></div></div>`,
    });
    const $ = (s) => m.body.querySelector(s);
    const card = $('[data-card]');
    const render = () => {
        const c = cards[deck[i]];
        const was = card.classList.contains('on');
        card.classList.remove('on');
        $('[data-f]').textContent = swap ? c.a : c.q;
        setTimeout(() => { $('[data-b]').textContent = swap ? c.q : c.a; }, was ? 260 : 0);
        $('[data-fl]').textContent = swap ? 'Answer' : 'Question';
        $('[data-bl]').textContent = swap ? 'Question' : 'Answer';
        $('[data-i]').textContent = i + 1;
        $('[data-t]').textContent = deck.length;
        $('[data-bar]').style.width = ((i + 1) / deck.length) * 100 + '%';
        const graded = deck.filter((d) => d in marks);
        $('[data-score]').textContent = `${graded.filter((d) => marks[d] === 1).length} / ${graded.length}`;
    };
    const start = (d) => { deck = d; i = 0; d.forEach((k) => delete marks[k]); $('[data-res]').classList.add('hidden'); $('[data-player]').classList.remove('hidden'); render(); };
    const finish = () => {
        const ok = deck.filter((d) => marks[d] === 1).length, pct = ok / deck.length;
        const missed = deck.filter((d) => marks[d] !== 1);
        $('[data-fin]').textContent = `${ok} / ${deck.length} correct`;
        $('[data-fn]').textContent = missed.length ? `${missed.length} card(s) to review again.` : 'You know this set!';
        $('[data-emo]').textContent = pct >= 0.9 ? '🏆' : pct >= 0.75 ? '🎉' : pct >= 0.5 ? '💪' : '📚';
        $('[data-rm]').classList.toggle('hidden', !missed.length);
        $('[data-player]').classList.add('hidden'); $('[data-res]').classList.remove('hidden');
    };
    const next = () => (i < deck.length - 1 ? (i++, render()) : finish());
    card.onclick = () => card.classList.toggle('on');
    $('[data-next]').onclick = next;
    $('[data-prev]').onclick = () => { if (i > 0) { i--; render(); } };
    $('[data-sh]').onclick = () => { for (let k = deck.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [deck[k], deck[j]] = [deck[j], deck[k]]; } i = 0; render(); };
    $('[data-sw]').onclick = (e) => { swap = !swap; e.target.textContent = swap ? '⇄ Question first' : '⇄ Answer first'; render(); };
    m.body.querySelectorAll('[data-g]').forEach((b) => { b.onclick = () => { marks[deck[i]] = +b.dataset.g; next(); }; });
    $('[data-re]').onclick = () => start(cards.map((_, k) => k));
    $('[data-rm]').onclick = () => start(deck.filter((d) => marks[d] !== 1));
    start(deck);
}

export function cardsFromText(text) {
    return String(text || '').split(/\r?\n/).map((l) => l.trim()).filter((l) => l.includes('::'))
        .map((l) => { const [q, ...a] = l.split('::'); return { q: q.trim(), a: a.join('::').trim() }; })
        .filter((c) => c.q && c.a);
}
export const cardsToText = (cards = []) => cards.map((c) => `${c.q} :: ${c.a}`).join('\n');
