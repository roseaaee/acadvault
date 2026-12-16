/**
 * AcadVault — class page: Overview · Activities · Quizzes & Recitations · Files · Attendance
 * plus the activity detail sheet, note viewer and the Drive-style Files area.
 */
import * as db from './db.js';
import * as M from './model.js';
import * as drive from './drive.js';
import { ctx, activityForm, noteForm } from './forms.js';
import {
    esc, attr, badge, statusBadge, attClass, catIcon, fileIcon, noteIcon, fmtBytes, textOn, gradeClass, options, md, num,
    ymd, nowLocal, addDays, fmtDate, fmtShort, fmtTime, fmtDateTime, relDay, deadlineStatus, openModal, toast, saveFiles, busy,
    attachmentsHtml, hydrateThumbs, studyCards, isImage, viewPhotos, openFile, shade,
    ASSESS_CATS, ATT_STATUSES, DONE_ACTS, ACT_LABELS,
} from './ui.js';

const TABS = { overview: 'Overview', activities: 'Activities', quizzes: 'Quizzes & Recitations', files: 'Files', attendance: 'Attendance' };
const fb = (form, rec, label, cls = 'chip') => `<button type="button" class="${cls}" data-act="form" data-form="${form}" data-rec='${attr(rec)}'>${label}</button>`;
const editBtn = (form, type, id, label, cls) => `<button type="button" class="${cls}" data-act="form" data-form="${form}" data-type="${type}" data-id="${id}">${label}</button>`;

/* ------------------------------------------------------------------ cards used in several tabs */
function quizCard(a) {
    const files = M.filesOf('assessment', a.id);
    const answered = ['Answered', 'Volunteered'].includes(a.participation);
    return `<div class="card pad" data-s="${esc((a.title + ' ' + a.category + ' ' + a.coverage + ' ' + a.notes).toLowerCase())}" data-cat="${esc(a.category)}">
        <div class="flex top"><span class="ico">${catIcon(a.category)}</span>
            <div class="grow"><div class="flex wrap" style="gap:6px"><b>${esc(a.title)}</b>${statusBadge(a.status)}${a.participation ? badge('🙋 ' + a.participation, answered ? 'b-green' : '') : ''}</div>
            <p class="xs muted mt-4">${esc(a.category)} · ${a.date ? relDay(a.date) + (relDay(a.date).includes(',') ? '' : ' (' + fmtShort(a.date).split(', ')[1] + ')') : 'No date'}${a.time ? ' · ' + fmtTime(a.time) : ''}${a.makeupDate ? ' · make-up ' + fmtDate(a.makeupDate) : ''}</p></div>
            ${a.score !== null && a.score !== undefined ? `<span class="score">${num(a.score)}${a.maxScore ? `<small>/${num(a.maxScore)}</small>` : ''}</span>` : ''}
        </div>
        ${a.coverage ? `<p class="small mt-8"><span class="faint">Covers:</span> ${esc(a.coverage)}</p>` : ''}
        ${a.notes ? `<div class="note-body small mt-4">${md(a.notes)}</div>` : ''}
        ${files.length ? `<div class="mt-12">${attachmentsHtml(files)}</div>` : ''}
        <div class="flex wrap mt-12" style="gap:14px">${editBtn('assessmentForm', 'assessments', a.id, 'Edit / add photos', 'link')}
            ${a.status === 'Upcoming' ? `${fb('assessmentForm', { ...a, status: 'Done' }, 'Mark done', 'link')}<button type="button" class="link danger" data-act="assess-status" data-id="${a.id}" data-status="Missed">I missed it</button>` : ''}
            ${a.status === 'Missed' ? fb('assessmentForm', { ...a, status: 'Made up', makeupDate: ymd() }, 'I took the make-up', 'link') : ''}</div>
    </div>`;
}

function activityRow(a) {
    const c = db.get('courses', a.courseId) || {};
    const dl = deadlineStatus(a.deadline, a.submittedAt, a.status);
    const steps = a.steps || [], nFiles = M.filesOf('activity', a.id).length, done = DONE_ACTS.includes(a.status);
    return `<button type="button" class="item-card" data-act="open-activity" data-id="${a.id}" data-s="${esc((a.title + ' ' + a.description + ' ' + a.category).toLowerCase())}">
        <div class="flex top"><span class="ico">${catIcon(a.category)}</span>
        <div class="grow"><div class="flex wrap" style="gap:6px"><span class="xs bold" style="color:${c.color}">${esc(a.category)}</span>${statusBadge(a.status)}</div>
            <p class="bold trunc mt-4">${esc(a.title)}</p>
            <p class="xs muted mt-4">${done ? 'Submitted ' + fmtDateTime(a.submittedAt) + (a.score ? ' · Score ' + esc(a.score) : '') : (a.deadline ? 'Due ' + fmtDateTime(a.deadline) : 'No deadline') + (steps.length ? ` · ${steps.filter((s) => s.done).length}/${steps.length} steps` : '')}${nFiles ? ' · 📎 ' + nFiles : ''}</p></div>
        ${badge(dl.label, dl.cls)}</div>
        ${!done && a.status !== 'Missed' ? `<div class="bar mt-12"><i style="width:${a.progress || 0}%;background:${c.color}"></i></div>` : ''}
    </button>`;
}

