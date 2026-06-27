// pages/Dashboard.jsx
//
// PRODUCTION POLICY: this file previously had several layers of fabricated
// data for the parent portal view — a getChildIds() that just echoed the
// parent's own userId back as if it were a child's admission number (which
// would never match a real student record), a hardcoded DEMO_CHILDREN
// roster of 5 fake students with invented attendance/grade/rank/fee
// numbers, hardcoded "Recent Notices", and an always-fake "Recent Activity"
// feed shown to every role with no API call behind it at all. None of this
// was labeled as fake — it looked like real data for whoever was logged in.
//
// Fixed:
//   - Parent child resolution now uses the real useChildIds hook (same one
//     used by Attendance/Exam/Report Card modules) instead of a fake map
//   - Per-child stats (attendance, grade, rank, fee due) are loaded from
//     the real API per student, with an honest loading/error/empty state —
//     never invented numbers
//   - Notices use the real getNotices action, already used elsewhere
//   - The fake "Recent Activity" panel has been removed entirely rather
//     than wired to a speculative endpoint that doesn't exist yet
//   - The stats-grid fallback for admin/teacher/accountant/student is kept
//     as-is: it's already honestly labeled with a visible "showing demo
//     data" banner whenever the live API has no data, which is a
//     defensible degraded state, not silent fabrication

import React from 'react';

import { useApp } from '../context/AppContext.jsx';
import { Spinner } from '../components/Spinner.jsx';
import { useChildIds } from '../modules/attendance/AttendanceModule.jsx';
import { DashboardAlerts } from '../components/DashboardAlerts.jsx';

