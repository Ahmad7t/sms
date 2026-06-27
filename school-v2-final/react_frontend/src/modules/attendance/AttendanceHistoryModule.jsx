import { Pagination } from '../../components/Pagination.jsx';
// modules/attendance/AttendanceHistoryModule.jsx
import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext.jsx';
import { CLASSES } from '../../utils/constants.js';

function MonthBar({ month, data }) {
  const pct = data.total > 0 ? Math.round((data.present + data.late * 0.5) / data.total * 100) : 0;
  const color = pct >= 75 ? '#16a34a' : pct >= 50 ? '#d97706' : '#dc2626';
  const [mName] = (month || '').split('-').reverse();
  const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const label = months[parseInt(month?.split('-')[1] || 1) - 1] + ' ' + (month?.split('-')[0] || '');
  return React.createElement('div', { style:{ marginBottom:8 } },
    React.createElement('div', { style:{ display:'flex', justifyContent:'space-between', fontSize:12, marginBottom:3 } },
      React.createElement('span', { style:{ fontWeight:600 } }, label),
      React.createElement('span', { style:{ color, fontWeight:700 } }, `${pct}% (P:${data.present} A:${data.absent}${data.late?` L:${data.late}`:''}/${data.total})`)
    ),
    React.createElement('div', { style:{ height:8, background:'#e5e7eb', borderRadius:4, overflow:'hidden' } },
      React.createElement('div', { style:{ height:'100%', width:pct+'%', background:color, borderRadius:4, transition:'width .4s' } })
    )
  );
}

