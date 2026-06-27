// modules/attendance/AttendanceModule.jsx
// School ERP — Auto-split from VMPS_ERP_v3_2_Production.html

import React, { useState, useEffect } from 'react';
// H-8 fixed: useApp was called inside component but never imported — caused "useApp is not defined" crash
import { useApp } from '../../context/AppContext.jsx';
import { api } from '../../utils/globals.js';

// PRODUCTION POLICY: which children belong to a logged-in parent must come
// from the real backend, never from a hardcoded frontend map. The previous
// PARENT_MAP only listed 3 fake parent IDs (PAR001-PAR003) with fabricated
// child lists — any real parent account not matching one of those exact
// IDs would see zero children, and any real parent account that happened
// to share an ID with one of those fake entries would see students that
// are not actually theirs. This is a correctness and privacy problem, not
// just a cosmetic one, so it's been replaced with a real API call.
//
// Backend contract expected: action 'getMyChildren' with { userId },
// returning { success: true, data: [admissionNo, admissionNo, ...] } — the
// list of admission numbers linked to that parent account.
//
// useChildIds() is a hook (not a plain function) because resolving this now
// requires an async network call; every former caller of the old
// synchronous getChildIds()/getPrimaryChildId() functions has been updated
// to use this hook instead and handle the loading state.
export function useChildIds(role, userId) {
  const [childIds, setChildIds] = React.useState(role === 'student' && userId ? [userId] : []);
  const [loading, setLoading] = React.useState(role === 'parent');
  const [error, setError] = React.useState('');

  React.useEffect(() => {
    if (role === 'student') {
      setChildIds(userId ? [userId] : []);
      setLoading(false);
      return;
    }
    if (role !== 'parent') {
      setChildIds([]);
      setLoading(false);
      return;
    }
    if (!userId) {
      setChildIds([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError('');
    api.call('getMyChildren', { userId }).then(r => {
      if (r && r.success && Array.isArray(r.data)) {
        setChildIds(r.data);
      } else {
        setChildIds([]);
        setError((r && r.message) || 'Could not load your linked children.');
      }
      setLoading(false);
    }).catch(() => {
      setChildIds([]);
      setError('Network error loading your linked children.');
      setLoading(false);
    });
  }, [role, userId]);

  return { childIds, loading, error };
}

// Renders the parent/student attendance summary view. Fetches the real
// attendance trend for the selected child from the backend rather than
// using fabricated month-by-month numbers. Kept as its own component
// (rather than inline in AttendanceModule) so it can call useEffect/useState
// for its own data load independently of the parent component's render cycle.
function StudentAttendanceView({ cid, child, role, childIds, students, activeChildId, effectiveChildId, setActiveChildId }) {
  const { api } = useApp();
  const [trend, setTrend] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState('');

  React.useEffect(() => {
    if (!cid) { setLoading(false); return; }
    setLoading(true);
    setLoadError('');
    api.call('getStudentAttendance', { studentId: cid }).then(r => {
      if (r && r.success && r.data) {
        setTrend(r.data);
      } else {
        setTrend(null);
        setLoadError((r && r.message) || 'Could not load attendance data.');
      }
      setLoading(false);
    }).catch(() => {
      setTrend(null);
      setLoadError('Network error loading attendance data.');
      setLoading(false);
    });
  }, [cid]);

  const childList = role === "parent" ? childIds.map(id => students.find(s => (s.admissionNo || s.id) === id)).filter(Boolean) : [];

  // months: real monthly breakdown if the backend provides one; otherwise
  // null, and the monthly table is simply not shown (rather than fabricated).
  const months = (trend && Array.isArray(trend.monthly)) ? trend.monthly.map(m => ({ m: m.month || m.m, p: m.present ?? m.p ?? 0, t: m.total ?? m.t ?? 0 })) : null;
  const tp = months ? months.reduce((s, m) => s + m.p, 0) : (trend ? trend.present || 0 : 0);
  const tt = months ? months.reduce((s, m) => s + m.t, 0) : (trend ? trend.total || 0 : 0);
  const pct = (trend && trend.percentage != null) ? Math.round(trend.percentage) : (tt > 0 ? Math.round(tp / tt * 100) : null);

  return React.createElement("div", null,
      React.createElement("h2", { style:{ fontSize:20, fontWeight:800, marginBottom:4 } }, role === "parent" ? "Attendance" : "My Attendance"),
      childList.length > 1 && React.createElement("div", { style:{ display:"flex", gap:8, marginBottom:14, flexWrap:"wrap" } },
        childList.map(ch => React.createElement("button", { key:ch.id, onClick:()=>setActiveChildId(ch.id),
          style:{ padding:"5px 14px", borderRadius:20, border:"1.5px solid", fontSize:12, fontWeight:700, cursor:"pointer",
            background:effectiveChildId===ch.id?"var(--primary)":"#fff", color:effectiveChildId===ch.id?"#fff":"#374151", borderColor:effectiveChildId===ch.id?"var(--primary)":"#d1d5db" }
        }, ch.name + " · Class " + ch.class))
      ),
      child && React.createElement("p", { style:{ color:"#6b7280", fontSize:13, marginBottom:20 } }, child.name + " · Class " + child.class),
      loading && React.createElement("div", { style:{ padding:30, textAlign:'center', color:'#6b7280' } }, "⏳ Loading attendance…"),
      !loading && loadError && React.createElement("div", { style:{ padding:30, textAlign:'center', color:'#dc2626' } }, "⚠️ " + loadError),
      !loading && !loadError && pct == null && React.createElement("div", { style:{ padding:30, textAlign:'center', color:'#9ca3af' } }, "No attendance records found yet."),
      !loading && !loadError && pct != null && React.createElement(React.Fragment, null,
        React.createElement("div", { style:{ display:"grid", gridTemplateColumns:"repeat(auto-fill,minmax(150px,1fr))", gap:16, marginBottom:24 } },
          [{ l:"Overall", v:pct+"%", c:pct>=75?"#16a34a":"#dc2626" },
           { l:"Present", v:tp, c:"#16a34a" },
           { l:"Absent", v:tt-tp, c:"#dc2626" },
           { l:"Working Days", v:tt, c:"#1a56db" }].map(s => React.createElement("div", { key:s.l, className:"stat-card" },
            React.createElement("div", { style:{ fontSize:22, fontWeight:800, color:s.c } }, s.v),
            React.createElement("div", { style:{ fontSize:12, color:"#6b7280", marginTop:4 } }, s.l)
          ))
        ),
        pct < 75 && React.createElement("div", { style:{ background:"#fef2f2", border:"1px solid #fca5a5", color:"#dc2626", padding:"10px 14px", borderRadius:8, marginBottom:16, fontSize:13, fontWeight:600 } },
          "⚠️ Attendance below 75%! Contact school office."
        ),
        months && React.createElement("div", { className:"card" },
          React.createElement("table", { className:"table" },
            React.createElement("thead", null, React.createElement("tr", null,
              React.createElement("th", null, "Month"), React.createElement("th", null, "Working"), React.createElement("th", null, "Present"), React.createElement("th", null, "Absent"), React.createElement("th", null, "%")
            )),
            React.createElement("tbody", null, months.map(m => {
              const p = m.t > 0 ? Math.round(m.p / m.t * 100) : 0;
              return React.createElement("tr", { key:m.m },
                React.createElement("td", { style:{ fontWeight:600 } }, m.m),
                React.createElement("td", null, m.t),
                React.createElement("td", { style:{ color:"#16a34a", fontWeight:600 } }, m.p),
                React.createElement("td", { style:{ color: m.t-m.p>0?"#dc2626":"#9ca3af", fontWeight:600 } }, m.t-m.p),
                React.createElement("td", { style:{ fontWeight:700, color:p>=75?"#16a34a":"#dc2626" } }, p + "%")
              );
            }))
          )
        )
      )
    );
}

export function AttendanceModule({
  role,
  userId,
  toast
}) {
  const {
    api
  } = useApp();
  const [students, setStudents] = useState([]);
  const [loadingStudents, setLoadingStudents] = useState(true);
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [classF, setClassF] = useState("1");
  const [att, setAtt] = useState({});
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    api.call("getStudents").then(r => {
      if (r.success) setStudents(r.data);
      setLoadingStudents(false);
    });
  }, []);
  const classes = [...new Set(students.map(s => s.class))];
  // Multi-child parent support
  const [activeChildId, setActiveChildId] = useState(null);
  const { childIds, loading: childIdsLoading, error: childIdsError } = useChildIds(role, userId);
  const effectiveChildId = activeChildId || childIds[0] || null;

  if ((role === "parent" || role === "student") && childIdsLoading) {
    return React.createElement('div', { style:{ padding:40, textAlign:'center', color:'#6b7280' } }, '⏳ Loading…');
  }
  if (role === "parent" && childIdsError) {
    return React.createElement('div', { style:{ padding:40, textAlign:'center', color:'#dc2626' } }, '⚠️ ' + childIdsError);
  }
  if (role === "parent" && childIds.length === 0) {
    return React.createElement('div', { style:{ padding:40, textAlign:'center', color:'#9ca3af' } }, 'No linked children found on this account. Please contact the school office.');
  }

  if (role === "parent" || role === "student") {
    const cid = effectiveChildId;
    const child = students.find(s => (s.admissionNo || s.id) === cid);
    return React.createElement(StudentAttendanceView, { cid, child, role, childIds, students, activeChildId, effectiveChildId, setActiveChildId });
  }
  const classStudents = students.filter(s => s.class === classF);
  const pc = Object.values(att).filter(v => v === "P").length;
  function markAll(v) {
    const o = {};
    classStudents.forEach(s => o[s.admissionNo || s.id] = v);
    setAtt(o);
  }
  async function save() {
    // Guard: warn if saving with no students marked (prevents blank attendance records)
    var markedCount = Object.keys(att).length;
    if (markedCount === 0) {
      toast('No attendance marked yet. Please mark at least one student.', 'error');
      return;
    }
    var unmarked = classStudents.filter(s => !att[s.admissionNo || s.id]);
    if (unmarked.length > 0 && !window.confirm('Warning: ' + unmarked.length + ' student(s) are unmarked. Save anyway?')) return;
    setSaving(true);
    const r = await api.call("saveAttendance", {
      date,
      class: classF,
      data: att
    }).catch(function(e){ return {success:false,error:e?.message||'Network error'}; });
    setSaving(false);
    if (r.success) toast("Attendance saved!", "success"); else toast("Save failed", "error");
  }
  const [attTab, setAttTab] = React.useState('mark'); // 'mark' | 'records'
  const [prevRecords, setPrevRecords] = React.useState(null);
  const [prevLoading, setPrevLoading] = React.useState(false);
  const [prevDate, setPrevDate] = React.useState(new Date().toISOString().split("T")[0]);
  const [prevClass, setPrevClass] = React.useState(classF);

  function loadPrevRecords() {
    setPrevLoading(true);
    api.call('getAttendance', { date: prevDate, class: prevClass }).then(function(r) {
      setPrevRecords(r && r.success ? r.data : null);
      setPrevLoading(false);
    }).catch(function() { setPrevLoading(false); });
  }

  return /*#__PURE__*/React.createElement("div", null,
    React.createElement("div", { style:{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 } },
      React.createElement("h2", { style:{ fontSize:20, fontWeight:800 } }, "Attendance"),
      (role === "admin" || role === "teacher") && React.createElement("div", { className:"tabs", style:{ margin:0 } },
        React.createElement("div", { className:"tab" + (attTab==="mark"?" active":""), onClick:()=>setAttTab("mark"), style:{cursor:"pointer"} }, "✏️ Mark Attendance"),
        React.createElement("div", { className:"tab" + (attTab==="records"?" active":""), onClick:()=>setAttTab("records"), style:{cursor:"pointer"} }, "📋 Previous Records")
      )
    ),

    attTab === "records" && React.createElement("div", null,
      React.createElement("div", { style:{ display:"flex", gap:10, marginBottom:16, flexWrap:"wrap", alignItems:"flex-end" } },
        React.createElement("div", null,
          React.createElement("label", { style:{ fontSize:12, color:"#6b7280", display:"block", marginBottom:4 } }, "Date"),
          React.createElement("input", { type:"date", className:"form-input", value:prevDate, onChange:e=>setPrevDate(e.target.value), style:{ width:160 } })
        ),
        React.createElement("div", null,
          React.createElement("label", { style:{ fontSize:12, color:"#6b7280", display:"block", marginBottom:4 } }, "Class"),
          React.createElement("select", { className:"form-input", value:prevClass, onChange:e=>setPrevClass(e.target.value), style:{ width:120 } },
            classes.map(c => React.createElement("option", { key:c }, c))
          )
        ),
        React.createElement("button", { className:"btn btn-primary", onClick:loadPrevRecords, disabled:prevLoading }, prevLoading ? "Loading…" : "📋 Load Records")
      ),
      prevRecords && React.createElement("div", { className:"card" },
        React.createElement("div", { className:"card-hdr" }, "Attendance — " + prevClass + " on " + prevDate),
        React.createElement("div", { style:{ padding:16 } },
          !prevRecords.students?.length
            ? React.createElement("div", { style:{ textAlign:"center", color:"#9ca3af", padding:24 } }, "No attendance records found for this date and class.")
            : React.createElement("table", { className:"table" },
                React.createElement("thead", null, React.createElement("tr", null,
                  React.createElement("th", null, "Roll"),
                  React.createElement("th", null, "Name"),
                  React.createElement("th", { style:{ textAlign:"center" } }, "Status"),
                  React.createElement("th", { style:{ textAlign:"center" } }, "Marked At")
                )),
                React.createElement("tbody", null,
                  (prevRecords.students || []).map(function(s) {
                    var color = s.status==="P"?"#16a34a":s.status==="A"?"#dc2626":"#d97706";
                    var label = s.status==="P"?"✅ Present":s.status==="A"?"❌ Absent":"⏰ Late";
                    return React.createElement("tr", { key: s.admissionNo || s.id },
                      React.createElement("td", null, s.roll),
                      React.createElement("td", { style:{ fontWeight:600 } }, s.name),
                      React.createElement("td", { style:{ textAlign:"center" } },
                        React.createElement("span", { style:{ color, fontWeight:700, fontSize:13 } }, label)
                      ),
                      React.createElement("td", { style:{ textAlign:"center", fontSize:11, color:"#9ca3af" } }, s.markedAt || "—")
                    );
                  })
                )
              )
        )
      ),
      !prevRecords && !prevLoading && React.createElement("div", { className:"card", style:{ padding:32, textAlign:"center", color:"#9ca3af" } },
        "Select a date and class, then click Load Records."
      )
    ),

    attTab === "mark" && /*#__PURE__*/React.createElement("div", null, /*#__PURE__*/React.createElement("div", {
    style: {
      display: "flex",
      gap: 10,
      marginBottom: 16,
      flexWrap: "wrap",
      alignItems: "center"
    }
  }, /*#__PURE__*/React.createElement("input", {
    type: "date",
    className: "form-input",
    value: date,
    onChange: e => setDate(e.target.value),
    style: {
      width: 160
    }
  }), /*#__PURE__*/React.createElement("select", {
    className: "form-input",
    value: classF,
    onChange: e => {
      setClassF(e.target.value);
      setAtt({});
    },
    style: {
      width: 120
    }
  }, classes.map(c => /*#__PURE__*/React.createElement("option", {
    key: c
  }, c))), /*#__PURE__*/React.createElement("button", {
    className: "btn btn-outline btn-sm",
    onClick: () => markAll("P")
  }, "\u2705 All Present"), /*#__PURE__*/React.createElement("button", {
    className: "btn btn-outline btn-sm",
    onClick: () => markAll("A")
  }, "\u274C All Absent"), /*#__PURE__*/React.createElement("span", {
    style: {
      fontSize: 13,
      color: "#6b7280"
    }
  }, "P:", pc, " | A:", classStudents.length - pc)), /*#__PURE__*/React.createElement("div", {
    className: "card",
    style: {
      marginBottom: 16
    }
  }, /*#__PURE__*/React.createElement("table", {
    className: "table"
  }, /*#__PURE__*/React.createElement("thead", null, /*#__PURE__*/React.createElement("tr", null, /*#__PURE__*/React.createElement("th", null, "Roll"), /*#__PURE__*/React.createElement("th", null, "Name"), /*#__PURE__*/React.createElement("th", {
    style: {
      textAlign: "center"
    }
  }, "Present (P)"), /*#__PURE__*/React.createElement("th", {
    style: {
      textAlign: "center"
    }
  }, "Absent (A)"), /*#__PURE__*/React.createElement("th", {
    style: {
      textAlign: "center"
    }
  }, "Late (L)"))), /*#__PURE__*/React.createElement("tbody", null, classStudents.map(s => /*#__PURE__*/React.createElement("tr", {
    key: s.admissionNo || s.id
  }, /*#__PURE__*/React.createElement("td", null, s.roll), /*#__PURE__*/React.createElement("td", {
    style: {
      fontWeight: 600
    }
  }, s.name), ["P", "A", "L"].map(v => /*#__PURE__*/React.createElement("td", {
    key: v,
    style: {
      textAlign: "center"
    }
  }, /*#__PURE__*/React.createElement("input", {
    type: "radio",
    name: "a" + (s.admissionNo || s.id),
    checked: att[s.admissionNo || s.id] === v,
    onChange: () => setAtt(p => ({
      ...p,
      [s.admissionNo || s.id]: v
    }))
  })))))))), (role === "admin" || role === "teacher") && /*#__PURE__*/React.createElement("button", {
    className: "btn btn-primary",
    onClick: save,
    disabled: saving
  }, saving ? "Saving…" : "Save Attendance")));
}
