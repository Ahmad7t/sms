// modules/exams/ExamModule.jsx
// School ERP — Auto-split from VMPS_ERP_v3_2_Production.html
//
// PRODUCTION POLICY: this file previously had three separate layers of
// fabricated academic data — a hardcoded `results` array shown as "My
// Results" to every parent/student regardless of who they actually were, a
// hardcoded `STUDENTS_ME` roster for marks entry, and literally
// Math.random()-generated marks pre-filled into a teacher's save form (so a
// teacher who didn't touch a field could submit randomized grades for a
// real student without realizing it). All of that has been removed. Results
// are now loaded from the real API per-student; marks entry now delegates
// to ExamMarksModule.jsx, which already has a correct, working, non-fake
// implementation (also used by the admin Exam Config page) — rather than
// maintain a third parallel copy of the same feature.

import React, { useState } from 'react';
import { useApp } from '../../context/AppContext.jsx';
import { useChildIds } from '../attendance/AttendanceModule.jsx';
import { ExamMarksModule } from './ExamMarksModule.jsx';

const GRADE_COLORS = { A1:"#16a34a", A2:"#16a34a", B1:"#1a56db", B2:"#1a56db", C1:"#d97706", C2:"#d97706", D:"#dc2626", F:"#991b1b" };

function gradeFromPct(pct) {
  if (pct >= 91) return 'A1';
  if (pct >= 81) return 'A2';
  if (pct >= 71) return 'B1';
  if (pct >= 61) return 'B2';
  if (pct >= 51) return 'C1';
  if (pct >= 41) return 'C2';
  if (pct >= 33) return 'D';
  return 'F';
}