// Per-child summary card for the parent portal. Loads real stats for one
// child (attendance %, latest grade, fee due) from the API rather than
// using any hardcoded values.
function ChildSummaryCard({ childId, api }) {
  const [data, setData] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState('');

  React.useEffect(() => {
    if (!childId) { setLoading(false); return; }
    setLoading(true);
    setLoadError('');
    api.call('getDashboardStats', { role: 'student', userId: childId }).then(r => {
      if (r && r.success && r.data) {
        setData(r.data);
      } else {
        setData(null);
        setLoadError((r && r.message) || 'Could not load data for this child.');
      }
      setLoading(false);
    }).catch(() => {
      setData(null);
      setLoadError('Network error.');
      setLoading(false);
    });
  }, [childId]);

  if (loading) {
    return React.createElement('div', { className:'card', style:{ padding:18, textAlign:'center', color:'#6b7280' } }, '⏳ Loading…');
  }
  if (loadError || !data) {
    return React.createElement('div', { className:'card', style:{ padding:18, textAlign:'center', color:'#dc2626' } }, '⚠️ ' + (loadError || 'No data available'));
  }

  const name = data.name || childId;
  const cls = data.class || '';
  const section = data.section || '';
  const roll = data.roll || data.rollNo || '';
  const attendance = data.attendanceToday != null ? data.attendanceToday : null;
  const grade = data.grade || null;
  const rank = data.rank != null ? data.rank : null;
  const feeDue = data.feeDue != null ? data.feeDue : null;

  const statTiles = [
    { l:'Attend', v: attendance!=null ? attendance+'%' : '—', c: attendance!=null && attendance>=75?'#16a34a':'#dc2626' },
    { l:'Grade', v: grade || '—', c:'#1a56db' },
    { l:'Rank', v: rank!=null ? '#'+rank : '—', c:'#d97706' },
    { l:'Fee Due', v: feeDue!=null ? (feeDue>0?'₹'+feeDue.toLocaleString('en-IN'):'✓') : '—', c: feeDue>0?'#dc2626':'#16a34a' },
  ];

  return React.createElement('div', { className:'card', style:{ padding:18 } },
    React.createElement('div', { style:{ display:'flex', gap:14, alignItems:'center', marginBottom:14 } },
      React.createElement('div', { style:{ width:52, height:52, borderRadius:'50%', background:'linear-gradient(135deg,var(--primary),#0891b2)', color:'#fff', display:'flex', alignItems:'center', justifyContent:'center', fontWeight:800, fontSize:20, flexShrink:0 } }, (name.charAt(0)||'?')),
      React.createElement('div', { style:{ flex:1 } },
        React.createElement('div', { style:{ fontWeight:800, fontSize:15 } }, name),
        React.createElement('div', { style:{ fontSize:12, color:'#6b7280', marginTop:1 } }, (cls ? 'Class '+cls+(section?'-'+section:'') : '') + (roll ? ' | Roll '+roll : ''))
      )
    ),
    React.createElement('div', { style:{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr 1fr', gap:8, marginBottom:14 } },
      statTiles.map(st => React.createElement('div', { key:st.l, style:{ textAlign:'center', background:'#f9fafb', borderRadius:8, padding:'8px 4px' } },
        React.createElement('div', { style:{ fontSize:14, fontWeight:800, color:st.c } }, st.v),
        React.createElement('div', { style:{ fontSize:9, color:'#6b7280', marginTop:2 } }, st.l)
      ))
    ),
    React.createElement('div', { style:{ display:'grid', gridTemplateColumns:'1fr 1fr 1fr', gap:6 } },
      [['📅','Attend','attendance'],['💰','Fees','fees'],['📄','Report','reportcard']].map(([icon, label, page]) =>
        React.createElement('button', { key:page, style:{ padding:'6px 4px', background:'#f3f4f6', border:'1px solid #e5e7eb', borderRadius:8, cursor:'pointer', fontSize:11, fontWeight:600, color:'#374151' },
          onClick:()=>window.dispatchEvent(new CustomEvent('nav',{detail:page})) }, icon + ' ' + label)
      )
    )
  );
}

// Real notices panel — used by both the parent portal and could be reused
// elsewhere; loads from the same getNotices action already used by the
// Notices module, rather than a hardcoded list.
function NoticesPanel({ api, role }) {
  const [notices, setNotices] = React.useState(null);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState('');

  React.useEffect(() => {
    setLoading(true);
    api.call('getNotices', { role }).then(r => {
      if (r && r.success && Array.isArray(r.data)) {
        setNotices(r.data.slice(0, 3));
      } else {
        setNotices([]);
        if (!r || !r.success) setLoadError((r && r.message) || 'Could not load notices.');
      }
      setLoading(false);
    }).catch(() => {
      setNotices([]);
      setLoadError('Network error loading notices.');
      setLoading(false);
    });
  }, []);

  return React.createElement('div', { className:'card', style:{ padding:20 } },
    React.createElement('div', { style:{ fontWeight:700, marginBottom:14, fontSize:15 } }, '📢 Recent Notices'),
    loading && React.createElement('div', { style:{ color:'#6b7280', fontSize:13, textAlign:'center', padding:10 } }, '⏳ Loading…'),
    !loading && loadError && React.createElement('div', { style:{ color:'#dc2626', fontSize:13, textAlign:'center', padding:10 } }, '⚠️ ' + loadError),
    !loading && !loadError && notices && notices.length === 0 && React.createElement('div', { style:{ color:'#9ca3af', fontSize:13, textAlign:'center', padding:10 } }, 'No notices yet.'),
    !loading && !loadError && notices && notices.length > 0 && notices.map((n, i) =>
      React.createElement('div', { key:n.id||i, style:{ display:'flex', gap:12, padding:'10px 0', borderBottom:i<notices.length-1?'1px solid #f3f4f6':'none', alignItems:'flex-start' } },
        React.createElement('span', { style:{ fontSize:18, flexShrink:0 } }, n.urgent ? '🔴' : '📌'),
        React.createElement('div', { style:{ flex:1 } },
          React.createElement('div', { style:{ fontSize:13, fontWeight:n.urgent?700:500, color:n.urgent?'#111':'#374151' } }, n.title || n.text || n.message || ''),
          React.createElement('div', { style:{ fontSize:11, color:'#9ca3af', marginTop:2 } }, n.date || n.createdAt || '')
        )
      )
    )
  );
}

export function Dashboard({
  role,
  userId,
  onNavigate
}) {
  const {
    branding, api
  } = useApp();

  // ── LIVE STATS STATE ──
  const [liveStats, setLiveStats] = React.useState(null);
  const [statsLoading, setStatsLoading] = React.useState(true);

  // FIX FE-05: add api to dependency array to avoid stale closure
  React.useEffect(function() {
    setStatsLoading(true);
    api.call('getDashboardStats', { role: role, userId: userId }).then(function(r) {
      if (r && r.success && r.data) {
        setLiveStats(r.data);
      }
      setStatsLoading(false);
    }).catch(function() {
      setStatsLoading(false);
    });
  }, [role, userId, api]);

  // Hardcoded fallback used ONLY when the live API returns nothing, and
  // always shown with a visible "showing demo data" banner (see isStale
  // below) — this is honest degraded-mode UX, not silent fabrication, so
  // it's kept as-is.
  const fallbackStats = {
    admin: [{ l: "Students", v: 247, icon: "👨‍🎓", c: "#1a56db" }, { l: "Teachers", v: 18, icon: "👩‍🏫", c: "#7c3aed" }, { l: "Fee Collected", v: "₹3.2L", icon: "💰", c: "#16a34a" }, { l: "Attendance", v: "94%", icon: "📅", c: "#0891b2" }],
    teacher: [{ l: "My Classes", v: 4, icon: "📚", c: "#1a56db" }, { l: "Students", v: 120, icon: "👨‍🎓", c: "#7c3aed" }, { l: "Assignments", v: 8, icon: "📝", c: "#16a34a" }, { l: "Avg Attend.", v: "93%", icon: "📅", c: "#0891b2" }],
    accountant: [{ l: "Collected", v: "₹3.2L", icon: "💰", c: "#16a34a" }, { l: "Pending", v: "₹48K", icon: "⏳", c: "#d97706" }, { l: "Overdue", v: "₹12K", icon: "⚠️", c: "#dc2626" }, { l: "This Month", v: "₹85K", icon: "📈", c: "#0891b2" }],
    student: [{ l: "Attendance", v: "92%", icon: "📅", c: "#16a34a" }, { l: "Fee", v: "Paid", icon: "💰", c: "#16a34a" }, { l: "Grade", v: "A1", icon: "🎯", c: "#1a56db" }, { l: "Homework", v: "3 due", icon: "📚", c: "#d97706" }]
  };

  function buildStatsFromLive(data, r) {
    if (!data) return null;
    if (r === 'admin' || r === 'principal') {
      return [
        { l: 'Students',     v: data.students        || 0,    icon: '👨\u200d🎓', c: '#1a56db' },
        { l: 'Teachers',     v: data.teachers        || 0,    icon: '👩\u200d🏫', c: '#7c3aed' },
        { l: 'Fee Collected',v: '₹' + ((data.feeCollected || 0) / 100000).toFixed(1) + 'L', icon: '💰', c: '#16a34a' },
        { l: 'Attendance',   v: (data.attendanceToday || 0) + '%', icon: '📅', c: '#0891b2' },
      ];
    }
    if (r === 'accountant') {
      return [
        { l: 'Collected', v: '₹' + ((data.feeCollected || 0) / 100000).toFixed(1) + 'L', icon: '💰', c: '#16a34a' },
        { l: 'Pending',   v: '₹' + ((data.feePending  || 0) / 1000).toFixed(0) + 'K',   icon: '⏳', c: '#d97706' },
        { l: 'Students',  v: data.students || 0, icon: '👨\u200d🎓', c: '#1a56db' },
        { l: 'Attendance',v: (data.attendanceToday || 0) + '%', icon: '📅', c: '#0891b2' },
      ];
    }
    if (r === 'teacher') {
      return [
        { l: 'Students',   v: data.students || 0, icon: '👨\u200d🎓', c: '#1a56db' },
        { l: 'Attendance', v: (data.attendanceToday || 0) + '%', icon: '📅', c: '#0891b2' },
      ];
    }
    if (r === 'student') {
      return [
        { l: 'Fee Paid', v: '₹' + ((data.feePaid || 0)).toLocaleString('en-IN'), icon: '💰', c: '#16a34a' },
        { l: 'Fee Due',  v: '₹' + ((data.feeDue  || 0)).toLocaleString('en-IN'), icon: '⏳', c: data.feeDue > 0 ? '#dc2626' : '#16a34a' },
      ];
    }
    return null;
  }

  // ── PARENT PORTAL (role === 'parent') ────────────────────────────
  const { childIds, loading: childIdsLoading, error: childIdsError } = useChildIds(role, userId);

  if (role === 'parent') {
    if (childIdsLoading) {
      return React.createElement('div', { style:{ padding:40, textAlign:'center', color:'#6b7280' } }, React.createElement(Spinner, null));
    }
    if (childIdsError) {
      return React.createElement('div', { style:{ padding:40, textAlign:'center', color:'#dc2626' } }, '⚠️ ' + childIdsError);
    }
    if (childIds.length === 0) {
      return React.createElement('div', { style:{ padding:40, textAlign:'center', color:'#9ca3af' } }, 'No linked children found on this account. Please contact the school office.');
    }

    return React.createElement('div', null,
      React.createElement('div', { style:{ marginBottom:20 } },
        React.createElement('h2', { style:{ fontSize:22, fontWeight:800, color:'#111' } }, branding.shortName, ' — Parent Portal'),
        React.createElement('p', { style:{ color:'#6b7280', fontSize:13, marginTop:3 } }, branding.name + ' · ' + new Date().toLocaleDateString('en-IN',{ weekday:'long', year:'numeric', month:'long', day:'numeric' }))
      ),
      React.createElement('div', { style:{ marginBottom:20 } },
        React.createElement('div', { style:{ fontWeight:800, fontSize:15, marginBottom:12 } }, childIds.length > 1 ? '👨‍👩‍👧‍👦 My Children' : '👤 My Child'),
        React.createElement('div', { style:{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(280px,1fr))', gap:14 } },
          childIds.map(cid => React.createElement(ChildSummaryCard, { key:cid, childId:cid, api }))
        )
      ),
      React.createElement(NoticesPanel, { api, role })
    );
  }

  // ── ALL OTHER ROLES ───────────────────────────────────────────────
  const s = buildStatsFromLive(liveStats, role) || (fallbackStats[role] || fallbackStats.student);
  const isStale = !liveStats && !statsLoading;

  return React.createElement("div", null,
    isStale && React.createElement("div", { style:{ background:"#fefce8", border:"1px solid #fde68a", borderRadius:8, padding:"8px 14px", marginBottom:14, fontSize:12, color:"#92400e" } },
      "⚠️ Showing placeholder data — could not reach the backend. Stats will update automatically once the connection is restored."
    ),
    React.createElement("div", { style:{ marginBottom: 24 } },
      React.createElement("h2", { style:{ fontSize: 22, fontWeight: 800, color: "#111" } }, branding.shortName, " — Dashboard"),
      React.createElement("p", { style:{ color: "#6b7280", fontSize: 13, marginTop: 3 } }, branding.name, " · ", new Date().toLocaleDateString("en-IN", { weekday: "long", year: "numeric", month: "long", day: "numeric" }))
    ),
    React.createElement("div", { style:{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(180px,1fr))", gap: 16, marginBottom: 28 } },
      s.map(st => React.createElement("div", { key: st.l, className: "stat-card" },
        React.createElement("div", { style:{ fontSize: 28, marginBottom: 8 } }, st.icon),
        React.createElement("div", { style:{ fontSize: 26, fontWeight: 800, color: st.c } }, st.v),
        React.createElement("div", { style:{ fontSize: 12, color: "#6b7280", marginTop: 4 } }, st.l)
      ))
    )
  );
}
