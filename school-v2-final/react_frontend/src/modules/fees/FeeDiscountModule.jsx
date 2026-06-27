// modules/fees/FeeDiscountModule.jsx
// School ERP — Auto-split from VMPS_ERP_v3_2_Production.html

import React, { useState } from 'react';
import { useApp } from '../../context/AppContext.jsx';
// FIX HIGH-4: removed toast import from globals — toast is received as a prop

// ── SEED DATA (used when window globals are not yet set) ──
var DEFAULT_DISCOUNT_TYPES = [
  { id:'DT001', name:'SC/ST Scholarship',   category:'Government',  active:true },
  { id:'DT002', name:'Staff Ward Concession',category:'Staff',      active:true },
  { id:'DT003', name:'Sibling Discount',     category:'Sibling',    active:true },
  { id:'DT004', name:'Merit Scholarship',    category:'Academic',   active:true },
];
var DEFAULT_DISCOUNT_REQUESTS = [
  { id:'DR001', studentId:'STU001', studentName:'Aryan Sharma', class:'X-A', discountTypeId:'DT004', discountTypeName:'Merit Scholarship', amount:500, appliedBy:'T001', appliedOn:'2025-11-20', status:'pending', comment:'' },
];

// FIX: FG was previously defined INSIDE FeeDiscountModule's function body.
// Same issue as the other forms in this codebase — a recreated function
// reference on every render forces React to unmount/remount the wrapped
// <div> (label + input) on every keystroke, stealing focus immediately
// after the first character typed. Hoisted to module scope to stay stable.
function FG({ label, required, children }) {
  return React.createElement('div', { className: 'form-group' },
    React.createElement('label', { className: 'form-label' }, label, required && React.createElement('span', { style: { color: '#dc2626' } }, ' *')),
    children
  );
}