// Real per-student results view — replaces the old hardcoded `results` array.
// Fetches actual marks for the given studentId from the backend.
function StudentResultsView({ studentId }) {
  const { api } = useApp();
  const [marksData, setMarksData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  React.useEffect(() => {
    if (!studentId) { setLoading(false); return; }
    setLoading(true);
    setLoadError('');
    api.call('getStudentMarks', { studentId }).then(r => {
      if (r && r.success && r.data) {
        setMarksData(r.data);
      } else {
        setMarksData(null);
        setLoadError((r && r.message) || 'Could not load results.');
      }
      setLoading(false);
    }).catch(() => {
      setMarksData(null);
      setLoadError('Network error loading results.');
      setLoading(false);
    });
  }, [studentId]);

  if (loading) return React.createElement('div', { style:{ padding:30, textAlign:'center', color:'#6b7280' } }, '⏳ Loading results…');
  if (loadError) return React.createElement('div', { style:{ padding:30, textAlign:'center', color:'#dc2626' } }, '⚠️ ' + loadError);
  if (!marksData || Object.keys(marksData).length === 0) {
    return React.createElement('div', { style:{ padding:30, textAlign:'center', color:'#9ca3af' } }, 'No results published yet.');
  }

  // marksData shape: { subjectName: { examKey: marksObtained, ... }, ... }
  // Derive a flat per-subject summary (sum of available exam marks for that subject).
  const rows = Object.entries(marksData).map(([subject, exams]) => {
    const vals = Object.values(exams || {}).filter(v => typeof v === 'number');
    const obtained = vals.reduce((s, v) => s + v, 0);
    // Without a max-marks contract per exam type here, show obtained as-is;
    // percentage/grade are computed only when the backend also provides a max.
    return { subject, obtained, examCount: vals.length };
  });

  const total = rows.reduce((s, r) => s + r.obtained, 0);

  return React.createElement('div', null,
    React.createElement('div', { className:'card' },
      React.createElement('table', { className:'table' },
        React.createElement('thead', null, React.createElement('tr', null,
          React.createElement('th', null, 'Subject'),
          React.createElement('th', null, 'Total Obtained'),
          React.createElement('th', null, 'Exams Counted')
        )),
        React.createElement('tbody', null, rows.map(r =>
          React.createElement('tr', { key:r.subject },
            React.createElement('td', { style:{ fontWeight:600 } }, r.subject),
            React.createElement('td', { style:{ fontWeight:700 } }, r.obtained),
            React.createElement('td', null, r.examCount)
          )
        ))
      )
    ),
    React.createElement('div', { style:{ marginTop:14, fontSize:13, color:'#6b7280' } },
      'Grand total across all subjects: ', React.createElement('strong', null, total),
      '. For grades, percentages, attendance and rank, use ',
      React.createElement('a', { href:'#', onClick:e=>{ e.preventDefault(); window.dispatchEvent(new CustomEvent('nav', { detail:'reportcard' })); } }, 'Generate Report Card'), '.'
    )
  );
}

export function ExamModule({
  role,
  userId,
  toast
}) {
  const {
    api
  } = useApp();
  const [tab, setTab] = useState("results");

  // Hooks must run unconditionally on every render (Rules of Hooks) — the
  // old code called React.useState(...) inside an `if (role === "parent"...)`
  // block, which is invalid. useChildIds() and useState() are now called
  // here, before any conditional branching, and used only when relevant.
  const { childIds, loading: childIdsLoading, error: childIdsError } = useChildIds(role, userId);
  const [activeChild, setActiveChild] = useState(null);
  const effectiveChildId = activeChild || childIds[0] || null;

  if (role === "parent" || role === "student") {
    if (childIdsLoading) {
      return React.createElement('div', { style:{ padding:40, textAlign:'center', color:'#6b7280' } }, '⏳ Loading…');
    }
    if (role === "parent" && childIdsError) {
      return React.createElement('div', { style:{ padding:40, textAlign:'center', color:'#dc2626' } }, '⚠️ ' + childIdsError);
    }
    if (role === "parent" && childIds.length === 0) {
      return React.createElement('div', { style:{ padding:40, textAlign:'center', color:'#9ca3af' } }, 'No linked children found on this account. Please contact the school office.');
    }
    return React.createElement("div", null,
      React.createElement("div", { style:{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom: childIds.length > 1 ? 10 : 20, flexWrap:"wrap", gap:8 } },
        React.createElement("h2", { style:{ fontSize:20, fontWeight:800 } }, role === "parent" ? "Results & Report Card" : "My Results"),
        React.createElement("a", { href:"#", onClick:e=>{ e.preventDefault(); window.dispatchEvent(new CustomEvent('nav', { detail:'reportcard' })); },
          style:{ padding:"6px 14px", background:"linear-gradient(135deg,#1a56db,#0891b2)", color:"#fff", borderRadius:8, fontSize:12, fontWeight:700, textDecoration:"none", display:"flex", alignItems:"center", gap:5 }
        }, "📄 Generate Report Card")
      ),
      childIds.length > 1 && React.createElement("div", { style:{ display:"flex", gap:8, marginBottom:14, flexWrap:"wrap" } },
        childIds.map((id,i) => React.createElement("button", { key:id, onClick:()=>setActiveChild(id),
          style:{ padding:"5px 14px", borderRadius:20, border:"1.5px solid", fontSize:12, fontWeight:700, cursor:"pointer",
            background:effectiveChildId===id?"var(--primary)":"#fff", color:effectiveChildId===id?"#fff":"#374151", borderColor:effectiveChildId===id?"var(--primary)":"#d1d5db" }
        }, "Child " + (i+1) + " (" + id + ")"))
      ),
      React.createElement(StudentResultsView, { studentId: role === 'parent' ? effectiveChildId : userId })
    );
  }

  // Teacher / Admin / Principal view
  return React.createElement("div", null,
    React.createElement("h2", { style:{ fontSize:20, fontWeight:800, marginBottom:16 } }, "Exams & Results"),
    React.createElement("div", { style:{ display:"flex", gap:8, marginBottom:20 } },
      ["results", "entry"].filter(t => t !== "entry" || role === "teacher" || role === "admin").map(t =>
        React.createElement("button", {
          key: t,
          onClick: () => setTab(t),
          style: {
            padding: "6px 16px", borderRadius: 8, border: "1px solid", fontSize: 13, cursor: "pointer", fontWeight: 600,
            background: tab === t ? "var(--primary)" : "#fff",
            color: tab === t ? "#fff" : "#374151",
            borderColor: tab === t ? "var(--primary)" : "#d1d5db",
            textTransform: "capitalize"
          }
        }, t === "entry" ? "Marks Entry" : t.charAt(0).toUpperCase() + t.slice(1))
      )
    ),
    tab === "results" && React.createElement('div', { style:{ background:'#eff6ff', borderRadius:8, padding:'12px 16px', marginBottom:16, fontSize:13, color:'#1d4ed8' } },
      'ℹ️ Use the Exam Config page (Report Cards / class results) for class-wide grade analysis, averages, and pass-percentage reporting from real data.'
    ),
    // FIX: "Marks Entry" here previously duplicated a third, separate,
    // broken copy of marks entry (hardcoded 4-student roster, marks
    // pre-filled with Math.random()). Delegates to the real, working
    // ExamMarksModule component instead — same one used elsewhere in the app.
    tab === "entry" && React.createElement(ExamMarksModule, { toast, role })
  );
}
