// modules/teachers/TeacherLeaveModule.jsx
// School ERP — Auto-split from VMPS_ERP_v3_2_Production.html

import React, { useState } from 'react';
import { useApp } from '../../context/AppContext.jsx';

export const LEAVE_TYPES = ['Casual Leave','Sick Leave','Earned Leave','Maternity Leave','Special Leave','Half Day'];

var _leaveRequests = [
  { id:'L001', teacherId:'T001', teacherName:'Mrs. Sunita Yadav', type:'Sick Leave', from:'2025-11-10', to:'2025-11-12', days:3, reason:'Fever and doctor advised rest', status:'approved', approvedBy:'principal', comment:'Get well soon', appliedOn:'2025-11-09' },
  { id:'L002', teacherId:'T002', teacherName:'Mr. Rajesh Kumar', type:'Casual Leave', from:'2025-12-05', to:'2025-12-05', days:1, reason:'Personal work', status:'pending', approvedBy:'', comment:'', appliedOn:'2025-12-04' },
  { id:'L003', teacherId:'T003', teacherName:'Mrs. Priyanka Sharma', type:'Earned Leave', from:'2025-12-20', to:'2025-12-24', days:5, reason:'Family vacation during winter break', status:'pending', approvedBy:'', comment:'', appliedOn:'2025-12-10' },
];

