// modules/students/StudentsModuleEnhanced.jsx
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useApp } from '../../context/AppContext.jsx';
import { CLASSES, SECTIONS } from '../../utils/constants.js';

// Stable component refs to prevent focus-steal on keystroke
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

const DEFAULT_PAGE_SIZE = 25;

export function StudentsModuleEnhanced({ toast, role }) {
  const { api, branding } = useApp();
  const [students, setStudents]     = useState([]);
  const [loading, setLoading]       = useState(true);
  const [search, setSearch]         = useState('');
  const [classF, setClassF]         = useState('All');
  const [page, setPage]             = useState(1);
  const [pageSize, setPageSize]     = useState(DEFAULT_PAGE_SIZE);
  const PAGE_SIZE = pageSize;
  const [modal, setModal]           = useState(null); // 'add'|'edit'|'bulk'
  const [form, setForm]             = useState({});
  const [saving, setSaving]         = useState(false);
  const [routes, setRoutes]         = useState([]);
  const [feeConfig, setFeeConfig]   = useState([]);
  const [photoPreview, setPhotoPreview] = useState('');
  // Bulk import state
  const [bulkRows, setBulkRows]     = useState([]);
  const [selected, setSelected]     = useState(new Set()); // Improvement #4: bulk ops
  const [bulkOp, setBulkOp]         = useState(null); // 'delete'|'export'
  const [bulkImporting, setBulkImporting] = useState(false);
  const [bulkResult, setBulkResult] = useState(null);
  const csvInputRef = useRef(null);

  useEffect(() => {
    setLoading(true);
    Promise.all([
      api.call('getStudents', {}),
      api.call('getRoutes', {}),
      api.call('getClassFeeConfig', {}),
    ]).then(([sr, rr, fcr]) => {
      if (sr?.success && sr.data) setStudents(sr.data);
      else if (sr && !sr.success) toast(sr.message || 'Failed to load students', 'error');
      if (rr?.success && rr.data) setRoutes(rr.data);
      if (fcr?.success && fcr.data) setFeeConfig(fcr.data);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [api]);

  const BLOOD_GROUPS = ['A+','A-','B+','B-','O+','O-','AB+','AB-'];
  const GENDER_OPTS  = ['Male','Female','Other'];

  const filtered = students.filter(s =>
    (classF === 'All' || s.class === classF) &&
    (!search || s.name?.toLowerCase().includes(search.toLowerCase()) ||
     String(s.admissionNo ?? '').includes(search) || String(s.mobile ?? '').includes(search) ||
     s.fatherName?.toLowerCase().includes(search.toLowerCase()))
  );

  // Improvement #9: If searching and found 0 local results, trigger server-side search
  const [serverResults, setServerResults] = React.useState([]);
  const [serverSearching, setServerSearching] = React.useState(false);
  const prevSearch = React.useRef('');
  React.useEffect(() => {
    if (search && search.length >= 3 && filtered.length === 0 && search !== prevSearch.current) {
      prevSearch.current = search;
      setServerSearching(true);
      api.call('searchStudents', { q: search }).then(r => {
        setServerResults(r?.success && r.data?.length ? r.data : []);
        setServerSearching(false);
      }).catch(() => setServerSearching(false));
    } else if (!search) {
      setServerResults([]);
    }
  }, [search, filtered.length, api]);
  const displayStudents = filtered.length > 0 ? filtered : (search && search.length >= 3 ? serverResults : []);
  const totalPages = Math.max(1, Math.ceil(displayStudents.length / PAGE_SIZE));
  const paginated  = displayStudents.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  // reset page on filter change
  useEffect(() => { setPage(1); }, [search, classF, pageSize]);

  function openAdd() {
    setPhotoPreview('');
    setForm({
      admissionNo:'', name:'', class:'1', section:'A', rollNo:'',
      dob:'', gender:'Male', fatherName:'', motherName:'', mobile:'',
      email:'', address:'', bloodGroup:'B+', hasBus:false,
      routeName:'', routeFee:0, photo:'', sendWelcome:true,
      applyFeeFrom:'', applyAdmissionFee:true
    });
    setModal('add');
  }

  function openEdit(s) {
    setPhotoPreview(s.photo || '');
    setForm({
      admissionNo: s.admissionNo || s.id || '',
      name: s.name || '', class: s.class || '', section: s.section || '',
      rollNo: s.rollNo || '', dob: s.dob || '', gender: s.gender || 'Male',
      fatherName: s.fatherName || '', motherName: s.motherName || '',
      mobile: s.mobile || '', email: s.email || '', address: s.address || '',
      bloodGroup: s.bloodGroup || 'B+', hasBus: !!s.hasBus,
      routeName: s.routeName || '', routeFee: s.routeFee || 0,
      photo: s.photo || '', sendWelcome: false
    });
    setModal('edit');
  }

  // ── Photo upload handler ─────────────────────────────────────────
  function handlePhotoChange(e) {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 500 * 1024) { toast('Photo must be < 500 KB', 'error'); return; }
    const reader = new FileReader();
    reader.onload = ev => {
      setPhotoPreview(ev.target.result);
      setForm(p => ({ ...p, photo: ev.target.result }));
    };
    reader.readAsDataURL(file);
  }

  // ── Save ─────────────────────────────────────────────────────────
  async function save() {
    if (!form.name?.trim())  { toast('Student name required', 'error'); return; }
    if (!form.class?.trim()) { toast('Class required', 'error'); return; }
    if (!form.fatherName?.trim()) { toast("Father's name required", 'error'); return; }
    if (modal === 'add' && !form.mobile?.trim()) {
      toast('Mobile number required', 'error'); return;
    }
    // ── Optimistic UI (#3): instantly reflect edit in list, rollback on failure ──
    let prevStudents = null;
    if (modal === 'edit') {
      prevStudents = students;
      setStudents(p => p.map(s =>
        (s.admissionNo === form.admissionNo || s.id === form.admissionNo)
          ? { ...s, ...form }
          : s
      ));
    }

    setSaving(true);
    // Photo handling:
    // For EDITS with base64 photo → upload to Drive first, get URL
    // For NEW students with base64 photo → save student first (get admNo), then upload photo
    let photoUrl = form.photo || '';
    const hasBase64Photo = form.photo?.startsWith('data:');
    if (hasBase64Photo && modal === 'edit') {
      const pr = await api.call('savePhoto', { admissionNo: form.admissionNo, photo: form.photo }).catch(() => null);
      if (pr?.success) photoUrl = pr.data?.url || form.photo;
      else photoUrl = ''; // don't store raw base64 in sheet (too large)
    }
    // For new students with base64 photo, clear it from payload (will upload after getting admNo)
    const payloadPhoto = (hasBase64Photo && modal === 'add') ? '' : photoUrl;
    const payload = {
      admissionNo: form.admissionNo || undefined,
      name: form.name, class: form.class, section: form.section,
      rollNo: form.rollNo, dob: form.dob, gender: form.gender,
      fatherName: form.fatherName, motherName: form.motherName,
      mobile: form.mobile, email: form.email, address: form.address,
      bloodGroup: form.bloodGroup, hasBus: form.hasBus,
      routeName: form.routeName, routeFee: parseFloat(form.routeFee) || 0,
      photo: payloadPhoto,
      sendWelcome: form.sendWelcome,
      applyFeeFrom: form.applyFeeFrom || '',
      applyAdmissionFee: form.applyAdmissionFee !== false,
      websiteUrl: branding?.website ? 'https://' + branding.website : window.location.origin,
    };
    const r = await api.call('saveStudent', payload);
    setSaving(false);
    if (!r?.success) {
      if (prevStudents) setStudents(prevStudents); // rollback optimistic update
      toast(r?.message || 'Save failed', 'error'); return;
    }
    if (modal === 'add') {
      const newAdm = r.data?.admissionNo || payload.admissionNo;
      // If new student had a photo, upload it to Drive now that we have the admission number
      if (hasBase64Photo && newAdm) {
        const pr = await api.call('savePhoto', { admissionNo: newAdm, photo: form.photo }).catch(() => null);
        if (pr?.success) photoUrl = pr.data?.url || '';
      }
      setStudents(p => [{ ...payload, admissionNo: newAdm, id: newAdm, photo: photoUrl }, ...p]);
      toast('✅ Student added! Adm: ' + newAdm, 'success');
    } else {
      setStudents(p => p.map(s =>
        (s.admissionNo === form.admissionNo || s.id === form.admissionNo)
          ? { ...s, ...payload, photo: photoUrl }
          : s
      ));
      toast('Student updated', 'success');
    }
    setModal(null);
  }

  // ── CSV Bulk Import ───────────────────────────────────────────────
  function parseCsv(text) {
    const lines = text.trim().split(/\r?\n/);
    if (lines.length < 2) return [];
    const headers = lines[0].split(',').map(h => h.trim().replace(/^"|"$/g, ''));
    return lines.slice(1).map(line => {
      const vals = line.split(',').map(v => v.trim().replace(/^"|"$/g, ''));
      const obj = {};
      headers.forEach((h, i) => { obj[h] = vals[i] || ''; });
      return obj;
    });
  }

  function handleCsvFile(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      const rows = parseCsv(ev.target.result);
      setBulkRows(rows);
      setBulkResult(null);
    };
    reader.readAsText(file);
  }

  async function runBulkImport() {
    if (!bulkRows.length) return;
    setBulkImporting(true);
    setBulkResult(null);
    // Split into 200-row batches for safety
    const BATCH = 200;
    let allResults = [], created = 0, errors = 0, skipped = 0;
    for (let i = 0; i < bulkRows.length; i += BATCH) {
      const batch = bulkRows.slice(i, i + BATCH);
      const r = await api.call('bulkSaveStudents', { students: batch });
      if (!r?.success) { toast(r?.message || 'Bulk import failed', 'error'); setBulkImporting(false); return; }
      allResults = allResults.concat(r.data.results);
      created += r.data.created; errors += r.data.errors; skipped += r.data.skipped;
    }
    // Refresh student list
    const sr = await api.call('getStudents', {});
    if (sr?.success) setStudents(sr.data);
    setBulkResult({ results: allResults, created, errors, skipped });
    setBulkImporting(false);
    toast(`✅ Bulk import done: ${created} created, ${skipped} skipped, ${errors} errors`, created > 0 ? 'success' : 'error');
  }

  const sf  = k => e => setForm(p => ({ ...p, [k]: e.target.value }));
  const sfb = k => e => setForm(p => ({ ...p, [k]: e.target.checked }));
  const canEdit = role === 'admin' || role === 'principal';

  // ── CSV template download ─────────────────────────────────────────
  function downloadTemplate() {
    const headers = 'name,fatherName,motherName,class,section,rollNo,dob,gender,mobile,email,address,bloodGroup';
    const sample  = 'Aryan Sharma,Rajesh Sharma,Sunita Sharma,X,A,1,2009-03-15,Male,9876543210,aryan@mail.com,14 Gomti Nagar,B+';
    const blob    = new Blob([headers + '\n' + sample], { type: 'text/csv' });
    const a       = document.createElement('a');
    a.href        = URL.createObjectURL(blob);
    a.download    = 'students_import_template.csv';
    a.click();
  }

  // ── Render ────────────────────────────────────────────────────────
  return React.createElement('div', null,
    // Header
    React.createElement('div', { style:{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:20, flexWrap:'wrap', gap:10 } },
      React.createElement('h2', { style:{ fontSize:20, fontWeight:800 } }, '👨‍🎓 Students'),
      canEdit && React.createElement('div', { style:{ display:'flex', gap:8 } },
        React.createElement('button', { className:'btn btn-outline btn-sm', onClick:()=>{ setBulkRows([]); setBulkResult(null); setModal('bulk'); } }, '📤 Bulk Import'),
        React.createElement('select', {
        className:'form-select',
        style:{ width:90, fontSize:12 },
        value: pageSize,
        onChange: e => { setPageSize(parseInt(e.target.value)); setPage(1); },
        title: 'Rows per page'
      },
        [10,25,50,100].map(n => React.createElement('option', { key:n, value:n }, n + ' / page'))
      ),
      React.createElement('button', { className:'btn btn-primary btn-sm', onClick:openAdd }, '+ Add Student')
      )
    ),

    // Filters + search
    React.createElement('div', { style:{ display:'flex', gap:10, marginBottom:16, flexWrap:'wrap', alignItems:'center' } },
      React.createElement('select', { className:'form-input', style:{ width:130 }, value:classF, onChange:e=>setClassF(e.target.value) },
        ['All',...CLASSES].map(c => React.createElement('option',{key:c},c))),
      React.createElement('input', { className:'form-input', placeholder:'Search name, adm no, mobile, father…', value:search, onChange:e=>setSearch(e.target.value), style:{ flex:1, minWidth:200 } }),
      React.createElement('span', { style:{ fontSize:12, color:'#6b7280', whiteSpace:'nowrap' } },
        loading ? 'Loading…' : `${filtered.length} students`)
    ),

    // Table
    React.createElement('div', { className:'card' },
      React.createElement('div', { className:'table-wrap' },
        React.createElement('table', { className:'table' },
          React.createElement('thead', null, React.createElement('tr', null,
            ['Photo','Adm No','Name','Class','Father','Mobile','Bus','Action'].map(h=>
              React.createElement('th',{key:h},h))
          )),
          React.createElement('tbody', null,
            loading
              ? React.createElement('tr', null, React.createElement('td', { colSpan:8 }, React.createElement(ModuleLoader, { rows: 6 })))
              : paginated.length === 0
              ? React.createElement('tr', null, React.createElement('td', { colSpan:8, style:{ textAlign:'center', padding:24, color:'#9ca3af' } }, 'No students found'))
              : paginated.map(s => React.createElement('tr', { key: s.admissionNo||s.id },
                  React.createElement('td', null,
                    s.photo
                      ? React.createElement('img', { src:s.photo, style:{ width:32, height:32, borderRadius:'50%', objectFit:'cover', border:'2px solid #e5e7eb' }, alt:'photo', referrerPolicy:'no-referrer', onError:(e)=>{ e.target.style.display='none'; e.target.nextSibling.style.display='flex'; } })
                      : null,
                    React.createElement('div', { style:{ width:32, height:32, borderRadius:'50%', background:'#e5e7eb', display: s.photo ? 'none' : 'flex', alignItems:'center', justifyContent:'center', fontSize:14 } }, '👤')
                  ),
                  React.createElement('td', { style:{ fontFamily:'monospace', fontSize:11 } }, s.admissionNo||s.id),
                  React.createElement('td', { style:{ fontWeight:600 } }, s.name),
                  React.createElement('td', null, React.createElement('span',{className:'badge badge-blue'}, s.class+(s.section?'-'+s.section:''))),
                  React.createElement('td', null, s.fatherName||'—'),
                  React.createElement('td', null, s.mobile||'—'),
                  React.createElement('td', null, s.hasBus
                    ? React.createElement('span',{className:'badge badge-green'},'🚌 '+(s.routeName||'Yes'))
                    : React.createElement('span',{style:{color:'#9ca3af',fontSize:11}},'—')),
                  React.createElement('td', null, canEdit &&
                    React.createElement('button',{className:'btn btn-outline btn-xs', onClick:()=>openEdit(s)},'✏️ Edit'))
                ))
          )
        )
      ),
      // Pagination — always show when there are multiple pages or more than 25 rows
      React.createElement(Pagination, {
        page: page,
        totalPages: totalPages,
        total: displayStudents.length,
        pageSize: PAGE_SIZE,
        onPageChange: setPage,
        itemLabel: 'students'
      })
    ),

    // ── Add/Edit Modal ──────────────────────────────────────────────
    modal && modal !== 'bulk' && React.createElement('div', { className:'modal-bg', onClick:()=>setModal(null) },
      React.createElement('div', { className:'modal-box', style:{ maxWidth:680, maxHeight:'92vh', overflowY:'auto' }, onClick:e=>e.stopPropagation() },
        React.createElement('div', { style:{ display:'flex', justifyContent:'space-between', marginBottom:16 } },
          React.createElement('h3', { style:{ fontWeight:800, fontSize:17 } },
            modal==='add' ? '➕ Add New Student' : '✏️ Edit Student — ' + form.admissionNo),
          React.createElement('button', { onClick:()=>setModal(null), style:{ background:'none', border:'none', fontSize:22, cursor:'pointer', color:'#6b7280' } }, '×')
        ),

        // Photo upload section
        React.createElement('div', { style:{ display:'flex', alignItems:'center', gap:16, marginBottom:16, padding:12, background:'#f8fafc', borderRadius:8 } },
          React.createElement('div', { style:{ width:72, height:72, borderRadius:'50%', border:'2px dashed #d1d5db', overflow:'hidden', flexShrink:0, display:'flex', alignItems:'center', justifyContent:'center', background:'#fff' } },
            photoPreview
              ? React.createElement('img', { src:photoPreview, style:{ width:'100%', height:'100%', objectFit:'cover' }, alt:'preview' })
              : React.createElement('span', { style:{ fontSize:28 } }, '👤')
          ),
          React.createElement('div', null,
            React.createElement('div', { style:{ fontWeight:600, fontSize:13, marginBottom:4 } }, 'Student Photo'),
            React.createElement('label', { style:{ cursor:'pointer', background:'#1a56db', color:'#fff', padding:'5px 12px', borderRadius:6, fontSize:12, fontWeight:600 } },
              '📷 Upload Photo',
              React.createElement('input', { type:'file', accept:'image/*', style:{ display:'none' }, onChange:handlePhotoChange })
            ),
            React.createElement('div', { style:{ fontSize:11, color:'#9ca3af', marginTop:4 } }, 'JPG/PNG · Max 500 KB')
          )
        ),

        // Form grid
        React.createElement('div', { style:{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10 } },
          React.createElement(FG,{label:'Student Name *'}, React.createElement(FI,{field:'name',placeholder:'Full name',form,onChange:sf})),
          React.createElement(FG,{label:'Admission No'}, React.createElement(FI,{field:'admissionNo',placeholder:'Auto-generated',disabled:modal==='edit',form,onChange:sf})),
          React.createElement(FG,{label:'Class *'},       React.createElement(FSel,{field:'class',opts:CLASSES,form,onChange:sf})),
          React.createElement(FG,{label:'Section'},       React.createElement(FSel,{field:'section',opts:SECTIONS,form,onChange:sf})),
          React.createElement(FG,{label:'Roll No'},       React.createElement(FI,{field:'rollNo',type:'number',placeholder:'Roll number',form,onChange:sf})),
          React.createElement(FG,{label:'Gender'},        React.createElement(FSel,{field:'gender',opts:GENDER_OPTS,form,onChange:sf})),
          React.createElement(FG,{label:'Date of Birth'}, React.createElement(FI,{field:'dob',type:'date',form,onChange:sf})),
          React.createElement(FG,{label:'Blood Group'},   React.createElement(FSel,{field:'bloodGroup',opts:BLOOD_GROUPS,form,onChange:sf})),
          React.createElement(FG,{label:"Father's Name *"}, React.createElement(FI,{field:'fatherName',placeholder:"Father's full name",form,onChange:sf})),
          React.createElement(FG,{label:"Mother's Name"},   React.createElement(FI,{field:'motherName',placeholder:"Mother's full name",form,onChange:sf})),
          React.createElement(FG,{label:'Mobile No *'},   React.createElement(FI,{field:'mobile',type:'tel',placeholder:'10-digit mobile',form,onChange:sf})),
          React.createElement(FG,{label:'Email'},         React.createElement(FI,{field:'email',type:'email',placeholder:'parent@email.com',form,onChange:sf})),
          React.createElement(FG,{label:'Address',span:true}, React.createElement(FI,{field:'address',placeholder:'Full address',form,onChange:sf})),
          React.createElement(FG,{label:'Bus Required?'},
            React.createElement('select',{className:'form-select',value:form.hasBus?'Yes':'No',
              onChange:e=>setForm(p=>({...p,hasBus:e.target.value==='Yes',routeName:e.target.value==='No'?'':p.routeName}))},
              ['No','Yes'].map(o=>React.createElement('option',{key:o},o)))
          ),
          form.hasBus && React.createElement(FG,{label:'Bus Route'},
            React.createElement('select',{className:'form-select',value:form.routeName||'',onChange:sf('routeName')},
              React.createElement('option',{value:''},'Select route'),
              routes.map(r=>React.createElement('option',{key:r.id,value:r.routeName},r.routeName+' — ₹'+r.fee+'/mo'))
            )
          )
        ),
        // ── Fee auto-apply section (add only) ─────────────────────
        modal === 'add' && React.createElement('div', { style:{ background:'#eff6ff', border:'1px solid #bfdbfe', borderRadius:10, padding:'14px 16px', margin:'12px 0' } },
          React.createElement('div', { style:{ fontWeight:700, fontSize:13, marginBottom:10, color:'#1e40af' } }, '💰 Fee Application'),
          React.createElement('div', { style:{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10, marginBottom:10 } },
            React.createElement('div', null,
              React.createElement('label', { className:'form-label' }, 'Apply Monthly Fees From'),
              React.createElement('select', { className:'form-select', value:form.applyFeeFrom, onChange:sf('applyFeeFrom') },
                React.createElement('option', { value:'' }, '— Current Month —'),
                ['April','May','June','July','August','September','October','November','December','January','February','March'].map(m => React.createElement('option', { key:m, value:m }, m))
              )
            ),
            React.createElement('div', null,
              React.createElement('label', { className:'form-label' }, 'Admission Fee'),
              React.createElement('label', { style:{ display:'flex', alignItems:'center', gap:8, marginTop:6, cursor:'pointer', fontSize:13 } },
                React.createElement('input', { type:'checkbox', checked:!!form.applyAdmissionFee, onChange:sfb('applyAdmissionFee') }),
                'Auto-apply on joining'
              )
            )
          ),
          (feeConfig.filter(fc => fc.class === form.class || fc.class === 'All' || !fc.class)).length > 0
            ? React.createElement('div', null,
                React.createElement('div', { style:{ fontSize:11, color:'#1e40af', fontWeight:600, marginBottom:6 } }, 'Will apply for Class ' + form.class + ':'),
                React.createElement('div', { style:{ display:'flex', flexWrap:'wrap', gap:6 } },
                  feeConfig
                    .filter(fc => fc.class === form.class || fc.class === 'All' || !fc.class)
                    .map((fc, i) => React.createElement('span', { key:i, style:{ background:'#dbeafe', color:'#1e40af', padding:'2px 8px', borderRadius:6, fontSize:11, fontWeight:600 } },
                      (fc.feeTypeName || 'Fee') + ' ₹' + parseFloat(fc.amount||0).toLocaleString('en-IN')
                    ))
                )
              )
            : React.createElement('div', { style:{ fontSize:11, color:'#9ca3af', fontStyle:'italic' } }, 'No fee config for this class. Set up in Fee Config first.')
        ),

        // Welcome email toggle (add only)
        modal==='add' && React.createElement('div',{style:{background:'#eff6ff',borderRadius:8,padding:'10px 14px',margin:'12px 0',fontSize:13}},
          React.createElement('label',{style:{display:'flex',alignItems:'center',gap:8,cursor:'pointer',fontWeight:600,color:'#1d4ed8'}},
            React.createElement('input',{type:'checkbox',checked:!!form.sendWelcome,onChange:sfb('sendWelcome')}),
            '📧 Send welcome email with portal login credentials'
          ),
          form.sendWelcome && !form.email && React.createElement('div',{style:{fontSize:11,color:'#dc2626',marginTop:4}},'⚠️ Add email above to send welcome')
        ),
        React.createElement('div',{style:{display:'flex',gap:10,marginTop:16}},
          React.createElement('button',{className:'btn btn-primary w-full',onClick:save,disabled:saving},saving?'Saving…':modal==='add'?'✅ Add Student':'💾 Save Changes'),
          React.createElement('button',{className:'btn btn-outline',onClick:()=>setModal(null)},'Cancel')
        )
      )
    ),

    // ── Bulk Import Modal ───────────────────────────────────────────
    modal === 'bulk' && React.createElement('div', { className:'modal-bg', onClick:()=>setModal(null) },
      React.createElement('div', { className:'modal-box', style:{ maxWidth:720, maxHeight:'92vh', overflowY:'auto' }, onClick:e=>e.stopPropagation() },
        React.createElement('div', { style:{ display:'flex', justifyContent:'space-between', marginBottom:16 } },
          React.createElement('h3', { style:{ fontWeight:800, fontSize:17 } }, '📤 Bulk Student Import'),
          React.createElement('button', { onClick:()=>setModal(null), style:{ background:'none', border:'none', fontSize:22, cursor:'pointer' } }, '×')
        ),

        // Instructions
        React.createElement('div', { style:{ background:'#f0fdf4', border:'1px solid #bbf7d0', borderRadius:8, padding:14, marginBottom:14, fontSize:13 } },
          React.createElement('div', { style:{ fontWeight:700, marginBottom:6, color:'#15803d' } }, '📋 CSV Import Instructions'),
          React.createElement('ul', { style:{ margin:0, paddingLeft:18, lineHeight:2, color:'#166534' } },
            React.createElement('li', null, 'Required columns: ', React.createElement('code', { style:{ background:'#dcfce7', padding:'1px 5px', borderRadius:4 } }, 'name, fatherName, class, mobile')),
            React.createElement('li', null, 'Optional: section, rollNo, dob (YYYY-MM-DD), gender, motherName, email, address, bloodGroup'),
            React.createElement('li', null, 'Max 500 rows per upload · Duplicates auto-skipped'),
            React.createElement('li', null, 'Handles 2500+ students via auto-batching')
          )
        ),

        // Download template
        React.createElement('div', { style:{ display:'flex', gap:10, marginBottom:12 } },
          React.createElement('button', { className:'btn btn-outline btn-sm', onClick:downloadTemplate }, '⬇️ Download CSV Template'),
          React.createElement('label', { className:'btn btn-primary btn-sm', style:{ cursor:'pointer' } },
            '📂 Choose CSV File',
            React.createElement('input', { type:'file', accept:'.csv,text/csv', style:{ display:'none' }, ref:csvInputRef, onChange:handleCsvFile })
          )
        ),

        // Preview
        bulkRows.length > 0 && !bulkResult && React.createElement('div', { style:{ marginBottom:12 } },
          React.createElement('div', { style:{ fontWeight:600, marginBottom:8, fontSize:14 } }, `✅ ${bulkRows.length} rows parsed — preview (first 5):`),
          React.createElement('div', { className:'table-wrap', style:{ maxHeight:200, overflowY:'auto' } },
            React.createElement('table', { className:'table', style:{ fontSize:11 } },
              React.createElement('thead', null, React.createElement('tr', null,
                Object.keys(bulkRows[0]).slice(0,6).map(k => React.createElement('th',{key:k},k))
              )),
              React.createElement('tbody', null,
                bulkRows.slice(0,5).map((r,i) => React.createElement('tr',{key:i},
                  Object.keys(r).slice(0,6).map(k => React.createElement('td',{key:k, style:{maxWidth:100,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}, r[k]||'—'))
                ))
              )
            )
          ),
          React.createElement('button', { className:'btn btn-primary', style:{ marginTop:12, width:'100%' }, onClick:runBulkImport, disabled:bulkImporting },
            bulkImporting ? `⏳ Importing ${bulkRows.length} students…` : `⬆️ Import ${bulkRows.length} Students`)
        ),

        // Results
        bulkResult && React.createElement('div', null,
          React.createElement('div', { style:{ display:'flex', gap:10, marginBottom:12 } },
            React.createElement('div', { style:{ flex:1, background:'#f0fdf4', border:'1px solid #bbf7d0', borderRadius:8, padding:12, textAlign:'center' } },
              React.createElement('div', { style:{ fontSize:22, fontWeight:800, color:'#15803d' } }, bulkResult.created),
              React.createElement('div', { style:{ fontSize:12, color:'#166534' } }, 'Created')
            ),
            React.createElement('div', { style:{ flex:1, background:'#fefce8', border:'1px solid #fef08a', borderRadius:8, padding:12, textAlign:'center' } },
              React.createElement('div', { style:{ fontSize:22, fontWeight:800, color:'#854d0e' } }, bulkResult.skipped),
              React.createElement('div', { style:{ fontSize:12, color:'#713f12' } }, 'Skipped (dup)')
            ),
            React.createElement('div', { style:{ flex:1, background:'#fef2f2', border:'1px solid #fecaca', borderRadius:8, padding:12, textAlign:'center' } },
              React.createElement('div', { style:{ fontSize:22, fontWeight:800, color:'#dc2626' } }, bulkResult.errors),
              React.createElement('div', { style:{ fontSize:12, color:'#b91c1c' } }, 'Errors')
            )
          ),
          bulkResult.errors > 0 && React.createElement('div', { className:'table-wrap', style:{ maxHeight:200, overflowY:'auto' } },
            React.createElement('table', { className:'table', style:{ fontSize:11 } },
              React.createElement('thead', null, React.createElement('tr', null, ['Row','Name','Error'].map(h=>React.createElement('th',{key:h},h)))),
              React.createElement('tbody', null,
                bulkResult.results.filter(r=>r.status==='error').map((r,i)=>
                  React.createElement('tr',{key:i},
                    React.createElement('td',null,r.row),
                    React.createElement('td',null,r.name||'—'),
                    React.createElement('td',{style:{color:'#dc2626'}},r.reason)
                  )
                )
              )
            )
          )
        )
      )
    )
  );
}
