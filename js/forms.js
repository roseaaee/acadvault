/**
 * AcadVault — the + menu and every add / edit form.
 */
import * as db from './db.js';
import * as M from './model.js';
import {
    esc, attr, options, seg, openModal, closeAllModals, wireConditional, wirePicker, pickerHtml, pickedFiles, saveFiles, busy, toast,
    ymd, nowLocal, addDays, weekday, parseLocal, fmtTime, fmtShort, cardsFromText, cardsToText, attachmentsHtml, hydrateThumbs,
    DAYS, SEMESTERS, YEAR_LEVELS, ACT_CATS, ACT_STATUSES, ACT_LABELS, ASSESS_CATS, ASSESS_STATUSES, PARTICIPATION, ATT_STATUSES, NOTE_KINDS, PALETTE, DONE_ACTS,
} from './ui.js';

/** Which term / class the current page is about (set by the router). */
export const ctx = { termId: null, courseId: null, folderId: null };

const field = (label, html, opt = '') => `<label class="field"><span class="label">${label}${opt ? ` <span class="opt">${opt}</span>` : ''}</span>${html}</label>`;
const actions = (id, delLabel) => `<div class="form-actions"><button type="button" class="btn btn-g" data-close>Cancel</button><button class="btn btn-p">Save</button></div>
    ${id && delLabel ? `<div style="border-top:1px solid var(--line-2);margin-top:16px;padding-top:12px"><button type="button" class="btn btn-danger btn-sm" data-delete>${delLabel}</button></div>` : ''}`;

function courseSelect(selected, { allowAll = false, termId } = {}) {
    const t = termId || ctx.termId || (M.currentTerm() || {}).id;
    const list = M.coursesOf(t);
    const sel = db.get('courses', selected);
    if (sel && !list.find((c) => c.id === sel.id)) list.push(sel);
    return `<select name="courseId" class="input" required><option value="">Choose a class…</option>${allowAll ? `<option value="all"${selected === 'all' ? ' selected' : ''}>📅 All my classes that day</option>` : ''}
        ${list.map((c) => `<option value="${c.id}"${c.id === selected ? ' selected' : ''}>${esc(c.code + ' — ' + c.title)}</option>`).join('')}</select>`;
}

function formModal(title, body, { wide = false, onMount, onSubmit, onDelete } = {}) {
    return openModal({
        title, wide,
        body: `<form class="stack" novalidate>${body}</form>`,
        onMount(el, m) {
            const form = el.querySelector('form');
            wireConditional(form);
            wirePicker(form);
            hydrateThumbs(el);
            if (onMount) onMount(form, m);
            form.addEventListener('submit', async (e) => {
                e.preventDefault();
                if (!form.reportValidity()) return;
                const data = Object.fromEntries(new FormData(form).entries());
                const btn = form.querySelector('.btn-p');
                btn.disabled = true;
                try { if ((await onSubmit(data, form, m)) !== false) m.close(); }
                catch (err) { console.error(err); toast(err.message || 'Could not save', true); }
                finally { btn.disabled = false; }
            });
            const del = form.querySelector('[data-delete]');
            if (del && onDelete) del.addEventListener('click', async () => { if (await onDelete()) m.close(); });
        },
    });
}

/** Save picked photos/files for an item, with a progress box. */
async function storePicked(form, owner) {
    const files = pickedFiles(form);
    if (!files.length) return 0;
    const b = busy(`Saving ${files.length} file${files.length > 1 ? 's' : ''}…`);
    try { await saveFiles(files, owner, (n, t) => b.set(n / t, `${n} of ${t}`)); } finally { b.done(); }
    return files.length;
}

