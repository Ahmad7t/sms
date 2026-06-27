// modules/exams/ReportCardModule.jsx
//
// PRODUCTION POLICY: this file previously fabricated report-card data in
// several places — a hardcoded 5-student roster (DEMO_STUDENTS_RC) used as
// the entire student list for both admin and parent views, a getMockMarks()
// formula that invented marks for any student whose real marks failed to
// load, a permanently-hardcoded "A1 / 92% / #4 / 92%" info strip shown for
// every student regardless of who they were, a hardcoded "#4" class rank
// printed directly onto the generated report card HTML, and an auto-picked
// "Class Teacher's Remark" sentence chosen by percentage threshold rather
// than ever written by a real teacher. All of that printed as if it were
// genuine on a document meant to be signed and handed to a real family.
// All of it has been removed:
//   - Student roster now loads from the real getStudents API
//   - Marks/attendance come only from the real API; if unavailable, the
//     report card refuses to generate rather than substituting fake marks
//   - Rank is shown only if the backend provides one; otherwise omitted
//   - Teacher's remark is shown only if the backend provides one (a real
//     remark a teacher actually wrote); otherwise the section is omitted
//   - Parent/child resolution uses the real useChildIds hook, not a
//     hardcoded parent-to-child map

import React, { useState } from 'react';
import { useApp } from '../../context/AppContext.jsx';
import { useChildIds } from '../attendance/AttendanceModule.jsx';
import { Spinner } from '../../components/Spinner.jsx';

// FIX: FG was previously defined INSIDE ReportCardModule's function body —
// same systemic issue as the other forms in this codebase. A function
// reference recreated on every render forces React to unmount/remount the
// wrapped <div> on every state change, which can drop focus/interaction
// state on whatever control is nested inside. Hoisted to module scope.
function FG({ label, children }) {
  return React.createElement('div', { className: 'form-group' },
    React.createElement('label', { className: 'form-label' }, label), children);
}

const SUBJECTS = ['Mathematics','Science','English','Hindi','Social Science','Computer Science','Physical Education'];
const EXAM_TYPES = [
  { key:'unit1',    label:'Unit Test 1',   maxDefault:25  },
  { key:'unit2',    label:'Unit Test 2',   maxDefault:25  },
  { key:'halfyear', label:'Half Yearly',   maxDefault:100 },
  { key:'unit3',    label:'Unit Test 3',   maxDefault:25  },
  { key:'annual',   label:'Annual/Final',  maxDefault:100 },
];
const GRADE_COLORS = { A1:'#15803d',A2:'#16a34a',B1:'#1d4ed8',B2:'#2563eb',C1:'#d97706',C2:'#ea580c',D:'#dc2626',F:'#991b1b' };

function gradeFromPct(pct) {
  if (pct >= 91) return { g:'A1', pts:10 };
  if (pct >= 81) return { g:'A2', pts:9 };
  if (pct >= 71) return { g:'B1', pts:8 };
  if (pct >= 61) return { g:'B2', pts:7 };
  if (pct >= 51) return { g:'C1', pts:6 };
  if (pct >= 41) return { g:'C2', pts:5 };
  if (pct >= 33) return { g:'D',  pts:4 };
  return { g:'F', pts:0 };
}

