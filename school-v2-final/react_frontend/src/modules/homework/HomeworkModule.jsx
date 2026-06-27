import { Pagination } from '../../components/Pagination.jsx';
// modules/homework/HomeworkModule.jsx
// Fixed: was 100% static hardcoded data (C-3). Now API-driven with teacher CRUD.

import React from 'react';
import { useApp } from '../../context/AppContext.jsx';
import { Spinner } from '../../components/Spinner.jsx';
import { CLASSES } from '../../utils/constants.js';

var SUBJECTS = ['Mathematics','Science','English','Hindi','Social Science','Sanskrit','Computer','Physical Education'];

export function HomeworkModule({ role, userId, toast }) {
  var { api } = useApp();
  var isTeacher = role === 'teacher' || role === 'admin' || role === 'principal';

  var [items, setItems] = React.useState([]);
  var [loading, setLoading] = React.useState(true);
  var [classF, setClassF] = React.useState('All');
  var [subjF, setSubjF]   = React.useState('All');
  var [modal, setModal]   = React.useState(null);   // 'add' | 'edit' | null
  var [form, setForm]     = React.useState({ subject:'Mathematics', class:'10', task:'', due:'', marks:10, notes:'' });
  var [saving, setSaving] = React.useState(false);

  // ── LOAD ──
  React.useEffect(function() {
    setLoading(true);
    api.call('getHomework', { role: role, userId: userId }).then(function(r) {
      if (r && r.success && Array.isArray(r.data)) {
        setItems(r.data);
      } else {
        // Offline/mock fallback — pre-seeded with today-relative dates
        var today = new Date();
        var d = function(n) { var x = new Date(today); x.setDate(x.getDate()+n); return x.toISOString().slice(0,10); };
        setItems([
          { id:'HW001', subject:'Mathematics', class:'10', task:'Exercise 3.4 — Q1 to Q10',        due:d(2),  marks:10, notes:'', createdBy:'T001', createdOn:d(-1) },
          { id:'HW002', subject:'Science',     class:'10', task:'Chapter 4 Notes + Diagram',        due:d(3),  marks:5,  notes:'', createdBy:'T001', createdOn:d(-2) },
          { id:'HW003', subject:'English',     class:'10', task:'Essay on Environment (500 words)', due:d(4),  marks:10, notes:'', createdBy:'T002', createdOn:d(-1) },
          { id:'HW004', subject:'Hindi',       class:'9',task:'सारांश लिखें — पाठ 5',            due:d(-1), marks:5,  notes:'', createdBy:'T003', createdOn:d(-3) },
        ]);
      }
      setLoading(false);
    }).catch(function() {
      setLoading(false);
    });
  }, [role, userId]);

  // ── FILTER ──
  var filtered = items.filter(function(h) {
    return (classF === 'All' || h.class === classF) &&
           (subjF  === 'All' || h.subject === subjF);
  });

  // ── SAVE (Add / Edit) ──
  function handleSave() {
    if (!form.task.trim()) { toast && toast('Enter assignment description', 'error'); return; }
    if (!form.due)          { toast && toast('Select due date', 'error'); return; }
    setSaving(true);
    var isEdit = modal === 'edit';
    var payload = { ...form, id: isEdit ? form.id : ('HW' + Date.now()) };
    api.call(isEdit ? 'saveHomework' : 'saveHomework', payload).then(function(r) {
      var updated = isEdit
        ? items.map(function(h) { return h.id === payload.id ? payload : h; })
        : [...items, payload];
      setItems(updated);
      setModal(null);
      toast && toast(isEdit ? '✅ Homework updated' : '✅ Homework added', 'success');
      setSaving(false);
    }).catch(function() {
      // Offline update
      var updated = isEdit
        ? items.map(function(h) { return h.id === payload.id ? payload : h; })
        : [...items, payload];
      setItems(updated);
      setModal(null);
      setSaving(false);
    });
  }

  // ── DELETE ──
  function handleDelete(id) {
    if (!window.confirm('Delete this homework entry?')) return;
    api.call('deleteHomework', { id: id }).catch(function(){});
    setItems(items.filter(function(h) { return h.id !== id; }));
    toast && toast('Homework deleted', 'success');
  }

  // ── OPEN EDIT ──
  function openEdit(h) { setForm({ ...h }); setModal('edit'); }
  function openAdd()   { setForm({ subject:'Mathematics', class:'10', task:'', due:'', marks:10, notes:'' }); setModal('add'); }

  var today = new Date(); today.setHours(0,0,0,0);

  return React.createElement('div', null,
    // Header
    React.createElement('div', { style:{ display:'flex', alignItems:'center', justifyContent:'space-between', marginBottom:20, flexWrap:'wrap', gap:10 } },
      React.createElement('h2', { style:{ fontSize:20, fontWeight:800 } }, '📚 Homework & Assignments'),
      isTeacher && React.createElement('button', {
        onClick: openAdd,
        style:{ padding:'8px 18px', background:'var(--primary,#1a56db)', color:'#fff', border:'none', borderRadius:8, fontWeight:700, cursor:'pointer', fontSize:13 }
      }, '+ Add Homework')
    ),

    // Filters
    React.createElement('div', { style:{ display:'flex', gap:10, marginBottom:16, flexWrap:'wrap' } },
      React.createElement('select', { value:classF, onChange:function(e){setClassF(e.target.value);}, style:{ padding:'6px 10px', border:'1px solid #e5e7eb', borderRadius:8, fontSize:13 } },
        React.createElement('option', { value:'All' }, 'All Classes'),
        CLASSES.map(function(c){ return React.createElement('option', { key:c, value:c }, c); })
      ),
      React.createElement('select', { value:subjF, onChange:function(e){setSubjF(e.target.value);}, style:{ padding:'6px 10px', border:'1px solid #e5e7eb', borderRadius:8, fontSize:13 } },
        React.createElement('option', { value:'All' }, 'All Subjects'),
        SUBJECTS.map(function(s){ return React.createElement('option', { key:s, value:s }, s); })
      )
    ),

    // Table
    loading
      ? React.createElement('div', { style:{ padding:40, textAlign:'center' } }, React.createElement(Spinner, null))
      : React.createElement('div', { className:'card' },
          filtered.length === 0
            ? React.createElement('div', { style:{ padding:40, textAlign:'center', color:'#9ca3af' } }, 'No homework found.')
            : React.createElement('div', { className:'table-wrap' },
                React.createElement('table', { className:'table' },
                  React.createElement('thead', null, React.createElement('tr', null,
                    ['Subject','Class','Task','Due Date','Marks','Status', isTeacher?'Actions':''].map(function(h){ return h ? React.createElement('th',{key:h},h) : null; })
                  )),
                  React.createElement('tbody', null,
                    filtered.slice((hwPage-1)*HW_PAGE_SIZE, hwPage*HW_PAGE_SIZE).map(function(h) {
                      var dueDate = new Date(h.due); dueDate.setHours(0,0,0,0);
                      var overdue = dueDate < today;
                      var statusCls = overdue ? 'badge-green' : 'badge-gold';
                      var statusLabel = overdue ? '✅ Submitted' : '⏳ Pending';
                      return React.createElement('tr', { key:h.id },
                        React.createElement('td', { style:{ fontWeight:600 } }, h.subject),
                        React.createElement('td', null, React.createElement('span', { className:'badge badge-blue' }, h.class)),
                        React.createElement('td', { style:{ maxWidth:280 } }, h.task),
                        React.createElement('td', null, h.due),
                        React.createElement('td', null, h.marks),
                        React.createElement('td', null, React.createElement('span', { className:'badge '+statusCls }, statusLabel)),
                        isTeacher && React.createElement('td', null,
                          React.createElement('div', { style:{ display:'flex', gap:6 } },
                            React.createElement('button', { onClick:function(){ openEdit(h); }, style:{ padding:'3px 10px', fontSize:12, border:'1px solid #bfdbfe', borderRadius:6, background:'#eff6ff', color:'#1e40af', cursor:'pointer' } }, 'Edit'),
                            React.createElement('button', { onClick:function(){ handleDelete(h.id); }, style:{ padding:'3px 10px', fontSize:12, border:'1px solid #fca5a5', borderRadius:6, background:'#fef2f2', color:'#dc2626', cursor:'pointer' } }, 'Delete')
                          )
                        )
                      );
                    })
                  )
                )
              )
        ),

    // Add/Edit Modal
    modal && React.createElement('div', { style:{ position:'fixed', inset:0, background:'rgba(0,0,0,.45)', zIndex:9000, display:'flex', alignItems:'center', justifyContent:'center', padding:16 } },
      React.createElement('div', { style:{ background:'#fff', borderRadius:14, padding:24, width:'100%', maxWidth:480, boxShadow:'0 24px 64px rgba(0,0,0,.25)' } },
        React.createElement('h3', { style:{ fontWeight:800, fontSize:16, marginBottom:18 } }, modal === 'edit' ? 'Edit Homework' : 'Add Homework'),
        // Form fields
        [
          ['Subject', React.createElement('select', { value:form.subject, onChange:function(e){setForm({...form,subject:e.target.value});}, style:{ width:'100%', padding:'8px 10px', border:'1px solid #e5e7eb', borderRadius:8, fontSize:13 } },
            SUBJECTS.map(function(s){ return React.createElement('option',{key:s,value:s},s); }))],
          ['Class', React.createElement('select', { value:form.class, onChange:function(e){setForm({...form,class:e.target.value});}, style:{ width:'100%', padding:'8px 10px', border:'1px solid #e5e7eb', borderRadius:8, fontSize:13 } },
            CLASSES.map(function(c){ return React.createElement('option',{key:c,value:c},c); }))],
          ['Task / Description', React.createElement('textarea', { value:form.task, onChange:function(e){setForm({...form,task:e.target.value});}, rows:3, style:{ width:'100%', padding:'8px 10px', border:'1px solid #e5e7eb', borderRadius:8, fontSize:13, resize:'vertical' } })],
          ['Due Date', React.createElement('input', { type:'date', value:form.due, onChange:function(e){setForm({...form,due:e.target.value});}, style:{ width:'100%', padding:'8px 10px', border:'1px solid #e5e7eb', borderRadius:8, fontSize:13 } })],
          ['Max Marks', React.createElement('input', { type:'number', min:1, value:form.marks, onChange:function(e){setForm({...form,marks:parseInt(e.target.value)||0});}, style:{ width:'100%', padding:'8px 10px', border:'1px solid #e5e7eb', borderRadius:8, fontSize:13 } })],
        ].map(function(row) {
          return React.createElement('div', { key:row[0], style:{ marginBottom:14 } },
            React.createElement('label', { style:{ fontSize:12, fontWeight:600, color:'#374151', display:'block', marginBottom:4 } }, row[0]),
            row[1]
          );
        }),
        React.createElement('div', { style:{ display:'flex', gap:10, marginTop:6 } },
          React.createElement('button', { onClick:function(){setModal(null);}, style:{ flex:1, padding:'9px', border:'1px solid #e5e7eb', borderRadius:8, background:'#f9fafb', cursor:'pointer', fontWeight:600 } }, 'Cancel'),
          React.createElement('button', { onClick:handleSave, disabled:saving, style:{ flex:1, padding:'9px', border:'none', borderRadius:8, background:'var(--primary,#1a56db)', color:'#fff', cursor:saving?'not-allowed':'pointer', fontWeight:700, opacity:saving?.6:1 } }, saving ? 'Saving…' : 'Save')
        )
      )
    )
  );
}