/* ============================================================= + MENU */
export function quickMenu() {
    const today = ymd(), tomorrow = ymd(addDays(1));
    const items = [
        ['📅', 'Upcoming quiz / exam', 'Quiz, recitation, presentation coming up', 'q-indigo', () => assessmentForm({ status: 'Upcoming', date: tomorrow })],
        ['✏️', 'Record quiz / recitation', 'What it was about, score if any, photos', 'q-green', () => assessmentForm({ status: 'Done', date: today })],
        ['⚠️', 'Missed quiz / activity', 'Note it now, add the make-up later', 'q-rose', () => assessmentForm({ status: 'Missed', date: today })],
        ['📣', 'Announced activity', 'New project, lab or assignment to do', 'q-amber', () => activityForm({ status: 'Not Started' })],
        ['✅', 'Submitted output', 'Something you finished + its files', 'q-sky', () => activityForm({ status: 'Submitted', submittedAt: nowLocal() })],
        ['📚', 'Upload files', 'Slides, PDFs, handouts, photos', 'q-violet', () => uploadForm()],
        ['📝', 'Quick note', 'Lecture notes, reminders', 'q-slate', () => noteForm({ kind: 'Note' })],
        ['🃏', 'Reviewer / flashcards', 'Quiz yourself before exams', 'q-pink', () => noteForm({ kind: 'Reviewer' })],
        ['🙋', 'Attendance', 'Present, late, absent + reason', 'q-teal', () => attendanceForm({ status: 'Present', date: today })],
        ['🚫', 'No class / suspension', 'Suspension, holiday, school event', 'q-orange', () => attendanceForm({ status: 'Class suspended', date: today, courseId: 'all' })],
    ];
    const m = openModal({
        title: 'What do you want to add?', wide: true,
        body: `<div class="qgrid">${items.map(([ico, t, s, cls], i) => `<button type="button" class="qbtn ${cls}" data-i="${i}"><span class="ico">${ico}</span><b>${t}</b><small>${s}</small></button>`).join('')}</div>
            <div class="qgrid mt-12"><a href="#/grades" class="btn btn-o" data-close>🎓 Record final grades</a><a href="#/schedule" class="btn btn-o" data-close>🕒 Edit schedule</a></div>`,
        onMount(el) {
            el.querySelectorAll('[data-i]').forEach((b) => b.addEventListener('click', () => { m.close(); items[+b.dataset.i][4](); }));
        },
    });
}

/* ============================================================= QUIZZES / EXAMS / RECITATIONS */
export function assessmentForm(rec = {}) {
    const a = { courseId: ctx.courseId, category: 'Quiz', status: 'Upcoming', ...rec };
    const files = a.id ? M.filesOf('assessment', a.id) : [];
    formModal(a.id ? 'Edit ' + a.category : (a.status === 'Upcoming' ? 'Upcoming quiz / exam' : a.status === 'Missed' ? 'Missed quiz / activity' : 'Record quiz / recitation'), `
        ${field('Class', courseSelect(a.courseId))}
        <div class="grid g2">${field('Type', `<select name="category" class="input">${options(ASSESS_CATS, a.category)}</select>`)}
            ${field('Title', `<input name="title" class="input" maxlength="200" placeholder="e.g. Quiz 3" value="${esc(a.title || '')}">`, '(optional)')}</div>
        ${field('Status', seg('status', ASSESS_STATUSES, a.status))}
        <div class="grid g2">${field('Date', `<input type="date" name="date" class="input" value="${esc(a.date || '')}">`)}
            ${field('Time', `<input type="time" name="time" class="input" value="${esc(a.time || '')}">`, '(optional)')}</div>
        ${field("What it's about / coverage", `<textarea name="coverage" class="input" rows="2" placeholder="e.g. Normalization (1NF–3NF)">${esc(a.coverage || '')}</textarea>`)}
        <div data-show="category:Recitation">${field('Did you answer?', seg('participation', ['', ...PARTICIPATION], a.participation || '', { '': 'Not noted' }))}</div>
        <div data-show="status:Done|Made up" class="grid g2">
            ${field('Score', `<input type="number" name="score" class="input" step="0.01" min="0" inputmode="decimal" value="${esc(a.score ?? '')}">`, '(optional)')}
            ${field('Out of', `<input type="number" name="maxScore" class="input" step="0.01" min="0" inputmode="decimal" value="${esc(a.maxScore ?? '')}">`)}</div>
        <div data-show="status:Missed|Made up">${field('Make-up date', `<input type="date" name="makeupDate" class="input" value="${esc(a.makeupDate || '')}">`, '(when you took it — blank if not yet)')}</div>
        ${field('Notes', `<textarea name="notes" class="input" rows="2" placeholder="Reminders, why you missed it, what to review…">${esc(a.notes || '')}</textarea>`)}
        ${files.length ? `<div><p class="label">Saved photos & files</p>${attachmentsHtml(files)}</div>` : ''}
        ${field(files.length ? 'Add more photos / files' : 'Photos of the quiz / files', pickerHtml('Snap the quiz paper so you keep a copy'))}
        ${actions(a.id, 'Delete this record')}`, {
        async onSubmit(d, form) {
            if (!d.courseId) throw new Error('Choose a class.');
            let status = d.status;
            const makeupDate = ['Missed', 'Made up'].includes(status) ? d.makeupDate || '' : '';
            if (status === 'Missed' && makeupDate) status = 'Made up';
            const upcoming = status === 'Upcoming';
            const date = d.date || '';
            const title = d.title.trim() || d.category + (date ? ' · ' + fmtShort(date).split(', ')[1] : '');
            const rec = await db.save('assessments', {
                ...(a.id ? { id: a.id } : {}), courseId: d.courseId, category: d.category, title, status, date, time: d.time || '',
                coverage: d.coverage.trim(), participation: d.category === 'Recitation' ? d.participation || '' : '',
                score: upcoming || d.score === '' ? null : +d.score, maxScore: upcoming || d.maxScore === '' ? null : +d.maxScore,
                makeupDate, notes: d.notes.trim(),
            });
            const n = await storePicked(form, { courseId: d.courseId, ownerType: 'assessment', ownerId: rec.id });
            toast(title + ' saved' + (n ? ` with ${n} file${n > 1 ? 's' : ''}` : ''));
        },
        async onDelete() {
            if (!confirm('Delete this record and its photos?')) return false;
            await db.removeMany([['assessments', a.id], ...db.pairsForOwner('assessment', a.id)]);
            toast('Deleted');
            return true;
        },
    });
}

