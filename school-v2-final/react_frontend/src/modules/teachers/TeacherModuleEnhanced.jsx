// modules/teachers/TeacherModuleEnhanced.jsx
import React, { useState, useEffect } from 'react';
import { Pagination } from '../../components/Pagination.jsx';
import { ModuleLoader } from '../../components/PageLoader.jsx';
import { useApp } from '../../context/AppContext.jsx';
import { CLASSES, SECTIONS } from '../../utils/constants.js';

const SUBJECT_LIST = [
  'Mathematics','Science','English','Hindi','Social Science','Sanskrit',
  'Physics','Chemistry','Biology','Computer Science','Drawing','Music',
  'Physical Education','Economics','Accountancy','Business Studies',
  'History','Geography','Civics',
];
const EXP_OPTS = ['< 1 yr','1 yr','2 yrs','3 yrs','4 yrs','5 yrs','6 yrs',
  '7 yrs','8 yrs','9 yrs','10 yrs','12 yrs','15 yrs','20+ yrs'];
const QUAL_OPTS = ['B.Ed','M.A, B.Ed','M.Sc, B.Ed','B.Sc, B.Ed','M.Com, B.Ed',
  'Ph.D, B.Ed','M.Tech','B.Tech','Other'];
const EMP_TYPE  = ['Regular','Contract','Part-time','Guest'];

// FIX: these were previously defined INSIDE TeacherModuleEnhanced's function
// body, so every render (i.e. every keystroke, since setForm triggers a
// re-render) created brand-new FG/FI/FSel function references. React treats
// a changed component reference at the same JSX position as a different
// component type, so it unmounted and remounted the <input> DOM node on
// every keystroke — which steals focus immediately after the first
// character typed. Moved to module scope so they stay stable across
// renders; they now take `form`/`onChange` as explicit props.
function FG({ label, children, span }) {
  return React.createElement('div',
    { className: 'form-group', style: span ? { gridColumn: '1/-1' } : {} },
    React.createElement('label', { className: 'form-label' }, label), children);
}
function FI({ field, form, onChange, ...rest }) {
  return React.createElement('input',
    { className: 'form-input', value: form[field] ?? '', onChange: onChange(field), ...rest });
}
function FSel({ field, opts, form, onChange }) {
  return React.createElement('select',
    { className: 'form-select', value: form[field] ?? '', onChange: onChange(field) },
    opts.map(o => React.createElement('option', { key: o.v || o, value: o.v || o }, o.l || o)));
}