export function TeacherLeaveModule({ toast, role, userId }) {
  var { api } = useApp();
  // ── INIT GUARD: seed window global from local data if not yet populated ──
  if (!window.__LEAVE_REQUESTS) window.__LEAVE_REQUESTS = [..._leaveRequests];
  var [leaves, setLeaves] = React.useState([...window.__LEAVE_REQUESTS]);
  var [modal, setModal] = React.useState(null);
  var [form, setForm] = React.useState({ type:'Casual Leave', from:'', to:'', reason:'' });
  var [comment, setComment] = React.useState('');
  var [saving, setSaving] = React.useState(false);
  var [filterStatus, setFilterStatus] = React.useState('All');

  var isTeacher = role === 'teacher';
  var canApprove = role === 'principal' || role === 'admin';

  // Load leaves from API on mount; fall back to mock
  React.useEffect(function() {
    var params = isTeacher ? { userId: userId || 'T001' } : {};
    api.call('getLeaveRequests', params).then(function(r) {
      if (r && r.success && Array.isArray(r.data) && r.data.length > 0) {
        setLeaves(r.data);
        window.__LEAVE_REQUESTS = r.data;
      }
    }).catch(function() {});
  }, [userId, isTeacher]);

  var myLeaves = isTeacher ? leaves.filter(function(l){ return l.teacherId === (userId||'T001'); }) : leaves;
  var filtered = filterStatus === 'All' ? myLeaves : myLeaves.filter(function(l){ return l.status === filterStatus; });
  var pendingCount = leaves.filter(function(l){ return l.status === 'pending'; }).length;

  function sync(d) { window.__LEAVE_REQUESTS = d; setLeaves(d); }

  function calcDays(from, to) {
    if (!from || !to) return 0;
    var d = (new Date(to) - new Date(from)) / 86400000 + 1;
    return Math.max(1, d);
  }

  async function applyLeave() {
    if (!form.from || !form.to || !form.reason.trim()) { toast('Fill all fields', 'error'); return; }
    if (new Date(form.to) < new Date(form.from)) { toast('End date must be after start date', 'error'); return; }
    setSaving(true);
    await api.call('applyLeave', { ...form, appliedBy: window.__SESSION_USER || 'teacher' }).catch(function(){});
    var newLeave = {
      id: 'L'+Date.now(), teacherId: userId||'T001', teacherName: 'Mrs. Sunita Yadav',
      type: form.type, from: form.from, to: form.to, days: calcDays(form.from, form.to),
      reason: form.reason, status: 'pending', approvedBy: '', comment: '', appliedOn: new Date().toISOString().slice(0,10)
    };
    sync([...leaves, newLeave]);
    setSaving(false); setModal(null);
    toast('📤 Leave request submitted for approval', 'success');
    setForm({ type:'Casual Leave', from:'', to:'', reason:'' });
  }

  function handleAction(id, action) {
    var updated = leaves.map(function(l) {
      return l.id === id ? Object.assign({}, l, { status: action, approvedBy: role, comment: comment, actionDate: new Date().toISOString().slice(0,10) }) : l;
    });
    sync(updated);
    toast(action === 'approved' ? '✅ Leave approved' : '❌ Leave rejected', action==='approved'?'success':'warning');
    setComment('');
  }

  var STATUS = { pending:{cls:'badge-gold',l:'⏳ Pending'}, approved:{cls:'badge-green',l:'✅ Approved'}, rejected:{cls:'badge-red',l:'❌ Rejected'} };

  return React.createElement('div', null,
    React.createElement('div', { style:{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:20, flexWrap:'wrap', gap:10 } },
      React.createElement('div', null,
        React.createElement('h2', { style:{ fontSize:20, fontWeight:800 } }, '🏖️ Leave Management'),
        React.createElement('p', { style:{ fontSize:12, color:'#6b7280', marginTop:2 } }, isTeacher ? 'Apply for leave and track your applications' : 'Review and approve teacher leave requests')
      ),
      React.createElement('div', { style:{ display:'flex', gap:8, flexWrap:'wrap', alignItems:'center' } },
        canApprove && pendingCount > 0 && React.createElement('span', { className:'badge badge-gold' }, pendingCount + ' pending'),
        isTeacher && React.createElement('button', { className:'btn btn-primary btn-sm', onClick:function(){ setModal('apply'); } }, '+ Apply for Leave')
      )
    ),
    /* Summary cards */
    React.createElement('div', { style:{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(130px,1fr))', gap:12, marginBottom:20 } },
      [['Pending','⏳',leaves.filter(function(l){return l.status==='pending';}).length,'#d97706'],
       ['Approved','✅',leaves.filter(function(l){return l.status==='approved';}).length,'#16a34a'],
       ['Rejected','❌',leaves.filter(function(l){return l.status==='rejected';}).length,'#dc2626']
      ].map(function(st) {
        return React.createElement('div', { key:st[0], className:'stat-card', style:{ padding:16, textAlign:'center' } },
          React.createElement('div', { style:{ fontSize:20 } }, st[1]),
          React.createElement('div', { style:{ fontSize:22, fontWeight:800, color:st[3], marginTop:4 } }, st[2]),
          React.createElement('div', { style:{ fontSize:11, color:'#9ca3af' } }, st[0])
        );
      })
    ),
    /* Filter */
    React.createElement('div', { style:{ display:'flex', gap:6, marginBottom:14, flexWrap:'wrap' } },
      ['All','pending','approved','rejected'].map(function(s) {
        return React.createElement('button', { key:s, onClick:function(){ setFilterStatus(s); },
          style:{ padding:'4px 14px', borderRadius:20, border:'1px solid', fontSize:12, fontWeight:600, cursor:'pointer', textTransform:'capitalize',
            background:filterStatus===s?'var(--primary)':'#fff', color:filterStatus===s?'#fff':'#374151', borderColor:filterStatus===s?'var(--primary)':'#d1d5db' }
        }, s === 'All' ? 'All' : s.charAt(0).toUpperCase() + s.slice(1));
      })
    ),
    /* Leave cards */
    React.createElement('div', { style:{ display:'flex', flexDirection:'column', gap:10 } },
      filtered.length === 0 && React.createElement('div', { className:'card', style:{ padding:40, textAlign:'center', color:'#9ca3af' } }, 'No leave requests'),
      filtered.map(function(leave) {
        var sm = STATUS[leave.status]||STATUS.pending;
        var canAct = canApprove && leave.status === 'pending';
        return React.createElement('div', { key:leave.id, className:'card', style:{ padding:'14px 18px' } },
          React.createElement('div', { style:{ display:'flex', justifyContent:'space-between', flexWrap:'wrap', gap:10 } },
            React.createElement('div', { style:{ flex:1 } },
              React.createElement('div', { style:{ display:'flex', gap:8, alignItems:'center', flexWrap:'wrap', marginBottom:6 } },
                React.createElement('span', { style:{ fontWeight:800, fontSize:14 } }, leave.teacherName),
                React.createElement('span', { className:'badge badge-blue' }, leave.type),
                React.createElement('span', { className:'badge '+sm.cls }, sm.l)
              ),
              React.createElement('div', { style:{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(160px,1fr))', gap:'3px 16px', fontSize:12, marginBottom:6 } },
                [['Dates', leave.from + ' to ' + leave.to],['Days', leave.days + ' day' + (leave.days>1?'s':'')],['Applied On', leave.appliedOn]].map(function(r) {
                  return React.createElement('div', { key:r[0], style:{ display:'flex', gap:4 } },
                    React.createElement('span', { style:{ color:'#9ca3af', minWidth:70 } }, r[0]+':'),
                    React.createElement('span', { style:{ fontWeight:600 } }, r[1])
                  );
                })
              ),
              React.createElement('div', { style:{ background:'#f8fafc', borderRadius:6, padding:'6px 10px', fontSize:12, color:'#6b7280' } }, '📝 ', leave.reason),
              leave.comment && React.createElement('div', { style:{ background: leave.status==='approved'?'#f0fdf4':'#fef2f2', borderRadius:6, padding:'5px 10px', fontSize:12, marginTop:4 } },
                React.createElement('b', null, leave.status==='approved'?'✅ ':'❌ '), leave.comment + (leave.approvedBy?' — '+leave.approvedBy:'')
              )
            ),
            canAct && React.createElement('div', { style:{ display:'flex', flexDirection:'column', gap:6, minWidth:180 } },
              React.createElement('textarea', { className:'form-input', rows:2, placeholder:'Comment (optional for approve, required for reject)…', value:comment, onChange:function(e){ setComment(e.target.value); }, style:{ fontSize:12 } }),
              React.createElement('div', { style:{ display:'flex', gap:6 } },
                React.createElement('button', { className:'btn btn-success btn-sm w-full', onClick:function(){ handleAction(leave.id,'approved'); } }, '✅ Approve'),
                React.createElement('button', { className:'btn btn-sm w-full', style:{ background:'#fef2f2', color:'#dc2626', border:'1px solid #fca5a5' }, onClick:function(){ if(!comment.trim()){toast('Add comment','error');return;} handleAction(leave.id,'rejected'); } }, '❌ Reject')
              )
            )
          )
        );
      })
    ),
    /* Apply modal */
    modal === 'apply' && React.createElement('div', { className:'modal-bg', onClick:function(){ setModal(null); } },
      React.createElement('div', { className:'modal-box', style:{ maxWidth:440 }, onClick:function(e){ e.stopPropagation(); } },
        React.createElement('div', { style:{ display:'flex', justifyContent:'space-between', marginBottom:20 } },
          React.createElement('h3', { style:{ fontWeight:800 } }, '🏖️ Apply for Leave'),
          React.createElement('button', { onClick:function(){ setModal(null); }, style:{ background:'none', border:'none', fontSize:22, cursor:'pointer' } }, '×')
        ),
        React.createElement('div', { className:'form-group' },
          React.createElement('label', { className:'form-label' }, 'Leave Type'),
          React.createElement('select', { className:'form-select', value:form.type, onChange:function(e){ setForm(function(p){ return Object.assign({},p,{type:e.target.value}); }); } },
            LEAVE_TYPES.map(function(t){ return React.createElement('option', { key:t }, t); })
          )
        ),
        React.createElement('div', { className:'form-grid-2', style:{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 } },
          React.createElement('div', { className:'form-group' },
            React.createElement('label', { className:'form-label' }, 'From Date *'),
            React.createElement('input', { type:'date', className:'form-input', value:form.from, onChange:function(e){ setForm(function(p){ return Object.assign({},p,{from:e.target.value}); }); } })
          ),
          React.createElement('div', { className:'form-group' },
            React.createElement('label', { className:'form-label' }, 'To Date *'),
            React.createElement('input', { type:'date', className:'form-input', value:form.to, onChange:function(e){ setForm(function(p){ return Object.assign({},p,{to:e.target.value}); }); } })
          )
        ),
        form.from && form.to && React.createElement('div', { style:{ background:'#eff6ff', borderRadius:6, padding:'6px 12px', fontSize:12, color:'#1d4ed8', marginBottom:10 } },
          '📅 Total days: ' + calcDays(form.from, form.to)
        ),
        React.createElement('div', { className:'form-group' },
          React.createElement('label', { className:'form-label' }, 'Reason *'),
          React.createElement('textarea', { className:'form-input form-textarea', rows:3, value:form.reason, onChange:function(e){ setForm(function(p){ return Object.assign({},p,{reason:e.target.value}); }); }, placeholder:'Reason for leave application…' })
        ),
        React.createElement('div', { style:{ display:'flex', gap:10 } },
          React.createElement('button', { className:'btn btn-primary w-full', onClick:applyLeave, disabled:saving }, saving?'Submitting…':'📤 Submit Application'),
          React.createElement('button', { className:'btn btn-outline', onClick:function(){ setModal(null); } }, 'Cancel')
        )
      )
    )
  );
}