/* ------------------------------------------------------------------ the page */
export function classPage(id, tab, q) {
    const c = db.get('courses', id);
    if (!c) return { html: '<div class="empty">Class not found. <a class="link" href="#/classes">Back to classes</a></div>' };
    const term = db.get('terms', c.termId);
    ctx.termId = c.termId; ctx.courseId = c.id;
    tab = TABS[tab] ? tab : 'overview';
    const fg = textOn(c.color);
    const acts = db.where('activities', (a) => a.courseId === id);
    const quizzes = db.where('assessments', (a) => a.courseId === id);
    const att = db.where('attendance', (a) => a.courseId === id).sort((a, b) => b.date.localeCompare(a.date));
    const todo = acts.filter((a) => !DONE_ACTS.includes(a.status) && a.status !== 'Missed').sort((a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999'));
    const upcomingQ = quizzes.filter((a) => a.status === 'Upcoming').sort((a, b) => ((a.date || '9999') + a.time).localeCompare((b.date || '9999') + b.time));
    const missedQ = quizzes.filter((a) => a.status === 'Missed');
    const counts = { activities: todo.length, quizzes: upcomingQ.length + missedQ.length, files: db.where('files', (f) => f.courseId === id && f.ownerType === 'drive').length + db.where('notes', (n) => n.courseId === id).length, attendance: att.length };

    const head = `
    <div class="hero" style="background:linear-gradient(135deg, ${c.color}, ${shade(c.color, .85)});color:${fg}">
        <a href="#/classes?term=${c.termId}" class="xs bold" style="opacity:.85">← ${esc(M.termLabel(term, true))}</a>
        <div class="flex wrap between mt-8" style="align-items:flex-end">
            <div class="grow" style="min-width:220px"><p class="meta">${esc(c.code)} · ${c.units} units${c.section ? ' · ' + esc(c.section) : ''}</p><h1>${esc(c.title)}</h1>
                <p class="small" style="opacity:.9;margin-top:4px">👤 ${esc(c.instructor || 'Instructor TBA')}</p>
                <div>${M.schedulesOf(id).map((s) => `<span class="slot">${s.day.slice(0, 3)} ${fmtTime(s.start).replace(/ [AP]M/, '')}–${fmtTime(s.end)} · ${esc(s.room || 'TBA')}</span>`).join('')}</div></div>
            <button type="button" class="grade-box" data-act="grade" data-id="${id}"><span class="tiny" style="opacity:.85">Final grade</span><b>${esc(c.final || '—')}</b><span class="tiny" style="opacity:.85">${c.midterm ? 'Midterm ' + esc(c.midterm) : 'Tap to record'}</span></button>
        </div>
    </div>
    <nav class="tabs" aria-label="Class sections">${Object.entries(TABS).map(([k, l]) => `<a href="#/class/${id}/${k}" class="${k === tab ? 'on' : ''}" style="${k === tab ? `background:${c.color};color:${fg}` : ''}">${l}${counts[k] ? `<small>${counts[k]}</small>` : ''}</a>`).join('')}</nav>`;

    let body = '', mount = null;
    if (tab === 'overview') body = overview(c, todo, upcomingQ, att, acts, quizzes);
    if (tab === 'activities') body = activitiesTab(c, acts);
    if (tab === 'quizzes') body = quizzesTab(c, upcomingQ, missedQ, quizzes);
    if (tab === 'attendance') body = attendanceTab(c, att);
    if (tab === 'files') ({ html: body, mount } = filesTab(c, q));
    if (tab !== 'files') ctx.folderId = null;
    return { html: head + body, mount };
}

function overview(c, todo, upcomingQ, att, acts, quizzes) {
    const today = ymd();
    const next = [...todo.map((a) => ({ k: a.deadline || '9999', h: activityRow(a) })), ...upcomingQ.map((a) => ({ k: (a.date || '9999') + 'T' + (a.time || ''), h: quizCard(a) }))].sort((a, b) => a.k.localeCompare(b.k));
    const done = acts.filter((a) => DONE_ACTS.includes(a.status)).length;
    const recorded = quizzes.filter((a) => ['Done', 'Made up'].includes(a.status)).length;
    const nFiles = db.where('files', (f) => f.courseId === c.id).length;
    const absent = att.filter((a) => a.status === 'Absent' || a.status === 'Excused').length;
    const latest = [...db.where('files', (f) => f.courseId === c.id && f.ownerType === 'drive').map((f) => ({ at: f.createdAt, i: fileIcon(f.name), t: f.name, folder: f.folderId })),
        ...db.where('notes', (n) => n.courseId === c.id).map((n) => ({ at: n.createdAt, i: noteIcon(n.kind), t: n.title, folder: n.folderId }))].sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 5);
    return `
    <div class="grid g2 sm-g4 mb-16" style="gap:10px">
        <a class="stat" href="#/class/${c.id}/activities"><b>${done}/${acts.length}</b><span>Activities done</span></a>
        <a class="stat" href="#/class/${c.id}/quizzes"><b>${recorded}</b><span>Quizzes recorded</span></a>
        <a class="stat" href="#/class/${c.id}/files"><b>${nFiles}</b><span>Files saved</span></a>
        <a class="stat" href="#/class/${c.id}/attendance"><b>${absent}</b><span>Absences</span></a></div>
    <div class="scroll-x mb-16">${[
        ['✏️ Record quiz', 'assessmentForm', { status: 'Done', date: today }], ['📅 Upcoming quiz', 'assessmentForm', { status: 'Upcoming', date: ymd(addDays(1)) }],
        ['📣 New activity', 'activityForm', { status: 'Not Started' }], ['✅ Submitted output', 'activityForm', { status: 'Submitted', submittedAt: nowLocal() }],
        ['📚 Upload files', 'uploadForm', {}], ['📝 Note', 'noteForm', { kind: 'Note' }], ['🙋 Attendance', 'attendanceForm', { status: 'Present', date: today }],
    ].map(([l, f, r]) => fb(f, { courseId: c.id, ...r }, l)).join('')}</div>
    <div class="grid lg-g2" style="gap:16px">
        <section><div class="sec-h"><h2>Coming up</h2></div><div class="stack-sm">${next.map((n) => n.h).join('') || '<div class="empty">Nothing announced yet.</div>'}</div></section>
        <section>
            <div class="sec-h"><h2>Recent class log</h2><a href="#/class/${c.id}/attendance">All →</a></div>
            <div class="card rows">${att.slice(0, 5).map(logRow).join('') || '<p class="small muted" style="padding:16px">No attendance logged yet.</p>'}</div>
            ${latest.length ? `<div class="sec-h mt-16"><h2>Latest files & notes</h2><a href="#/class/${c.id}/files">All →</a></div>
                <div class="card rows">${latest.map((l) => `<a class="row" href="#/class/${c.id}/files${l.folder ? '?folder=' + l.folder : ''}"><span>${l.i}</span><span class="grow trunc small bold">${esc(l.t)}</span><span class="xs faint">${relDay(l.at)}</span></a>`).join('')}</div>` : ''}
        </section>
    </div>`;
}

function logRow(a) {
    const d = new Date(a.date + 'T00:00');
    const files = M.filesOf('attendance', a.id);
    return `<div class="flex top" style="padding:12px 16px">
        <div class="center" style="width:44px;flex:none"><p class="tiny faint">${d.toDateString().slice(0, 3)}</p><b style="font-size:18px;line-height:1.1">${d.getDate()}</b><p class="tiny faint">${d.toDateString().slice(4, 7)}</p></div>
        <div class="grow">${badge(a.status, attClass(a.status))}${a.reason ? `<p class="small mt-4" style="white-space:pre-line">${esc(a.reason)}</p>` : ''}${files.length ? `<div class="mt-8">${attachmentsHtml(files)}</div>` : ''}</div>
        ${editBtn('attendanceForm', 'attendance', a.id, 'Edit', 'btn btn-g btn-sm')}</div>`;
}

function activitiesTab(c, acts) {
    const todo = acts.filter((a) => !DONE_ACTS.includes(a.status) && a.status !== 'Missed').sort((a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999'));
    const done = acts.filter((a) => DONE_ACTS.includes(a.status)).sort((a, b) => String(b.submittedAt).localeCompare(String(a.submittedAt)));
    const missed = acts.filter((a) => a.status === 'Missed');
    return `
    <div class="flex wrap between mb-16"><input type="search" class="input" style="max-width:280px" placeholder="Search activities…" data-filter>
        <div class="flex">${fb('activityForm', { courseId: c.id, status: 'Not Started' }, '📣 Announced', 'btn btn-s')}${fb('activityForm', { courseId: c.id, status: 'Submitted', submittedAt: nowLocal() }, '✅ Submitted output', 'btn btn-p')}</div></div>
    <div class="stack-lg" data-list>
        <section><div class="sec-h"><h2>To do <span class="muted" style="font-weight:400">· announced & in progress</span></h2></div><div class="stack-sm">${todo.map(activityRow).join('') || '<div class="empty">Nothing to do. When an activity is announced, add it with 📣.</div>'}</div></section>
        <section><div class="sec-h"><h2>Done & submitted <span class="muted" style="font-weight:400">· ${done.length}</span></h2></div><div class="stack-sm">${done.map(activityRow).join('') || '<div class="empty">Your finished outputs and their files are kept here.</div>'}</div></section>
        ${missed.length ? `<section><div class="sec-h"><h2 class="danger">Missed</h2></div><div class="stack-sm">${missed.map(activityRow).join('')}</div></section>` : ''}
    </div>`;
}

function quizzesTab(c, upcoming, missed, all) {
    const recorded = all.filter((a) => ['Done', 'Made up', 'Cancelled'].includes(a.status)).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    return `
    <div class="flex wrap between mb-16"><div class="flex"><input type="search" class="input" style="max-width:220px" placeholder="Search…" data-filter>
        <select class="input" style="width:auto" data-filter-cat aria-label="Type"><option value="">All types</option>${options(ASSESS_CATS)}</select></div>
        <div class="flex">${fb('assessmentForm', { courseId: c.id, status: 'Upcoming', date: ymd(addDays(1)) }, '📅 Upcoming', 'btn btn-s')}${fb('assessmentForm', { courseId: c.id, status: 'Done', date: ymd() }, '✏️ Record', 'btn btn-p')}</div></div>
    <div class="stack-lg" data-list>
        <section><div class="sec-h"><h2>Upcoming</h2></div><div class="grid lg-g2">${upcoming.map(quizCard).join('') || '<div class="empty">No upcoming quizzes, recitations or exams noted.</div>'}</div></section>
        ${missed.length ? `<section><div class="sec-h"><h2 class="danger">Missed — needs make-up</h2></div><div class="grid lg-g2">${missed.map(quizCard).join('')}</div></section>` : ''}
        <section><div class="sec-h"><h2>Record <span class="muted" style="font-weight:400">· ${recorded.length}</span></h2></div><div class="grid lg-g2">${recorded.map(quizCard).join('') || '<div class="empty">Quizzes, recitations and exams you\'ve taken are listed here — with photos of your papers.</div>'}</div></section>
    </div>`;
}

function attendanceTab(c, att) {
    const counts = {};
    att.forEach((a) => { counts[a.status] = (counts[a.status] || 0) + 1; });
    return `
    <div class="grid mb-16" style="grid-template-columns:repeat(auto-fit,minmax(84px,1fr));gap:8px">${ATT_STATUSES.map((s) => `<div class="stat center" style="padding:10px 6px"><b style="font-size:18px">${counts[s] || 0}</b><span class="tiny">${s}</span></div>`).join('')}</div>
    <div class="sec-h"><h2>Class log</h2>${fb('attendanceForm', { courseId: c.id, date: ymd(), status: 'Present' }, '+ Log a class', 'btn btn-p btn-sm')}</div>
    <div class="card rows">${att.map(logRow).join('') || '<p class="small muted center" style="padding:28px 16px">Log when you attend, are late or absent (and why), and when classes are suspended or replaced by school events.</p>'}</div>`;
}

/* ------------------------------------------------------------------ Files (Drive-style) */
function filesTab(c, q) {
    const folderId = q.folder && db.get('folders', q.folder) ? q.folder : null;
    ctx.folderId = folderId;
    const view = localStorage.getItem('av_view') || 'grid';
    const sort = q.sort || 'name';
    const find = (q.q || '').trim().toLowerCase();
    let folders, files, notes;
    if (find) {
        folders = db.where('folders', (f) => f.courseId === c.id && f.name.toLowerCase().includes(find));
        files = db.where('files', (f) => f.courseId === c.id && f.ownerType === 'drive' && f.name.toLowerCase().includes(find));
        notes = db.where('notes', (n) => n.courseId === c.id && (n.title + ' ' + n.notes + ' ' + JSON.stringify(n.cards || [])).toLowerCase().includes(find));
    } else {
        folders = db.where('folders', (f) => f.courseId === c.id && (f.parentId || null) === folderId);
        files = db.where('files', (f) => f.courseId === c.id && f.ownerType === 'drive' && (f.folderId || null) === folderId);
        notes = db.where('notes', (n) => n.courseId === c.id && (n.folderId || null) === folderId);
    }
    const byName = (k) => (a, b) => String(a[k]).localeCompare(String(b[k]), undefined, { numeric: true, sensitivity: 'base' });
    folders.sort(byName('name'));
    files.sort(sort === 'new' ? (a, b) => String(b.createdAt).localeCompare(String(a.createdAt)) : sort === 'size' ? (a, b) => (b.size || 0) - (a.size || 0) : byName('name'));
    notes.sort(sort === 'name' ? byName('title') : (a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
    const inside = (fid) => db.where('folders', (f) => f.parentId === fid).length + db.where('files', (f) => f.folderId === fid && f.ownerType === 'drive').length + db.where('notes', (n) => n.folderId === fid).length;
    const where = (fid) => M.folderPath(fid).map((f) => f.name).join(' / ') || 'Files';
    const path = M.folderPath(folderId);
    const base = `#/class/${c.id}/files`;
    const allDrive = db.where('files', (f) => f.courseId === c.id && f.ownerType === 'drive');
    const recordFiles = !folderId && !find ? db.where('files', (f) => f.courseId === c.id && ['activity', 'assessment', 'attendance'].includes(f.ownerType)) : [];
    const grouped = {};
    recordFiles.forEach((f) => (grouped[f.ownerType + ':' + f.ownerId] = grouped[f.ownerType + ':' + f.ownerId] || []).push(f));

    const html = `
    <div class="drive ${view === 'list' ? 'list' : ''}" data-drive data-course="${c.id}" data-folder="${folderId || ''}">
        <nav class="crumbs" aria-label="Folder path"><a href="${base}" class="${folderId || find ? '' : 'cur'}" data-drop="">📁 Files</a>
            ${path.map((f, i) => `<span class="sep">›</span><a href="${base}?folder=${f.id}" class="${i === path.length - 1 && !find ? 'cur' : ''}" data-drop="${f.id}">${esc(f.name)}</a>`).join('')}
            ${find ? `<span class="sep">›</span><a class="cur">Search “${esc(q.q)}”</a>` : ''}</nav>
        <div class="flex wrap mb-12">
            <label class="btn btn-p">⬆ Upload<input type="file" multiple class="sr-only" data-up></label>
            <label class="btn btn-o" aria-label="Take photo">📷<input type="file" accept="image/*" capture="environment" class="sr-only" data-up></label>
            <button type="button" class="btn btn-o" data-act="drive-new">＋ New</button>
            <form data-act="drive-search" class="grow" style="min-width:160px"><input type="search" name="q" class="input" placeholder="Search this class's files…" value="${esc(q.q || '')}" data-filter></form>
            <select class="input" style="width:auto" data-act="drive-sort" aria-label="Sort">${options(['name', 'new', 'size'], sort, { name: 'A–Z', new: 'Newest', size: 'Largest' })}</select>
            <button type="button" class="btn btn-o" data-act="drive-view" aria-label="Grid or list view">${view === 'list' ? '▦' : '☰'}</button>
        </div>
        <div class="drive-grid" data-list>
            ${folders.map((f) => { const n = inside(f.id); return `<div class="ditem" data-item data-type="folder" data-id="${f.id}" data-name="${esc(f.name)}" data-drop="${f.id}" data-s="${esc(f.name.toLowerCase())}" draggable="true">
                <input type="checkbox" class="dcheck" data-sel aria-label="Select ${esc(f.name)}"><button type="button" class="dmore" data-act="item-menu" aria-label="More">⋮</button>
                <a class="open" href="${base}?folder=${f.id}" data-open><div class="dthumb" style="background:${shade(c.color, .08)}"><svg width="56" height="56" viewBox="0 0 24 24" fill="${c.color}"><path d="M3 6a2 2 0 012-2h4l2 2h8a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V6z"/></svg></div>
                <div class="dmeta"><b>${esc(f.name)}</b><span>${find ? esc(where(f.parentId)) : n ? n + ' item' + (n > 1 ? 's' : '') : 'Empty'}</span></div></a></div>`; }).join('')}
            ${notes.map((n) => { const nf = M.filesOf('note', n.id).length; return `<div class="ditem" data-item data-type="note" data-id="${n.id}" data-name="${esc(n.title)}" data-s="${esc((n.title + ' ' + n.notes).toLowerCase())}" draggable="true">
                <input type="checkbox" class="dcheck" data-sel aria-label="Select ${esc(n.title)}"><button type="button" class="dmore" data-act="item-menu" aria-label="More">⋮</button>
                <button type="button" class="open" data-act="open-note" data-id="${n.id}" data-open><div class="dthumb note"><span>${noteIcon(n.kind)}</span><p class="clamp4">${esc((n.notes || n.url || (n.cards || []).map((x) => x.q).join(' · ')).slice(0, 200))}</p></div>
                <div class="dmeta"><b>${esc(n.title)}</b><span>${find ? esc(where(n.folderId)) + ' · ' : ''}${n.kind}${(n.cards || []).length ? ' · ' + n.cards.length + ' cards' : ''}${nf ? ' · 📎' + nf : ''}</span></div></button></div>`; }).join('')}
            ${files.map((f) => { const img = isImage(f.mime), ext = (f.name.split('.').pop() || '').toUpperCase(); return `<div class="ditem" id="f-${f.id}" data-item data-type="file" data-id="${f.id}" data-name="${esc(f.name)}" data-s="${esc(f.name.toLowerCase())}" draggable="true">
                <input type="checkbox" class="dcheck" data-sel aria-label="Select ${esc(f.name)}"><button type="button" class="dmore" data-act="item-menu" aria-label="More">⋮</button>
                <button type="button" class="open" data-act="${img ? 'view' : 'open-file'}" data-id="${f.id}" data-group="drive" data-open>
                <div class="dthumb">${img ? `<img data-thumb="${f.id}" alt="" class="hidden"><span data-ph>🖼️</span>` : `<span>${fileIcon(f.name)}</span><span class="ext">${esc(ext)}</span>`}${!f.driveId ? '<span class="cloud" title="Waiting to upload to Google Drive">⏳</span>' : ''}</div>
                <div class="dmeta"><b title="${esc(f.name)}">${esc(f.name)}</b><span>${find ? esc(where(f.folderId)) + ' · ' : ''}${fmtBytes(f.size)} · ${relDay(f.createdAt)}</span></div></button></div>`; }).join('')}
        </div>
        ${!folders.length && !files.length && !notes.length ? `<label class="empty" style="display:block;cursor:pointer;margin-top:4px"><span style="font-size:36px;display:block">☁️</span>
            <b style="color:var(--ink)">${find ? 'Nothing matches' : folderId ? 'This folder is empty' : `Your files for ${esc(c.code)} go here`}</b><br>Drop files here, or tap to pick as many as you want. They're saved right away.
            <input type="file" multiple class="sr-only" data-up></label>` : ''}
        <p class="xs faint mt-12">${allDrive.length} file${allDrive.length === 1 ? '' : 's'} · ${fmtBytes(allDrive.reduce((n, f) => n + (f.size || 0), 0))} · long-press or tick to select · drag onto a folder to move${allDrive.some((f) => !f.driveId) ? ' · ⏳ = waiting to upload to Drive' : ''}</p>
        ${recordFiles.length ? `<details class="card mt-16"><summary style="padding:14px 16px;cursor:pointer" class="bold small">📎 From quizzes, activities & class log · ${recordFiles.length} files</summary><div class="rows">
            ${Object.entries(grouped).map(([k, l]) => {
                const [type, oid] = k.split(':');
                const rec = db.get({ activity: 'activities', assessment: 'assessments', attendance: 'attendance' }[type], oid) || {};
                const title = rec.title || (rec.status ? rec.status + ' · ' + fmtDate(rec.date) : '');
                return `<div style="padding:12px 16px"><p class="small bold mb-8">${type === 'attendance' ? '🗓️' : catIcon(rec.category || '')} ${esc(title)}</p>${attachmentsHtml(l, { removable: false })}</div>`;
            }).join('')}</div></details>` : ''}
    </div>
    <div class="selbar hidden" data-selbar><span class="bold grow" data-selcount>0 selected</span><button type="button" data-act="sel-move">Move</button><button type="button" data-act="sel-delete" style="color:#fda4af">Delete</button><button type="button" data-act="sel-clear" aria-label="Clear selection">✕</button></div>`;
    return { html, mount: mountDrive };
}

/* ---- Files: interactions ---- */
function selected(root) { return [...root.querySelectorAll('[data-item]')].filter((el) => el.querySelector('[data-sel]').checked); }
function syncSel(root) {
    root.querySelectorAll('[data-item]').forEach((el) => el.classList.toggle('sel', el.querySelector('[data-sel]').checked));
    const n = selected(root).length;
    root.querySelector('[data-drive]').classList.toggle('selecting', n > 0);
    const bar = root.querySelector('[data-selbar]');
    bar.classList.toggle('hidden', !n);
    bar.querySelector('[data-selcount]').textContent = n + ' selected';
}

export async function uploadToFolder(courseId, folderId, entries) {
    if (!entries.length) return;
    const b = busy(`Saving ${entries.length} file${entries.length > 1 ? 's' : ''}…`);
    const dirIds = { '': folderId || null };
    const ensure = async (dir) => {
        if (dir in dirIds) return dirIds[dir];
        const parts = dir.split('/'), name = parts.pop(), parent = await ensure(parts.join('/'));
        const ex = db.where('folders', (f) => f.courseId === courseId && (f.parentId || null) === parent && f.name === name)[0];
        dirIds[dir] = ex ? ex.id : (await db.save('folders', { courseId, parentId: parent, name })).id;
        return dirIds[dir];
    };
    try {
        for (let i = 0; i < entries.length; i++) {
            const { file, dir } = entries[i];
            await saveFiles([file], { courseId, folderId: await ensure(dir || '') });
            b.set((i + 1) / entries.length, `${i + 1} of ${entries.length} · ${file.name}`);
        }
    } finally { b.done(); }
    toast(`${entries.length} file${entries.length > 1 ? 's' : ''} saved` + (drive.isConnected() ? ' · uploading to Drive…' : ''));
}

async function entriesFromDrop(dt) {
    const roots = [...(dt.items || [])].filter((it) => it.kind === 'file').map((it) => (it.webkitGetAsEntry ? it.webkitGetAsEntry() : null));
    if (!roots.some((r) => r && r.isDirectory)) return [...dt.files].map((file) => ({ file, dir: '' }));
    const out = [];
    const readAll = (reader) => new Promise((res) => { const all = []; const step = () => reader.readEntries((b) => { if (!b.length) res(all); else { all.push(...b); step(); } }, () => res(all)); step(); });
    const walk = async (e, dir) => {
        if (e.isFile) await new Promise((r) => e.file((file) => { out.push({ file, dir }); r(); }, r));
        else if (e.isDirectory) for (const k of await readAll(e.createReader())) await walk(k, dir ? dir + '/' + e.name : e.name);
    };
    for (const r of roots) if (r) await walk(r, '');
    return out;
}

function itemPairs(items) {
    return items.flatMap((el) => {
        const id = el.dataset.id;
        if (el.dataset.type === 'folder') return db.pairsForFolder(id);
        if (el.dataset.type === 'note') return [['notes', id], ...db.pairsForOwner('note', id)];
        return [['files', id]];
    });
}

async function moveItems(items, target) {
    target = target || null;
    let n = 0;
    for (const el of items) {
        const id = el.dataset.id;
        if (el.dataset.type === 'folder') {
            if (target && db.folderTreeIds(id).includes(target)) { toast("A folder can't go inside itself", true); continue; }
            await db.save('folders', { ...db.get('folders', id), parentId: target });
        } else if (el.dataset.type === 'note') await db.save('notes', { ...db.get('notes', id), folderId: target });
        else await db.save('files', { ...db.get('files', id), folderId: target });
        n++;
    }
    if (n) toast(`Moved ${n} item${n > 1 ? 's' : ''}`);
}

function askMove(items, courseId) {
    const m = openModal({
        title: items.length === 1 ? `Move “${items[0].dataset.name}”` : `Move ${items.length} items`,
        body: `<div class="stack"><select class="input" size="8" data-target style="min-height:220px">${M.folderOptions(courseId, '')}</select>
            <div class="form-actions"><button type="button" class="btn btn-g" data-close>Cancel</button><button type="button" class="btn btn-p" data-go>Move here</button></div></div>`,
        onMount(el) { el.querySelector('[data-target]').value = ''; el.querySelector('[data-go]').onclick = async () => { await moveItems(items, el.querySelector('[data-target]').value); m.close(); }; },
    });
}

async function askDelete(items) {
    const hasFolder = items.some((el) => el.dataset.type === 'folder');
    const msg = items.length === 1 ? `Delete “${items[0].dataset.name}”${hasFolder ? ' and everything inside it' : ''}?` : `Delete ${items.length} items${hasFolder ? ' (folders include everything inside)' : ''}?`;
    if (!confirm(msg + (drive.isConnected() ? '\n\nFiles go to your Google Drive trash (restorable for 30 days).' : '\n\nThis cannot be undone.'))) return;
    await db.removeMany(itemPairs(items));
    toast('Deleted');
}

function newMenu(btn, root) {
    const drv = root.querySelector('[data-drive]');
    const courseId = drv.dataset.course, folderId = drv.dataset.folder || null;
    showMenu(btn, [
        ['📁 New folder', async () => {
            const name = prompt('Folder name');
            if (name && name.trim()) await db.save('folders', { courseId, parentId: folderId, name: name.trim().slice(0, 100) });
        }],
        ['🗂️ Upload a whole folder', () => {
            const inp = document.createElement('input');
            inp.type = 'file'; inp.multiple = true; inp.webkitdirectory = true;
            inp.onchange = () => uploadToFolder(courseId, folderId, [...inp.files].map((file) => { const rel = file.webkitRelativePath || ''; return { file, dir: rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '' }; }));
            inp.click();
        }],
        null,
        ['📝 Note', () => noteForm({ courseId, folderId, kind: 'Note' })],
        ['🔗 Link (e.g. Google Drive)', () => noteForm({ courseId, folderId, kind: 'Link' })],
        ['🃏 Reviewer / flashcards', () => noteForm({ courseId, folderId, kind: 'Reviewer' })],
    ]);
}

export function showMenu(anchor, items) {
    document.querySelectorAll('.menu').forEach((m) => m.remove());
    const menu = document.createElement('div');
    menu.className = 'menu';
    items.forEach((it) => {
        if (!it) { menu.appendChild(document.createElement('hr')); return; }
        const b = document.createElement('button');
        b.type = 'button'; b.textContent = it[0];
        if (it[2]) b.style.color = 'var(--rose)';
        b.onclick = () => { menu.remove(); it[1](); };
        menu.appendChild(b);
    });
    document.body.appendChild(menu);
    const r = anchor.getBoundingClientRect(), w = menu.offsetWidth, h = menu.offsetHeight;
    menu.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + 'px';
    menu.style.top = (r.bottom + h + 8 > innerHeight ? Math.max(8, r.top - h - 4) : r.bottom + 4) + 'px';
    const close = (e) => { if (!menu.contains(e.target)) { menu.remove(); document.removeEventListener('pointerdown', close, true); } };
    setTimeout(() => document.addEventListener('pointerdown', close, true), 0);
}

function itemMenu(btn, root) {
    const el = btn.closest('[data-item]');
    const { type, id, name } = el.dataset;
    const courseId = root.querySelector('[data-drive]').dataset.course;
    const items = [];
    if (type === 'folder') items.push(['📂 Open', () => { location.hash = `#/class/${courseId}/files?folder=${id}`; }]);
    if (type === 'file') {
        const f = db.get('files', id);
        items.push(['👁️ Open', () => (isImage(f.mime) ? viewPhotos([id]) : openFile(id))]);
        items.push(['⬇️ Download', async () => {
            try {
                const blob = await drive.fileBlob(f);
                const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = f.name; a.click();
                setTimeout(() => URL.revokeObjectURL(a.href), 30000);
            } catch (e) { toast(e.message, true); }
        }]);
        if (f.driveId) items.push(['🌐 Open in Google Drive', () => window.open(drive.driveViewUrl(f), '_blank', 'noopener')]);
    }
    if (type === 'note') { items.push(['👁️ Open', () => openNote(id)]); items.push(['✏️ Edit', () => noteForm(db.get('notes', id))]); }
    items.push(['🏷️ Rename', async () => {
        const n = prompt('New name', name);
        if (!n || !n.trim() || n.trim() === name) return;
        const t = { folder: 'folders', note: 'notes', file: 'files' }[type];
        const rec = db.get(t, id);
        await db.save(t, { ...rec, [type === 'note' ? 'title' : 'name']: n.trim() });
    }]);
    items.push(['📁 Move to…', () => askMove([el], courseId)]);
    items.push(['☑️ Select', () => { el.querySelector('[data-sel]').checked = true; syncSel(root); }]);
    items.push(null);
    items.push(['🗑️ Delete', () => askDelete([el]), true]);
    showMenu(btn, items);
}

function mountDrive(root) {
    const drv = root.querySelector('[data-drive]');
    if (!drv) return;
    const courseId = drv.dataset.course, folderId = drv.dataset.folder || null;

    root.querySelectorAll('[data-up]').forEach((inp) => inp.addEventListener('change', () => {
        const entries = [...inp.files].map((file) => ({ file, dir: '' }));
        inp.value = '';
        uploadToFolder(courseId, folderId, entries);
    }));
    drv.addEventListener('change', (e) => { if (e.target.matches('[data-sel]')) syncSel(root); });
    drv.addEventListener('click', (e) => {
        const more = e.target.closest('[data-act="item-menu"]');
        if (more) { e.preventDefault(); e.stopPropagation(); itemMenu(more, root); return; }
        if (e.target.closest('[data-act="drive-new"]')) { e.stopPropagation(); newMenu(e.target.closest('[data-act="drive-new"]'), root); return; }
        const open = e.target.closest('[data-open]');
        if (open && drv.classList.contains('selecting')) {
            e.preventDefault(); e.stopPropagation();
            const cb = open.closest('[data-item]').querySelector('[data-sel]');
            cb.checked = !cb.checked; syncSel(root);
        }
    }, true);
    const bar = root.querySelector('[data-selbar]');
    bar.querySelector('[data-act="sel-clear"]').onclick = () => { root.querySelectorAll('[data-sel]').forEach((c) => { c.checked = false; }); syncSel(root); };
    bar.querySelector('[data-act="sel-move"]').onclick = () => askMove(selected(root), courseId);
    bar.querySelector('[data-act="sel-delete"]').onclick = () => askDelete(selected(root));

    // long-press to select (phones)
    let timer = null, pressed = false;
    drv.addEventListener('touchstart', (e) => {
        const it = e.target.closest('[data-item]');
        if (!it || e.target.closest('.dmore,.dcheck')) return;
        pressed = false;
        timer = setTimeout(() => { pressed = true; const cb = it.querySelector('[data-sel]'); cb.checked = !cb.checked; syncSel(root); if (navigator.vibrate) navigator.vibrate(15); }, 480);
    }, { passive: true });
    ['touchend', 'touchmove', 'touchcancel'].forEach((ev) => drv.addEventListener(ev, () => clearTimeout(timer), { passive: true }));
    drv.addEventListener('click', (e) => { if (pressed) { e.preventDefault(); e.stopPropagation(); pressed = false; } }, true);
    drv.addEventListener('contextmenu', (e) => { if (e.target.closest('[data-item]') && matchMedia('(hover: none)').matches) e.preventDefault(); });

    // drag items onto folders to move; drop files from the computer to upload
    let dragged = [];
    drv.addEventListener('dragstart', (e) => {
        const it = e.target.closest('[data-item]');
        if (!it) return;
        dragged = it.classList.contains('sel') ? selected(root) : [it];
        e.dataTransfer.setData('text/x-acadvault', '1');
    });
    const isFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
    const isMove = (e) => dragged.length && [...(e.dataTransfer?.types || [])].includes('text/x-acadvault');
    let zone = null, depth = 0;
    const onEnter = (e) => { if (isFiles(e)) { depth++; if (!zone) { zone = document.createElement('div'); zone.className = 'dropzone'; zone.innerHTML = '<div>Drop to save here</div>'; document.body.appendChild(zone); } } };
    const onLeave = (e) => { if (isFiles(e) && --depth <= 0) { depth = 0; zone && zone.remove(); zone = null; } };
    const onOver = (e) => {
        if (isFiles(e)) { e.preventDefault(); return; }
        const t = e.target.closest && e.target.closest('[data-drop]');
        if (t && isMove(e) && !dragged.includes(t)) { e.preventDefault(); root.querySelectorAll('.drop').forEach((x) => x !== t && x.classList.remove('drop')); t.classList.add('drop'); }
    };
    const onDrop = async (e) => {
        if (isFiles(e)) {
            e.preventDefault(); depth = 0; zone && zone.remove(); zone = null;
            const t = e.target.closest && e.target.closest('[data-type="folder"]');
            uploadToFolder(courseId, t ? t.dataset.id : folderId, await entriesFromDrop(e.dataTransfer));
            return;
        }
        const t = e.target.closest && e.target.closest('[data-drop]');
        if (t && isMove(e)) { e.preventDefault(); t.classList.remove('drop'); const items = dragged; dragged = []; await moveItems(items, t.dataset.drop); }
    };
    window.addEventListener('dragenter', onEnter); window.addEventListener('dragleave', onLeave);
    window.addEventListener('dragover', onOver); window.addEventListener('drop', onDrop);
    drv.addEventListener('dragend', () => { dragged = []; root.querySelectorAll('.drop').forEach((x) => x.classList.remove('drop')); });
    return () => { window.removeEventListener('dragenter', onEnter); window.removeEventListener('dragleave', onLeave); window.removeEventListener('dragover', onOver); window.removeEventListener('drop', onDrop); zone && zone.remove(); };
}

/* ------------------------------------------------------------------ activity detail sheet */
export function openActivity(id) {
    const a = db.get('activities', id);
    if (!a) return;
    const c = db.get('courses', a.courseId) || {};
    const done = DONE_ACTS.includes(a.status);
    const dl = deadlineStatus(a.deadline, a.submittedAt, a.status);
    const files = M.filesOf('activity', id);
    const steps = a.steps || [];
    const m = openModal({
        title: a.title, wide: true,
        body: `<div class="stack">
            <div class="flex wrap"><span class="bold small" style="color:${c.color}">${catIcon(a.category)} ${esc(c.code)} · ${esc(a.category)}</span>${statusBadge(a.status)}
                <button type="button" class="btn btn-s btn-sm" style="margin-left:auto" data-edit>Edit / add files</button></div>
            <div class="grid g2"><div class="info-box"><p class="xs muted">Deadline</p><p class="bold small">${fmtDateTime(a.deadline)}</p></div><div class="info-box"><p class="xs muted">Submitted</p><p class="bold small">${fmtDateTime(a.submittedAt)}</p></div></div>
            <div class="flex wrap">${badge(dl.label, dl.cls)}${!done && a.status !== 'Missed' ? '<button type="button" class="btn btn-ok btn-sm" data-submit>✓ Mark as submitted now</button>' : ''}${a.score ? `<span class="bold small" style="margin-left:auto">Score: ${esc(a.score)}</span>` : ''}</div>
            ${!done && a.status !== 'Missed' ? `<div style="background:#f8fafc;border-radius:14px;padding:14px"><div class="flex between small"><b>Progress</b><b data-pct>${a.progress || 0}%</b></div>
                <div class="bar mt-8" style="height:10px"><i data-bar style="width:${a.progress || 0}%;background:${c.color}"></i></div>
                <div data-slider-wrap class="${steps.length ? 'hidden' : ''} mt-8"><input type="range" min="0" max="100" step="5" value="${a.progress || 0}" style="width:100%;accent-color:${c.color}" data-slider aria-label="Progress"></div></div>` : ''}
            ${a.description ? `<div><p class="label">Instructions</p><div class="note-body small">${md(a.description)}</div></div>` : ''}
            ${a.requirements ? `<div><p class="label">Requirements</p><div class="note-body small" style="background:#fffbeb;border:1px solid #fde68a;border-radius:12px;padding:10px 12px">${md(a.requirements)}</div></div>` : ''}
            ${!done || steps.length ? `<div><p class="label">Checklist</p><ul class="steps" data-steps>${steps.map((s) => `<li class="${s.done ? 'done' : ''}"><input type="checkbox" id="st-${s.id}" data-step="${s.id}"${s.done ? ' checked' : ''}><label for="st-${s.id}" class="grow small">${esc(s.title)}</label><button type="button" class="btn-g" style="padding:4px 8px;border-radius:8px" data-del-step="${s.id}" aria-label="Remove step">✕</button></li>`).join('')}</ul>
                <form class="flex mt-8" data-add-step><input class="input" name="t" placeholder="Add a step…" maxlength="200"><button class="btn btn-o">Add</button></form></div>` : ''}
            <div><p class="label">Output files</p>${attachmentsHtml(files) || '<p class="small muted">No files yet — tap “Edit / add files”.</p>'}
                ${a.link ? `<a class="link small mt-8" style="display:inline-block;word-break:break-all" href="${esc(a.link)}" target="_blank" rel="noopener">🔗 ${esc(a.link)}</a>` : ''}</div>
            ${a.remarks ? `<div><p class="label">Remarks</p><p class="small">${esc(a.remarks)}</p></div>` : ''}
        </div>`,
        onMount(el) {
            hydrateThumbs(el);
            const cur = () => db.get('activities', id);
            const refresh = (rec) => {
                const p = el.querySelector('[data-pct]'); if (p) p.textContent = rec.progress + '%';
                const b = el.querySelector('[data-bar]'); if (b) b.style.width = rec.progress + '%';
                const sw = el.querySelector('[data-slider-wrap]'); if (sw) sw.classList.toggle('hidden', !!(rec.steps || []).length);
            };
            el.querySelector('[data-edit]').onclick = () => { m.close(); activityForm(cur()); };
            const sub = el.querySelector('[data-submit]');
            if (sub) sub.onclick = async () => { await db.save('activities', { ...cur(), status: 'Submitted', submittedAt: nowLocal(), progress: 100 }); toast('Marked as submitted ✓'); m.close(); openActivity(id); };
            const sl = el.querySelector('[data-slider]');
            if (sl) sl.onchange = async () => {
                const p = +sl.value, r = cur();
                const status = ['Submitted', 'Returned', 'Missed'].includes(r.status) ? r.status : p === 0 ? 'Not Started' : p === 100 ? 'Ready' : 'In Progress';
                refresh(await db.save('activities', { ...r, progress: p, status }));
            };
            el.addEventListener('change', async (e) => {
                const sid = e.target.dataset.step;
                if (!sid) return;
                const r = cur();
                const rec = await db.save('activities', M.progressFromSteps({ ...r, steps: r.steps.map((s) => (s.id === sid ? { ...s, done: e.target.checked } : s)) }));
                e.target.closest('li').classList.toggle('done', e.target.checked);
                refresh(rec);
            });
            el.addEventListener('click', async (e) => {
                const del = e.target.closest('[data-del-step]');
                if (!del) return;
                const r = cur();
                refresh(await db.save('activities', M.progressFromSteps({ ...r, steps: r.steps.filter((s) => s.id !== del.dataset.delStep) })));
                del.closest('li').remove();
            });
            const add = el.querySelector('[data-add-step]');
            if (add) add.onsubmit = async (e) => {
                e.preventDefault();
                const t = add.t.value.trim();
                if (!t) return;
                const r = cur(), step = { id: db.uid(), title: t, done: false };
                const rec = await db.save('activities', M.progressFromSteps({ ...r, steps: [...(r.steps || []), step] }));
                el.querySelector('[data-steps]').insertAdjacentHTML('beforeend', `<li><input type="checkbox" id="st-${step.id}" data-step="${step.id}"><label for="st-${step.id}" class="grow small">${esc(t)}</label><button type="button" class="btn-g" style="padding:4px 8px;border-radius:8px" data-del-step="${step.id}" aria-label="Remove step">✕</button></li>`);
                add.t.value = ''; add.t.focus();
                refresh(rec);
            };
        },
    });
}

/* ------------------------------------------------------------------ note / link / reviewer viewer */
export function openNote(id) {
    const n = db.get('notes', id);
    if (!n) return;
    const files = M.filesOf('note', id);
    const c = db.get('courses', n.courseId) || {};
    const m = openModal({
        title: n.title, wide: true,
        body: `<div class="stack">
            <div class="flex wrap">${badge(noteIcon(n.kind) + ' ' + n.kind, 'b-amber')}<span class="xs muted">${esc(c.code)} · ${esc(M.folderPath(n.folderId).map((f) => f.name).join(' / ') || 'Files')} · ${fmtDate(n.createdAt)}</span>
                <button type="button" class="btn btn-s btn-sm" style="margin-left:auto" data-edit>Edit</button></div>
            ${n.url ? `<a class="card pad link" style="display:block;word-break:break-all" href="${esc(n.url)}" target="_blank" rel="noopener">🔗 ${esc(n.url)} ↗</a>` : ''}
            ${n.notes ? `<div class="note-body">${md(n.notes)}</div>` : ''}
            ${(n.cards || []).length ? `<button type="button" class="btn" style="background:${c.color};color:${textOn(c.color)};align-self:flex-start" data-study>▶ Study ${n.cards.length} flashcards</button>
                <details class="small"><summary class="link" style="cursor:pointer">Show all cards</summary><div class="rows mt-8">${n.cards.map((x) => `<div style="padding:6px 0"><b>${esc(x.q)}</b><br><span class="muted">${esc(x.a)}</span></div>`).join('')}</div></details>` : ''}
            ${files.length ? attachmentsHtml(files) : ''}</div>`,
        onMount(el) {
            hydrateThumbs(el);
            el.querySelector('[data-edit]').onclick = () => { m.close(); noteForm(db.get('notes', id)); };
            const s = el.querySelector('[data-study]');
            if (s) s.onclick = () => studyCards(n.cards, n.title);
        },
    });
}