export function TeacherModuleEnhanced({ toast }) {
  const { api, branding } = useApp();
  const [teachers, setTeachers] = useState([]);
  const [loading, setLoading]   = useState(true);
  const [modal, setModal]       = useState(null); // 'add' | 'edit' | 'view'
  const [form, setForm]         = useState({});
  const [saving, setSaving]     = useState(false);
  const [viewT, setViewT]       = useState(null);
  const [search, setSearch]     = useState('');

  // ── Load teachers from GAS on mount ──────────────────────────────
  useEffect(() => {
    setLoading(true);
    api.call('getTeachers', {})
      .then(r => { if (r?.success && r.data) setTeachers(r.data); setLoading(false); })
      .catch(() => setLoading(false));
  }, []);

  const BLANK_FORM = {
    id:'', empId:'', name:'', email:'', phone:'',
    gender:'Male', empType:'Regular', qual:'', exp:'',
    subjects:[], classes:[], classTeacherOf:'',
    username:'', photo:'', sendWelcome:true
  };

  function openAdd()  { setForm({ ...BLANK_FORM, assignedClasses:[] }); setModal('add'); }
  function openEdit(t) {
    // Map GAS flat fields back into assignedClasses array for editing
    const cls  = t.classes  ? String(t.classes).split(',').map(s=>s.trim()).filter(Boolean) : [];
    const subs = t.subjects ? String(t.subjects).split(',').map(s=>s.trim()).filter(Boolean) : [];
    const ctOf = (t.classTeacherOf || '').trim();
    // Rebuild assignedClasses: each class gets its own subject entry
    // subs may have fewer entries than cls (one subject per class, or shared subject)
    const assignedClasses = cls.map((c, i) => {
      const classOnly    = c.includes('-') ? c.split('-')[0] : c;
      const sectionOnly  = c.includes('-') ? c.split('-').slice(1).join('-') : '';
      // isClassTeacher: exact match OR class-only match
      const isCT = c === ctOf || classOnly === ctOf ||
                   (sectionOnly && c === ctOf) ||
                   ctOf === classOnly + '-' + sectionOnly;
      return {
        class:          classOnly,
        section:        sectionOnly,
        subject:        subs[i] !== undefined ? subs[i] : (subs[0] || ''),
        isClassTeacher: isCT,
      };
    });
    // If no classes assigned but subjects exist, create entries from subjects
    if (assignedClasses.length === 0 && subs.length > 0) {
      subs.forEach(s => assignedClasses.push({ class:'', section:'', subject:s, isClassTeacher:false }));
    }
    setForm({
      id:             t.id || '',
      empId:          t.empId || t.id || '',
      name:           t.name || '',
      email:          t.email || '',
      phone:          t.phone || '',
      gender:         t.gender || 'Male',
      empType:        t.empType || 'Regular',
      qual:           t.qual || '',
      exp:            t.exp || '',
      username:       t.username || t.empId || '',
      photo:          t.photo || '',
      sendWelcome:    false,
      assignedClasses,
    });
    setModal('edit');
  }

  // ── Class assignment helpers ──────────────────────────────────────
  function addAssignment() {
    setForm(p => ({ ...p, assignedClasses:[...(p.assignedClasses||[]),{ class:'', section:'', subject:'', isClassTeacher:false }] }));
  }
  function removeAssignment(i) {
    setForm(p => ({ ...p, assignedClasses: p.assignedClasses.filter((_,idx)=>idx!==i) }));
  }
  function updateAssignment(i, key, val) {
    setForm(p => {
      const a = [...p.assignedClasses];
      // Only one class teacher at a time
      if (key==='isClassTeacher' && val) a.forEach((x,xi)=>{ if(xi!==i) x.isClassTeacher=false; });
      a[i] = { ...a[i], [key]:val };
      return { ...p, assignedClasses:a };
    });
  }

  // ── Save ─────────────────────────────────────────────────────────
  async function save() {
    if (!form.name?.trim())  { toast('Teacher name is required', 'error'); return; }
    if (!form.email?.trim()) { toast('Email is required to create login account', 'error'); return; }
    if (!form.empId?.trim()) { toast('Employee ID is required (used as login username)', 'error'); return; }
    // ── Optimistic UI: reflect edit immediately, rollback on failure ──
    let prevTeachers = null;
    if (form.id) {
      prevTeachers = teachers;
      setTeachers(p => p.map(t => t.id === form.id ? { ...t, ...form } : t));
    }
    setSaving(true);

    // Transform assignedClasses → GAS format
    const ac       = form.assignedClasses || [];
    const classSub = ac.filter(a=>a.class);
    // Save subjects in parallel with classes (same order, one subject per class assignment)
    const subjects = classSub.map(a=>a.subject||'').join(',');
    const classes  = classSub.map(a=>a.section ? a.class+'-'+a.section : a.class).join(',');
    const ctEntry  = classSub.find(a=>a.isClassTeacher);
    const classTeacherOf = ctEntry
      ? (ctEntry.section ? ctEntry.class.trim()+'-'+ctEntry.section.trim() : ctEntry.class.trim())
      : '';

    const payload = {
      id:             form.id || undefined,
      empId:          form.empId.trim(),
      name:           form.name.trim(),
      email:          form.email.trim(),
      phone:          form.phone,
      gender:         form.gender,
      empType:        form.empType,
      qual:           form.qual,
      exp:            form.exp,
      subjects,
      classes,
      classTeacherOf,
      username:       form.empId.trim(),  // username = empId
      sendWelcome:    form.sendWelcome,
      websiteUrl:     branding?.website ? 'https://'+branding.website : window.location.origin,
    };

    const r = await api.call('saveTeacher', payload);
    setSaving(false);

    if (!r?.success) {
      if (prevTeachers) setTeachers(prevTeachers);
      toast(r?.message || 'Save failed', 'error'); return;
    }

    const saved = { ...payload, id: r.data?.id || form.id };
    if (modal==='add') {
      setTeachers(p=>[saved,...p]);
      toast('✅ Teacher added!'+(form.sendWelcome&&form.email?' Welcome email sent to '+form.email:''), 'success');
    } else {
      setTeachers(p=>p.map(t=>t.id===form.id ? saved : t));
      toast('Teacher updated', 'success');
    }
    setModal(null);
  }

  const sf   = k => e => setForm(p=>({...p,[k]:e.target.value}));
  const sfb  = k => e => setForm(p=>({...p,[k]:e.target.checked}));

  const filtered = teachers.filter(t =>
    !search || t.name?.toLowerCase().includes(search.toLowerCase()) ||
    String(t.empId ?? '').toLowerCase().includes(search.toLowerCase()) ||
    String(t.email ?? '').toLowerCase().includes(search.toLowerCase())
  );
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated  = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  // Reset to page 1 on search change
  React.useEffect(() => { setPage(1); }, [search]);

  return React.createElement('div', null,
    // ── Header ─────────────────────────────────────────────────────
    React.createElement('div',{style:{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:20,flexWrap:'wrap',gap:10}},
      React.createElement('h2',{style:{fontSize:20,fontWeight:800}},'👩‍🏫 Teacher Management'),
      React.createElement('button',{className:'btn btn-primary btn-sm',onClick:openAdd},'+ Add Teacher')
    ),

    // ── Search bar ─────────────────────────────────────────────────
    React.createElement('div',{style:{marginBottom:16}},
      React.createElement('input',{className:'form-input',placeholder:'Search by name, employee ID or email…',value:search,onChange:e=>setSearch(e.target.value),style:{maxWidth:380}})
    ),

    // ── Table ──────────────────────────────────────────────────────
    React.createElement('div',{className:'card'},
      React.createElement('div',{className:'table-wrap'},
        React.createElement('table',{className:'table'},
          React.createElement('thead',null, React.createElement('tr',null,
            ['Emp ID','Name','Email','Phone','Exp','Class Teacher','Assigned Classes','Action'].map(h=>React.createElement('th',{key:h},h))
          )),
          React.createElement('tbody',null, loading
            ? React.createElement('tr',null,React.createElement('td',{colSpan:8,style:{textAlign:'center',padding:24,color:'#9ca3af'}},'Loading teachers…'))
            : paginated.length===0
            ? React.createElement('tr',null,React.createElement('td',{colSpan:8,style:{textAlign:'center',padding:24,color:'#9ca3af'}},'No teachers found'))
            : paginated.map(t=>{
                const cls = t.classes  ? String(t.classes).split(',').map(s=>s.trim()).filter(Boolean) : [];
                const ct  = t.classTeacherOf || '';
                return React.createElement('tr',{key:t.id},
                  React.createElement('td',{style:{fontFamily:'monospace',fontSize:11}},t.empId||t.id),
                  React.createElement('td',{style:{fontWeight:700}},t.name),
                  React.createElement('td',{style:{fontSize:12,color:'#6b7280'}},t.email||'—'),
                  React.createElement('td',null,t.phone||'—'),
                  React.createElement('td',null,t.exp||'—'),
                  React.createElement('td',null,ct?React.createElement('span',{className:'badge badge-green'},ct):'—'),
                  React.createElement('td',{style:{fontSize:11,color:'#6b7280',maxWidth:180}},cls.join(', ')||'—'),
                  React.createElement('td',null,
                    React.createElement('div',{style:{display:'flex',gap:5}},
                      React.createElement('button',{className:'btn btn-outline btn-xs',onClick:()=>openEdit(t)},'✏️'),
                      React.createElement('button',{className:'btn btn-xs',style:{background:'#f0fdf4',color:'#16a34a',border:'1px solid #bbf7d0'},onClick:()=>setViewT(t)},'👁')
                    )
                  )
                );
              })
          )
        )
      )
    ),
    React.createElement(Pagination, {
      page: page,
      totalPages: totalPages,
      total: filtered.length,
      pageSize: PAGE_SIZE,
      onPageChange: setPage,
      itemLabel: 'teachers'
    }),

    // ── View Modal ─────────────────────────────────────────────────
    viewT && React.createElement('div',{className:'modal-bg',onClick:()=>setViewT(null)},
      React.createElement('div',{className:'modal-box',style:{maxWidth:520},onClick:e=>e.stopPropagation()},
        React.createElement('div',{style:{display:'flex',justifyContent:'space-between',marginBottom:16}},
          React.createElement('h3',{style:{fontWeight:800}},'👩‍🏫 '+viewT.name),
          React.createElement('button',{onClick:()=>setViewT(null),style:{background:'none',border:'none',fontSize:22,cursor:'pointer'}},'×')
        ),
        [['Employee ID',viewT.empId||viewT.id],['Email',viewT.email],['Phone',viewT.phone],['Experience',viewT.exp],['Qualification',viewT.qual],['Class Teacher Of',viewT.classTeacherOf||'—'],['Assigned Classes',viewT.classes||'—']].map(([k,v])=>
          React.createElement('div',{key:k,style:{display:'flex',justifyContent:'space-between',padding:'7px 0',borderBottom:'1px solid #f3f4f6',fontSize:13}},
            React.createElement('span',{style:{color:'#6b7280'}},k),
            React.createElement('span',{style:{fontWeight:600}},v||'—')
          )
        )
      )
    ),

    // ── Add/Edit Modal ─────────────────────────────────────────────
    modal && React.createElement('div',{className:'modal-bg',onClick:()=>setModal(null)},
      React.createElement('div',{className:'modal-box',style:{maxWidth:660,maxHeight:'90vh',overflowY:'auto'},onClick:e=>e.stopPropagation()},
        React.createElement('div',{style:{display:'flex',justifyContent:'space-between',marginBottom:20}},
          React.createElement('h3',{style:{fontWeight:800,fontSize:17}},modal==='add'?'➕ Add Teacher':'✏️ Edit Teacher'),
          React.createElement('button',{onClick:()=>setModal(null),style:{background:'none',border:'none',fontSize:22,cursor:'pointer'}},'×')
        ),

        // Personal details grid
        React.createElement('div',{style:{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10,marginBottom:16}},
          React.createElement(FG,{label:'Full Name *'},      React.createElement(FI,{field:'name',placeholder:'Teacher full name',form,onChange:sf})),
          React.createElement(FG,{label:'Employee ID *'},    React.createElement(FI,{field:'empId',placeholder:'e.g. T001 (used as login ID)',form,onChange:sf})),
          React.createElement(FG,{label:'Email * (login)'},  React.createElement(FI,{field:'email',type:'email',placeholder:'teacher@school.edu',form,onChange:sf})),
          React.createElement(FG,{label:'Phone'},            React.createElement(FI,{field:'phone',type:'tel',placeholder:'Mobile number',form,onChange:sf})),
          React.createElement(FG,{label:'Gender'},           React.createElement(FSel,{field:'gender',opts:['Male','Female','Other'],form,onChange:sf})),
          React.createElement(FG,{label:'Employment Type'},  React.createElement(FSel,{field:'empType',opts:EMP_TYPE,form,onChange:sf})),
          React.createElement(FG,{label:'Qualification'},    React.createElement(FSel,{field:'qual',opts:['Select',...QUAL_OPTS],form,onChange:sf})),
          React.createElement(FG,{label:'Experience'},       React.createElement(FSel,{field:'exp',opts:['Select',...EXP_OPTS],form,onChange:sf}))
        ),

        // Class assignments
        React.createElement('div',{style:{marginBottom:16}},
          React.createElement('div',{style:{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:8}},
            React.createElement('div',{style:{fontWeight:700,fontSize:13}},'📚 Class Assignments'),
            React.createElement('button',{className:'btn btn-outline btn-xs',onClick:addAssignment},'+ Add Class')
          ),
          (form.assignedClasses||[]).length===0 && React.createElement('div',{style:{fontSize:12,color:'#9ca3af',fontStyle:'italic',marginBottom:8}},'No assignments yet. Click "+ Add Class" to add.'),
          (form.assignedClasses||[]).map((a,i)=>React.createElement('div',{key:i,style:{display:'grid',gridTemplateColumns:'1fr 1fr 1fr auto auto',gap:8,marginBottom:8,alignItems:'center'}},
            React.createElement('select',{className:'form-select',value:a.class||'',onChange:e=>updateAssignment(i,'class',e.target.value)},
              React.createElement('option',{value:''},'Class'),
              CLASSES.map(c=>React.createElement('option',{key:c},c))
            ),
            React.createElement('select',{className:'form-select',value:a.section||'',onChange:e=>updateAssignment(i,'section',e.target.value)},
              React.createElement('option',{value:''},'Section'),
              SECTIONS.map(s=>React.createElement('option',{key:s},s))
            ),
            React.createElement('select',{className:'form-select',value:a.subject||'',onChange:e=>updateAssignment(i,'subject',e.target.value)},
              React.createElement('option',{value:''},'Subject'),
              SUBJECT_LIST.map(s=>React.createElement('option',{key:s},s))
            ),
            React.createElement('label',{style:{display:'flex',alignItems:'center',gap:4,fontSize:12,whiteSpace:'nowrap',cursor:'pointer'}},
              React.createElement('input',{type:'checkbox',checked:a.isClassTeacher||false,onChange:e=>updateAssignment(i,'isClassTeacher',e.target.checked)}),
              '⭐ CT'
            ),
            React.createElement('button',{onClick:()=>removeAssignment(i),style:{background:'#fef2f2',color:'#dc2626',border:'1px solid #fca5a5',borderRadius:6,padding:'3px 8px',cursor:'pointer',fontSize:13}},'✕')
          ))
        ),

        // Welcome email option
        React.createElement('div',{style:{background:form.sendWelcome?'#eff6ff':'#f9fafb',border:'1px solid '+(form.sendWelcome?'#bfdbfe':'#e5e7eb'),borderRadius:8,padding:'10px 14px',marginBottom:16}},
          React.createElement('label',{style:{display:'flex',alignItems:'center',gap:8,cursor:'pointer',fontWeight:600,color:form.sendWelcome?'#1d4ed8':'#374151',fontSize:13}},
            React.createElement('input',{type:'checkbox',checked:!!form.sendWelcome,onChange:sfb('sendWelcome')}),
            '📧 Send welcome email with ERP login credentials'
          ),
          form.sendWelcome && React.createElement('div',{style:{fontSize:11,color:'#6b7280',marginTop:4}},
            'Will send to: '+(form.email||'(enter email above)')+' · Login ID: '+(form.empId||'(enter Emp ID)')+' · Default password: School@'+new Date().getFullYear()
          )
        ),

        React.createElement('div',{style:{display:'flex',gap:10,marginTop:4}},
          React.createElement('button',{className:'btn btn-primary w-full',onClick:save,disabled:saving},saving?'Saving…':modal==='add'?'✅ Add Teacher':'💾 Save Changes'),
          React.createElement('button',{className:'btn btn-outline',onClick:()=>setModal(null)},'Cancel')
        )
      )
    )
  );
}
