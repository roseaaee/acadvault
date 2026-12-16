/**
 * AcadVault — starting data: BSIT curriculum (CMO No. 25 s. 2015, 164 units)
 * and the current weekly schedule.
 *
 * Every seed record has a fixed id and updatedAt = 0, so if two devices create the
 * seed before syncing, they merge into one copy, and any edit you make always wins.
 */

const TERMS = [
    ['t1', '2025-2026', '1st Semester', '1st Year', 'past', 26],
    ['t2', '2025-2026', '2nd Semester', '1st Year', 'past', 26],
    ['t3', '2026-2027', '1st Semester', '2nd Year', 'past', 26],
    ['t4', '2026-2027', '2nd Semester', '2nd Year', 'current', 23],
    ['t5', '2027-2028', '1st Semester', '3rd Year', 'upcoming', 21],
    ['t6', '2027-2028', '2nd Semester', '3rd Year', 'upcoming', 21],
    ['t7', '2028-2029', '1st Semester', '4th Year', 'upcoming', 15],
    ['t8', '2028-2029', '2nd Semester', '4th Year', 'upcoming', 6],
];

// [term, code, title, units, instructor, color, section]
const COURSES = [
    // 1st Year · 1st Semester
    ['t1', 'Eng 001', 'Grammar and Composition 1', 3, 'Velasquez, Elsie C.', '#E11D48'],
    ['t1', 'Math 111', 'Mathematics in the Modern World', 3, 'Reamosio, Hazelle Paulene A.', '#EA580C'],
    ['t1', 'Soc Sci 111', 'Pag-unawa sa Sarili', 3, 'Red, Realthren U.', '#4F46E5'],
    ['t1', 'Lit 111', 'Philippine Literature', 3, 'Velasquez, Elsie C.', '#0891B2'],
    ['t1', 'Fil 111', 'Kontekstwalisadong Komunikasyon sa Filipino', 3, 'Degala, Kris Ann C.', '#9333EA'],
    ['t1', 'ITC 111', 'Intro to Computing', 3, 'Melendres, Uriel M.', '#2563EB'],
    ['t1', 'ITC 112', 'Computer Programming 1', 3, 'Binay, Glenda P.', '#059669'],
    ['t1', 'PE 1', 'PATH Fit 1 – Movement Competency Training', 2, 'Madrigal, Meloje Tyl Q.', '#DB2777'],
    ['t1', 'NSTP 1', 'National Service Training Program 1', 3, 'Magalay, Enrique T. Jr.', '#CA8A04'],
    // 1st Year · 2nd Semester
    ['t2', 'Soc Sci 112', 'Gender and Society', 3, 'De Castro, Marc Ceazar L.', '#4F46E5'],
    ['t2', 'Fil 112', "Filipino sa Iba't-ibang Disiplina", 3, 'Degala, Kris Ann C.', '#9333EA'],
    ['t2', 'Eng 111', 'Purposive Communication', 3, 'Montiel, Shiely C.', '#E11D48'],
    ['t2', 'ITC 121', 'Computer Programming 2', 3, 'Binay, Glenda P.', '#2563EB'],
    ['t2', 'ITP 121', 'Discrete Mathematics', 3, 'Lainez, Sheryl May D.', '#059669'],
    ['t2', 'ITP 122', 'Intro to Human Computer Interaction 1', 3, 'Binay, Glenda P.', '#0891B2'],
    ['t2', 'ITE 121', 'Electronics with Technical Drawing', 3, 'Cabrera, Christian I.', '#EA580C'],
    ['t2', 'PE 2', 'PATH Fit 2 – Exercise-Based Fitness Activities', 2, 'Madrigal, Meloje Tyl Q.', '#DB2777'],
    ['t2', 'NSTP 2', 'National Service Training Program 2', 3, 'Magalay, Enrique T. Jr.', '#CA8A04'],
    // 2nd Year · 1st Semester
    ['t3', 'Eng 002', 'Business Communication', 3, "Angeles, Lyries K'zandra G.", '#E11D48'],
    ['t3', 'Soc Sci 113', 'Science, Technology and Society', 3, 'Salmorin, Clarence Joy D.', '#4F46E5'],
    ['t3', 'Hum 111', 'Ethics', 3, 'De Guzman, Eugene V.', '#9333EA'],
    ['t3', 'ITC 211', 'Data Structures with Algorithm', 3, 'Lainez, Sheryl May D.', '#2563EB'],
    ['t3', 'ITC 212', 'Information Management', 3, 'Pendil, Jeffrey J.', '#059669'],
    ['t3', 'ITE 211', 'Human Computer Interaction 2', 3, 'Pendil, Jeffrey J.', '#0891B2'],
    ['t3', 'ITE 212', 'Object Oriented Programming', 3, 'De Guzman, Paulo Jay Christian P.', '#EA580C'],
    ['t3', 'ITE 213', 'Platform Technologies', 3, '', '#CA8A04'],
    ['t3', 'PE 3', 'PATH Fit 3 – Menu of Dance, Sports, Martial Arts, Group Exercise, Outdoor and Adventure Activities', 2, 'Maganggo, Kate Anne L.', '#DB2777'],
    // 2nd Year · 2nd Semester (current)
    ['t4', 'Hum 112', 'Art Appreciation', 3, 'DE GUZMAN, M.', '#E11D48', 'BSIT 2-F1 / 2-F2'],
    ['t4', 'ITE 221', 'Web Systems and Technologies', 3, 'MELENDRES, U.', '#2563EB', 'BSIT 2-F1 / 2-F2'],
    ['t4', 'ITE 222', 'Embedded System', 3, 'DE GUZMAN, P.', '#EA580C', 'BSIT 2-F1 / 2-F2'],
    ['t4', 'ITP 221', 'Advanced Database Systems', 3, 'DE GUZMAN, P.', '#059669', 'BSIT 2-F1 / 2-F2'],
    ['t4', 'ITP 222', 'Quantitative Methods', 3, 'MAGNAYE, N.', '#7C3AED', 'BSIT 2-F1 / 2-F2'],
    ['t4', 'ITP 223', 'Networking 1', 3, 'RODRIGUEZ, E.', '#0891B2', 'BSIT 2-F1 / 2-F2'],
    ['t4', 'ITP 224', 'Integrative Programming and Technologies 1', 3, 'CABRERA, C.', '#CA8A04', 'BSIT 2-F1 / 2-F2'],
    ['t4', 'PE 4', 'PATH Fit 4 – Physical Activities Towards Health and Fitness 4', 2, 'MAGANGGO, K.', '#DB2777', 'BSIT 2-F1 / 2-F2'],
    // 3rd Year · 1st Semester
    ['t5', 'Soc Sci 114', 'The Contemporary World', 3, '', '#4F46E5'],
    ['t5', 'ITC 311', 'Application Development and Emerging Technologies', 3, '', '#2563EB'],
    ['t5', 'ITP 311', 'Networking 2', 3, '', '#0891B2'],
    ['t5', 'ITP 312', 'IT Research Methods', 3, '', '#9333EA'],
    ['t5', 'ITP 313', 'Event Driven Programming', 3, '', '#EA580C'],
    ['t5', 'ITP 314', 'Systems Integration & Architecture 1', 3, '', '#059669'],
    ['t5', 'ITE 311', 'Web Systems and Technologies 2', 3, '', '#E11D48'],
    // 3rd Year · 2nd Semester
    ['t6', 'Rizal 111', 'Life & Works of Rizal', 3, '', '#E11D48'],
    ['t6', 'Hist 111', 'Readings in Philippine History', 3, '', '#9333EA'],
    ['t6', 'ITP 321', 'Capstone 1', 3, '', '#059669'],
    ['t6', 'ITP 322', 'System Administration and Maintenance', 3, '', '#0891B2'],
    ['t6', 'ITP 323', 'Social and Professional Issues', 3, '', '#4F46E5'],
    ['t6', 'ITE 321', 'Multimedia Systems', 3, '', '#DB2777'],
    ['t6', 'ITE 322', 'Technopreneurship', 3, '', '#CA8A04'],
    // 4th Year · 1st Semester
    ['t7', 'ITP 411', 'Capstone 2', 3, '', '#059669'],
    ['t7', 'ITP 412', 'Information Assurance and Security', 3, '', '#E11D48'],
    ['t7', 'ITE 411', 'IT Seminar', 3, '', '#0891B2'],
    ['t7', 'ITE 412', 'Systems Integration & Architecture 2', 3, '', '#2563EB'],
    ['t7', 'ITE 413', 'Integrative Programming and Technologies 2', 3, '', '#CA8A04'],
    // 4th Year · 2nd Semester
    ['t8', 'ITP 421', 'Practicum (486 hrs.)', 6, '', '#7C3AED'],
];

