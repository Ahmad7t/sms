// modules/students/StudentDocumentsModule.jsx
// School ERP — Auto-split from VMPS_ERP_v3_2_Production.html

import React, { useState, useRef, useEffect } from 'react';
import { useApp } from '../../context/AppContext.jsx';

export var DOC_TYPES = ['Aadhaar Card','Birth Certificate','Previous Marksheet','Transfer Certificate','Character Certificate','Caste Certificate','Income Certificate','Passport Photo','Other'];

export function StudentDocumentsModule({ toast, role }) {
  const { api } = useApp();
  // ── INIT GUARD: seed window global if not yet populated ──
  if (!window.__STUDENT_DOCS) window.__STUDENT_DOCS = {};
  var [search, setSearch] = React.useState('');
  var [selStudent, setSelStudent] = React.useState(null);
  var [docs, setDocs] = React.useState([]);
  var [modal, setModal] = React.useState(null);
  var [form, setForm] = React.useState({ type:'Aadhaar Card', note:'' });
  var [fileName, setFileName] = React.useState('');
  var fileRef = React.useRef(null);
  var [students, setStudents] = React.useState([]);
  var [studentsLoading, setStudentsLoading] = React.useState(true);

  React.useEffect(function() {
    api.call('getStudents', {}).then(function(r) {
      if (r && r.success && Array.isArray(r.data)) setStudents(r.data);
      else { setStudents([]); toast && toast((r && r.message) || 'Failed to load students', 'error'); }
      setStudentsLoading(false);
    }).catch(function() { setStudents([]); setStudentsLoading(false); toast && toast('Network error loading students', 'error'); });
  }, []);

  var filtered = students.filter(function(s) {
    var q = search.toLowerCase();
    return !q || s.name.toLowerCase().includes(q) || (s.admissionNo||'').toLowerCase().includes(q);
  });

  function openStudent(stu) {
    setSelStudent(stu);
    setDocs([...(window.__STUDENT_DOCS[stu.id] || [])]);
  }

  function uploadDoc() {
    if (!fileName) { toast('Select a file', 'error'); return; }
    var newDoc = {
      id: 'D'+Date.now(), type: form.type, filename: fileName, note: form.note,
      uploadedOn: new Date().toISOString().slice(0,10), uploadedBy: role, size: '—'
    };
    var updated = [...docs, newDoc];
    window.__STUDENT_DOCS[selStudent.id] = updated;
    setDocs(updated);
    setModal(null); setFileName(''); setForm({ type:'Aadhaar Card', note:'' });
    if (fileRef.current) fileRef.current.value = '';
    // FIX: be explicit that this storage is local-only (resets on reload /
    // does not sync across devices) — there is no document-upload backend
    // endpoint wired up yet, so this must not be presented as permanently saved.
    toast('✅ Document recorded locally for ' + selStudent.name + ' (not yet synced to server)', 'success');
  }

  function removeDoc(id) {
    var updated = docs.filter(function(d){ return d.id !== id; });
    window.__STUDENT_DOCS[selStudent.id] = updated;
    setDocs(updated);
    toast('Document removed', 'warning');
  }

  if (selStudent) return React.createElement('div', null,
    React.createElement('div', { style:{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:16, flexWrap:'wrap', gap:10 } },
      React.createElement('div', { style:{ display:'flex', gap:10, alignItems:'center' } },
        React.createElement('button', { className:'btn btn-outline btn-sm', onClick:function(){ setSelStudent(null); } }, '← Back'),
        React.createElement('div', null,
          React.createElement('h2', { style:{ fontSize:18, fontWeight:800 } }, '📁 ' + selStudent.name + ' — Documents'),
          React.createElement('div', { style:{ fontSize:12, color:'#6b7280' } }, 'Class ' + selStudent.class + (selStudent.section?'-'+selStudent.section:'') + ' · ' + (selStudent.admissionNo||selStudent.id))
        )
      ),
      (role === 'admin' || role === 'principal') && React.createElement('button', { className:'btn btn-primary btn-sm', onClick:function(){ setModal('upload'); } }, '+ Upload Document')
    ),
    docs.length === 0 && React.createElement('div', { className:'card', style:{ padding:40, textAlign:'center', color:'#9ca3af' } },
      React.createElement('div', { style:{ fontSize:40, marginBottom:8 } }, '📁'),
      React.createElement('div', null, 'No documents uploaded for this student yet.')
    ),
    docs.length > 0 && React.createElement('div', { className:'card' },
      React.createElement('div', { className:'table-wrap' },
        React.createElement('table', { className:'table' },
          React.createElement('thead', null, React.createElement('tr', null,
            ['Document Type','File Name','Uploaded On','By','Size','Note','Action'].map(function(h){ return React.createElement('th',{key:h},h); })
          )),
          React.createElement('tbody', null, docs.map(function(doc) {
            return React.createElement('tr', { key:doc.id },
              React.createElement('td', null, React.createElement('span', { className:'badge badge-blue' }, doc.type)),
              React.createElement('td', { style:{ fontFamily:'monospace', fontSize:11 } }, doc.filename),
              React.createElement('td', { style:{ fontSize:11, color:'#6b7280' } }, doc.uploadedOn),
              React.createElement('td', { style:{ fontSize:11 } }, doc.uploadedBy),
              React.createElement('td', { style:{ fontSize:11, color:'#9ca3af' } }, doc.size),
              React.createElement('td', { style:{ fontSize:11, color:'#6b7280', maxWidth:150 } }, doc.note||'—'),
              React.createElement('td', null,
                React.createElement('div', { style:{ display:'flex', gap:4 } },
                  React.createElement('button', { className:'btn btn-xs', style:{ background:'#eff6ff', color:'#1d4ed8', border:'1px solid #bfdbfe' } }, '👁 View'),
                  (role==='admin'||role==='principal') && React.createElement('button', { className:'btn btn-xs', style:{ background:'#fef2f2', color:'#dc2626', border:'1px solid #fca5a5' }, onClick:function(){ removeDoc(doc.id); } }, '🗑')
                )
              )
            );
          }))
        )
      )
    ),
    modal === 'upload' && React.createElement('div', { className:'modal-bg', onClick:function(){ setModal(null); } },
      React.createElement('div', { className:'modal-box', style:{ maxWidth:400 }, onClick:function(e){ e.stopPropagation(); } },
        React.createElement('div', { style:{ display:'flex', justifyContent:'space-between', marginBottom:16 } },
          React.createElement('h3', { style:{ fontWeight:800 } }, '📎 Upload Document'),
          React.createElement('button', { onClick:function(){ setModal(null); }, style:{ background:'none', border:'none', fontSize:22, cursor:'pointer' } }, '×')
        ),
        React.createElement('div', { className:'form-group' },
          React.createElement('label', { className:'form-label' }, 'Document Type'),
          React.createElement('select', { className:'form-select', value:form.type, onChange:function(e){ setForm(function(p){ return Object.assign({},p,{type:e.target.value}); }); } },
            DOC_TYPES.map(function(t){ return React.createElement('option',{key:t},t); })
          )
        ),
        React.createElement('div', { className:'form-group' },
          React.createElement('label', { className:'form-label' }, 'File'),
          React.createElement('input', { ref:fileRef, type:'file', accept:'.pdf,.jpg,.jpeg,.png,.doc,.docx', className:'form-input', style:{ padding:'6px' }, onChange:function(e){ if(e.target.files[0]) setFileName(e.target.files[0].name); } })
        ),
        React.createElement('div', { className:'form-group' },
          React.createElement('label', { className:'form-label' }, 'Note (optional)'),
          React.createElement('input', { className:'form-input', value:form.note, onChange:function(e){ setForm(function(p){ return Object.assign({},p,{note:e.target.value}); }); }, placeholder:'e.g. Original verified' })
        ),
        React.createElement('div', { style:{ display:'flex', gap:10 } },
          React.createElement('button', { className:'btn btn-primary w-full', onClick:uploadDoc }, '⬆️ Upload'),
          React.createElement('button', { className:'btn btn-outline', onClick:function(){ setModal(null); } }, 'Cancel')
        )
      )
    )
  );

  return React.createElement('div', null,
    React.createElement('h2', { style:{ fontSize:20, fontWeight:800, marginBottom:6 } }, '📁 Student Documents'),
    React.createElement('p', { style:{ fontSize:12, color:'#6b7280', marginBottom:16 } }, 'Store Aadhaar, birth certificate, marksheets and other documents per student'),
    React.createElement('input', { className:'form-input', placeholder:'🔍 Search student by name or admission no…', value:search, onChange:function(e){ setSearch(e.target.value); }, style:{ marginBottom:14, fontSize:14 } }),
    React.createElement('div', { style:{ display:'flex', flexDirection:'column', gap:8 } },
      filtered.slice(0,12).map(function(stu) {
        var docCount = (window.__STUDENT_DOCS[stu.id]||[]).length;
        return React.createElement('div', { key:stu.id, className:'card', style:{ padding:'12px 16px', cursor:'pointer', display:'flex', justifyContent:'space-between', alignItems:'center' }, onClick:function(){ openStudent(stu); } },
          React.createElement('div', { style:{ display:'flex', gap:12, alignItems:'center' } },
            React.createElement('div', { style:{ width:36, height:36, borderRadius:'50%', background:'var(--primary)', color:'#fff', display:'flex', alignItems:'center', justifyContent:'center', fontWeight:800 } }, stu.name.charAt(0)),
            React.createElement('div', null,
              React.createElement('div', { style:{ fontWeight:700, fontSize:13 } }, stu.name),
              React.createElement('div', { style:{ fontSize:11, color:'#6b7280' } }, 'Class ' + stu.class + (stu.section?'-'+stu.section:'') + ' · ' + (stu.admissionNo||stu.id))
            )
          ),
          React.createElement('div', { style:{ display:'flex', gap:8, alignItems:'center' } },
            React.createElement('span', { className: docCount > 0 ? 'badge badge-green' : 'badge badge-gray' }, docCount + ' doc' + (docCount!==1?'s':'')),
            React.createElement('span', { style:{ color:'#9ca3af', fontSize:12 } }, '→')
          )
        );
      })
    )
  );
}
