// modules/fees/PaymentCorrectionModule.jsx
// School ERP — Auto-split from VMPS_ERP_v3_2_Production.html

import React, { useState, useEffect } from 'react';
// FIX HIGH-4: removed toast import from globals — toast is received as a prop

// FIX: esc was used on line 125 but never defined — caused ReferenceError crash
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// FIX: FG was previously defined INSIDE PaymentCorrectionModuleFull's
// function body. Even though FG only wraps a label + the children passed
// to it (the actual <input>/<select> are native string tags, which are
// normally stable), FG itself being recreated as a new function reference
// on every render still forces React to unmount and remount the whole
// <div> subtree under it on every keystroke — including the input nested
// inside — which steals focus right after the first character typed.
// Hoisting it to module scope keeps it stable across renders.
function FG({ label, req, children }) {
  return React.createElement('div', { className: 'form-group' },
    React.createElement('label', { className: 'form-label' }, label, req && React.createElement('span', { style: { color: '#dc2626' } }, ' *')),
    children
  );
}

export function PaymentCorrectionModuleFull({ toast, role }) {
  const [tab, setTab] = React.useState('selfcorrect');
  const [entries, setEntries] = React.useState([
    { receiptNo:'RCP001', studentName:'Aryan Sharma', amount:5000, mode:'Cash', timestamp: Date.now()-90000, corrected:false, by:'ACC01' },
    { receiptNo:'RCP002', studentName:'Priya Singh', amount:3500, mode:'Online/UPI', timestamp: Date.now()-180000, corrected:false, by:'ACC01' },
    { receiptNo:'RCP003', studentName:'Rahul Verma', amount:7200, mode:'Cheque', timestamp: Date.now()-25000, corrected:false, by:'ACC01' },
    { receiptNo:'RCP004', studentName:'Neha Gupta', amount:1500, mode:'Cash', timestamp: Date.now()-10000, corrected:false, by:'ACC01' },
  ]);
  const [corrections, setCorrections] = React.useState(() => {
    // ── INIT GUARD: seed window global if not yet populated ──
    if (!window.__CORRECTION_REQUESTS) window.__CORRECTION_REQUESTS = [];
    return [...window.__CORRECTION_REQUESTS];
  });
  const [, tick] = React.useState(0);
  const [editing, setEditing] = React.useState(null);
  const [editForm, setEditForm] = React.useState({});
  const [newReqForm, setNewReqForm] = React.useState({ receiptNo:'', originalAmount:'', correctedAmount:'', originalMode:'Cash', correctedMode:'Cash', reason:'', notes:'' });
  const [modal, setModal] = React.useState(null);
  const [comment, setComment] = React.useState('');

  React.useEffect(() => {
    const t = setInterval(() => tick(n => n+1), 5000);
    return () => clearInterval(t);
  }, []);

  const now = Date.now();
  const syncCorrections = (c) => { window.__CORRECTION_REQUESTS = c; setCorrections(c); };

  /* ── Self-correction (within 2 min) ── */
  function openEdit(entry) {
    const elapsed = (now - entry.timestamp) / 1000;
    if (elapsed > 600) { toast('10-minute self-correction window expired. Use "Request Correction" tab.', 'error'); return; }
    setEditForm({ ...entry });
    setEditing(entry.receiptNo);
    setModal('selfcorrect');
  }
  function saveSelfCorrect() {
    setEntries(p => p.map(e => e.receiptNo === editForm.receiptNo ? { ...editForm, corrected:true } : e));
    toast('✅ Entry corrected (self-correction within window)', 'success');
    setModal(null); setEditing(null);
  }

  /* ── Correction request (after 2 min) ── */
  async function submitCorrectionRequest() {
    const { receiptNo, correctedAmount, reason } = newReqForm;
    if (!receiptNo || !correctedAmount || !reason.trim()) { toast('Fill receipt no, corrected value and reason', 'error'); return; }
    const newReq = { id:'CR'+Date.now(), ...newReqForm,
      originalAmount: parseFloat(newReqForm.originalAmount)||0,
      correctedAmount: parseFloat(newReqForm.correctedAmount)||0,
      status:'pending', requestedBy:role, requestedByName:'Rekha Sharma',
      approvedBy:null, createdAt:Date.now() };
    syncCorrections([...corrections, newReq]);
    toast('📤 Correction request submitted for approval', 'success');
    setNewReqForm({ receiptNo:'', originalAmount:'', correctedAmount:'', originalMode:'Cash', correctedMode:'Cash', reason:'', notes:'' });
    setTab('requests');
  }

  /* ── Approve / Reject corrections (Principal / Admin) ── */
  function handleCorrectionAction(id, action) {
    const updated = corrections.map(c => c.id === id ? {
      ...c, status:action,
      approvedBy: role, approvedByName: role === 'principal' ? 'Dr. A.K. Singh' : 'Admin',
      approvedAt: Date.now(), comment
    } : c);
    syncCorrections(updated);
    toast(action === 'approved' ? '✅ Correction approved — adjustment entry created' : '❌ Correction rejected', action==='approved'?'success':'warning');
    setComment(''); setModal(null);
  }

  const pendingCount = corrections.filter(c => c.status === 'pending').length;

  const TABS = [
    { id:'selfcorrect',  label:'⏱️ Self-Correction (2 min)' },
    { id:'newrequest',   label:'📤 Request Correction' },
    { id:'requests',     label:`🔍 Correction Requests${pendingCount > 0 ? ` (${pendingCount})` : ''}` },
    { id:'auditlog',     label:'🔐 Audit Log' },
  ];

  return React.createElement('div', null,
    React.createElement('div', { style:{ marginBottom:16 } },
      React.createElement('h2', { style:{ fontSize:20, fontWeight:800 } }, '🔧 Payment Correction'),
      React.createElement('p', { style:{ fontSize:12, color:'#6b7280', marginTop:2 } }, 'Self-correct within 10 minutes · After 10 min, submit a request for Principal/Admin approval · All changes are audited')
    ),
    React.createElement('div', { className:'tab-bar', style:{ display:'flex', gap:6, marginBottom:20, flexWrap:'wrap' } },
      TABS.map(t => React.createElement('button', { key:t.id, onClick:()=>setTab(t.id),
        style:{ padding:'6px 16px', borderRadius:8, border:'1.5px solid', fontSize:13, cursor:'pointer', fontWeight:600,
          background:tab===t.id?'var(--primary)':'#fff', color:tab===t.id?'#fff':'#374151', borderColor:tab===t.id?'var(--primary)':'#d1d5db' }
      }, t.label))
    ),

    /* ─── SELF-CORRECT TAB ─── */
    tab === 'selfcorrect' && React.createElement('div', null,
      React.createElement('div', { style:{ background:'#fffbeb', border:'1px solid #fde68a', borderRadius:8, padding:'10px 16px', marginBottom:16, fontSize:13, color:'#92400e' } },
        '⏱️ You can directly correct your own transactions for up to 10 minutes after recording. Green = editable, Red = locked (use Request Correction).'
      ),
      React.createElement('div', { className:'card' },
        React.createElement('div', { className:'table-wrap' },
          React.createElement('table', { className:'table' },
            React.createElement('thead', null, React.createElement('tr', null,
              ['Receipt','Student','Amount','Mode','Recorded At','Time Left','Status','Action'].map(h=>React.createElement('th',{key:h},h))
            )),
            React.createElement('tbody', null, entries.map(entry => {
              const elapsed = (Date.now() - entry.timestamp) / 1000;
              const remaining = Math.max(0, 600 - elapsed);
              const canEdit = remaining > 0 && !entry.corrected;
              const mins = Math.floor(remaining/60), secs = Math.floor(remaining%60);
              return React.createElement('tr', { key:entry.receiptNo, style:{ background: canEdit ? '#f0fdf4' : '#fafafa' } },
                React.createElement('td', { style:{ fontFamily:'monospace', fontSize:11, fontWeight:700 } }, entry.receiptNo),
                React.createElement('td', { style:{ fontWeight:600 } }, entry.studentName),
                React.createElement('td', { style:{ fontWeight:700, color:'#16a34a' } }, '₹'+entry.amount.toLocaleString('en-IN')),
                React.createElement('td', null, entry.mode),
                React.createElement('td', { style:{ fontSize:11, color:'#6b7280' } }, new Date(entry.timestamp).toLocaleTimeString('en-IN')),
                React.createElement('td', null, canEdit
                  ? React.createElement('span', { style:{ fontFamily:'monospace', fontWeight:700, color: remaining<30?'#dc2626':'#d97706', fontSize:13 } }, `${mins}:${esc(String(secs).padStart(2,'0'))}`)
                  : React.createElement('span', { style:{ fontSize:11, color:'#9ca3af' } }, 'Expired')
                ),
                React.createElement('td', null,
                  entry.corrected ? React.createElement('span', { className:'badge badge-blue' }, '✏️ Corrected')
                  : canEdit ? React.createElement('span', { className:'badge badge-green' }, '✅ Open')
                  : React.createElement('span', { className:'badge badge-red' }, '🔒 Locked')
                ),
                React.createElement('td', null, canEdit
                  ? React.createElement('button', { className:'btn btn-success btn-xs', onClick:()=>openEdit(entry) }, '✏️ Correct')
                  : React.createElement('button', { className:'btn btn-xs', style:{ background:'#eff6ff', color:'#1d4ed8', border:'1px solid #bfdbfe' }, onClick:()=>setTab('newrequest') }, '📤 Request')
                )
              );
            }))
          )
        )
      )
    ),

    /* ─── NEW REQUEST TAB ─── */
    tab === 'newrequest' && React.createElement('div', null,
      React.createElement('div', { style:{ background:'#eff6ff', border:'1px solid #bfdbfe', borderRadius:8, padding:'10px 16px', marginBottom:16, fontSize:13, color:'#1d4ed8' } },
        '📤 Use this form when the 10-minute self-correction window has passed. The request will be reviewed by Principal/Admin. The original transaction is never deleted — an adjustment entry is created upon approval.'
      ),
      React.createElement('div', { className:'card', style:{ padding:20 } },
        React.createElement('div', { style:{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:14 } },
          React.createElement(FG, { label:'Receipt / Transaction No', req:true },
            React.createElement('input', { className:'form-input', value:newReqForm.receiptNo, onChange:e=>setNewReqForm(p=>({...p,receiptNo:e.target.value})), placeholder:'e.g. RCP001' })
          ),
          React.createElement('div', null), // spacer
          React.createElement(FG, { label:'Original Amount (₹)', req:true },
            React.createElement('input', { type:'number', className:'form-input', value:newReqForm.originalAmount, onChange:e=>setNewReqForm(p=>({...p,originalAmount:e.target.value})), placeholder:'Original recorded amount' })
          ),
          React.createElement(FG, { label:'Correct Amount (₹)', req:true },
            React.createElement('input', { type:'number', className:'form-input', value:newReqForm.correctedAmount, onChange:e=>setNewReqForm(p=>({...p,correctedAmount:e.target.value})), placeholder:'What it should be' })
          ),
          React.createElement(FG, { label:'Original Payment Mode' },
            React.createElement('select', { className:'form-select', value:newReqForm.originalMode, onChange:e=>setNewReqForm(p=>({...p,originalMode:e.target.value})) },
              ['Cash','Online/UPI','Cheque','DD','Bank Transfer'].map(m=>React.createElement('option',{key:m},m))
            )
          ),
          React.createElement(FG, { label:'Correct Payment Mode' },
            React.createElement('select', { className:'form-select', value:newReqForm.correctedMode, onChange:e=>setNewReqForm(p=>({...p,correctedMode:e.target.value})) },
              ['Cash','Online/UPI','Cheque','DD','Bank Transfer'].map(m=>React.createElement('option',{key:m},m))
            )
          ),
          React.createElement('div', { style:{ gridColumn:'1/-1' } },
            React.createElement(FG, { label:'Reason for Correction', req:true },
              React.createElement('input', { className:'form-input', value:newReqForm.reason, onChange:e=>setNewReqForm(p=>({...p,reason:e.target.value})), placeholder:'Brief reason (e.g. Wrong amount entered during rush hour)' })
            )
          ),
          React.createElement('div', { style:{ gridColumn:'1/-1' } },
            React.createElement(FG, { label:'Supporting Notes' },
              React.createElement('textarea', { className:'form-input form-textarea', rows:3, value:newReqForm.notes, onChange:e=>setNewReqForm(p=>({...p,notes:e.target.value})), placeholder:'Optional: UPI ref no, student receipt photo, any other evidence…', style:{ fontSize:12 } })
            )
          )
        ),
        React.createElement('div', { style:{ background:'#fffbeb', borderRadius:8, padding:'8px 12px', fontSize:12, color:'#92400e', marginBottom:14 } },
          '⚠️ Original transaction will be preserved. Upon approval, an adjustment entry will be created and the ledger will be updated. This action is permanently logged.'
        ),
        React.createElement('button', { className:'btn btn-primary', onClick:submitCorrectionRequest }, '📤 Submit Correction Request')
      )
    ),

    /* ─── REQUESTS TAB ─── */
    tab === 'requests' && React.createElement('div', null,
      corrections.length === 0 && React.createElement('div', { className:'card', style:{ padding:40, textAlign:'center', color:'#9ca3af' } }, 'No correction requests yet'),
      React.createElement('div', { style:{ display:'flex', flexDirection:'column', gap:12 } },
        corrections.map(req => {
          const canAct = (role === 'principal' || role === 'admin') && req.status === 'pending';
          const st = req.status === 'approved' ? { cls:'badge-green', label:'✅ Approved' } : req.status === 'rejected' ? { cls:'badge-red', label:'❌ Rejected' } : { cls:'badge-gold', label:'⏳ Pending' };
          return React.createElement('div', { key:req.id, className:'card', style:{ padding:'16px 18px' } },
            React.createElement('div', { style:{ display:'flex', justifyContent:'space-between', flexWrap:'wrap', gap:10 } },
              React.createElement('div', { style:{ flex:1 } },
                React.createElement('div', { style:{ display:'flex', gap:8, alignItems:'center', marginBottom:8 } },
                  React.createElement('span', { style:{ fontFamily:'monospace', fontSize:12, fontWeight:800 } }, req.receiptNo),
                  React.createElement('span', { style:{ fontWeight:700 } }, req.studentName || '—'),
                  React.createElement('span', { className:'badge '+st.cls }, st.label)
                ),
                React.createElement('div', { style:{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(200px,1fr))', gap:'4px 16px', fontSize:12, marginBottom:8 } },
                  [
                    ['Original Amount', '₹'+(req.originalAmount||0).toLocaleString('en-IN')],
                    ['Corrected Amount', '₹'+(req.correctedAmount||0).toLocaleString('en-IN')],
                    ['Original Mode', req.originalMode],
                    ['New Mode', req.correctedMode],
                    ['Requested By', req.requestedByName],
                  ].map(([k,v]) => React.createElement('div', { key:k, style:{ display:'flex', gap:4 } },
                    React.createElement('span', { style:{ color:'#9ca3af', minWidth:100 } }, k+':'),
                    React.createElement('span', { style:{ fontWeight:700 } }, v)
                  ))
                ),
                React.createElement('div', { style:{ background:'#f8fafc', borderRadius:8, padding:'8px 12px', fontSize:12, marginBottom:4 } },
                  React.createElement('b', null, 'Reason: '), req.reason
                ),
                req.notes && React.createElement('div', { style:{ fontSize:11, color:'#9ca3af' } }, 'Notes: ' + req.notes),
                req.comment && React.createElement('div', { style:{ background: req.status==='approved'?'#f0fdf4':'#fef2f2', borderRadius:8, padding:'6px 10px', fontSize:12, marginTop:6 } },
                  React.createElement('b', null, req.status==='approved'?'✅ ':'❌ '), req.comment + (req.approvedByName?' — '+req.approvedByName:'')
                )
              ),
              canAct && React.createElement('div', { style:{ display:'flex', flexDirection:'column', gap:8, minWidth:200 } },
                React.createElement('textarea', { className:'form-input', rows:2, placeholder:'Comment (required to reject)…', value:comment, onChange:e=>setComment(e.target.value), style:{ fontSize:12 } }),
                React.createElement('div', { style:{ display:'flex', gap:6 } },
                  React.createElement('button', { className:'btn btn-success btn-sm w-full', onClick:()=>handleCorrectionAction(req.id,'approved') }, '✅ Approve'),
                  React.createElement('button', { className:'btn btn-sm w-full', style:{ background:'#fef2f2', color:'#dc2626', border:'1px solid #fca5a5' }, onClick:()=>handleCorrectionAction(req.id,'rejected') }, '❌ Reject')
                )
              )
            )
          );
        })
      )
    ),

    /* ─── AUDIT LOG TAB ─── */
    tab === 'auditlog' && React.createElement('div', null,
      React.createElement('div', { className:'card' },
        React.createElement('div', { className:'table-wrap' },
          React.createElement('table', { className:'table' },
            React.createElement('thead', null, React.createElement('tr', null,
              ['Receipt','Student','Orig Amount','Corr Amount','Orig Mode','New Mode','Reason','Requested By','Approved By','Status','Time'].map(h=>React.createElement('th',{key:h},h))
            )),
            React.createElement('tbody', null, corrections.map(c =>
              React.createElement('tr', { key:c.id },
                React.createElement('td', { style:{ fontFamily:'monospace', fontSize:11 } }, c.receiptNo),
                React.createElement('td', { style:{ fontWeight:700 } }, c.studentName||'—'),
                React.createElement('td', { style:{ textDecoration:'line-through', color:'#9ca3af' } }, '₹'+(c.originalAmount||0).toLocaleString('en-IN')),
                React.createElement('td', { style:{ fontWeight:700, color:'#16a34a' } }, '₹'+(c.correctedAmount||0).toLocaleString('en-IN')),
                React.createElement('td', null, c.originalMode),
                React.createElement('td', null, c.correctedMode),
                React.createElement('td', { style:{ fontSize:11, maxWidth:160, color:'#6b7280' } }, c.reason),
                React.createElement('td', { style:{ fontSize:11 } }, c.requestedByName),
                React.createElement('td', { style:{ fontSize:11 } }, c.approvedByName||'—'),
                React.createElement('td', null, React.createElement('span', { className:'badge '+(c.status==='approved'?'badge-green':c.status==='rejected'?'badge-red':'badge-gold') }, c.status)),
                React.createElement('td', { style:{ fontSize:11, color:'#9ca3af' } }, c.createdAt ? new Date(c.createdAt).toLocaleString('en-IN',{dateStyle:'short',timeStyle:'short'}) : '—')
              )
            )),
            corrections.length === 0 && React.createElement('tr', null, React.createElement('td', { colSpan:11, style:{ textAlign:'center', padding:30, color:'#9ca3af' } }, 'No audit records yet'))
          )
        )
      )
    ),

    /* ─── MODAL: Self-Correct Entry ─── */
    modal === 'selfcorrect' && React.createElement('div', { className:'modal-bg', onClick:()=>setModal(null) },
      React.createElement('div', { className:'modal-box', onClick:e=>e.stopPropagation() },
        React.createElement('div', { style:{ display:'flex', justifyContent:'space-between', marginBottom:20 } },
          React.createElement('h3', { style:{ fontWeight:800 } }, '✏️ Self-Correct — ' + editForm.receiptNo),
          React.createElement('button', { onClick:()=>setModal(null), style:{ background:'none', border:'none', fontSize:22, cursor:'pointer' } }, '×')
        ),
        React.createElement('div', { style:{ background:'#f0fdf4', border:'1px solid #86efac', borderRadius:8, padding:'8px 12px', fontSize:12, color:'#15803d', marginBottom:16 } },
          '✅ Within 10-minute self-correction window — no approval needed. This correction will be logged.'
        ),
        React.createElement(FG, { label:'Amount (₹)' },
          React.createElement('input', { type:'number', className:'form-input', value:editForm.amount, onChange:e=>setEditForm(p=>({...p,amount:parseFloat(e.target.value)||0})) })
        ),
        React.createElement(FG, { label:'Payment Mode' },
          React.createElement('select', { className:'form-select', value:editForm.mode, onChange:e=>setEditForm(p=>({...p,mode:e.target.value})) },
            ['Cash','Online/UPI','Cheque','DD','Bank Transfer'].map(m=>React.createElement('option',{key:m},m))
          )
        ),
        React.createElement('div', { style:{ display:'flex', gap:10 } },
          React.createElement('button', { className:'btn btn-primary w-full', onClick:saveSelfCorrect }, '💾 Save Correction'),
          React.createElement('button', { className:'btn btn-outline', onClick:()=>setModal(null) }, 'Cancel')
        )
      )
    )
  );
}

export const PAYMENT_CORRECTIONS = {}; // receiptNo -> { timestamp, data }

export function PaymentCorrectionModule_deprecated({ toast }) {
  const [entries, setEntries] = useState([
    { receiptNo:'RCP001', student:'Aryan Sharma', amount:5000, mode:'Cash', timestamp: Date.now() - 90000, corrected:false },
    { receiptNo:'RCP002', student:'Priya Singh', amount:3500, mode:'Online/UPI', timestamp: Date.now() - 180000, corrected:false },
    { receiptNo:'RCP003', student:'Rahul Verma', amount:7200, mode:'Cheque', timestamp: Date.now() - 30000, corrected:false }
  ]);
  const [, forceUpdate] = useState(0);
  const [editing, setEditing] = useState(null);
  const [editForm, setEditForm] = useState({});

  useEffect(() => {
    const t = setInterval(() => forceUpdate(n=>n+1), 10000);
    return () => clearInterval(t);
  }, []);

  const now = Date.now();

  function openEdit(entry) {
    const elapsed = (now - entry.timestamp) / 1000;
    if (elapsed > 600) { toast('Correction window (2 min) expired. Requires supervisor approval.', 'error'); return; }
    setEditForm({ ...entry });
    setEditing(entry.receiptNo);
  }

  function saveEdit() {
    setEntries(p => p.map(e => e.receiptNo === editForm.receiptNo ? { ...editForm, corrected:true } : e));
    toast('✅ Payment corrected for ' + editForm.receiptNo, 'success');
    setEditing(null);
  }

  return React.createElement('div', null,
    React.createElement('h2', { style:{ fontSize:20, fontWeight:800, marginBottom:8 } }, '🔧 Payment Correction'),
    React.createElement('div', { style:{ background:'#fffbeb', border:'1px solid #fde68a', borderRadius:8, padding:'10px 14px', marginBottom:16, fontSize:13, color:'#92400e' } },
      '⏱️ Accountants can correct any payment entry within 10 minutes of recording. After that, supervisor approval is required.'
    ),
    React.createElement('div', { className:'card' },
      React.createElement('table', { className:'table' },
        React.createElement('thead', null, React.createElement('tr', null,
          ['Receipt No','Student','Amount','Mode','Recorded','Time Left','Status','Action'].map(h=>React.createElement('th',{key:h},h))
        )),
        React.createElement('tbody', null, entries.map(entry => {
          const elapsed = (Date.now() - entry.timestamp) / 1000;
          const remaining = Math.max(0, 600 - elapsed);
          const canEdit = remaining > 0 && !entry.corrected;
          const mins = Math.floor(remaining / 60), secs = Math.floor(remaining % 60);
          return React.createElement('tr', { key:entry.receiptNo },
            React.createElement('td', { style:{ fontFamily:'monospace', fontSize:11 } }, entry.receiptNo),
            React.createElement('td', { style:{ fontWeight:600 } }, entry.student),
            React.createElement('td', { style:{ fontWeight:700, color:'#16a34a' } }, '₹' + entry.amount.toLocaleString('en-IN')),
            React.createElement('td', null, entry.mode),
            React.createElement('td', { style:{ fontSize:11, color:'#6b7280' } }, new Date(entry.timestamp).toLocaleTimeString('en-IN')),
            React.createElement('td', null,
              canEdit
                ? React.createElement('span', { style:{ fontSize:12, fontWeight:700, color: remaining < 30 ? '#dc2626' : '#d97706' } }, mins + ':' + String(secs).padStart(2,'0') + ' left')
                : React.createElement('span', { style:{ fontSize:11, color:'#9ca3af' } }, 'Expired')
            ),
            React.createElement('td', null, entry.corrected ? React.createElement('span', { className:'badge badge-blue' }, '✏️ Corrected') : React.createElement('span', { className:'badge badge-green' }, '✅ Original')),
            React.createElement('td', null,
              canEdit
                ? React.createElement('button', { className:'btn btn-outline btn-xs', onClick:()=>openEdit(entry) }, '✏️ Correct')
                : React.createElement('button', { className:'btn btn-xs', style:{ background:'#f3f4f6', color:'#9ca3af', border:'1px solid #e5e7eb' }, onClick:()=>toast('Correction window expired. Contact supervisor.','warning') }, '🔒 Locked')
            )
          );
        }))
      )
    ),
    editing && React.createElement('div', { className:'modal-bg', onClick:()=>setEditing(null) },
      React.createElement('div', { className:'modal-box', onClick:e=>e.stopPropagation() },
        React.createElement('h3', { style:{ fontWeight:800, marginBottom:16 } }, '✏️ Correct Payment — ' + editForm.receiptNo),
        React.createElement('div', { style:{ background:'#fffbeb', borderRadius:8, padding:'8px 12px', marginBottom:14, fontSize:12, color:'#92400e' } }, '⚠️ You are correcting a recent entry. This will be logged.'),
        React.createElement('div', { className:'form-group' },
          React.createElement('label', { className:'form-label' }, 'Amount (₹)'),
          React.createElement('input', { type:'number', className:'form-input', value:editForm.amount, onChange:e=>setEditForm(p=>({...p,amount:parseFloat(e.target.value)||0})) })
        ),
        React.createElement('div', { className:'form-group' },
          React.createElement('label', { className:'form-label' }, 'Payment Mode'),
          React.createElement('select', { className:'form-select', value:editForm.mode, onChange:e=>setEditForm(p=>({...p,mode:e.target.value})) },
            ['Cash','Online/UPI','Cheque','DD','Bank Transfer'].map(m => React.createElement('option', { key:m }, m))
          )
        ),
        React.createElement('div', { style:{ display:'flex', gap:10 } },
          React.createElement('button', { className:'btn btn-primary w-full', onClick:saveEdit }, '💾 Save Correction'),
          React.createElement('button', { className:'btn btn-outline', onClick:()=>setEditing(null) }, 'Cancel')
        )
      )
    )
  );
}
