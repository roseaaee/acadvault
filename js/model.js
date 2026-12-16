/**
 * AcadVault — read helpers on top of the local database.
 */
import * as db from './db.js';
import { esc, YEAR_LEVELS, DONE_ACTS } from './ui.js';

const termKey = (t) => t.academicYear + '|' + (t.semester === '1st Semester' ? 1 : t.semester === '2nd Semester' ? 2 : 3);
export const termsSorted = () => db.list('terms').sort((a, b) => termKey(a).localeCompare(termKey(b)));

export function currentTerm() {
    const terms = termsSorted();
    return terms.find((t) => t.status === 'current')
        || [...terms].reverse().find((t) => t.status !== 'upcoming')
        || terms[0] || null;
}
export const termLabel = (t, withYear = false) =>
    t ? (withYear && t.yearLevel ? t.yearLevel + ' · ' : '') + t.semester.replace(' Semester', ' Sem') + ' · AY ' + t.academicYear : '—';

export function termOptions(selectedId) {
    const groups = {};
    termsSorted().forEach((t) => { (groups[t.yearLevel || 'Other'] = groups[t.yearLevel || 'Other'] || []).push(t); });
    const order = (k) => { const i = YEAR_LEVELS.indexOf(k); return i < 0 ? 99 : i; };
    return Object.keys(groups).sort((a, b) => order(a) - order(b)).map((g) => `<optgroup label="${esc(g)}">${groups[g].map((t) =>
        `<option value="${t.id}"${t.id === selectedId ? ' selected' : ''}>${esc(t.semester.replace(' Semester', ' Sem') + ' · AY ' + t.academicYear + (t.status === 'current' ? ' (current)' : t.status === 'upcoming' ? ' (upcoming)' : ''))}</option>`).join('')}</optgroup>`).join('');
}

export const coursesOf = (termId) => db.where('courses', (c) => c.termId === termId).sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true }));
export const schedulesOf = (courseId) => db.where('schedules', (s) => s.courseId === courseId).sort((a, b) => dayIdx(a.day) - dayIdx(b.day) || a.start.localeCompare(b.start));
export const dayIdx = (d) => ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].indexOf(d);
export const filesOf = (ownerType, ownerId) => db.where('files', (f) => f.ownerType === ownerType && f.ownerId === ownerId).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
export const isDone = (a) => DONE_ACTS.includes(a.status);

/* ---- folders ---- */
export const foldersOf = (courseId) => db.where('folders', (f) => f.courseId === courseId);
export function folderPath(folderId) {
    const path = [];
    let f = db.get('folders', folderId), guard = 0;
    while (f && guard++ < 50) { path.unshift(f); f = db.get('folders', f.parentId); }
    return path;
}
export function folderTree(courseId) {
    const all = foldersOf(courseId);
    const out = [];
    const walk = (parent, depth) => all.filter((f) => (f.parentId || null) === parent)
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
        .forEach((f) => { out.push({ ...f, depth }); walk(f.id, depth + 1); });
    walk(null, 0);
    return out;
}
export const folderOptions = (courseId, selected) =>
    `<option value="">📁 Files (top level)</option>` + folderTree(courseId).map((f) =>
        `<option value="${f.id}"${f.id === selected ? ' selected' : ''}>${'   '.repeat(f.depth + 1)}📁 ${esc(f.name)}</option>`).join('');

/** Keep an activity's progress in step with its checklist */
export function progressFromSteps(a) {
    if (!a.steps || !a.steps.length) return a;
    const done = a.steps.filter((s) => s.done).length;
    const progress = Math.round((done / a.steps.length) * 100);
    let status = a.status;
    if (!['Submitted', 'Returned', 'Missed'].includes(status)) status = progress === 0 ? 'Not Started' : progress === 100 ? 'Ready' : 'In Progress';
    return { ...a, progress, status };
}