export function ReportCardModule({ role, userId, toast }) {
  const { branding, api } = useApp();
  const isParentOrStudent = role === 'parent' || role === 'student';
  const isAdmin = role === 'admin' || role === 'principal' || role === 'teacher';

  const { childIds, loading: childIdsLoading, error: childIdsError } = useChildIds(role, userId);

  // Real student roster — loaded from the API, never a hardcoded list.
  const [allStudents, setAllStudents] = useState([]);
  const [studentsLoading, setStudentsLoading] = useState(true);
  const [studentsError, setStudentsError] = useState('');

  React.useEffect(function() {
    setStudentsLoading(true);
    setStudentsError('');
    api.call('getStudents', {}).then(function(r) {
      if (r && r.success && Array.isArray(r.data)) {
        setAllStudents(r.data.map(function(s) { return Object.assign({}, s, { admissionNo: s.admissionNo || s.id }); }));
      } else {
        setAllStudents([]);
        setStudentsError((r && r.message) || 'Could not load student list.');
      }
      setStudentsLoading(false);
    }).catch(function() {
      setAllStudents([]);
      setStudentsError('Network error loading student list.');
      setStudentsLoading(false);
    });
  }, [api]);

  // Config state — these are display PREFERENCES the admin sets, not
  // student data, so they remain locally configurable as before.
  const [config, setConfig] = useState({
    examTypes: { unit1:true, unit2:true, halfyear:true, unit3:false, annual:true },
    showCombined: true,
    showSeparate: false,
    showPhoto: true,
    showGrade: true,
    showRank: true,
    showAttendance: true,
    showTeacherRemark: true,
    sessionYear: branding.academicYear || '2025-26',
    subjects: SUBJECTS.slice(0,6),
  });
  const [configOpen, setConfigOpen] = useState(false);
  const [selectedStudentId, setSelectedStudentId] = useState(null);
  const [classFilter, setClassFilter] = useState('');
  const [tab, setTab] = useState('preview'); // preview | bulk

  // Once child IDs / students load, default the selection sensibly.
  React.useEffect(function() {
    if (selectedStudentId) return;
    if (isParentOrStudent) {
      if (childIds.length) setSelectedStudentId(childIds[0]);
    } else if (allStudents.length) {
      setSelectedStudentId(allStudents[0].admissionNo || allStudents[0].id);
    }
  }, [isParentOrStudent, childIds, allStudents]);

  // Real marks/attendance/rank/remark per student — loaded from the API.
  // No fallback formula: if the API doesn't have data for a student, the
  // cache entry stays explicitly null, and the UI shows "not available"
  // rather than ever inventing numbers.
  const [marksCache, setMarksCache] = useState({});
  const [marksLoading, setMarksLoading] = useState(false);
  const [attendanceCache, setAttendanceCache] = useState({});
  const [rankCache, setRankCache] = useState({});
  const [remarkCache, setRemarkCache] = useState({});

  const activeExamTypes = EXAM_TYPES.filter(e => config.examTypes[e.key]);

  React.useEffect(function() {
    if (!selectedStudentId) return;
    if (marksCache[selectedStudentId] !== undefined) return;
    setMarksLoading(true);
    Promise.all([
      api.call('getStudentMarks', { studentId: selectedStudentId, session: config.sessionYear }),
      api.call('getStudentAttendance', { studentId: selectedStudentId, session: config.sessionYear }),
    ]).then(function([mr, ar]) {
      setMarksCache(function(prev) {
        var next = Object.assign({}, prev);
        // null (not a fabricated object) when the API has nothing — the
        // report card generator checks for this explicitly and refuses to
        // print rather than treating null as "empty marks = all zero".
        next[selectedStudentId] = (mr && mr.success && mr.data && Object.keys(mr.data).length) ? mr.data : null;
        return next;
      });
      setAttendanceCache(function(prev) {
        var next = Object.assign({}, prev);
        next[selectedStudentId] = (ar && ar.success && ar.data && ar.data.percentage != null) ? ar.data.percentage : null;
        return next;
      });
      setRankCache(function(prev) {
        var next = Object.assign({}, prev);
        next[selectedStudentId] = (mr && mr.success && mr.data && mr.data.__rank != null) ? mr.data.__rank
          : (ar && ar.success && ar.data && ar.data.rank != null) ? ar.data.rank : null;
        return next;
      });
      setRemarkCache(function(prev) {
        var next = Object.assign({}, prev);
        next[selectedStudentId] = (mr && mr.success && mr.data && mr.data.__teacherRemark) ? mr.data.__teacherRemark : null;
        return next;
      });
      setMarksLoading(false);
    }).catch(function() {
      setMarksCache(function(prev) { var n=Object.assign({},prev); n[selectedStudentId]=null; return n; });
      setAttendanceCache(function(prev) { var n=Object.assign({},prev); n[selectedStudentId]=null; return n; });
      setMarksLoading(false);
    });
  }, [selectedStudentId, api, config.sessionYear]);

  function buildReportCardHTML(student) {
    const studentKey = student.admissionNo || student.id;
    const marks = marksCache[studentKey];
    const schoolName = branding.name || 'School';
    const schoolShort = branding.shortName || '';
    const board = branding.board || '';
    const city = branding.city || '';
    const primaryColor = branding.primaryColor || '#1a56db';
    const logoUrl = branding.logo || '';

    if (!marks) {
      // No real marks available for this student — refuse to generate a
      // report card with fabricated numbers. This is the deliberate
      // behavior, not a bug: a blank or wrong report card handed to a
      // parent is worse than a clear "not ready yet" message.
      return null;
    }

    let grandTotal = 0, grandMax = 0;
    const subjectRows = config.subjects.map(sub => {
      const subMarks = marks[sub] || {};
      let subTotal = 0, subMax = 0;
      activeExamTypes.forEach(et => {
        subTotal += subMarks[et.key] || 0;
        subMax += et.maxDefault;
      });
      const pct = subMax > 0 ? Math.round(subTotal / subMax * 100) : 0;
      const gr = gradeFromPct(pct);
      grandTotal += subTotal;
      grandMax += subMax;
      return { sub, subTotal, subMax, pct, gr, subMarks };
    });

    const overallPct = grandMax > 0 ? Math.round(grandTotal / grandMax * 100) : 0;
    const overallGrade = gradeFromPct(overallPct);
    const attendancePct = (attendanceCache[studentKey] != null) ? attendanceCache[studentKey] : null;
    const rank = rankCache[studentKey];
    const teacherRemark = remarkCache[studentKey];

    const examHeaders = activeExamTypes.map(et =>
      `<th style="padding:6px 8px;background:${primaryColor}22;color:${primaryColor};font-size:9px;font-weight:700;text-align:center;white-space:nowrap">${et.label}<br/><span style="font-size:8px;font-weight:400;color:#6b7280">Max:${et.maxDefault}</span></th>`
    ).join('');

    const subjectRowsHTML = subjectRows.map((r, idx) => {
      const examCells = activeExamTypes.map(et =>
        `<td style="padding:6px 8px;text-align:center;font-size:11px;font-weight:600">${r.subMarks[et.key] || '—'}</td>`
      ).join('');
      return `<tr style="background:${idx%2===0?'#fff':'#f9fafb'}">
        <td style="padding:6px 10px;font-size:11px;font-weight:700">${r.sub}</td>
        ${examCells}
        ${config.showCombined ? `
          <td style="padding:6px 8px;text-align:center;font-weight:800;font-size:12px">${r.subTotal}/${r.subMax}</td>
          <td style="padding:6px 8px;text-align:center;font-size:11px">${r.pct}%</td>
          ${config.showGrade ? `<td style="padding:6px 8px;text-align:center"><span style="background:${GRADE_COLORS[r.gr.g]}22;color:${GRADE_COLORS[r.gr.g]};padding:2px 8px;border-radius:10px;font-size:10px;font-weight:800">${r.gr.g}</span></td>` : ''}
        ` : ''}
      </tr>`;
    }).join('');

    return `<!DOCTYPE html><html>
<head><meta charset="UTF-8"/><title>Report Card — ${student.name}</title>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:Arial,sans-serif;background:#fff;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  @page{size:A4;margin:8mm}
  @media print{.no-print{display:none!important}body{margin:0}}
  .rc-wrap{max-width:800px;margin:0 auto;padding:12px;border:3px double ${primaryColor}}
  .rc-header{display:flex;align-items:center;gap:14px;border-bottom:3px solid ${primaryColor};padding-bottom:12px;margin-bottom:14px}
  .rc-logo{width:60px;height:60px;border-radius:8px;background:${primaryColor};display:flex;align-items:center;justify-content:center;color:#fff;font-size:20px;font-weight:800;flex-shrink:0;overflow:hidden}
  .rc-logo img{width:100%;height:100%;object-fit:contain}
  .rc-school-name{font-size:18px;font-weight:800;color:${primaryColor};text-transform:uppercase;letter-spacing:.04em}
  .rc-school-sub{font-size:11px;color:#555;margin-top:2px}
  .rc-title{text-align:center;font-size:15px;font-weight:800;background:${primaryColor};color:#fff;padding:6px 0;letter-spacing:.1em;margin-bottom:14px;border-radius:4px}
  .rc-info-grid{display:grid;grid-template-columns:1fr 1fr;gap:6px 20px;margin-bottom:14px;font-size:12px}
  .rc-info-row{display:flex;gap:4px;align-items:baseline}
  .rc-info-lbl{color:#6b7280;min-width:90px;font-size:11px}
  .rc-info-val{font-weight:700;color:#111}
  .rc-photo{width:70px;height:85px;border:2px solid ${primaryColor};border-radius:6px;object-fit:cover;display:flex;align-items:center;justify-content:center;background:#f3f4f6;font-size:28px;overflow:hidden}
  .rc-table{width:100%;border-collapse:collapse;margin-bottom:14px}
  .rc-table th{padding:7px 8px;background:${primaryColor};color:#fff;font-size:10px;font-weight:700;text-align:left}
  .rc-table td{border-bottom:1px solid #e5e7eb}
  .summary-box{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:14px}
  .summary-item{text-align:center;border:1.5px solid ${primaryColor}30;border-radius:8px;padding:8px}
  .summary-val{font-size:18px;font-weight:800;color:${primaryColor}}
  .summary-lbl{font-size:9px;color:#6b7280;margin-top:2px}
  .rc-footer{display:flex;justify-content:space-between;margin-top:20px;padding-top:10px;border-top:1px solid #d1d5db}
  .sig-line{border-top:1px solid #374151;width:100px;margin:0 auto;padding-top:4px;font-size:9px;text-align:center;color:#374151}
  .remark-box{background:#f9fafb;border:1px solid #e5e7eb;border-radius:6px;padding:8px 12px;margin-bottom:14px;font-size:11px}
</style></head><body>
<div class="rc-wrap">
  <div class="rc-header">
    <div class="rc-logo">${logoUrl ? `<img src="${logoUrl}" alt="logo"/>` : schoolShort}</div>
    <div style="flex:1">
      <div class="rc-school-name">${schoolName}</div>
      <div class="rc-school-sub">${[board, city].filter(Boolean).join(' Affiliated &nbsp;|&nbsp; ')}</div>
      <div class="rc-school-sub" style="margin-top:3px">Academic Year: ${config.sessionYear}</div>
    </div>
    ${config.showPhoto ? `<div class="rc-photo" style="text-align:center;line-height:85px">👤</div>` : ''}
  </div>

  <div class="rc-title">PROGRESS REPORT CARD</div>

  <div style="display:flex;gap:16px;margin-bottom:14px">
    <div class="rc-info-grid" style="flex:1">
      <div class="rc-info-row"><span class="rc-info-lbl">Student Name:</span><span class="rc-info-val">${student.name}</span></div>
      <div class="rc-info-row"><span class="rc-info-lbl">Admission No.:</span><span class="rc-info-val">${student.admissionNo}</span></div>
      <div class="rc-info-row"><span class="rc-info-lbl">Class & Section:</span><span class="rc-info-val">Class ${student.class}${student.section ? ' – ' + student.section : ''}</span></div>
      <div class="rc-info-row"><span class="rc-info-lbl">Roll Number:</span><span class="rc-info-val">${student.roll || student.rollNo || '—'}</span></div>
      <div class="rc-info-row"><span class="rc-info-lbl">Father's Name:</span><span class="rc-info-val">${student.fatherName || '—'}</span></div>
      <div class="rc-info-row"><span class="rc-info-lbl">Mother's Name:</span><span class="rc-info-val">${student.motherName || '—'}</span></div>
      <div class="rc-info-row"><span class="rc-info-lbl">Date of Birth:</span><span class="rc-info-val">${student.dob ? new Date(student.dob).toLocaleDateString('en-IN') : '—'}</span></div>
    </div>
  </div>

  <div class="summary-box">
    <div class="summary-item"><div class="summary-val">${grandTotal}/${grandMax}</div><div class="summary-lbl">Total Marks</div></div>
    <div class="summary-item"><div class="summary-val" style="color:${overallPct>=75?'#16a34a':'#dc2626'}">${overallPct}%</div><div class="summary-lbl">Percentage</div></div>
    ${config.showGrade ? `<div class="summary-item"><div class="summary-val" style="color:${GRADE_COLORS[overallGrade.g]}">${overallGrade.g}</div><div class="summary-lbl">Overall Grade</div></div>` : ''}
    ${config.showAttendance ? `<div class="summary-item"><div class="summary-val" style="color:${attendancePct!=null && attendancePct>=75?'#16a34a':'#dc2626'}">${attendancePct!=null?attendancePct+'%':'—'}</div><div class="summary-lbl">Attendance</div></div>` : ''}
    ${config.showRank && rank != null ? `<div class="summary-item"><div class="summary-val" style="color:#d97706">#${rank}</div><div class="summary-lbl">Class Rank</div></div>` : ''}
  </div>

  <table class="rc-table">
    <thead>
      <tr>
        <th style="padding:7px 10px;text-align:left">Subject</th>
        ${examHeaders}
        ${config.showCombined ? `
          <th style="padding:7px 8px;text-align:center">Total</th>
          <th style="padding:7px 8px;text-align:center">%</th>
          ${config.showGrade ? '<th style="padding:7px 8px;text-align:center">Grade</th>' : ''}
        ` : ''}
      </tr>
    </thead>
    <tbody>${subjectRowsHTML}</tbody>
    <tfoot>
      <tr style="background:#f3f4f6;font-weight:800">
        <td style="padding:8px 10px;font-size:12px">GRAND TOTAL</td>
        ${activeExamTypes.map(et => `<td style="padding:8px;text-align:center;font-size:11px">${config.subjects.reduce((s,sub)=>s+(marks[sub]?.[et.key]||0),0)}</td>`).join('')}
        ${config.showCombined ? `
          <td style="padding:8px;text-align:center;font-size:13px;color:${primaryColor}">${grandTotal}/${grandMax}</td>
          <td style="padding:8px;text-align:center;font-size:12px;color:${overallPct>=75?'#15803d':'#dc2626'}">${overallPct}%</td>
          ${config.showGrade ? `<td style="padding:8px;text-align:center"><span style="background:${GRADE_COLORS[overallGrade.g]};color:#fff;padding:3px 10px;border-radius:10px;font-size:11px;font-weight:800">${overallGrade.g}</span></td>` : ''}
        ` : ''}
      </tr>
    </tfoot>
  </table>

  ${config.showTeacherRemark && teacherRemark ? `
  <div class="remark-box">
    <strong>Class Teacher's Remark:</strong> ${teacherRemark}
  </div>` : ''}

  <div style="background:#fffbeb;border:1px solid #fde68a;border-radius:6px;padding:8px 12px;margin-bottom:14px;font-size:11px">
    <strong>Grade Scale:</strong> A1 (91-100) | A2 (81-90) | B1 (71-80) | B2 (61-70) | C1 (51-60) | C2 (41-50) | D (33-40) | F (Below 33)
  </div>

  <div class="rc-footer">
    <div class="sig-line">Class Teacher</div>
    <div style="text-align:center">
      <div style="font-size:9px;color:#6b7280;margin-bottom:20px">School Seal</div>
      <div style="border:1px solid #d1d5db;border-radius:50%;width:60px;height:60px;margin:0 auto"></div>
    </div>
    <div class="sig-line">Principal</div>
    <div class="sig-line">Parent/Guardian</div>
  </div>
</div>
<div class="no-print" style="text-align:center;padding:20px;background:#f9fafb">
  <button onclick="window.print()" style="padding:10px 28px;background:${primaryColor};color:#fff;border:none;border-radius:8px;font-size:15px;cursor:pointer;margin-right:10px">🖨️ Print Report Card</button>
  <button onclick="window.close()" style="padding:10px 20px;background:#fff;color:#374151;border:1.5px solid #d1d5db;border-radius:8px;font-size:14px;cursor:pointer">✕ Close</button>
</div>
</body></html>`;
  }

  function printReportCard(student) {
    const html = buildReportCardHTML(student);
    if (!html) {
      toast && toast('Marks for ' + student.name + ' are not available yet — report card cannot be generated.', 'error');
      return;
    }
    const w = window.open('', '_blank', 'width=900,height=700');
    w.document.write(html);
    w.document.close();
  }

  const filteredStudents = isParentOrStudent
    ? childIds.map(id => allStudents.find(s => (s.admissionNo || s.id) === id)).filter(Boolean)
    : allStudents.filter(s => !classFilter || s.class === classFilter);

  const selectedStudent = allStudents.find(s => (s.admissionNo || s.id) === selectedStudentId) || filteredStudents[0] || null;
  const selectedKey = selectedStudent ? (selectedStudent.admissionNo || selectedStudent.id) : null;
  const selectedMarks = selectedKey ? marksCache[selectedKey] : undefined;

  // ── Loading / error / empty states ──────────────────────────────
  if (isParentOrStudent && childIdsLoading) {
    return React.createElement('div', { style:{ padding:40, textAlign:'center', color:'#6b7280' } }, '⏳ Loading…');
  }
  if (role === 'parent' && childIdsError) {
    return React.createElement('div', { style:{ padding:40, textAlign:'center', color:'#dc2626' } }, '⚠️ ' + childIdsError);
  }
  if (role === 'parent' && childIds.length === 0) {
    return React.createElement('div', { style:{ padding:40, textAlign:'center', color:'#9ca3af' } }, 'No linked children found on this account. Please contact the school office.');
  }
  if (studentsLoading) {
    return React.createElement('div', { style:{ padding:40, textAlign:'center', color:'#6b7280' } }, React.createElement(Spinner, null));
  }
  if (studentsError) {
    return React.createElement('div', { style:{ padding:40, textAlign:'center', color:'#dc2626' } }, '⚠️ ' + studentsError);
  }

  return React.createElement('div', null,
    // Header
    React.createElement('div', { style:{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:20, flexWrap:'wrap', gap:10 } },
      React.createElement('div', null,
        React.createElement('h2', { style:{ fontSize:20, fontWeight:800 } }, '📄 Report Card'),
        React.createElement('p', { style:{ fontSize:12, color:'#6b7280', marginTop:2 } }, isParentOrStudent ? 'View and download your child\'s report card' : 'Generate and print report cards for any student')
      ),
      React.createElement('div', { style:{ display:'flex', gap:8, flexWrap:'wrap' } },
        !isParentOrStudent && React.createElement('button', { className:'btn btn-outline btn-sm', onClick:()=>setConfigOpen(true) }, '⚙️ Configure'),
        selectedStudent && React.createElement('button', { className:'btn btn-primary btn-sm', onClick:()=>printReportCard(selectedStudent) }, '🖨️ Print Report Card')
      )
    ),

    // Tabs (for admin/teacher)
    !isParentOrStudent && React.createElement('div', { className:'tabs', style:{ marginBottom:16 } },
      [['preview','👁 Preview'],['bulk','📦 Bulk Print']].map(([t,l]) =>
        React.createElement('div', { key:t, className:'tab'+(tab===t?' active':''), onClick:()=>setTab(t) }, l)
      )
    ),

    // Multi-child switcher (for parent/student with multiple children)
    isParentOrStudent && filteredStudents.length > 1 && React.createElement('div', { style:{ marginBottom:16 } },
      React.createElement('div', { style:{ fontSize:12, fontWeight:700, color:'#6b7280', marginBottom:8 } }, 'Select Child'),
      React.createElement('div', { style:{ display:'flex', gap:8, flexWrap:'wrap' } },
        filteredStudents.map(s =>
          React.createElement('button', { key: s.admissionNo || s.id,
            onClick:()=>setSelectedStudentId(s.admissionNo || s.id),
            style:{ padding:'8px 16px', borderRadius:20, border:'1.5px solid', fontSize:13, fontWeight:700, cursor:'pointer',
              background:selectedStudentId===(s.admissionNo||s.id)?'var(--primary)':'#fff',
              color:selectedStudentId===(s.admissionNo||s.id)?'#fff':'#374151',
              borderColor:selectedStudentId===(s.admissionNo||s.id)?'var(--primary)':'#d1d5db',
              transition:'all .15s'
            }
          },
            s.name,
            React.createElement('span', { style:{ opacity:.7, fontWeight:400, fontSize:11, marginLeft:6 } }, 'Class ' + s.class + (s.section?'-'+s.section:''))
          )
        )
      )
    ),

    // Class filter for admin
    !isParentOrStudent && tab === 'preview' && React.createElement('div', { style:{ display:'flex', gap:10, marginBottom:16, flexWrap:'wrap', alignItems:'center' } },
      React.createElement('select', { className:'form-input', value:classFilter, onChange:e=>setClassFilter(e.target.value), style:{ width:130 } },
        ['','LKG','UKG','1','2','3','4','5','6','7','8','9','10','11','12'].map(c => React.createElement('option', { key:c, value:c }, c || 'All Classes'))
      ),
      React.createElement('select', { className:'form-input', value:selectedStudentId||'', onChange:e=>setSelectedStudentId(e.target.value), style:{ width:220 } },
        filteredStudents.map(s => React.createElement('option', { key: s.admissionNo || s.id, value: s.admissionNo || s.id }, s.name + ' — ' + s.admissionNo))
      )
    ),

    !isParentOrStudent && tab === 'preview' && filteredStudents.length === 0 && React.createElement('div', { style:{ padding:30, textAlign:'center', color:'#9ca3af' } }, 'No students found for this class.'),

    // Preview card
    tab === 'preview' && selectedStudent && React.createElement('div', null,
      React.createElement('div', { className:'card', style:{ marginBottom:16 } },
        React.createElement('div', { className:'card-hdr' }, '📋 Report Card Preview — ' + selectedStudent.name,
          React.createElement('button', { className:'btn btn-primary btn-sm', onClick:()=>printReportCard(selectedStudent) }, '🖨️ Print / Download PDF')
        ),
        React.createElement('div', { style:{ padding:20 } },
          marksLoading && React.createElement('div', { style:{ padding:30, textAlign:'center', color:'#6b7280' } }, '⏳ Loading marks…'),
          !marksLoading && selectedMarks === null && React.createElement('div', { style:{ padding:30, textAlign:'center', color:'#dc2626', background:'#fef2f2', borderRadius:10 } },
            '⚠️ No marks found for ', selectedStudent.name, ' for ', config.sessionYear, '. The report card cannot be generated until marks are entered.'
          ),
          !marksLoading && selectedMarks && React.createElement(React.Fragment, null,
            // Student info strip — uses REAL computed values, not a hardcoded placeholder
            React.createElement('div', { style:{ display:'flex', gap:16, marginBottom:16, flexWrap:'wrap', background:'linear-gradient(135deg,'+(branding.primaryColor||'#1a56db')+',#0891b2)', borderRadius:10, padding:16, color:'#fff' } },
              React.createElement('div', { style:{ width:60, height:72, borderRadius:8, background:'rgba(255,255,255,.2)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:28 } }, '👤'),
              React.createElement('div', { style:{ flex:1 } },
                React.createElement('div', { style:{ fontSize:18, fontWeight:800 } }, selectedStudent.name),
                React.createElement('div', { style:{ fontSize:12, opacity:.85, marginTop:2 } }, 'Class ' + selectedStudent.class + (selectedStudent.section?'-'+selectedStudent.section:'') + ' | Roll ' + (selectedStudent.roll||selectedStudent.rollNo||'—') + ' | ' + selectedStudent.admissionNo),
                React.createElement('div', { style:{ fontSize:11, opacity:.7, marginTop:2 } }, "Father: " + (selectedStudent.fatherName || '—'))
              ),
              (() => {
                let gt=0, gm=0;
                config.subjects.forEach(sub => {
                  const sm = selectedMarks[sub] || {};
                  activeExamTypes.forEach(et => { gt += sm[et.key]||0; gm += et.maxDefault; });
                });
                const pct = gm > 0 ? Math.round(gt/gm*100) : 0;
                const gr = gradeFromPct(pct).g;
                const att = attendanceCache[selectedKey];
                const rank = rankCache[selectedKey];
                const vals = [gr, pct+'%', rank!=null?('#'+rank):'—', att!=null?(att+'%'):'—'];
                return React.createElement('div', { style:{ display:'flex', gap:14 } },
                  ...vals.map((v,i) => React.createElement('div', { key:i, style:{ textAlign:'center' } },
                    React.createElement('div', { style:{ fontSize:18, fontWeight:800 } }, v),
                    React.createElement('div', { style:{ fontSize:9, opacity:.7, marginTop:1 } }, ['Grade','Percent','Rank','Attend'][i])
                  ))
                );
              })()
            ),
            // Marks table preview — uses REAL marks from marksCache, never a formula
            React.createElement('div', { style:{ overflowX:'auto' } },
              React.createElement('table', { className:'table' },
                React.createElement('thead', null, React.createElement('tr', null,
                  React.createElement('th', null, 'Subject'),
                  ...activeExamTypes.map(et => React.createElement('th', { key:et.key, style:{ textAlign:'center' } }, et.label + ' /' + et.maxDefault)),
                  config.showCombined && React.createElement('th', { style:{ textAlign:'center' } }, 'Total'),
                  config.showCombined && React.createElement('th', { style:{ textAlign:'center' } }, '%'),
                  config.showGrade && config.showCombined && React.createElement('th', { style:{ textAlign:'center' } }, 'Grade')
                )),
                React.createElement('tbody', null,
                  config.subjects.map(sub => {
                    const subMarks = selectedMarks[sub] || {};
                    let subTotal = 0, subMax = 0;
                    activeExamTypes.forEach(et => { subTotal += subMarks[et.key]||0; subMax += et.maxDefault; });
                    const pct2 = subMax > 0 ? Math.round(subTotal/subMax*100) : 0;
                    const gr2 = gradeFromPct(pct2);
                    return React.createElement('tr', { key:sub },
                      React.createElement('td', { style:{ fontWeight:600 } }, sub),
                      ...activeExamTypes.map(et => React.createElement('td', { key:et.key, style:{ textAlign:'center', fontWeight:600 } }, subMarks[et.key] != null ? subMarks[et.key] : '—')),
                      config.showCombined && React.createElement('td', { style:{ textAlign:'center', fontWeight:800 } }, subTotal+'/'+subMax),
                      config.showCombined && React.createElement('td', { style:{ textAlign:'center' } }, pct2+'%'),
                      config.showGrade && config.showCombined && React.createElement('td', { style:{ textAlign:'center' } },
                        React.createElement('span', { className:'badge', style:{ background:(GRADE_COLORS[gr2.g]||'#666')+'22', color:GRADE_COLORS[gr2.g]||'#666', fontWeight:800 } }, gr2.g)
                      )
                    );
                  })
                )
              )
            )
          )
        )
      )
    ),

    // Bulk print tab
    tab === 'bulk' && !isParentOrStudent && React.createElement('div', null,
      React.createElement('div', { className:'card', style:{ padding:20, marginBottom:16 } },
        React.createElement('div', { style:{ fontWeight:700, marginBottom:12 } }, '📦 Bulk Print Report Cards'),
        React.createElement('div', { style:{ display:'flex', gap:10, marginBottom:14, flexWrap:'wrap', alignItems:'center' } },
          React.createElement('select', { className:'form-input', value:classFilter, onChange:e=>setClassFilter(e.target.value), style:{ width:140 } },
            React.createElement('option', { value:'' }, 'All Classes'),
            ['LKG','UKG','1','2','3','4','5','6','7','8','9','10','11','12'].map(c => React.createElement('option', { key:c, value:c }, 'Class ' + c))
          ),
          React.createElement('button', { className:'btn btn-primary btn-sm', onClick:()=>{
            const studs = allStudents.filter(s => !classFilter || s.class === classFilter);
            let opened = 0, skipped = 0;
            studs.forEach((s,i) => setTimeout(()=>{
              const key = s.admissionNo || s.id;
              if (marksCache[key]) { printReportCard(s); opened++; }
              else { skipped++; }
              if (i === studs.length - 1 && skipped > 0) {
                toast && toast(skipped + ' student(s) skipped — marks not yet available for them.', 'error');
              }
            }, i*300));
            toast && toast('Opening report cards for students with available marks…', 'info');
          } }, '🖨️ Print All' + (classFilter ? ' — Class ' + classFilter : ''))
        ),
        React.createElement('div', { className:'card' },
          React.createElement('table', { className:'table' },
            React.createElement('thead', null, React.createElement('tr', null,
              ['Student','Admission No','Class','Roll','Marks','Action'].map(h => React.createElement('th', { key:h }, h))
            )),
            React.createElement('tbody', null, allStudents.filter(s => !classFilter || s.class === classFilter).map(s => {
              const key = s.admissionNo || s.id;
              const hasMarks = marksCache[key];
              return React.createElement('tr', { key },
                React.createElement('td', { style:{ fontWeight:700 } }, s.name),
                React.createElement('td', { style:{ fontFamily:'monospace', fontSize:11 } }, s.admissionNo),
                React.createElement('td', null, React.createElement('span', { className:'badge badge-blue' }, 'Class ' + s.class + (s.section?'-'+s.section:''))),
                React.createElement('td', null, s.roll || s.rollNo || '—'),
                React.createElement('td', null, hasMarks
                  ? React.createElement('span', { className:'badge badge-green' }, 'Available')
                  : React.createElement('span', { className:'badge', style:{ background:'#f3f4f6', color:'#9ca3af' } }, 'Not loaded')
                ),
                React.createElement('td', null,
                  React.createElement('button', { className:'btn btn-outline btn-xs', onClick:()=>{
                    setSelectedStudentId(key);
                    setTab('preview');
                  } }, '👁'),
                  ' ',
                  React.createElement('button', { className:'btn btn-primary btn-xs', onClick:()=>printReportCard(s) }, '🖨️')
                )
              );
            }))
          )
        )
      )
    ),

    // Config modal — display PREFERENCES only, not student data
    configOpen && React.createElement('div', { className:'modal-bg', onClick:()=>setConfigOpen(false) },
      React.createElement('div', { className:'modal-box', style:{ maxWidth:560 }, onClick:e=>e.stopPropagation() },
        React.createElement('div', { style:{ display:'flex', justifyContent:'space-between', marginBottom:20 } },
          React.createElement('h3', { style:{ fontWeight:800, fontSize:16 } }, '⚙️ Report Card Configuration'),
          React.createElement('button', { onClick:()=>setConfigOpen(false), style:{ background:'none', border:'none', fontSize:22, cursor:'pointer' } }, '×')
        ),

        React.createElement('div', { style:{ fontSize:13, fontWeight:700, color:'#374151', marginBottom:8, textTransform:'uppercase', letterSpacing:'.05em' } }, '📝 Exam Types to Include'),
        React.createElement('div', { style:{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, marginBottom:16 } },
          EXAM_TYPES.map(et => React.createElement('label', { key:et.key, style:{ display:'flex', alignItems:'center', gap:8, padding:'8px 12px', borderRadius:8, border:'1.5px solid', cursor:'pointer',
            background:config.examTypes[et.key]?'#eff6ff':'#f9fafb', borderColor:config.examTypes[et.key]?'var(--primary)':'#e5e7eb' } },
            React.createElement('input', { type:'checkbox', checked:!!config.examTypes[et.key], onChange:e=>setConfig(p=>({...p, examTypes:{...p.examTypes, [et.key]:e.target.checked} })) }),
            React.createElement('span', { style:{ fontSize:12, fontWeight:600 } }, et.label),
            React.createElement('span', { style:{ fontSize:11, color:'#9ca3af', marginLeft:'auto' } }, 'Max: ' + et.maxDefault)
          ))
        ),

        React.createElement('div', { style:{ fontSize:13, fontWeight:700, color:'#374151', marginBottom:8, textTransform:'uppercase', letterSpacing:'.05em' } }, '📊 Display Options'),
        React.createElement('div', { style:{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:8, marginBottom:16 } },
          [['showCombined','Show Combined Total'],['showGrade','Show Grade'],['showRank','Show Class Rank'],['showAttendance','Show Attendance'],['showPhoto','Show Photo Placeholder'],['showTeacherRemark','Show Teacher Remark']].map(([k,l]) =>
            React.createElement('label', { key:k, style:{ display:'flex', alignItems:'center', gap:8, padding:'8px 12px', borderRadius:8, border:'1.5px solid', cursor:'pointer',
              background:config[k]?'#f0fdf4':'#f9fafb', borderColor:config[k]?'#16a34a':'#e5e7eb' } },
              React.createElement('input', { type:'checkbox', checked:!!config[k], onChange:e=>setConfig(p=>({...p, [k]:e.target.checked})) }),
              React.createElement('span', { style:{ fontSize:12, fontWeight:600 } }, l)
            )
          )
        ),

        React.createElement('div', { style:{ fontSize:13, fontWeight:700, color:'#374151', marginBottom:8, textTransform:'uppercase', letterSpacing:'.05em' } }, '📚 Subjects'),
        React.createElement('div', { style:{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:6, marginBottom:16 } },
          SUBJECTS.map(sub => React.createElement('label', { key:sub, style:{ display:'flex', alignItems:'center', gap:7, padding:'6px 10px', borderRadius:7, border:'1px solid', cursor:'pointer',
            background:config.subjects.includes(sub)?'#eff6ff':'#f9fafb', borderColor:config.subjects.includes(sub)?'var(--primary)':'#e5e7eb' } },
            React.createElement('input', { type:'checkbox', checked:config.subjects.includes(sub), onChange:e=>setConfig(p=>({...p, subjects:e.target.checked ? [...p.subjects, sub] : p.subjects.filter(s=>s!==sub)})) }),
            React.createElement('span', { style:{ fontSize:12 } }, sub)
          ))
        ),

        React.createElement(FG, { label:'Session Year' },
          React.createElement('select', { className:'form-select', value:config.sessionYear, onChange:e=>setConfig(p=>({...p, sessionYear:e.target.value})) },
            ['2024-25','2025-26','2026-27'].map(y => React.createElement('option', { key:y }, y))
          )
        ),

        React.createElement('div', { style:{ display:'flex', gap:10, marginTop:4 } },
          React.createElement('button', { className:'btn btn-primary w-full', onClick:()=>{ setConfigOpen(false); toast && toast('Configuration saved!','success'); } }, '✅ Apply Configuration'),
          React.createElement('button', { className:'btn btn-outline', onClick:()=>setConfigOpen(false) }, 'Cancel')
        )
      )
    )
  );
}
