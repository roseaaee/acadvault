/**
 * AcadVault — pages: Dashboard, Schedule, Classes, Grades, Search, Settings.
 * Each view returns an HTML string; buttons use data-act="…" handled in app.js.
 */
import * as db from './db.js';
import * as M from './model.js';
import * as drive from './drive.js';
import {
    esc, attr, badge, statusBadge, attClass, catIcon, fileIcon, noteIcon, fmtBytes, textOn, gradeClass, options,
    ymd, nowLocal, addDays, weekday, parseLocal, fmtDate, fmtShort, fmtTime, fmtDateTime, relDay, ago, deadlineStatus,
    DAYS, NO_CLASS, DONE_ACTS, ACT_LABELS, shade,
} from './ui.js';

const fill = (o) => attr(o);
const formBtn = (form, rec, label, cls = 'chip') => `<button type="button" class="${cls}" data-act="form" data-form="${form}" data-rec='${fill(rec)}'>${label}</button>`;

/* ============================================================= DASHBOARD */
export function dashboard(q) {
    const term = db.get('terms', q.term) || M.currentTerm();
    const today = ymd(), todayName = weekday();
    const nowT = new Date().toTimeString().slice(0, 5);
    const name = ((db.get('settings', 'settings') || {}).name || '').split(' ')[0];
    const hour = new Date().getHours();
    const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    if (!term) return `<div class="empty">No terms yet. <a class="link" href="#/classes">Add your first term</a>.</div>`;

    const courses = M.coursesOf(term.id);
    const cids = new Set(courses.map((c) => c.id));
    const byDay = {};
    db.where('schedules', (s) => cids.has(s.courseId)).forEach((s) => (byDay[s.day] = byDay[s.day] || []).push(s));
    Object.values(byDay).forEach((l) => l.sort((a, b) => a.start.localeCompare(b.start)));
    const todayCls = byDay[todayName] || [];
    let nextLabel = '', nextCls = [];
    if (!todayCls.some((s) => s.end > nowT)) {
        for (let i = 1; i <= 7; i++) { const d = weekday(addDays(i)); if (byDay[d]) { nextLabel = i === 1 ? 'Tomorrow' : d; nextCls = byDay[d]; break; } }
    }
    const attToday = Object.fromEntries(db.where('attendance', (a) => a.date === today && cids.has(a.courseId)).map((a) => [a.courseId, a.status]));

    // Coming up (3 weeks) + overdue
    const limit = ymd(addDays(21));
    const items = [];
    db.where('activities', (a) => cids.has(a.courseId) && !DONE_ACTS.includes(a.status) && a.status !== 'Missed' && a.deadline && a.deadline.slice(0, 10) <= limit)
        .forEach((a) => items.push({ kind: 'act', date: a.deadline.slice(0, 10), sort: a.deadline, r: a }));
    db.where('assessments', (a) => cids.has(a.courseId) && a.status === 'Upcoming' && (!a.date || a.date <= limit))
        .forEach((a) => items.push({ kind: 'quiz', date: a.date, sort: (a.date || '9999') + 'T' + (a.time || '23:59'), r: a }));
    items.sort((a, b) => a.sort.localeCompare(b.sort));
    const overdue = items.filter((i) => i.date && i.date < today);
    const upcoming = items.filter((i) => !i.date || i.date >= today);
    const groups = {};
    upcoming.forEach((i) => (groups[i.date ? relDay(i.date) : 'No date yet'] = groups[i.date ? relDay(i.date) : 'No date yet'] || []).push(i));
    const missed = db.where('assessments', (a) => cids.has(a.courseId) && a.status === 'Missed');
    const active = db.where('activities', (a) => cids.has(a.courseId) && ['Not Started', 'In Progress', 'Ready'].includes(a.status))
        .sort((a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999')).slice(0, 6);
    const attCounts = {};
    db.where('attendance', (a) => cids.has(a.courseId)).forEach((a) => { attCounts[a.status] = (attCounts[a.status] || 0) + 1; });
    const noClass = NO_CLASS.reduce((n, s) => n + (attCounts[s] || 0), 0);

    // Recently added (files grouped by upload batch + notes)
    const recent = [];
    db.where('notes', (n) => cids.has(n.courseId)).forEach((n) => recent.push({ at: n.createdAt, icon: noteIcon(n.kind), title: n.title, c: db.get('courses', n.courseId), href: `#/class/${n.courseId}/files` + (n.folderId ? '?folder=' + n.folderId : '') }));
    const batches = {};
    db.where('files', (f) => f.ownerType === 'drive' && cids.has(f.courseId)).forEach((f) => {
        const k = f.courseId + '|' + (f.folderId || '') + '|' + String(f.createdAt).slice(0, 15);
        (batches[k] = batches[k] || []).push(f);
    });
    Object.values(batches).forEach((l) => {
        const f = l[0], folder = db.get('folders', f.folderId);
        recent.push({ at: f.createdAt, icon: l.length > 1 ? '🗂️' : fileIcon(f.name), title: l.length > 1 ? `${l.length} files${folder ? ' in ' + folder.name : ''}` : f.name, c: db.get('courses', f.courseId), href: `#/class/${f.courseId}/files` + (f.folderId ? '?folder=' + f.folderId : '') });
    });
    recent.sort((a, b) => String(b.at).localeCompare(String(a.at)));

    const quick = [
        ['✏️ Record quiz', 'assessmentForm', { status: 'Done', date: today }],
        ['📅 Upcoming quiz', 'assessmentForm', { status: 'Upcoming', date: ymd(addDays(1)) }],
        ['📣 New activity', 'activityForm', { status: 'Not Started' }],
        ['✅ Submitted output', 'activityForm', { status: 'Submitted', submittedAt: nowLocal() }],
        ['📚 Upload files', 'uploadForm', {}],
        ['🙋 Attendance', 'attendanceForm', { status: 'Present', date: today }],
        ['🚫 No class today', 'attendanceForm', { status: 'Class suspended', date: today, courseId: 'all' }],
    ];

    const itemRow = (i) => {
        const r = i.r, c = db.get('courses', r.courseId) || {};
        if (i.kind === 'act') {
            const dl = deadlineStatus(r.deadline, null);
            return `<button type="button" class="row" style="border-radius:12px" data-act="open-activity" data-id="${r.id}">
                <span class="ico">${catIcon(r.category)}</span><span class="grow"><b class="trunc" style="display:block;font-weight:600">${esc(r.title)}</b>
                <span class="xs muted"><b style="color:${c.color}">${esc(c.code)}</b> · ${esc(r.category)} · due ${fmtTime(r.deadline.slice(11, 16))}</span></span>${badge(dl.label, dl.cls)}</button>`;
        }
        return `<button type="button" class="row" style="border-radius:12px" data-act="form" data-form="assessmentForm" data-type="assessments" data-id="${r.id}">
            <span class="ico">${catIcon(r.category)}</span><span class="grow"><b class="trunc" style="display:block;font-weight:600">${esc(r.title)}</b>
            <span class="xs muted trunc" style="display:block"><b style="color:${c.color}">${esc(c.code)}</b> · ${esc(r.category)}${r.time ? ' · ' + fmtTime(r.time) : ''}${r.coverage ? ' · ' + esc(r.coverage) : ''}</span></span>${statusBadge('Upcoming')}</button>`;
    };

    return `
    <div class="page-h">
        <div><p class="small muted">${weekday()}, ${fmtDate(today).replace(/, \d{4}$/, '')}</p><h1>${greet}${name ? ', ' + esc(name) : ''}</h1></div>
        <select class="input" style="width:auto;max-width:100%" data-act="term-switch" aria-label="Term">${M.termOptions(term.id)}</select>
    </div>
    <div class="scroll-x mb-16">${quick.map(([l, f, r]) => formBtn(f, r, l)).join('')}</div>

    <div class="grid lg-split" style="gap:16px">
    <div class="stack" style="--gap:16px">
        <section class="card">
            <div class="card-h"><h2>Today <span class="muted" style="font-weight:400">· ${todayName}</span></h2><a class="link" href="#/schedule">Week →</a></div>
            <div class="card-b stack-sm">
                ${todayCls.length ? '' : '<p class="small muted" style="padding:4px">No classes today.</p>'}
                ${todayCls.map((s) => {
                    const c = db.get('courses', s.courseId), now = s.start <= nowT && s.end > nowT, past = s.end <= nowT, att = attToday[s.courseId] || '';
                    return `<div class="today-item${now ? ' now' : ''}${past && !att ? ' past' : ''}">
                        <a href="#/class/${c.id}" class="flex top">
                            <span class="cls-line" style="background:${c.color}"></span>
                            <span style="width:68px;flex:none" class="small"><b>${fmtTime(s.start)}</b><br><span class="xs faint">${fmtTime(s.end)}</span></span>
                            <span class="grow"><b class="trunc" style="display:block">${esc(c.code)} <span class="muted" style="font-weight:400">· ${esc(c.title)}</span></b><span class="xs muted trunc" style="display:block">📍 ${esc(s.room || 'TBA')}</span></span>
                            ${now ? '<span class="badge" style="background:var(--green);color:#fff">NOW</span>' : ''}
                        </a>
                        <div class="att-btns">${[['Present', '✓ Present'], ['Late', 'Late'], ['Absent', 'Absent'], ['Class suspended', 'No class']].map(([v, l]) =>
                            `<button type="button" class="att${att === v ? ' on badge ' + attClass(v) : ''}" data-act="att" data-course="${c.id}" data-date="${today}" data-status="${v}">${l}</button>`).join('')}
                            ${formBtn('attendanceForm', { courseId: c.id, date: today, status: att || 'Absent' }, '+ reason', 'att')}</div>
                    </div>`;
                }).join('')}
                ${nextCls.length ? `<div style="padding:4px"><p class="xs muted mb-8">Next up · ${esc(nextLabel)}</p><div class="flex wrap">${nextCls.map((s) => { const c = db.get('courses', s.courseId); return `<a href="#/class/${c.id}" class="chip sm"><span class="dot" style="background:${c.color}"></span>${esc(c.code)} · ${fmtTime(s.start)}</a>`; }).join('')}</div></div>` : ''}
            </div>
        </section>

        <section class="card mt-16">
            <div class="card-h"><h2>Coming up <span class="muted" style="font-weight:400">· next 3 weeks</span></h2></div>
            <div class="card-b">
                ${upcoming.length || overdue.length ? '' : '<p class="small muted" style="padding:4px">Nothing coming up. When a quiz or activity is announced, tap <b>+</b> to note it.</p>'}
                ${Object.entries(groups).map(([d, l]) => `<p class="day-h${d === 'Today' ? ' today' : ''}">${esc(d)}</p>${l.map(itemRow).join('')}`).join('')}
            </div>
        </section>

        ${active.length ? `<section class="card mt-16"><div class="card-h"><h2>Activities in progress</h2></div><div class="card-b grid sm-g2">${active.map((a) => {
            const c = db.get('courses', a.courseId), dl = deadlineStatus(a.deadline, null), steps = a.steps || [];
            return `<button type="button" class="item-card" data-act="open-activity" data-id="${a.id}">
                <div class="flex between"><span class="xs bold trunc" style="color:${c.color}">${esc(c.code)} · ${esc(a.category)}</span>${statusBadge(a.status)}</div>
                <p class="bold trunc mt-4">${esc(a.title)}</p>
                <div class="bar mt-8"><i style="width:${a.progress || 0}%;background:${c.color}"></i></div>
                <div class="flex between xs muted mt-4"><span>${a.progress || 0}%${steps.length ? ` · ${steps.filter((s) => s.done).length}/${steps.length} steps` : ''}</span>${badge(dl.label, dl.cls)}</div></button>`;
        }).join('')}</div></section>` : ''}
    </div>

    <div>
        ${overdue.length || missed.length ? `<section class="card mb-16" style="border-color:#fecdd3"><div class="card-h" style="background:#fff1f2;border-radius:16px 16px 0 0"><h2 style="color:#9f1239">Needs attention</h2></div><div class="rows">
            ${overdue.map((i) => { const r = i.r, c = db.get('courses', r.courseId); return i.kind === 'act'
                ? `<button type="button" class="row" data-act="open-activity" data-id="${r.id}"><span class="grow"><b style="display:block">${esc(r.title)}</b><span class="xs danger">${esc(c.code)} · overdue since ${fmtShort(r.deadline)}</span></span></button>`
                : `<div style="padding:12px 16px"><b>${esc(r.title)}</b> <span class="xs muted">· ${esc(c.code)}</span><p class="xs muted mb-8">Was on ${fmtDate(r.date)}. How did it go?</p>
                    <div class="flex wrap">${formBtn('assessmentForm', { ...r, status: 'Done' }, 'Done — add details', 'chip sm')}
                    <button type="button" class="chip sm" data-act="assess-status" data-id="${r.id}" data-status="Missed">I missed it</button>
                    <button type="button" class="chip sm" data-act="assess-status" data-id="${r.id}" data-status="Cancelled">Cancelled</button></div></div>`; }).join('')}
            ${missed.map((r) => { const c = db.get('courses', r.courseId); return `<div style="padding:12px 16px"><b>${esc(r.title)}</b> <span class="xs muted">· ${esc(c.code)}</span>
                <p class="xs danger mb-8">Missed ${fmtDate(r.date)} — no make-up yet</p>${formBtn('assessmentForm', { ...r, status: 'Made up', makeupDate: today }, 'I took the make-up', 'chip sm')}</div>`; }).join('')}
        </div></section>` : ''}

        <section class="card pad mb-16"><h2 class="bold mb-12" style="font-size:15px">Attendance this term</h2>
            <div class="grid" style="grid-template-columns:repeat(4,minmax(0,1fr));gap:8px">
            ${[['Present', attCounts.Present || 0, 'ok'], ['Late', attCounts.Late || 0, ''], ['Absent', (attCounts.Absent || 0) + (attCounts.Excused || 0), 'danger'], ['No class', noClass, '']].map(([l, n, cls]) =>
                `<div class="center" style="background:#f8fafc;border-radius:12px;padding:10px 4px"><b class="${cls}" style="font-size:20px">${n}</b><p class="tiny muted">${l}</p></div>`).join('')}
            </div></section>

        <section class="card mb-16"><div class="card-h"><h2>Recently added</h2></div><div class="rows">
            ${recent.length ? recent.slice(0, 6).map((r) => `<a class="row" href="${r.href}"><span style="font-size:18px">${r.icon}</span><span class="grow"><b class="trunc small" style="display:block">${esc(r.title)}</b><span class="xs muted"><b style="color:${r.c.color}">${esc(r.c.code)}</b> · ${relDay(r.at)}</span></span></a>`).join('')
                : '<p class="small muted" style="padding:14px 16px">Uploads and notes will show here.</p>'}
        </div></section>

        <section class="card pad"><h2 class="bold mb-12" style="font-size:15px">My classes</h2><div class="grid g2" style="gap:8px">
            ${courses.map((c) => `<a href="#/class/${c.id}" class="cls-tile" style="background:${c.color};color:${textOn(c.color)}" title="${esc(c.title)}">${esc(c.code)}</a>`).join('')}
        </div></section>
    </div>
    </div>`;
}

/* ============================================================= SCHEDULE */
export function schedule(q) {
    const term = db.get('terms', q.term) || M.currentTerm();
    const courses = term ? M.coursesOf(term.id) : [];
    const cids = new Set(courses.map((c) => c.id));
    const slots = db.where('schedules', (s) => cids.has(s.courseId)).sort((a, b) => M.dayIdx(a.day) - M.dayIdx(b.day) || a.start.localeCompare(b.start));
    const toMin = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
    let startMin = 450, endMin = 1020;
    slots.forEach((s) => { startMin = Math.min(startMin, Math.floor(toMin(s.start) / 30) * 30); endMin = Math.max(endMin, Math.ceil(toMin(s.end) / 30) * 30); });
    const days = DAYS.slice(0, 5).concat(slots.some((s) => s.day === 'Saturday') ? ['Saturday'] : []);
    const px = 1.35, H = (endMin - startMin) * px, today = weekday(), nowMin = new Date().getHours() * 60 + new Date().getMinutes();
    const minutes = slots.reduce((n, s) => n + toMin(s.end) - toMin(s.start), 0);
    const cols = `56px repeat(${days.length}, minmax(0,1fr))`;
    const lines = [];
    for (let m = startMin; m < endMin; m += 30) lines.push(m);
    const lane = {};
    days.forEach((d) => {
        const ends = [];
        slots.filter((s) => s.day === d).forEach((s) => { let l = 0; while (ends[l] && ends[l] > s.start) l++; ends[l] = s.end; lane[s.id] = l; });
        slots.filter((s) => s.day === d).forEach((s) => { s._lanes = Math.max(1, ends.length); });
    });

    return `
    <div class="page-h"><div><h1>Weekly schedule</h1><p class="small muted">${esc(M.termLabel(term))} · ${slots.length} meetings · ${Math.round(minutes / 6) / 10} hrs/week</p></div>
        <div class="flex"><select class="input" style="width:auto" data-act="term-switch" aria-label="Term">${M.termOptions(term && term.id)}</select>
        ${courses.length ? formBtn('scheduleForm', {}, '+ Add', 'btn btn-p') : ''}</div></div>
    ${!courses.length ? '<div class="empty">This term has no subjects yet. <a class="link" href="#/classes">Add subjects first</a>.</div>' : `
    <div class="tt-wrap mb-16"><div class="tt" style="grid-template-columns:${cols}">
        <div class="tt-head"></div>${days.map((d) => `<div class="tt-head${d === today ? ' today' : ''}">${d.slice(0, 3)}</div>`).join('')}
        <div style="position:relative;height:${H}px">${lines.map((m) => `<span class="tt-time" style="top:${(m - startMin) * px + (m === startMin ? 8 : 0)}px">${((Math.floor(m / 60) + 11) % 12) + 1}:${String(m % 60).padStart(2, '0')}</span>`).join('')}</div>
        ${days.map((d) => `<div class="tt-col${d === today ? ' today' : ''}" style="height:${H}px">
            ${lines.map((m) => `<span class="tt-line${m % 60 ? ' half' : ''}" style="top:${(m - startMin) * px}px"></span>`).join('')}
            ${d === today && nowMin > startMin && nowMin < endMin ? `<span class="tt-now" style="top:${(nowMin - startMin) * px}px"></span>` : ''}
            ${slots.filter((s) => s.day === d).map((s) => {
                const c = db.get('courses', s.courseId), top = (toMin(s.start) - startMin) * px, h = (toMin(s.end) - toMin(s.start)) * px, w = 100 / s._lanes;
                return `<button type="button" class="tt-slot" data-act="form" data-form="scheduleForm" data-type="schedules" data-id="${s.id}"
                    style="top:${top + 1}px;height:${h - 2}px;left:calc(${w * lane[s.id]}% + 3px);width:calc(${w}% - 6px);background:${c.color};color:${textOn(c.color)}">
                    <b>${esc(c.code)}</b>${fmtTime(s.start).replace(/ [AP]M/, '')}–${fmtTime(s.end)}${h > 70 ? `<br>📍 ${esc(s.room || 'TBA')}<br><span style="opacity:.85">${esc(c.instructor || '')}</span>` : ''}</button>`;
            }).join('')}</div>`).join('')}
    </div></div>
    <section class="card"><div class="card-h"><h2>All class times</h2></div><div style="overflow-x:auto"><table class="tbl"><thead><tr><th>Class</th><th>Day</th><th>Time</th><th>Room</th></tr></thead><tbody>
        ${slots.map((s) => { const c = db.get('courses', s.courseId); return `<tr class="click" data-act="form" data-form="scheduleForm" data-type="schedules" data-id="${s.id}">
            <td><span class="dot" style="background:${c.color}"></span> <b>${esc(c.code)}</b> <span class="muted small">${esc(c.title)}</span></td><td>${s.day}</td><td style="white-space:nowrap">${fmtTime(s.start)} – ${fmtTime(s.end)}</td><td class="small">${esc(s.room || '—')}</td></tr>`; }).join('')}
    </tbody></table></div></section>`}`;
}

/* ============================================================= CLASSES */
export function classes(q) {
    const terms = M.termsSorted();
    const term = db.get('terms', q.term) || M.currentTerm();
    const courses = term ? M.coursesOf(term.id) : [];
    const levels = {};
    terms.forEach((t) => (levels[t.yearLevel || 'Other'] = levels[t.yearLevel || 'Other'] || []).push(t));
    const units = courses.reduce((n, c) => n + (+c.units || 0), 0);
    const count = (type, cid, fn = () => true) => db.where(type, (r) => r.courseId === cid && fn(r)).length;
    return `
    <div class="page-h"><div><h1>Classes</h1><p class="small muted">Every semester from 1st to 4th year.</p></div>
        <div class="flex">${formBtn('termForm', {}, '+ Term', 'btn btn-o')}</div></div>
    <div class="scroll-x mb-12">${Object.entries(levels).map(([lvl, ts]) => ts.map((t) =>
        `<a href="#/classes?term=${t.id}" class="chip${t.id === (term && term.id) ? ' on' : ''}" style="${t.id === (term && term.id) ? 'background:var(--brand);color:#fff' : ''}">${esc(lvl.replace(' Year', ' yr'))} · ${t.semester.slice(0, 3)} sem${t.status === 'current' ? ' ●' : ''}</a>`).join('')).join('')}</div>
    ${term ? `<div class="card pad mb-16 flex wrap between">
        <div><h2 style="font-size:18px">${esc(M.termLabel(term, true))} ${term.status === 'current' ? badge('Current', 'b-green') : term.status === 'upcoming' ? badge('Upcoming', 'b-indigo') : badge('Past')}</h2>
        <p class="small muted">${courses.length} subjects · ${units} units · <button type="button" class="link" data-act="gwa" data-id="${term.id}">${term.gwa ? 'GWA <b>' + esc(term.gwa) + '</b>' + (term.gwaNote ? ' · ' + esc(term.gwaNote) : '') : '+ Add GWA'}</button></p></div>
        <div class="flex wrap">${formBtn('termForm', term, 'Edit term', 'btn btn-o btn-sm')}${formBtn('courseForm', { termId: term.id }, '+ Subject', 'btn btn-p btn-sm')}</div></div>
    <div class="grid sm-g2 lg-g3">${courses.map((c) => {
        const todo = count('activities', c.id, (a) => !DONE_ACTS.includes(a.status) && a.status !== 'Missed');
        const up = count('assessments', c.id, (a) => a.status === 'Upcoming');
        const files = count('files', c.id), absent = count('attendance', c.id, (a) => a.status === 'Absent' || a.status === 'Excused');
        return `<div class="card" style="overflow:hidden;display:flex;flex-direction:column">
            <a href="#/class/${c.id}" style="display:block;padding:12px 14px;background:${c.color};color:${textOn(c.color)}"><p class="xs bold" style="opacity:.9">${esc(c.code)} · ${c.units} units</p><p class="bold">${esc(c.title)}</p></a>
            <a href="#/class/${c.id}" style="display:block;padding:10px 14px;flex:1"><p class="small muted trunc">👤 ${esc(c.instructor || 'Instructor TBA')}</p>
                <div class="flex wrap mt-8">${todo ? badge(todo + ' to do', 'b-amber') : ''}${up ? badge(up + ' upcoming', 'b-indigo') : ''}${files ? badge(files + ' files') : ''}${absent ? badge(absent + ' absent', 'b-rose') : ''}</div></a>
            <div class="flex between" style="padding:8px 14px;border-top:1px solid var(--line-2)"><span class="badge ${gradeClass(c.final)}">${c.final ? 'Final ' + esc(c.final) : 'No grade yet'}</span>
                ${formBtn('courseForm', c, 'Edit', 'btn btn-g btn-sm')}</div></div>`;
    }).join('') || '<div class="empty">No subjects in this term yet.</div>'}</div>` : '<div class="empty">Add your first term to get started.</div>'}`;
}

/* ============================================================= GRADES */
export function grades() {
    const terms = M.termsSorted();
    const all = db.list('courses');
    const graded = all.filter((c) => c.final);
    const unitsAll = all.reduce((n, c) => n + (+c.units || 0), 0), unitsDone = graded.reduce((n, c) => n + (+c.units || 0), 0);
    const levels = {};
    terms.forEach((t) => (levels[t.yearLevel || t.academicYear] = levels[t.yearLevel || t.academicYear] || []).push(t));
    return `
    <div class="page-h"><div><h1>Grades</h1><p class="small muted">The grades you received. Tap a subject to record or change it.</p></div>
        <div class="card pad small"><b>${graded.length}</b> of ${all.length} subjects graded · <b>${unitsDone}</b> / ${unitsAll} units</div></div>
    <div class="bar mb-16" style="height:8px"><i style="width:${unitsAll ? Math.round((unitsDone / unitsAll) * 100) : 0}%"></i></div>
    <div class="stack-lg">${Object.entries(levels).map(([lvl, ts]) => `<section><h2 style="font-size:18px;margin-bottom:10px">${esc(lvl)}</h2><div class="grid lg-g2">
        ${ts.map((t) => { const cs = M.coursesOf(t.id); return `<div class="card" style="overflow:hidden">
            <div class="flex between" style="padding:12px 14px;background:#f8fafc;border-bottom:1px solid var(--line-2)"><b class="small">${esc(t.semester)} <span class="muted" style="font-weight:400">· AY ${esc(t.academicYear)}</span></b>
            <span class="flex" style="gap:6px">${t.gwa ? badge('GWA ' + t.gwa, gradeClass(t.gwa)) : ''}${t.status === 'current' ? badge('Current', 'b-green') : t.status === 'upcoming' ? badge('Upcoming', 'b-indigo') : ''}</span></div>
            <table class="tbl"><thead><tr><th>Subject</th><th class="center">Units</th><th class="center">Mid</th><th class="right">Final</th></tr></thead><tbody>
            ${cs.map((c) => `<tr class="click" data-act="grade" data-id="${c.id}"><td><b><span class="dot" style="background:${c.color}"></span> ${esc(c.code)}</b><br><span class="xs muted">${esc(c.title)}${c.remarks ? ' · <i>' + esc(c.remarks) + '</i>' : ''}</span></td>
                <td class="center">${c.units}</td><td class="center muted">${esc(c.midterm || '—')}</td><td class="right"><span class="gbadge ${gradeClass(c.final)}">${esc(c.final || '—')}</span></td></tr>`).join('')}
            </tbody><tfoot><tr><td class="xs bold muted">Total</td><td class="center bold">${cs.reduce((n, c) => n + (+c.units || 0), 0)}</td><td></td><td></td></tr>
            <tr class="click" data-act="gwa" data-id="${t.id}" title="Record GWA"><td class="small bold">GWA${t.gwaNote ? ' <span class="xs muted" style="font-weight:400">· ' + esc(t.gwaNote) + '</span>' : ''}</td><td></td><td></td>
                <td class="right">${t.gwa ? `<span class="gbadge ${gradeClass(t.gwa)}">${esc(t.gwa)}</span>` : '<span class="xs link">+ Add</span>'}</td></tr></tfoot></table></div>`; }).join('')}
    </div></section>`).join('')}</div>`;
}

/* ============================================================= SEARCH */
export function search(q) {
    const term = (q.q || '').trim().toLowerCase();
    const groups = [];
    if (term.length >= 2) {
        const has = (...v) => v.some((x) => String(x || '').toLowerCase().includes(term));
        const C = (id) => db.get('courses', id) || { code: '?', color: '#999' };
        groups.push(['Subjects', db.where('courses', (c) => has(c.code, c.title, c.instructor)).map((c) => ({ href: `#/class/${c.id}`, icon: '📘', t: `${c.code} · ${c.title}`, s: M.termLabel(db.get('terms', c.termId), true), c }))]);
        groups.push(['Files', db.where('files', (f) => has(f.name)).map((f) => ({ href: f.ownerType === 'drive' ? `#/class/${f.courseId}/files` + (f.folderId ? '?folder=' + f.folderId : '') : `#/class/${f.courseId}/${{ activity: 'activities', assessment: 'quizzes', attendance: 'attendance', note: 'files' }[f.ownerType]}`, icon: fileIcon(f.name), t: f.name, s: `${C(f.courseId).code} · ${fmtBytes(f.size)} · ${relDay(f.createdAt)}`, c: C(f.courseId) }))]);
        groups.push(['Folders', db.where('folders', (f) => has(f.name)).map((f) => ({ href: `#/class/${f.courseId}/files?folder=${f.id}`, icon: '📁', t: f.name, s: C(f.courseId).code, c: C(f.courseId) }))]);
        groups.push(['Notes, links & reviewers', db.where('notes', (n) => has(n.title, n.notes, n.url, JSON.stringify(n.cards || []))).map((n) => ({ act: `data-act="open-note" data-id="${n.id}"`, icon: noteIcon(n.kind), t: n.title, s: `${C(n.courseId).code} · ${n.kind} · ${relDay(n.createdAt)}`, c: C(n.courseId) }))]);
        groups.push(['Activities & outputs', db.where('activities', (a) => has(a.title, a.description, a.requirements, a.remarks, a.category)).map((a) => ({ act: `data-act="open-activity" data-id="${a.id}"`, icon: catIcon(a.category), t: a.title, s: `${C(a.courseId).code} · ${ACT_LABELS[a.status]}${a.deadline ? ' · due ' + fmtShort(a.deadline) : ''}`, c: C(a.courseId) }))]);
        groups.push(['Quizzes, exams & recitations', db.where('assessments', (a) => has(a.title, a.category, a.coverage, a.notes)).map((a) => ({ act: `data-act="form" data-form="assessmentForm" data-type="assessments" data-id="${a.id}"`, icon: catIcon(a.category), t: a.title, s: `${C(a.courseId).code} · ${a.status} · ${fmtDate(a.date)}`, c: C(a.courseId) }))]);
        groups.push(['Class log', db.where('attendance', (a) => has(a.reason, a.status)).map((a) => ({ href: `#/class/${a.courseId}/attendance`, icon: '🗓️', t: `${a.status} · ${fmtDate(a.date)}`, s: `${C(a.courseId).code} · ${a.reason || ''}`, c: C(a.courseId) }))]);
    }
    const found = groups.filter(([, l]) => l.length);
    return `
    <div class="page-h"><h1>Search</h1></div>
    <form data-act="search-form" class="mb-16"><input type="search" name="q" class="input" style="min-height:50px" placeholder="Files, notes, quizzes, activities, subjects…" value="${esc(q.q || '')}" autofocus></form>
    ${!term ? '<p class="small muted">Searches everything in every term: file names, folders, notes, reviewers, activities, quiz coverage and class log notes.</p>'
        : term.length < 2 ? '<p class="small muted">Type at least 2 letters.</p>'
        : !found.length ? `<p class="small muted">Nothing found for “${esc(q.q)}”.</p>` : ''}
    <div class="stack-lg">${found.map(([g, l]) => `<section><p class="small bold muted mb-8">${g} · ${l.length}</p><div class="card rows">
        ${l.slice(0, 40).map((r) => `${r.href ? `<a class="row" href="${r.href}">` : `<button type="button" class="row" ${r.act}>`}<span style="font-size:20px">${r.icon}</span><span class="grow"><b class="trunc small" style="display:block">${esc(r.t)}</b><span class="xs muted trunc" style="display:block"><span class="dot" style="background:${r.c.color};width:7px;height:7px"></span> ${esc(r.s)}</span></span>${r.href ? '</a>' : '</button>'}`).join('')}
    </div></section>`).join('')}</div>`;
}

/* ============================================================= SETTINGS */
export function settings() {
    const st = drive.status();
    const s = db.get('settings', 'settings') || {};
    const files = db.list('files');
    const size = files.reduce((n, f) => n + (f.size || 0), 0);
    const pending = files.filter((f) => !f.driveId).length;
    const origin = location.origin;
    return `
    <div class="page-h"><h1>Settings</h1></div>
    <div class="grid lg-g2" style="gap:16px;align-items:start">
    <section class="card pad stack">
        <h2 style="font-size:17px">☁️ Google Drive sync</h2>
        <p class="small muted">Keeps your phone and laptop in sync. Your records and files are saved in an <b>AcadVault</b> folder in your own Google Drive. The app can only see files it created.</p>
        ${drive.isConnected()
            ? `<div class="info-box small"><p><b>Status:</b> ${esc({ synced: 'Synced', syncing: 'Syncing…', 'needs-auth': 'Tap “Sync now” to reconnect (Google sign-in lasts 1 hour)', offline: 'Offline — will sync when you\'re back online', error: 'Problem: ' + (st.message || 'try again'), local: 'Not connected' }[st.status] || st.status)}</p>
                <p><b>Last synced:</b> ${ago(st.lastSync)}</p><p><b>Waiting to upload:</b> ${pending} file${pending === 1 ? '' : 's'}</p></div>
               <div class="flex wrap"><button type="button" class="btn btn-p" data-act="sync-now">Sync now</button><button type="button" class="btn btn-danger" data-act="drive-disconnect">Disconnect</button></div>`
            : `<label class="field"><span class="label">Google OAuth Client ID</span><input class="input mono" data-client-id placeholder="1234…apps.googleusercontent.com" value="${esc(drive.clientId())}"></label>
               <button type="button" class="btn btn-p" data-act="drive-connect">Connect Google Drive</button>
               <details class="small"><summary class="link" style="cursor:pointer">How to get a Client ID (free, ~10 min)</summary>
               <ol style="padding-left:20px;list-style:decimal;margin-top:8px" class="stack-sm">
                <li>Open <a class="link" href="https://console.cloud.google.com/" target="_blank" rel="noopener">console.cloud.google.com</a> and create a project named <b>AcadVault</b>.</li>
                <li><b>APIs &amp; Services → Library</b>: search <b>Google Drive API</b> → Enable.</li>
                <li><b>Google Auth Platform</b> (OAuth consent screen): app name AcadVault, your email, audience <b>External</b>. Under <b>Audience → Test users</b>, add your Gmail address.</li>
                <li><b>Clients → Create client</b> → type <b>Web application</b>. Under <b>Authorized JavaScript origins</b> add <code>${esc(origin)}</code>. Create.</li>
                <li>Copy the <b>Client ID</b>, paste it above, and tap Connect. Do the same once on your other device (or put it in <code>js/config.js</code>).</li>
               </ol></details>`}
    </section>
    <section class="stack">
        <div class="card pad stack">
            <h2 style="font-size:17px">👤 You</h2>
            <label class="field"><span class="label">Your name (for the greeting)</span><input class="input" data-name value="${esc(s.name || '')}" maxlength="60"></label>
            <button type="button" class="btn btn-o" data-act="save-name">Save name</button>
        </div>
        <div class="card pad stack">
            <h2 style="font-size:17px">💾 Storage & backup</h2>
            <p class="small muted">${files.length} files · ${fmtBytes(size)} total. Files you open on this device are kept here for offline use.</p>
            <div class="flex wrap"><button type="button" class="btn btn-o" data-act="export">Export backup</button>
            <label class="btn btn-o">Import backup<input type="file" accept=".json,application/json" class="sr-only" data-import></label></div>
            <p class="hint">The backup has all your records (and the files stored on this device). Keep a copy somewhere safe now and then.</p>
            <button type="button" class="btn btn-danger btn-sm" data-act="wipe" style="align-self:flex-start">Erase everything on this device</button>
        </div>
        <div class="card pad small muted">AcadVault · installable app. On your phone: Chrome menu ⋮ → <b>Add to Home screen</b>. Works offline; syncs when online.</div>
    </section></div>`;
}

/* ============================================================= WELCOME (first run) */
export function welcome() {
    return `<div class="welcome"><div class="box">
        <div class="logo"><span class="logo-mark">${LOGO}</span>AcadVault</div>
        <h1>Welcome!</h1>
        <p class="muted">Your classes, files, quizzes, attendance and grades — on your phone and laptop. Your BSIT subjects and current schedule are already loaded.</p>
        <label class="field mt-16"><span class="label">What should we call you?</span><input class="input" data-welcome-name placeholder="Your first name" maxlength="60"></label>
        <button type="button" class="btn btn-p btn-block mt-16" data-act="welcome-done">Get started</button>
        <p class="hint center">Set up phone ↔ laptop sync anytime in Settings.</p>
    </div></div>`;
}

export const LOGO = '<svg width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" d="M4 7l8-4 8 4-8 4-8-4zm0 0v6m16-6v6M8 9.5V15c0 1.1 1.8 2 4 2s4-.9 4-2V9.5"/></svg>';