export function FeeDiscountModule({ toast, role }) {
  // FIX RT-02: duplicate var { api } = useApp() — removed second declaration
  var { api } = useApp();
  // ── INIT GUARDS: seed window globals from defaults if not yet set ──
  if (!window.__DISCOUNT_TYPES)    window.__DISCOUNT_TYPES    = [...DEFAULT_DISCOUNT_TYPES];
  if (!window.__DISCOUNT_REQUESTS) window.__DISCOUNT_REQUESTS = [...DEFAULT_DISCOUNT_REQUESTS];

  const [tab, setTab] = React.useState(role === 'admin' ? 'types' : 'requests');
  const [discountTypes, setDiscountTypes] = React.useState([...window.__DISCOUNT_TYPES]);
  const [requests, setRequests]           = React.useState([...window.__DISCOUNT_REQUESTS]);
  const [filterStatus, setFilterStatus] = React.useState('All');
  const [modal, setModal] = React.useState(null);
  const [form, setForm] = React.useState({});
  const [saving, setSaving] = React.useState(false);
  const [comment, setComment] = React.useState('');

  // ── STUDENT SEARCH STATE ──
  const [allStudents, setAllStudents] = React.useState([]);
  const [studentSearch, setStudentSearch] = React.useState('');
  const [studentSuggestions, setStudentSuggestions] = React.useState([]);
  const [showSuggestions, setShowSuggestions] = React.useState(false);
  const [studentsLoaded, setStudentsLoaded] = React.useState(false);

  // Load students once when modal opens
  async function loadStudents() {
    if (studentsLoaded) return;
    try {
      const r = await api.call('getStudents', {});
      if (r?.success && Array.isArray(r.data)) {
        setAllStudents(r.data.filter(s => s.status !== 'inactive'));
        setStudentsLoaded(true);
      }
    } catch(e) { /* silent — fallback to typing */ }
  }

  // Filter suggestions as user types
  function handleStudentSearch(val) {
    setStudentSearch(val);
    setForm(p => ({ ...p, studentName: val, admissionNo: '', class: '' }));
    if (!val.trim()) { setStudentSuggestions([]); setShowSuggestions(false); return; }
    const q = val.toLowerCase();
    const matches = allStudents.filter(s =>
      s.name?.toLowerCase().includes(q) ||
      String(s.admissionNo ?? '').toLowerCase().includes(q) ||
      s.fatherName?.toLowerCase().includes(q) ||
      String(s.mobile ?? '').includes(q)
    ).slice(0, 8);
    setStudentSuggestions(matches);
    setShowSuggestions(matches.length > 0);
  }

  // When a student is selected from suggestions
  function selectStudent(s) {
    const classLabel = s.class + (s.section ? '-' + s.section : '');
    setStudentSearch(s.name + ' (' + s.admissionNo + ')');
    setForm(p => ({
      ...p,
      studentName: s.name,
      admissionNo: s.admissionNo,
      class: classLabel,
      studentId: s.admissionNo,
    }));
    setStudentSuggestions([]);
    setShowSuggestions(false);
  }

  const syncTypes  = (d) => { window.__DISCOUNT_TYPES    = d; setDiscountTypes(d); };
  const syncReqs   = (r) => { window.__DISCOUNT_REQUESTS = r; setRequests(r); };

  /* ── DISCOUNT TYPE MANAGEMENT (Admin) ── */
  function openNewType() {
    setForm({ id:'', name:'', category:'Academic', active:true });
    setModal('type');
  }
  function openEditType(dt) { setForm({ ...dt }); setModal('type'); }
  function saveType() {
    if (!form.name.trim()) { toast('Enter discount name', 'error'); return; }
    const updated = form.id
      ? discountTypes.map(d => d.id === form.id ? { ...form } : d)
      : [...discountTypes, { ...form, id:'DT' + Date.now() }];
    syncTypes(updated); toast('✅ Discount type saved', 'success'); setModal(null);
  }
  function toggleType(id) {
    const updated = discountTypes.map(d => d.id === id ? { ...d, active: !d.active } : d);
    syncTypes(updated); toast('Updated', 'success');
  }

  /* ── DISCOUNT REQUEST CREATION (Accountant / Principal) ── */
  function openNewRequest() {
    setForm({ studentId:'', studentName:'', admissionNo:'', class:'', discountTypeId:'', valueType:'fixed', value:'',
              effectiveDate:'', expiryDate:'', remarks:'' });
    setStudentSearch('');
    setStudentSuggestions([]);
    setShowSuggestions(false);
    setModal('request');
    loadStudents();
  }
  async function saveRequest() {
    const { studentName, admissionNo, discountTypeId, value, effectiveDate, remarks } = form;
    if (!studentName || !admissionNo) {
      toast('Please search and select a student from the list', 'error'); return;
    }
    if (!discountTypeId || !value || !effectiveDate || !remarks.trim()) {
      toast('All required fields including Remarks must be filled', 'error'); return;
    }
    setSaving(true);
    await api.call('submitDiscountRequest', { ...form, requestedBy: role }).catch(function(){});
    const dt = discountTypes.find(d => d.id === discountTypeId);
    const newReq = {
      id: 'DR' + Date.now(), ...form,
      discountTypeName: dt?.name || '—',
      status: role === 'admin' ? 'approved' : 'pending',
      requestedBy: role === 'admin' ? 'admin' : 'ACC01',
      requestedByName: role === 'admin' ? 'Admin' : 'Rekha Sharma',
      approvedBy: role === 'admin' ? 'admin' : null,
      approvedByName: role === 'admin' ? 'Admin (Override)' : null,
      approvedAt: role === 'admin' ? new Date().toISOString() : null,
      comment: role === 'admin' ? 'Admin direct approval' : null,
      createdAt: new Date().toISOString()
    };
    syncReqs([...requests, newReq]);
    setSaving(false); setModal(null);
    toast(role === 'admin' ? '✅ Discount applied!' : '📤 Discount request submitted for approval', 'success');
  }

  /* ── PRINCIPAL APPROVE / REJECT ── */
  async function handleAction(id, action) {
    if (!comment.trim() && action === 'rejected') { toast('Add a comment before rejecting', 'error'); return; }
    const req = requests.find(r => r.id === id);
    // Call backend to persist approval/rejection and apply discount to ledger
    await api.call('approveDiscountRequest', {
      requestId: id,
      admissionNo: req?.admissionNo,
      action,
      comment: comment || (action === 'approved' ? 'Approved' : ''),
    }).catch(() => {});
    const updated = requests.map(r => r.id === id ? {
      ...r, status: action, approvedBy: role, approvedByName: role === 'principal' ? 'Dr. A.K. Singh' : 'Admin',
      approvedAt: new Date().toISOString(), comment: comment || (action === 'approved' ? 'Approved' : '')
    } : r);
    syncReqs(updated);
    toast(action === 'approved' ? '✅ Discount approved and applied to fee profile!' : '❌ Discount rejected', action === 'approved' ? 'success' : 'warning');
    setComment(''); setModal(null);
  }

  const STATUS_MAP = {
    pending:  { cls:'badge-gold',   label:'⏳ Pending' },
    approved: { cls:'badge-green',  label:'✅ Approved' },
    rejected: { cls:'badge-red',    label:'❌ Rejected' },
  };

  const filteredReqs = requests.filter(r => filterStatus === 'All' || r.status === filterStatus);
  const pendingCount = requests.filter(r => r.status === 'pending').length;
  const activeTypes  = discountTypes.filter(d => d.active);

  const TABS = [
    ...(role === 'admin' ? [{ id:'types', label:'🏷️ Discount Types' }] : []),
    { id:'requests', label:`📋 Requests${pendingCount > 0 ? ` (${pendingCount})` : ''}` },
    { id:'history', label:'📜 History' },
  ];

  return React.createElement('div', null,
    /* Header */
    React.createElement('div', { style:{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:16, flexWrap:'wrap', gap:10 } },
      React.createElement('div', null,
        React.createElement('h2', { style:{ fontSize:20, fontWeight:800 } }, '🎫 Fee Discounts'),
        React.createElement('p', { style:{ fontSize:12, color:'#6b7280', marginTop:2 } }, 'Unified discount management — replaces all scholarship, concession & waiver modules')
      ),
      (role === 'accountant' || role === 'admin') &&
        React.createElement('button', { className:'btn btn-primary btn-sm', onClick:openNewRequest }, '+ New Discount Request')
    ),

    /* Summary cards */
    React.createElement('div', { className:'stats-grid', style:{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(140px,1fr))', gap:12, marginBottom:20 } },
      [
        { l:'Active Types',  v: activeTypes.length,                                icon:'🏷️', c:'#1a56db' },
        { l:'Pending',       v: requests.filter(r=>r.status==='pending').length,   icon:'⏳', c:'#d97706' },
        { l:'Approved',      v: requests.filter(r=>r.status==='approved').length,  icon:'✅', c:'#16a34a' },
        { l:'Total Benefit', v:'₹'+(requests.filter(r=>r.status==='approved'&&r.valueType==='fixed').reduce((s,r)=>s+parseFloat(r.value||0),0)).toLocaleString('en-IN'), icon:'💰', c:'#7c3aed' },
      ].map(st => React.createElement('div', { key:st.l, className:'stat-card', style:{ padding:16 } },
        React.createElement('div', { style:{ fontSize:22 } }, st.icon),
        React.createElement('div', { style:{ fontSize:22, fontWeight:800, color:st.c, marginTop:4 } }, st.v),
        React.createElement('div', { style:{ fontSize:11, color:'#6b7280', marginTop:2 } }, st.l)
      ))
    ),

    /* Tabs */
    React.createElement('div', { className:'tab-bar', style:{ display:'flex', gap:6, marginBottom:18, flexWrap:'wrap' } },
      TABS.map(t => React.createElement('button', { key:t.id, onClick:()=>setTab(t.id),
        style:{ padding:'6px 16px', borderRadius:8, border:'1.5px solid', fontSize:13, cursor:'pointer', fontWeight:600,
          background:tab===t.id?'var(--primary)':'#fff', color:tab===t.id?'#fff':'#374151', borderColor:tab===t.id?'var(--primary)':'#d1d5db' }
      }, t.label))
    ),

    /* ─── TAB: Discount Types ─── */
    tab === 'types' && React.createElement('div', null,
      React.createElement('div', { style:{ display:'flex', justifyContent:'flex-end', marginBottom:12 } },
        React.createElement('button', { className:'btn btn-primary btn-sm', onClick:openNewType }, '+ Create Discount Type')
      ),
      React.createElement('div', { className:'card' },
        React.createElement('div', { className:'table-wrap' },
          React.createElement('table', { className:'table' },
            React.createElement('thead', null, React.createElement('tr', null,
              ['ID','Name','Category','Status','Actions'].map(h => React.createElement('th', { key:h }, h))
            )),
            React.createElement('tbody', null, discountTypes.map(dt =>
              React.createElement('tr', { key:dt.id },
                React.createElement('td', { style:{ fontFamily:'monospace', fontSize:11 } }, dt.id),
                React.createElement('td', { style:{ fontWeight:700 } }, dt.name),
                React.createElement('td', null, React.createElement('span', { className:'badge badge-blue' }, dt.category)),
                React.createElement('td', null, React.createElement('span', { className: dt.active ? 'badge badge-green' : 'badge badge-red' }, dt.active ? '✅ Active' : '🚫 Disabled')),
                React.createElement('td', null,
                  React.createElement('div', { style:{ display:'flex', gap:6 } },
                    React.createElement('button', { className:'btn btn-outline btn-xs', onClick:()=>openEditType(dt) }, '✏️ Edit'),
                    React.createElement('button', { className:'btn btn-xs', style:{ background:dt.active?'#fef2f2':'#f0fdf4', color:dt.active?'#dc2626':'#16a34a', border:'1px solid '+(dt.active?'#fca5a5':'#bbf7d0') }, onClick:()=>toggleType(dt.id) },
                      dt.active ? '🚫 Disable' : '✅ Enable'
                    )
                  )
                )
              )
            ))
          )
        )
      )
    ),

    /* ─── TAB: Requests ─── */
    tab === 'requests' && React.createElement('div', null,
      React.createElement('div', { style:{ display:'flex', gap:8, marginBottom:14, flexWrap:'wrap', alignItems:'center' } },
        ['All','pending','approved','rejected'].map(s =>
          React.createElement('button', { key:s, onClick:()=>setFilterStatus(s),
            style:{ padding:'4px 14px', borderRadius:20, border:'1px solid', fontSize:12, fontWeight:600, cursor:'pointer', textTransform:'capitalize',
              background:filterStatus===s?'var(--primary)':'#fff', color:filterStatus===s?'#fff':'#374151', borderColor:filterStatus===s?'var(--primary)':'#d1d5db' }
          }, s === 'All' ? 'All' : s.charAt(0).toUpperCase()+s.slice(1) + ' (' + requests.filter(r=>r.status===s).length + ')')
        )
      ),
      React.createElement('div', { style:{ display:'flex', flexDirection:'column', gap:12 } },
        filteredReqs.length === 0 && React.createElement('div', { className:'card', style:{ padding:40, textAlign:'center', color:'#9ca3af' } }, 'No requests found'),
        filteredReqs.map(req => {
          const sm = STATUS_MAP[req.status] || STATUS_MAP.pending;
          const isPercent = req.valueType === 'percentage';
          const canAct = (role === 'principal' || role === 'admin') && req.status === 'pending';
          return React.createElement('div', { key:req.id, className:'card', style:{ padding:'16px 18px' } },
            React.createElement('div', { style:{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', flexWrap:'wrap', gap:10 } },
              React.createElement('div', { style:{ flex:1 } },
                React.createElement('div', { style:{ display:'flex', gap:8, alignItems:'center', flexWrap:'wrap', marginBottom:6 } },
                  React.createElement('span', { style:{ fontWeight:800, fontSize:14 } }, req.studentName),
                  React.createElement('span', { className:'badge badge-blue' }, req.class),
                  React.createElement('span', { className:'badge ' + sm.cls }, sm.label)
                ),
                React.createElement('div', { style:{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(180px,1fr))', gap:'4px 16px', marginBottom:8, fontSize:12 } },
                  [
                    ['Discount Type', req.discountTypeName],
                    ['Discount Value', isPercent ? req.value + '%' : '₹' + parseFloat(req.value||0).toLocaleString('en-IN')],
                    ['Effective', req.effectiveDate],
                    ['Expiry', req.expiryDate || '—'],
                    ['Requested By', req.requestedByName],
                    ['Date', req.createdAt ? new Date(req.createdAt).toLocaleDateString('en-IN') : '—'],
                  ].map(([k,v]) => React.createElement('div', { key:k, style:{ display:'flex', gap:4 } },
                    React.createElement('span', { style:{ color:'#9ca3af', minWidth:90 } }, k + ':'),
                    React.createElement('span', { style:{ fontWeight:600, color:'#374151' } }, v)
                  ))
                ),
                React.createElement('div', { style:{ background:'#f8fafc', borderRadius:8, padding:'8px 12px', marginBottom:6, fontSize:12 } },
                  React.createElement('span', { style:{ fontWeight:700, color:'#374151' } }, '📝 Remarks: '),
                  React.createElement('span', { style:{ color:'#6b7280' } }, req.remarks)
                ),
                req.comment && React.createElement('div', { style:{ background: req.status==='approved'?'#f0fdf4':'#fef2f2', borderRadius:8, padding:'8px 12px', fontSize:12 } },
                  React.createElement('span', { style:{ fontWeight:700 } }, req.status==='approved'?'✅ ':'❌ '),
                  React.createElement('span', { style:{ color:'#6b7280' } }, req.comment + ' — ' + (req.approvedByName||''))
                )
              ),
              canAct && React.createElement('div', { style:{ display:'flex', flexDirection:'column', gap:8, minWidth:200 } },
                React.createElement('textarea', { className:'form-input', rows:2, placeholder:'Add comment (required for rejection)…', value:comment, onChange:e=>setComment(e.target.value), style:{ fontSize:12 } }),
                React.createElement('div', { style:{ display:'flex', gap:6 } },
                  React.createElement('button', { className:'btn btn-success btn-sm w-full', onClick:()=>handleAction(req.id,'approved') }, '✅ Approve'),
                  React.createElement('button', { className:'btn btn-sm w-full', style:{ background:'#fef2f2', color:'#dc2626', border:'1px solid #fca5a5' }, onClick:()=>handleAction(req.id,'rejected') }, '❌ Reject')
                )
              )
            )
          );
        })
      )
    ),

    /* ─── TAB: History ─── */
    tab === 'history' && React.createElement('div', null,
      React.createElement('div', { className:'card' },
        React.createElement('div', { className:'table-wrap' },
          React.createElement('table', { className:'table' },
            React.createElement('thead', null, React.createElement('tr', null,
              ['Student','Class','Type','Value','Effective','Expiry','Remarks','Requested By','Approved By','Status'].map(h=>React.createElement('th',{key:h},h))
            )),
            React.createElement('tbody', null, requests.map(r =>
              React.createElement('tr', { key:r.id },
                React.createElement('td', { style:{ fontWeight:700, whiteSpace:'nowrap' } }, r.studentName),
                React.createElement('td', null, r.class),
                React.createElement('td', null, React.createElement('span', { className:'badge badge-blue' }, r.discountTypeName)),
                React.createElement('td', { style:{ fontWeight:700 } }, r.valueType==='percentage' ? r.value+'%' : '₹'+parseFloat(r.value||0).toLocaleString('en-IN')),
                React.createElement('td', { style:{ fontSize:11 } }, r.effectiveDate),
                React.createElement('td', { style:{ fontSize:11, color:'#9ca3af' } }, r.expiryDate||'—'),
                React.createElement('td', { style:{ fontSize:11, maxWidth:180, color:'#6b7280' } }, r.remarks),
                React.createElement('td', { style:{ fontSize:11 } }, r.requestedByName),
                React.createElement('td', { style:{ fontSize:11 } }, r.approvedByName||'—'),
                React.createElement('td', null, React.createElement('span', { className:'badge '+(STATUS_MAP[r.status]?.cls||'badge-gray') }, STATUS_MAP[r.status]?.label||r.status))
              )
            ))
          )
        )
      )
    ),

    /* ─── MODAL: Discount Type ─── */
    modal === 'type' && React.createElement('div', { className:'modal-bg', onClick:()=>setModal(null) },
      React.createElement('div', { className:'modal-box', style:{ maxWidth:440 }, onClick:e=>e.stopPropagation() },
        React.createElement('div', { style:{ display:'flex', justifyContent:'space-between', marginBottom:20 } },
          React.createElement('h3', { style:{ fontWeight:800 } }, form.id ? '✏️ Edit Discount Type' : '➕ New Discount Type'),
          React.createElement('button', { onClick:()=>setModal(null), style:{ background:'none', border:'none', fontSize:22, cursor:'pointer' } }, '×')
        ),
        React.createElement(FG, { label:'Discount Name', required:true },
          React.createElement('input', { className:'form-input', value:form.name||'', onChange:e=>setForm(p=>({...p,name:e.target.value})), placeholder:'e.g. Merit Discount, Staff Child Benefit…' })
        ),
        React.createElement(FG, { label:'Category' },
          React.createElement('select', { className:'form-select', value:form.category||'Academic', onChange:e=>setForm(p=>({...p,category:e.target.value})) },
            ['Academic','Family','Staff','Achievement','Welfare','Payment','Principal','Marketing','Custom'].map(c => React.createElement('option',{key:c},c))
          )
        ),
        React.createElement('div', { style:{ display:'flex', gap:10 } },
          React.createElement('button', { className:'btn btn-primary w-full', onClick:saveType }, '💾 Save'),
          React.createElement('button', { className:'btn btn-outline', onClick:()=>setModal(null) }, 'Cancel')
        )
      )
    ),

    /* ─── MODAL: New Request ─── */
    modal === 'request' && React.createElement('div', { className:'modal-bg', onClick:()=>setModal(null) },
      React.createElement('div', { className:'modal-box', style:{ maxWidth:520 }, onClick:e=>e.stopPropagation() },
        React.createElement('div', { style:{ display:'flex', justifyContent:'space-between', marginBottom:20 } },
          React.createElement('h3', { style:{ fontWeight:800 } }, '➕ New Discount Request'),
          React.createElement('button', { onClick:()=>setModal(null), style:{ background:'none', border:'none', fontSize:22, cursor:'pointer' } }, '×')
        ),
        React.createElement('div', { style:{ background:'#eff6ff', borderRadius:8, padding:'8px 12px', fontSize:12, color:'#1d4ed8', marginBottom:16 } },
          role === 'admin' ? '⚡ Admin request will be auto-approved.' : '📤 This request will go to Principal for approval.'
        ),
        React.createElement('div', { className:'form-grid-2', style:{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 } },
          /* ── Student Search with autocomplete (full width) ── */
          React.createElement('div', { style:{ gridColumn:'1/-1', position:'relative' } },
            React.createElement(FG, { label:'Search Student', required:true },
              React.createElement('input', {
                className: 'form-input',
                value: studentSearch,
                onChange: e => handleStudentSearch(e.target.value),
                onFocus: () => { if (studentSuggestions.length > 0) setShowSuggestions(true); },
                onBlur: () => setTimeout(() => setShowSuggestions(false), 180),
                placeholder: 'Type name, admission no, father name or mobile…',
                autoComplete: 'off',
                style: form.admissionNo ? { borderColor:'#16a34a', background:'#f0fdf4' } : {},
              })
            ),
            /* Dropdown suggestions */
            showSuggestions && React.createElement('div', {
              style:{
                position:'absolute', zIndex:9999, top:'100%', left:0, right:0,
                background:'#fff', border:'1.5px solid #93c5fd', borderRadius:10,
                boxShadow:'0 8px 32px rgba(0,0,0,0.15)', maxHeight:260, overflowY:'auto', marginTop:2
              }
            },
              studentSuggestions.map(s => React.createElement('div', {
                key: s.admissionNo,
                onMouseDown: () => selectStudent(s),
                style:{
                  padding:'10px 14px', cursor:'pointer', borderBottom:'1px solid #f3f4f6',
                  display:'flex', justifyContent:'space-between', alignItems:'center',
                },
                onMouseEnter: e => e.currentTarget.style.background='#eff6ff',
                onMouseLeave: e => e.currentTarget.style.background='',
              },
                React.createElement('div', null,
                  React.createElement('div', { style:{ fontWeight:700, fontSize:13 } }, s.name),
                  React.createElement('div', { style:{ fontSize:11, color:'#6b7280', marginTop:2 } },
                    (s.fatherName ? 'Father: ' + s.fatherName + '  ·  ' : '') + (s.mobile || '')
                  )
                ),
                React.createElement('div', { style:{ textAlign:'right', flexShrink:0, marginLeft:12 } },
                  React.createElement('div', { style:{ fontFamily:'monospace', fontSize:11, color:'#1a56db', fontWeight:700 } }, s.admissionNo),
                  React.createElement('span', { style:{ fontSize:11, background:'#dbeafe', color:'#1e40af', borderRadius:6, padding:'1px 7px', display:'inline-block', marginTop:2 } },
                    'Class ' + s.class + (s.section ? '-' + s.section : '')
                  )
                )
              ))
            ),
            /* Green confirmation row when student is selected */
            form.admissionNo && React.createElement('div', {
              style:{ display:'flex', alignItems:'center', gap:8, marginTop:6, padding:'7px 12px',
                background:'#f0fdf4', border:'1px solid #86efac', borderRadius:8, fontSize:12 }
            },
              React.createElement('span', { style:{ color:'#16a34a', fontWeight:700 } }, '✅'),
              React.createElement('span', { style:{ fontWeight:600, color:'#374151' } }, form.studentName),
              React.createElement('span', { style:{ fontFamily:'monospace', color:'#6b7280' } }, '· ' + form.admissionNo),
              React.createElement('span', { style:{ background:'#dbeafe', color:'#1e40af', borderRadius:6, padding:'1px 7px' } }, form.class),
              React.createElement('button', {
                style:{ marginLeft:'auto', background:'none', border:'none', color:'#dc2626', cursor:'pointer', fontSize:16, lineHeight:1, padding:0 },
                title: 'Clear and search again',
                onClick: () => { setStudentSearch(''); setForm(p=>({...p, studentName:'', admissionNo:'', class:'', studentId:''})); }
              }, '×')
            )
          ),
          /* Class is auto-filled — show as read-only */
          React.createElement(FG, { label:'Class-Section (auto-filled)' },
            React.createElement('input', { className:'form-input', value:form.class||'', readOnly:true,
              style:{ background:'#f9fafb', color: form.class ? '#374151' : '#9ca3af', cursor:'default' },
              placeholder:'Auto-filled when student is selected' })
          ),
          React.createElement(FG, { label:'Discount Type', required:true },
            React.createElement('select', { className:'form-select', value:form.discountTypeId||'', onChange:e=>setForm(p=>({...p,discountTypeId:e.target.value})) },
              React.createElement('option', { value:'' }, 'Select discount type'),
              activeTypes.map(dt => React.createElement('option', { key:dt.id, value:dt.id }, dt.name))
            )
          ),
          React.createElement(FG, { label:'Value Type' },
            React.createElement('select', { className:'form-select', value:form.valueType||'fixed', onChange:e=>setForm(p=>({...p,valueType:e.target.value})) },
              [['fixed','Fixed Amount (₹)'],['percentage','Percentage (%)']].map(([v,l]) => React.createElement('option',{key:v,value:v},l))
            )
          ),
          React.createElement(FG, { label:(form.valueType==='percentage'?'Discount %':'Discount Amount (₹)'), required:true },
            React.createElement('input', { type:'number', className:'form-input', value:form.value||'', onChange:e=>setForm(p=>({...p,value:e.target.value})), placeholder:form.valueType==='percentage'?'e.g. 10':'e.g. 500' })
          ),
          React.createElement(FG, { label:'Effective Date', required:true },
            React.createElement('input', { type:'date', className:'form-input', value:form.effectiveDate||'', onChange:e=>setForm(p=>({...p,effectiveDate:e.target.value})) })
          ),
          React.createElement(FG, { label:'Expiry Date (Optional)' },
            React.createElement('input', { type:'date', className:'form-input', value:form.expiryDate||'', onChange:e=>setForm(p=>({...p,expiryDate:e.target.value})) })
          ),
          React.createElement('div', { style:{ gridColumn:'1/-1' } },
            React.createElement(FG, { label:'Remarks / Reason', required:true },
              React.createElement('textarea', { className:'form-input form-textarea', rows:3,
                placeholder:'Mandatory: Explain the reason for this discount. e.g. "Sibling studying in Class 7-B", "Staff child benefit as per policy", "Principal approved via letter dated…"',
                value:form.remarks||'', onChange:e=>setForm(p=>({...p,remarks:e.target.value})),
                style:{ fontSize:12 }
              })
            )
          )
        ),
        React.createElement('div', { style:{ display:'flex', gap:10 } },
          React.createElement('button', { className:'btn btn-primary w-full', onClick:saveRequest, disabled:saving }, saving?'Submitting…':'📤 Submit Request'),
          React.createElement('button', { className:'btn btn-outline', onClick:()=>setModal(null) }, 'Cancel')
        )
      )
    )
  );
}