export function AttendanceHistoryModule({ toast, role }) {
  const { api } = useApp();
  const [mode, setMode]         = useState(role === 'student' || role === 'parent' ? 'own' : 'class');
  const [studentId, setStudentId] = useState('');
  const [classFilter, setClassFilter] = useState('');
  const [from, setFrom]         = useState(() => {
    const d = new Date(); d.setMonth(d.getMonth() - 3); return d.toISOString().slice(0,10);
  });
  const [to, setTo]             = useState(() => new Date().toISOString().slice(0,10));
  const [histPage, setHistPage] = useState(1);
  const HIST_PAGE_SIZE = 50;
  const [data, setData]         = useState(null);
  const [loading, setLoading]   = useState(false);
  const [admInput, setAdmInput] = useState('');

  // For student/parent: auto-load own attendance on mount
  useEffect(() => {
    if (role === 'student' || role === 'parent') loadOwn();
  }, []);

  async function loadOwn() {
    setLoading(true); setData(null);
    const payload = { from, to };
    // For student/parent the backend will filter by their linked student automatically
    if (role === 'student' || role === 'parent') payload.studentId = 'self'; // backend reads from session
    const r = await api.call('getAttendanceHistory', payload);
    setLoading(false);
    if (!r?.success) { toast(r?.message || 'Failed to load', 'error'); return; }
    setData(r.data);
  }

  async function loadClass() {
    if (!classFilter) { toast('Select a class', 'error'); return; }
    setLoading(true); setData(null);
    const r = await api.call('getAttendanceHistory', { class: classFilter, from, to });
    setLoading(false);
    if (!r?.success) { toast(r?.message || 'Failed to load', 'error'); return; }
    setData(r.data);
  }

  async function loadStudent() {
    if (!admInput.trim()) { toast('Enter Admission No', 'error'); return; }
    setLoading(true); setData(null);
    const r = await api.call('getAttendanceHistory', { studentId: admInput.trim(), from, to });
    setLoading(false);
    if (!r?.success) { toast(r?.message || 'Failed to load', 'error'); return; }
    setData(r.data);
  }

  const canViewClass   = ['admin','principal','teacher'].includes(role);
  const canViewStudent = ['admin','principal'].includes(role);

  const summary = data?.summary;
  const byMonth = data?.byMonth || {};
  const records = data?.records || [];
  const pct     = summary?.percentage || 0;
  const statusColor = s => s === 'P' ? '#16a34a' : s === 'A' ? '#dc2626' : s === 'L' ? '#d97706' : '#9ca3af';
  const statusLabel = s => s === 'P' ? 'Present' : s === 'A' ? 'Absent' : s === 'L' ? 'Late' : s;

  return React.createElement('div', null,
    React.createElement('h2', { style:{ fontSize:20, fontWeight:800, marginBottom:20 } }, '📅 Attendance History'),

    // Mode tabs
    React.createElement('div', { style:{ display:'flex', gap:8, marginBottom:20, flexWrap:'wrap' } },
      (role === 'student' || role === 'parent') && Tab('My Attendance', 'own', mode, setMode),
      canViewClass && Tab('Class History', 'class', mode, setMode),
      canViewStudent && Tab('Student Lookup', 'student', mode, setMode)
    ),

    // Date range
    React.createElement('div', { style:{ display:'flex', gap:10, marginBottom:16, flexWrap:'wrap', alignItems:'center' } },
      React.createElement('label', { style:{ fontSize:13, fontWeight:600 } }, 'From:'),
      React.createElement('input', { type:'date', className:'form-input', style:{ width:145 }, value:from, onChange:e=>setFrom(e.target.value) }),
      React.createElement('label', { style:{ fontSize:13, fontWeight:600 } }, 'To:'),
      React.createElement('input', { type:'date', className:'form-input', style:{ width:145 }, value:to, onChange:e=>setTo(e.target.value) }),

      // Mode-specific inputs
      mode === 'own' &&
        React.createElement('button', { className:'btn btn-primary btn-sm', onClick:loadOwn, disabled:loading }, loading ? '⏳' : '🔍 Load'),

      mode === 'class' && React.createElement(React.Fragment, null,
        React.createElement('select', { className:'form-input', style:{ width:130 }, value:classFilter, onChange:e=>setClassFilter(e.target.value) },
          React.createElement('option', { value:'' }, 'Select Class'),
          CLASSES.map(c => React.createElement('option',{key:c},c))
        ),
        React.createElement('button', { className:'btn btn-primary btn-sm', onClick:loadClass, disabled:loading||!classFilter }, loading ? '⏳' : '🔍 Load')
      ),

      mode === 'student' && React.createElement(React.Fragment, null,
        React.createElement('input', { className:'form-input', placeholder:'Admission No (e.g. ADM20240001)', value:admInput, onChange:e=>setAdmInput(e.target.value), style:{ width:220 } }),
        React.createElement('button', { className:'btn btn-primary btn-sm', onClick:loadStudent, disabled:loading||!admInput.trim() }, loading ? '⏳' : '🔍 Load')
      )
    ),

    // Results
    loading && React.createElement('div', { style:{ textAlign:'center', padding:40, color:'#9ca3af' } }, '⏳ Loading attendance data…'),

    !loading && data && React.createElement('div', null,
      // Summary cards
      React.createElement('div', { style:{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(130px,1fr))', gap:12, marginBottom:20 } },
        SummaryCard('Total Days', summary.total, '#1a56db', '📅'),
        SummaryCard('Present', summary.present, '#16a34a', '✅'),
        SummaryCard('Absent', summary.absent, '#dc2626', '❌'),
        summary.late > 0 && SummaryCard('Late', summary.late, '#d97706', '⏰'),
        React.createElement('div', { style:{ background: pct>=75?'#f0fdf4':pct>=50?'#fffbeb':'#fef2f2', border:`1px solid ${pct>=75?'#bbf7d0':pct>=50?'#fde68a':'#fecaca'}`, borderRadius:10, padding:14, textAlign:'center' } },
          React.createElement('div', { style:{ fontSize:26, fontWeight:800, color:pct>=75?'#15803d':pct>=50?'#92400e':'#b91c1c' } }, pct + '%'),
          React.createElement('div', { style:{ fontSize:11, color:'#6b7280', marginTop:2 } }, 'Attendance'),
          pct < 75 && React.createElement('div', { style:{ fontSize:10, color:'#dc2626', marginTop:4, fontWeight:600 } }, '⚠️ Below 75%')
        )
      ),

      // Monthly breakdown
      Object.keys(byMonth).length > 0 && React.createElement('div', { className:'card', style:{ padding:16, marginBottom:20 } },
        React.createElement('div', { style:{ fontWeight:700, fontSize:14, marginBottom:12 } }, '📊 Month-wise Breakdown'),
        Object.keys(byMonth).sort().map(m => React.createElement(MonthBar, { key:m, month:m, data:byMonth[m] }))
      ),

      // Day-by-day records
      records.length > 0 && React.createElement('div', { className:'card' },
        React.createElement('div', { style:{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'12px 16px', borderBottom:'1px solid #e5e7eb' } },
          React.createElement('div', { style:{ fontWeight:700, fontSize:14 } }, '📋 Day-by-day Records'),
          React.createElement('span', { style:{ fontSize:12, color:'#6b7280' } }, `${records.length} records`)
        ),
        React.createElement('div', { className:'table-wrap' },
          React.createElement('table', { className:'table' },
            React.createElement('thead', null, React.createElement('tr', null,
              ['Date','Class','Status',...(mode==='class'?['Student ID']:[]),'Marked By'].map(h=>React.createElement('th',{key:h},h))
            )),
            React.createElement('tbody', null,
              (function() {
                var sorted = [...records].sort((a,b)=>String(b.date).localeCompare(String(a.date)));
                var total  = sorted.length;
                var pages  = Math.max(1, Math.ceil(total / HIST_PAGE_SIZE));
                var paged  = sorted.slice((histPage-1)*HIST_PAGE_SIZE, histPage*HIST_PAGE_SIZE);
                return [
                  ...paged.map((r,i) =>
                React.createElement('tr', { key:i },
                  React.createElement('td', null, r.date),
                  React.createElement('td', null, r.class + (r.section?'-'+r.section:'')),
                  React.createElement('td', null,
                    React.createElement('span', { style:{ display:'inline-block', padding:'2px 8px', borderRadius:20, fontSize:11, fontWeight:700, background: statusColor(r.status)+'22', color: statusColor(r.status) } },
                      statusLabel(r.status))
                  ),
                  ...(mode==='class' ? [React.createElement('td',{key:'sid',style:{fontFamily:'monospace',fontSize:11}},r.studentId)] : []),
                  React.createElement('td', { style:{ fontSize:11, color:'#6b7280' } }, r.markedBy || '—')
                )
              )
            )
          )
        ),
        records.length > 200 && React.createElement('div', { style:{ padding:'8px 16px', textAlign:'center', fontSize:12, color:'#9ca3af' } },
          `Showing 200 of ${records.length} records. Narrow date range to see more.`)
      )
    ),

    !loading && !data && React.createElement('div', { style:{ textAlign:'center', padding:60, color:'#9ca3af' } },
      React.createElement('div', { style:{ fontSize:40, marginBottom:12 } }, '📅'),
      React.createElement('div', null, 'Select date range and click Load to view attendance history')
    )
  );
}

function Tab(label, val, current, setMode) {
  return React.createElement('button', {
    className: `btn btn-sm ${current === val ? 'btn-primary' : 'btn-outline'}`,
    onClick: () => setMode(val)
  }, label);
}

function SummaryCard(label, value, color, icon) {
  return React.createElement('div', { style:{ background:'#f9fafb', border:`1px solid ${color}33`, borderRadius:10, padding:14, textAlign:'center' } },
    React.createElement('div', { style:{ fontSize:20 } }, icon),
    React.createElement('div', { style:{ fontSize:22, fontWeight:800, color, marginTop:4 } }, value ?? 0),
    React.createElement('div', { style:{ fontSize:11, color:'#6b7280', marginTop:2 } }, label)
  );
}