/* ============================================================= ACTIVITIES / OUTPUTS */
export function activityForm(rec = {}) {
    const a = { courseId: ctx.courseId, category: 'Lab Activity', status: 'Not Started', ...rec };
    const files = a.id ? M.filesOf('activity', a.id) : [];
    const done = 'status:Submitted|Returned';
    formModal(a.id ? 'Edit activity' : (DONE_ACTS.includes(a.status) ? 'Submitted output' : 'Announced activity'), `
        ${field('Class', courseSelect(a.courseId))}
        ${field('Title', `<input name="title" class="input" required maxlength="200" placeholder="e.g. Lab 4 — Subnetting" value="${esc(a.title || '')}">`)}
        <div class="grid g2">${field('Type', `<select name="category" class="input">${options(ACT_CATS, a.category)}</select>`)}
            ${field('Status', `<select name="status" class="input">${options(ACT_STATUSES, a.status, ACT_LABELS)}</select>`)}</div>
        <div class="grid sm-g2">${field('Deadline', `<input type="datetime-local" name="deadline" class="input" value="${esc(a.deadline || '')}">`, '(optional)')}
            <div data-show="${done}">${field('Date submitted', `<div class="flex"><input type="datetime-local" name="submittedAt" class="input grow" value="${esc(a.submittedAt || '')}"><button type="button" class="btn btn-o btn-sm" data-now>Now</button></div>`)}</div></div>
        ${field('Instructions / description', `<textarea name="description" class="input" rows="2">${esc(a.description || '')}</textarea>`)}
        <div data-hide="status:Submitted|Returned|Missed">${field('Requirements / deliverables', `<textarea name="requirements" class="input" rows="2" placeholder="- PDF documentation&#10;- Source code link">${esc(a.requirements || '')}</textarea>`, '(optional)')}</div>
        <div data-hide="status:Submitted|Returned|Missed">${field('Add checklist steps', `<textarea name="newSteps" class="input" rows="2" placeholder="Research&#10;Draft&#10;Finalize"></textarea>`, '(one per line — progress updates as you tick them)')}</div>
        ${files.length ? `<div><p class="label">Saved files</p>${attachmentsHtml(files)}</div>` : ''}
        ${field(files.length ? 'Add more files / photos' : 'Your output — files or photos', pickerHtml())}
        ${field('Link', `<input type="url" name="link" class="input" placeholder="https://drive.google.com/…" value="${esc(a.link || '')}">`, '(Drive, GitHub, Canva…)')}
        <div data-show="${done}" class="grid g2">${field('Score', `<input name="score" class="input" maxlength="30" placeholder="e.g. 45/50" value="${esc(a.score || '')}">`, '(optional)')}
            ${field('Remarks', `<input name="remarks" class="input" maxlength="500" placeholder="Feedback" value="${esc(a.remarks || '')}">`)}</div>
        ${actions(a.id, 'Delete this activity')}`, {
        onMount(form) {
            form.querySelector('[data-now]').onclick = () => { form.submittedAt.value = nowLocal(); };
        },
        async onSubmit(d, form) {
            if (!d.courseId) throw new Error('Choose a class.');
            if (d.link && !/^https?:\/\//i.test(d.link)) throw new Error('Links must start with http:// or https://');
            const isDoneNow = DONE_ACTS.includes(d.status);
            const steps = [...(a.steps || []), ...d.newSteps.split(/\r?\n/).map((s) => s.replace(/^[-*•\s]+/, '').trim()).filter(Boolean).map((title) => ({ id: db.uid(), title, done: false }))];
            let next = {
                ...(a.id ? { id: a.id } : {}), courseId: d.courseId, title: d.title.trim(), category: d.category, status: d.status,
                deadline: d.deadline || '', submittedAt: isDoneNow ? d.submittedAt || nowLocal() : '',
                description: d.description.trim(), requirements: (d.requirements || '').trim(), link: d.link.trim(),
                score: isDoneNow ? d.score.trim() : '', remarks: isDoneNow ? d.remarks.trim() : '', steps, progress: isDoneNow ? 100 : (a.progress || 0),
            };
            if (!isDoneNow) next = M.progressFromSteps(next);
            const saved = await db.save('activities', next);
            const n = await storePicked(form, { courseId: d.courseId, ownerType: 'activity', ownerId: saved.id });
            toast(`"${saved.title}" saved` + (n ? ` with ${n} file${n > 1 ? 's' : ''}` : ''));
        },
        async onDelete() {
            if (!confirm('Delete this activity and its files?')) return false;
            await db.removeMany([['activities', a.id], ...db.pairsForOwner('activity', a.id)]);
            toast('Deleted');
            return true;
        },
    });
}

/* ============================================================= NOTES / LINKS / REVIEWERS */
export function noteForm(rec = {}) {
    const n = { courseId: ctx.courseId, folderId: ctx.folderId, kind: 'Note', ...rec };
    const files = n.id ? M.filesOf('note', n.id) : [];
    formModal(n.id ? 'Edit ' + n.kind.toLowerCase() : { Note: 'Quick note', Link: 'Save a link', Reviewer: 'Reviewer / flashcards' }[n.kind], `
        ${field('Class', courseSelect(n.courseId))}
        ${field('Type', seg('kind', NOTE_KINDS, n.kind, { Note: '📝 Note', Link: '🔗 Link', Reviewer: '🃏 Reviewer' }))}
        <div class="grid g2">${field('Title', `<input name="title" class="input" maxlength="200" value="${esc(n.title || '')}">`, '(optional)')}
            ${field('Folder', `<select name="folderId" class="input" data-folders>${n.courseId ? M.folderOptions(n.courseId, n.folderId) : '<option value="">Files (top level)</option>'}</select>`)}</div>
        <div data-show="kind:Link">${field('Link', `<input type="url" name="url" class="input" placeholder="https://" value="${esc(n.url || '')}">`)}</div>
        ${field('Notes', `<textarea name="notes" class="input" rows="5" placeholder="- lists, **bold**, # headings work">${esc(n.notes || '')}</textarea>`)}
        <div data-show="kind:Reviewer">${field('Flashcards', `<textarea name="cards" class="input mono" rows="6" placeholder="Primary key :: Uniquely identifies a row&#10;DDL :: Data Definition Language">${esc(cardsToText(n.cards))}</textarea>`, '— one per line: Question :: Answer')}</div>
        ${files.length ? `<div><p class="label">Attached</p>${attachmentsHtml(files)}</div>` : ''}
        ${field('Attach photos / files', pickerHtml(), '(optional)')}
        ${actions(n.id, 'Delete this ' + n.kind.toLowerCase())}`, {
        onMount(form) {
            form.courseId.addEventListener('change', () => { form.querySelector('[data-folders]').innerHTML = form.courseId.value ? M.folderOptions(form.courseId.value, null) : ''; });
        },
        async onSubmit(d, form) {
            if (!d.courseId) throw new Error('Choose a class.');
            const cards = cardsFromText(d.cards);
            const url = (d.url || '').trim();
            if (d.kind === 'Link' && !/^https?:\/\//i.test(url)) throw new Error('Paste a link that starts with https://');
            if (!d.notes.trim() && !cards.length && !url && !pickedFiles(form).length && !files.length) throw new Error('Write something first.');
            const title = d.title.trim() || (d.kind === 'Link' ? (url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0]) : d.kind === 'Reviewer' ? 'Reviewer · ' + fmtShort(ymd()).split(', ')[1] : (d.notes.trim().split('\n')[0].replace(/^#+\s*/, '').slice(0, 60) || 'Note'));
            const saved = await db.save('notes', { ...(n.id ? { id: n.id } : {}), courseId: d.courseId, folderId: d.folderId || null, kind: d.kind, title, url, notes: d.notes.trim(), cards });
            await storePicked(form, { courseId: d.courseId, ownerType: 'note', ownerId: saved.id, folderId: saved.folderId });
            toast('Saved');
        },
        async onDelete() {
            if (!confirm('Delete this ' + n.kind.toLowerCase() + '?')) return false;
            await db.removeMany([['notes', n.id], ...db.pairsForOwner('note', n.id)]);
            toast('Deleted');
            return true;
        },
    });
}

/* ============================================================= ATTENDANCE / CLASS LOG */
export function attendanceForm(rec = {}) {
    const a = { courseId: ctx.courseId, status: 'Present', date: ymd(), ...rec };
    const files = a.id ? M.filesOf('attendance', a.id) : [];
    formModal(a.id ? 'Edit attendance' : a.courseId === 'all' ? 'No class / suspension' : 'Attendance', `
        ${field('Class', courseSelect(a.courseId, { allowAll: !a.id }))}
        ${field('Date', `<input type="date" name="date" class="input" required value="${esc(a.date)}">`)}
        ${field('What happened?', seg('status', ATT_STATUSES, a.status))}
        ${field('Reason / notes', `<textarea name="reason" class="input" rows="3" placeholder="e.g. Fever · Typhoon signal no. 2 · Intramurals · Ma'am announced a quiz">${esc(a.reason || '')}</textarea>`)}
        <p class="hint" data-show="courseId:all">Applies to every class you have on that weekday this term.</p>
        <div data-hide="courseId:all">${files.length ? `<p class="label">Attached</p>${attachmentsHtml(files)}` : ''}${field('Photos / proof', pickerHtml('Excuse letter, med cert, announcement screenshot…'), '(optional)')}</div>
        ${actions(a.id, 'Delete this entry')}`, {
        async onSubmit(d, form) {
            if (!d.courseId) throw new Error('Choose a class.');
            const find = (cid) => db.where('attendance', (x) => x.courseId === cid && x.date === d.date)[0];
            if (d.courseId === 'all') {
                const day = weekday(parseLocal(d.date));
                const termId = ctx.termId || (M.currentTerm() || {}).id;
                const ids = [...new Set(db.where('schedules', (s) => s.day === day).map((s) => s.courseId))].filter((cid) => (db.get('courses', cid) || {}).termId === termId);
                if (!ids.length) throw new Error(`You have no classes on ${day} this term.`);
                for (const cid of ids) { const ex = find(cid); await db.save('attendance', { ...(ex ? { id: ex.id } : {}), courseId: cid, date: d.date, status: d.status, reason: d.reason.trim() }); }
                toast(`${d.status} saved for ${ids.length} class${ids.length > 1 ? 'es' : ''}`);
                return;
            }
            const ex = find(d.courseId);
            if (a.id && ex && ex.id !== a.id) throw new Error('There is already an entry for that class on that date.');
            const saved = await db.save('attendance', { ...(a.id ? { id: a.id } : ex ? { id: ex.id } : {}), courseId: d.courseId, date: d.date, status: d.status, reason: d.reason.trim() });
            await storePicked(form, { courseId: d.courseId, ownerType: 'attendance', ownerId: saved.id });
            toast(d.status + ' saved');
        },
        async onDelete() {
            if (!confirm('Delete this attendance entry?')) return false;
            await db.removeMany([['attendance', a.id], ...db.pairsForOwner('attendance', a.id)]);
            return true;
        },
    });
}

/* ============================================================= UPLOAD FILES (to a class's Files) */
export function uploadForm(courseId = ctx.courseId, folderId = ctx.folderId) {
    const m = openModal({
        title: 'Upload files',
        body: `<div class="stack">
            ${field('Class', courseSelect(courseId))}
            ${field('Folder', `<select class="input" data-folder>${courseId ? M.folderOptions(courseId, folderId) : '<option value="">Files (top level)</option>'}</select>`)}
            <div class="grid g2">
                <label class="btn btn-s" style="min-height:96px;flex-direction:column">📎 Choose files<small class="muted" style="font-weight:400">Pick many at once</small><input type="file" multiple class="sr-only" data-up></label>
                <label class="btn btn-o" style="min-height:96px;flex-direction:column">📷 Take photo<small class="muted" style="font-weight:400">Board, handout…</small><input type="file" accept="image/*" capture="environment" class="sr-only" data-up></label>
            </div>
            <p class="hint">Files save as soon as you pick them. Photos are shrunk automatically.</p></div>`,
        onMount(el) {
            const cs = el.querySelector('[name=courseId]'), fs = el.querySelector('[data-folder]');
            cs.addEventListener('change', () => { fs.innerHTML = cs.value ? M.folderOptions(cs.value, null) : ''; });
            el.querySelectorAll('[data-up]').forEach((inp) => inp.addEventListener('change', async () => {
                if (!cs.value) { toast('Choose a class first', true); inp.value = ''; return; }
                const files = [...inp.files]; inp.value = '';
                const course = cs.value, folder = fs.value || null;
                m.close();
                const b = busy(`Saving ${files.length} file${files.length > 1 ? 's' : ''}…`);
                try { await saveFiles(files, { courseId: course, folderId: folder }, (n, t) => b.set(n / t, `${n} of ${t}`)); } finally { b.done(); }
                toast(`${files.length} file${files.length > 1 ? 's' : ''} saved`);
                location.hash = `#/class/${course}/files` + (folder ? '?folder=' + folder : '');
            }));
        },
    });
}

/* ============================================================= TERMS, CLASSES, SCHEDULE, GRADES */
function academicYears(extra) {
    const y = new Date().getFullYear(), list = [];
    for (let i = y - 8; i <= y + 6; i++) list.push(`${i}-${i + 1}`);
    if (extra && !list.includes(extra)) list.push(extra);
    return list.sort();
}

function cleanGwa(g) {
    g = String(g || '').trim();
    if (!g) return '';
    if (isNaN(+g)) throw new Error('Enter your GWA as a number, like 1.45.');
    if (+g < 1 || +g > 5) throw new Error('GWA should be from 1.00 to 5.00.');
    return g.includes('.') && g.split('.')[1].length > 2 ? g : (+g).toFixed(2);
}

export function gwaForm(term) {
    formModal('GWA · ' + term.semester + ' ' + term.academicYear, `
        <p class="small muted">Type the GWA shown on your portal or grade slip. AcadVault doesn't calculate it.</p>
        ${field('GWA', `<input name="gwa" class="input" maxlength="8" inputmode="decimal" placeholder="e.g. 1.45" value="${esc(term.gwa || '')}" autofocus>`)}
        ${field('Remarks <span class="muted">(optional)</span>', `<input name="gwaNote" class="input" maxlength="120" placeholder="Dean's Lister, President's Lister…" value="${esc(term.gwaNote || '')}">`)}
        ${actions()}`, {
        async onSubmit(d) {
            await db.save('terms', { id: term.id, gwa: cleanGwa(d.gwa), gwaNote: d.gwaNote.trim() });
            toast('GWA saved');
        },
    });
}

export function termForm(rec = {}) {
    const t = { semester: '1st Semester', status: 'upcoming', ...rec };
    formModal(t.id ? 'Edit term' : 'Add term', `
        <div class="grid g2">
            ${field('Academic year', `<select name="academicYear" class="input" required><option value="">Choose…</option>${options(academicYears(t.academicYear), t.academicYear)}</select>`)}
            ${field('Semester', `<select name="semester" class="input">${options(SEMESTERS, t.semester)}</select>`)}
            ${field('Year level', `<select name="yearLevel" class="input"><option value="">—</option>${options(YEAR_LEVELS, t.yearLevel)}</select>`)}
            ${field('Status', `<select name="status" class="input">${options(['current', 'upcoming', 'past'], t.status, { current: 'Current', upcoming: 'Upcoming', past: 'Past' })}</select>`)}
            ${field('Total units', `<input type="number" name="totalUnits" class="input" step="0.5" min="0" value="${esc(t.totalUnits ?? '')}">`)}
            ${field('GWA <span class="muted">(optional)</span>', `<input name="gwa" class="input" maxlength="8" inputmode="decimal" placeholder="e.g. 1.45" value="${esc(t.gwa || '')}">`)}
        </div>
        <p class="hint">Marking a term Current moves the previous current term to Past.</p>
        ${actions(t.id, 'Delete this term…')}`, {
        async onSubmit(d) {
            const dup = db.where('terms', (x) => x.academicYear === d.academicYear && x.semester === d.semester && x.id !== t.id)[0];
            if (dup) throw new Error('You already have that term.');
            if (d.status === 'current') for (const x of db.where('terms', (x) => x.status === 'current' && x.id !== t.id)) await db.save('terms', { ...x, status: 'past' });
            const saved = await db.save('terms', { ...(t.id ? { id: t.id } : {}), academicYear: d.academicYear, semester: d.semester, yearLevel: d.yearLevel, status: d.status, totalUnits: +d.totalUnits || 0, gwa: cleanGwa(d.gwa) });
            location.hash = '#/classes?term=' + saved.id;
        },
        async onDelete() {
            if (!confirm('Delete this term and EVERYTHING in it (subjects, files, records)? This cannot be undone.')) return false;
            await db.removeMany(db.pairsForTerm(t.id));
            location.hash = '#/classes';
            return true;
        },
    });
}

export function courseForm(rec = {}) {
    const termId = rec.termId || ctx.termId || (M.currentTerm() || {}).id;
    const others = M.coursesOf(termId);
    const c = { termId, units: 3, color: PALETTE[others.length % PALETTE.length], section: (others[0] || {}).section || '', ...rec };
    formModal(c.id ? 'Edit ' + c.code : 'Add subject', `
        ${field('Term', `<select name="termId" class="input">${M.termOptions(c.termId)}</select>`)}
        <div class="grid" style="grid-template-columns:1fr 2fr">${field('Code', `<input name="code" class="input" required maxlength="30" placeholder="ITE 221" value="${esc(c.code || '')}">`)}
            ${field('Title', `<input name="title" class="input" required maxlength="150" value="${esc(c.title || '')}">`)}</div>
        <div class="grid" style="grid-template-columns:2fr 1fr">${field('Instructor', `<input name="instructor" class="input" maxlength="120" value="${esc(c.instructor || '')}">`)}
            ${field('Units', `<select name="units" class="input">${options(['1', '2', '3', '4', '5', '6'], String(c.units))}</select>`)}</div>
        <div class="grid" style="grid-template-columns:2fr 1fr">${field('Section', `<input name="section" class="input" maxlength="50" value="${esc(c.section || '')}">`)}
            ${field('Color', `<input type="color" name="color" class="input" style="padding:4px" value="${esc(c.color)}">`)}</div>
        ${actions(c.id, 'Delete this subject…')}`, {
        async onSubmit(d) {
            await db.save('courses', { ...(c.id ? { id: c.id } : {}), termId: d.termId, code: d.code.trim(), title: d.title.trim(), instructor: d.instructor.trim(), units: +d.units, section: d.section.trim(), color: d.color.toUpperCase() });
            toast('Saved');
        },
        async onDelete() {
            if (!confirm(`Delete ${c.code} and everything saved in it?`)) return false;
            await db.removeMany(db.pairsForCourse(c.id));
            if (location.hash.includes(c.id)) location.hash = '#/classes';
            return true;
        },
    });
}

export function scheduleForm(rec = {}) {
    const s = { day: 'Monday', start: '07:30', end: '09:00', ...rec };
    const termId = s.courseId ? (db.get('courses', s.courseId) || {}).termId : ctx.termId;
    formModal(s.id ? 'Edit class time' : 'Add class time', `
        ${field('Class', courseSelect(s.courseId, { termId }))}
        <div class="grid" style="grid-template-columns:1.3fr 1fr 1fr">${field('Day', `<select name="day" class="input">${options(DAYS, s.day)}</select>`)}
            ${field('Start', `<input type="time" name="start" class="input" required value="${esc(s.start)}">`)}
            ${field('End', `<input type="time" name="end" class="input" required value="${esc(s.end)}">`)}</div>
        ${field('Room / building', `<input name="room" class="input" maxlength="120" placeholder="IT BLDG. 2ND FLOOR Com Lab 2" value="${esc(s.room || '')}">`)}
        <label class="flex small muted"><input type="checkbox" name="force"> Save anyway if it overlaps another class</label>
        ${actions(s.id, 'Delete this class time')}`, {
        async onSubmit(d) {
            if (!d.courseId) throw new Error('Choose a class.');
            if (d.start >= d.end) throw new Error('End time must be after start time.');
            const tId = (db.get('courses', d.courseId) || {}).termId;
            const clash = db.where('schedules', (x) => x.id !== s.id && x.day === d.day && x.start < d.end && x.end > d.start && (db.get('courses', x.courseId) || {}).termId === tId);
            if (clash.length && !d.force) throw new Error('Overlaps ' + clash.map((x) => `${db.get('courses', x.courseId).code} (${fmtTime(x.start)}–${fmtTime(x.end)})`).join(', ') + '. Tick "Save anyway" if that\'s right.');
            await db.save('schedules', { ...(s.id ? { id: s.id } : {}), courseId: d.courseId, day: d.day, start: d.start, end: d.end, room: d.room.trim() });
            toast('Schedule saved');
        },
        async onDelete() {
            if (!confirm('Delete this class time?')) return false;
            await db.remove('schedules', s.id);
            return true;
        },
    });
}

export function gradeForm(course) {
    formModal('Grades · ' + course.code, `
        <p class="small muted">Copy the grades from your portal or class card. Use numbers like 1.75, or INC / DRP.</p>
        <div class="grid g2">${field('Midterm', `<input name="midterm" class="input" maxlength="10" inputmode="decimal" placeholder="e.g. 1.50" value="${esc(course.midterm || '')}">`)}
            ${field('Final', `<input name="final" class="input" maxlength="10" inputmode="decimal" placeholder="e.g. 1.25" value="${esc(course.final || '')}">`)}</div>
        ${field('Remarks', `<input name="remarks" class="input" maxlength="255" placeholder="Passed, INC — complete lab 5…" value="${esc(course.remarks || '')}">`)}
        ${actions()}`, {
        async onSubmit(d) {
            const clean = (g) => {
                g = (g || '').trim();
                if (!g) return '';
                if (!isNaN(+g)) { if (+g < 1 || +g > 5) throw new Error('Grades are from 1.00 to 5.00 (or INC, DRP…).'); return (+g).toFixed(2); }
                return g.toUpperCase().slice(0, 10);
            };
            await db.save('courses', { ...course, midterm: clean(d.midterm), final: clean(d.final), remarks: d.remarks.trim() });
            toast('Grade saved');
        },
    });
}

export { closeAllModals };