// [code, day, start, end, room]
const SCHEDULE = [
    ['ITP 221', 'Monday', '10:00', '12:00', 'IT BLDG. 2ND FLOOR Room 201'],
    ['PE 4', 'Monday', '13:00', '15:00', 'FI'],
    ['ITP 222', 'Monday', '15:30', '17:00', 'CTE bldg'],
    ['ITP 221', 'Tuesday', '07:30', '10:30', 'IT BLDG. 2ND FLOOR Com Lab 2'],
    ['ITP 222', 'Tuesday', '10:30', '12:00', 'IT BLDG. 2ND FLOOR Com Lab'],
    ['Hum 112', 'Tuesday', '13:00', '15:00', 'CRIM bldg'],
    ['ITP 223', 'Tuesday', '15:00', '17:00', 'IT BLDG. 2ND FLOOR Room 201'],
    ['Hum 112', 'Wednesday', '07:30', '09:00', 'CRIM bldg'],
    ['ITP 224', 'Wednesday', '10:00', '12:00', 'IT BLDG. 2ND FLOOR Room 205'],
    ['ITE 221', 'Wednesday', '13:00', '16:00', 'IT BLDG. 2ND FLOOR Com Lab 2'],
    ['ITE 221', 'Thursday', '07:30', '09:30', 'IT BLDG. 2ND FLOOR Room 205'],
    ['ITE 222', 'Thursday', '10:00', '12:00', 'IT BLDG. 2ND FLOOR Room 205'],
    ['ITP 224', 'Thursday', '14:00', '17:00', 'IT BLDG. 2ND FLOOR Com Lab 1'],
    ['ITP 223', 'Friday', '09:00', '12:00', 'IT BLDG. 2ND FLOOR Com Lab 2'],
    ['ITE 222', 'Friday', '13:00', '16:00', 'IT BLDG. 2ND FLOOR Com Lab 2'],
];

const slug = (code) => code.toLowerCase().replace(/[^a-z0-9]+/g, '');
const STAMP = { createdAt: '2026-12-17T00:00:00', updatedAt: 0 };

/** All seed records as { type: [records] } */
export function seedRecords() {
    const out = { terms: [], courses: [], schedules: [] };
    for (const [id, academicYear, semester, yearLevel, status, totalUnits] of TERMS) {
        out.terms.push({ id: 'seed-' + id, academicYear, semester, yearLevel, status, totalUnits, ...STAMP });
    }
    for (const [term, code, title, units, instructor, color, section] of COURSES) {
        out.courses.push({
            id: 'seed-c-' + slug(code), termId: 'seed-' + term, code, title, units, instructor, color,
            section: section || '', midterm: '', final: '', remarks: '', ...STAMP,
        });
    }
    SCHEDULE.forEach(([code, day, start, end, room], i) => {
        out.schedules.push({ id: 'seed-s' + (i + 1), courseId: 'seed-c-' + slug(code), day, start, end, room, ...STAMP });
    });
    return out;
}
