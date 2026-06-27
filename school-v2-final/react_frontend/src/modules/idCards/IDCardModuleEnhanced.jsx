// modules/idCards/IDCardModuleEnhanced.jsx  — Professional dual-sided ID Card
import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../../context/AppContext.jsx';
import { CLASSES } from '../../utils/constants.js';

export function IDCardModuleEnhanced({ toast, role }) {
  const { api, branding } = useApp();
  const [students, setStudents]   = useState([]);
  const [loading, setLoading]     = useState(true);
  const [classF, setClassF]       = useState('All');
  const [search, setSearch]       = useState('');
  const [selected, setSelected]   = useState(new Set());
  const [preview, setPreview]     = useState(null); // student being previewed
  const printRef = useRef(null);

  useEffect(() => {
    api.call('getStudents', {}).then(r => {
      if (r?.success) setStudents(r.data);
      else toast(r?.message || 'Failed to load', 'error');
      setLoading(false);
    });
  }, [api]);

  const filtered = students.filter(s =>
    (classF === 'All' || s.class === classF) &&
    (!search || s.name?.toLowerCase().includes(search.toLowerCase()) ||
     String(s.admissionNo ?? '').includes(search))
  );

  function toggleSelect(id) {
    setSelected(p => {
      const n = new Set(p);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  }
  function selectAll() {
    setSelected(filtered.length === selected.size
      ? new Set()
      : new Set(filtered.map(s => s.admissionNo || s.id))
    );
  }

  function printCards() {
    const ids = selected.size > 0
      ? [...selected]
      : filtered.map(s => s.admissionNo || s.id);
    const toPrint = students.filter(s => ids.includes(s.admissionNo || s.id));
    if (!toPrint.length) { toast('No students selected', 'error'); return; }
    const win = window.open('', '_blank', 'width=900,height=700');
    win.document.write(buildPrintHTML(toPrint, branding));
    win.document.close();
    win.focus();
    win.print();
  }

  const schoolColor = branding?.primaryColor || '#1a56db';

  return React.createElement('div', null,
    // Header
    React.createElement('div', { style:{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:20, flexWrap:'wrap', gap:10 } },
      React.createElement('h2', { style:{ fontSize:20, fontWeight:800 } }, '🪪 ID Card Generator'),
      React.createElement('div', { style:{ display:'flex', gap:8 } },
        React.createElement('button', { className:'btn btn-outline btn-sm', onClick:selectAll },
          selected.size === filtered.length ? '☐ Deselect All' : '☑ Select All'),
        React.createElement('button', { className:'btn btn-primary btn-sm', onClick:printCards },
          `🖨️ Print ${selected.size || filtered.length} Cards`)
      )
    ),

    // Filters
    React.createElement('div', { style:{ display:'flex', gap:10, marginBottom:16, flexWrap:'wrap' } },
      React.createElement('select', { className:'form-input', style:{ width:130 }, value:classF, onChange:e=>setClassF(e.target.value) },
        ['All',...CLASSES].map(c => React.createElement('option',{key:c},c))),
      React.createElement('input', { className:'form-input', placeholder:'Search by name or Adm No…', value:search, onChange:e=>setSearch(e.target.value), style:{ flex:1, minWidth:200 } }),
      React.createElement('span', { style:{ alignSelf:'center', fontSize:12, color:'#6b7280' } }, `${filtered.length} students`)
    ),

    // Card grid preview
    loading
      ? React.createElement('div', { style:{ textAlign:'center', padding:60, color:'#9ca3af' } }, '⏳ Loading…')
      : React.createElement('div', { style:{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(280px,1fr))', gap:16 } },
          filtered.slice(0, 50).map(s => React.createElement('div', {
            key: s.admissionNo || s.id,
            style:{ cursor:'pointer', transition:'transform .15s', transform: selected.has(s.admissionNo||s.id) ? 'scale(1.02)' : 'scale(1)' },
            onClick: () => toggleSelect(s.admissionNo || s.id)
          },
            IDCard({ s, branding, selected: selected.has(s.admissionNo||s.id), onPreview: ()=>setPreview(s) })
          ))
        ),

    filtered.length > 50 && React.createElement('div', { style:{ textAlign:'center', marginTop:12, color:'#6b7280', fontSize:13 } },
      `Showing 50 of ${filtered.length}. Use filters to narrow down, or print all directly.`),

    // Preview modal
    preview && React.createElement('div', { className:'modal-bg', onClick:()=>setPreview(null) },
      React.createElement('div', { style:{ background:'transparent', padding:20, display:'flex', flexDirection:'column', alignItems:'center', gap:16 }, onClick:e=>e.stopPropagation() },
        React.createElement('div', { style:{ color:'#fff', fontSize:14, marginBottom:4 } }, '🖨️ Preview — click outside to close'),
        React.createElement('div', { style:{ display:'flex', gap:16, flexWrap:'wrap', justifyContent:'center' } },
          React.createElement('div', null,
            React.createElement('div', { style:{ fontSize:11, color:'#cbd5e1', marginBottom:6, textAlign:'center' } }, 'FRONT'),
            IDCardFront({ s: preview, branding })
          ),
          React.createElement('div', null,
            React.createElement('div', { style:{ fontSize:11, color:'#cbd5e1', marginBottom:6, textAlign:'center' } }, 'BACK'),
            IDCardBack({ s: preview, branding })
          )
        ),
        React.createElement('button', { className:'btn btn-primary', onClick:()=>{ setPreview(null); setSelected(new Set([preview.admissionNo||preview.id])); setTimeout(printCards,100); } }, '🖨️ Print This Card')
      )
    )
  );
}

// ── ID Card Front ─────────────────────────────────────────────────
function IDCardFront({ s, branding, selected }) {
  const color    = branding?.primaryColor || '#1a56db';
  const school   = branding?.name || 'Vidya Mandir Public School';
  const board    = branding?.board || 'CBSE';
  const affNo    = branding?.affNo ? `Aff. No: ${branding.affNo}` : '';
  const year     = branding?.academicYear || '2025-26';
  const logoUrl  = branding?.logoUrl || '';

  const cardStyle = {
    width: 270, minHeight: 170, borderRadius: 12,
    overflow: 'hidden', boxShadow: selected
      ? `0 0 0 3px #22c55e, 0 8px 24px rgba(0,0,0,.3)`
      : '0 4px 16px rgba(0,0,0,.18)',
    fontFamily: "'Segoe UI', Arial, sans-serif",
    background: '#fff', position: 'relative',
    border: `1px solid ${color}22`,
    userSelect: 'none',
  };

  return React.createElement('div', { style: cardStyle },
    // Header strip
    React.createElement('div', { style:{
      background: `linear-gradient(135deg, ${color} 0%, ${adjustColor(color,-30)} 100%)`,
      padding: '10px 12px', display: 'flex', alignItems: 'center', gap: 10
    }},
      logoUrl
        ? React.createElement('img', { src:logoUrl, style:{ width:36, height:36, borderRadius:6, background:'#fff', objectFit:'contain', padding:2 }, alt:'logo' })
        : React.createElement('div', { style:{ width:36, height:36, borderRadius:6, background:'rgba(255,255,255,0.2)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:20 } }, '🏛️'),
      React.createElement('div', null,
        React.createElement('div', { style:{ color:'#fff', fontWeight:800, fontSize:11, lineHeight:1.3 } }, school),
        React.createElement('div', { style:{ color:'rgba(255,255,255,0.8)', fontSize:9 } }, `${board} · ${affNo}`),
        React.createElement('div', { style:{ color:'rgba(255,255,255,0.7)', fontSize:9 } }, `Session ${year}`)
      )
    ),

    // Body
    React.createElement('div', { style:{ display:'flex', gap:10, padding:'10px 12px' }},
      // Photo
      React.createElement('div', { style:{
        width: 62, height: 72, borderRadius: 8, overflow:'hidden', flexShrink:0,
        border: `2px solid ${color}`, background: '#f3f4f6',
        display:'flex', alignItems:'center', justifyContent:'center'
      }},
        s.photo
          ? React.createElement('img', { src:s.photo, style:{ width:'100%', height:'100%', objectFit:'cover' }, alt:'photo' })
          : React.createElement('div', { style:{ fontSize:30, opacity:.4 } }, '👤')
      ),

      // Info
      React.createElement('div', { style:{ flex:1, fontSize:10 }},
        React.createElement('div', { style:{ fontWeight:800, fontSize:13, color:'#111', lineHeight:1.2, marginBottom:4 } }, s.name),
        InfoRow('Class', s.class + (s.section ? '-' + s.section : '') + (s.rollNo ? '  Roll: ' + s.rollNo : '')),
        InfoRow("Father", s.fatherName || '—'),
        InfoRow('Adm No', s.admissionNo || s.id, color),
        InfoRow('DOB', formatDate(s.dob)),
        s.bloodGroup && InfoRow('Blood', s.bloodGroup, '#dc2626'),
        s.mobile && InfoRow('Mobile', s.mobile)
      )
    ),

    // Footer bar
    React.createElement('div', { style:{
      background: `${color}11`, borderTop: `1px solid ${color}33`,
      padding: '4px 12px', display:'flex', justifyContent:'space-between', alignItems:'center'
    }},
      React.createElement('span', { style:{ fontSize:9, color: '#6b7280' } }, branding?.website || ''),
      React.createElement('span', { style:{ fontSize:9, fontWeight:700, color: color } }, 'STUDENT ID')
    )
  );
}

// ── ID Card Back ──────────────────────────────────────────────────
function IDCardBack({ s, branding }) {
  const color  = branding?.primaryColor || '#1a56db';
  const school = branding?.name || 'Vidya Mandir Public School';
  const phone  = branding?.phone || '';
  const email  = branding?.email || '';
  const addr   = branding?.city ? `${branding.city}` : '';

  return React.createElement('div', { style:{
    width:270, minHeight:170, borderRadius:12, overflow:'hidden',
    boxShadow:'0 4px 16px rgba(0,0,0,.18)', fontFamily:"'Segoe UI',Arial,sans-serif",
    background: '#fff', border:`1px solid ${color}22`,
  }},
    // Header
    React.createElement('div', { style:{
      background:`linear-gradient(135deg, ${adjustColor(color,-30)} 0%, ${color} 100%)`,
      padding:'8px 12px', color:'#fff', fontSize:10, fontWeight:700, letterSpacing:.5
    }}, 'CONTACT & INSTRUCTIONS'),

    // Rules
    React.createElement('div', { style:{ padding:'8px 12px', fontSize:9.5, lineHeight:1.8, color:'#374151' }},
      React.createElement('div', { style:{ fontWeight:700, fontSize:10, color:color, marginBottom:4 } }, '📋 Rules'),
      ['This card must be worn within school premises.', 'If found, please return to school office.', 'Card is non-transferable and must be produced on demand.', 'Report loss immediately to admin office.'].map((rule,i) =>
        React.createElement('div', { key:i, style:{ display:'flex', gap:6 } },
          React.createElement('span', { style:{ color:color, fontWeight:700 } }, `${i+1}.`),
          React.createElement('span', null, rule)
        )
      )
    ),

    // Divider
    React.createElement('div', { style:{ margin:'0 12px', borderTop:`1px dashed ${color}44` } }),

    // School contact
    React.createElement('div', { style:{ padding:'8px 12px', fontSize:9.5, lineHeight:1.9, color:'#374151' }},
      React.createElement('div', { style:{ fontWeight:700, fontSize:10, color:color, marginBottom:2 } }, '🏛️ ' + school),
      phone && React.createElement('div', null, `📞 ${phone}`),
      email && React.createElement('div', null, `✉️ ${email}`),
      addr  && React.createElement('div', null, `📍 ${addr}`)
    ),

    // Signature strip
    React.createElement('div', { style:{
      margin:'0 12px 8px', borderTop:`1px solid ${color}33`,
      display:'flex', justifyContent:'space-between', paddingTop:4, fontSize:9, color:'#6b7280'
    }},
      React.createElement('div', { style:{ textAlign:'center' } },
        React.createElement('div', { style:{ borderTop:'1px solid #374151', width:70, marginBottom:2 } }),
        'Student Signature'
      ),
      React.createElement('div', { style:{ textAlign:'center' } },
        React.createElement('div', { style:{ borderTop:'1px solid #374151', width:70, marginBottom:2 } }),
        'Principal Signature'
      )
    )
  );
}

function IDCard({ s, branding, selected, onPreview }) {
  return React.createElement('div', { style:{ position:'relative' } },
    IDCardFront({ s, branding, selected }),
    React.createElement('button', {
      style:{
        position:'absolute', top:6, right:6, background:'rgba(0,0,0,.5)',
        border:'none', borderRadius:20, padding:'2px 8px', color:'#fff',
        fontSize:10, cursor:'pointer', fontWeight:600, zIndex:1
      },
      onClick: e => { e.stopPropagation(); onPreview(); }
    }, '👁 Preview')
  );
}

// ── Helpers ───────────────────────────────────────────────────────
function InfoRow(label, value, color) {
  if (!value) return null;
  return React.createElement('div', { style:{ display:'flex', gap:4, marginBottom:2 }},
    React.createElement('span', { style:{ color:'#9ca3af', minWidth:40 } }, label + ':'),
    React.createElement('span', { style:{ fontWeight:600, color: color || '#111', flex:1 } }, value)
  );
}

function formatDate(d) {
  if (!d) return '';
  try { return new Date(d).toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' }); }
  catch(e) { return d; }
}

function adjustColor(hex, pct) {
  // Simple darken/lighten
  try {
    const n = parseInt(hex.replace('#',''), 16);
    const r = Math.max(0, Math.min(255, (n>>16) + pct));
    const g = Math.max(0, Math.min(255, ((n>>8)&0xFF) + pct));
    const b = Math.max(0, Math.min(255, (n&0xFF) + pct));
    return `rgb(${r},${g},${b})`;
  } catch(e) { return hex; }
}

// ── Print HTML ────────────────────────────────────────────────────
function buildPrintHTML(students, branding) {
  const color  = branding?.primaryColor || '#1a56db';
  const school = branding?.name || 'Vidya Mandir Public School';
  const board  = branding?.board || 'CBSE';
  const year   = branding?.academicYear || '2025-26';
  const affNo  = branding?.affNo ? `Aff. No: ${branding.affNo}` : '';
  const phone  = branding?.phone || '';
  const email  = branding?.email || '';
  const city   = branding?.city || '';
  const website= branding?.website || '';
  const logoUrl= branding?.logoUrl || '';

  function fmtDate(d) {
    if (!d) return '';
    try { return new Date(d).toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' }); }
    catch(e) { return d; }
  }

  function cardHTML(s) {
    const photoHTML = s.photo
      ? `<img src="${s.photo}" style="width:100%;height:100%;object-fit:cover;" />`
      : `<span style="font-size:28px;opacity:.4">👤</span>`;

    const front = `
<div class="card-face card-front">
  <div class="card-header">
    <div class="logo-wrap">
      ${logoUrl ? `<img src="${logoUrl}" style="width:100%;height:100%;object-fit:contain;" />` : '🏛️'}
    </div>
    <div>
      <div class="school-name">${school}</div>
      <div class="school-sub">${board} · ${affNo}</div>
      <div class="school-sub">Session ${year}</div>
    </div>
  </div>
  <div class="card-body">
    <div class="photo-wrap">${photoHTML}</div>
    <div class="info-col">
      <div class="student-name">${s.name || ''}</div>
      <div class="info-row"><span class="lbl">Class</span><span>${(s.class||'')}${s.section?'-'+s.section:''}${s.rollNo?' · Roll: '+s.rollNo:''}</span></div>
      <div class="info-row"><span class="lbl">Father</span><span>${s.fatherName||'—'}</span></div>
      <div class="info-row adm"><span class="lbl">Adm No</span><span>${s.admissionNo||s.id||''}</span></div>
      <div class="info-row"><span class="lbl">DOB</span><span>${fmtDate(s.dob)}</span></div>
      ${s.bloodGroup ? `<div class="info-row blood"><span class="lbl">Blood</span><span>${s.bloodGroup}</span></div>` : ''}
      ${s.mobile ? `<div class="info-row"><span class="lbl">Mobile</span><span>${s.mobile}</span></div>` : ''}
    </div>
  </div>
  <div class="card-footer">
    <span class="website">${website}</span>
    <span class="id-label">STUDENT ID</span>
  </div>
</div>`;

    const back = `
<div class="card-face card-back">
  <div class="back-header">CONTACT &amp; INSTRUCTIONS</div>
  <div class="rules">
    <div class="section-title">📋 Rules</div>
    <div class="rule"><span>1.</span><span>This card must be worn within school premises.</span></div>
    <div class="rule"><span>2.</span><span>If found, please return to school office.</span></div>
    <div class="rule"><span>3.</span><span>Card is non-transferable and must be produced on demand.</span></div>
    <div class="rule"><span>4.</span><span>Report loss immediately to admin office.</span></div>
  </div>
  <div class="divider"></div>
  <div class="contact">
    <div class="section-title">🏛️ ${school}</div>
    ${phone ? `<div>📞 ${phone}</div>` : ''}
    ${email ? `<div>✉️ ${email}</div>` : ''}
    ${city  ? `<div>📍 ${city}</div>` : ''}
  </div>
  <div class="sig-row">
    <div class="sig-box"><div class="sig-line"></div><div>Student Signature</div></div>
    <div class="sig-box"><div class="sig-line"></div><div>Principal Signature</div></div>
  </div>
</div>`;

    return `<div class="card-wrap">${front}${back}</div>`;
  }

  return `<!DOCTYPE html><html><head><meta charset="utf-8" />
<title>ID Cards — ${school}</title>
<style>
  @page { size: A4 portrait; margin: 10mm; }
  * { box-sizing: border-box; margin:0; padding:0; }
  body { font-family: 'Segoe UI', Arial, sans-serif; background:#fff; }
  .page { display:flex; flex-wrap:wrap; gap:8mm; padding:4mm; }
  .card-wrap { display:flex; gap:4mm; page-break-inside:avoid; margin-bottom:4mm; }
  .card-face { width:86mm; min-height:54mm; border-radius:4mm; overflow:hidden; border:0.5pt solid ${color}44; }

  /* FRONT */
  .card-front {}
  .card-header { background:linear-gradient(135deg,${color},${color}cc); padding:3mm 4mm; display:flex; align-items:center; gap:3mm; }
  .logo-wrap { width:10mm; height:10mm; border-radius:2mm; background:rgba(255,255,255,.2); display:flex; align-items:center; justify-content:center; font-size:7mm; overflow:hidden; flex-shrink:0; }
  .school-name { color:#fff; font-weight:800; font-size:7.5pt; line-height:1.3; }
  .school-sub { color:rgba(255,255,255,.8); font-size:6pt; }
  .card-body { display:flex; gap:3mm; padding:3mm; }
  .photo-wrap { width:18mm; height:22mm; border-radius:2mm; overflow:hidden; border:0.5pt solid ${color}; background:#f3f4f6; display:flex; align-items:center; justify-content:center; flex-shrink:0; }
  .info-col { flex:1; font-size:6.5pt; }
  .student-name { font-weight:800; font-size:8.5pt; color:#111; margin-bottom:1.5mm; line-height:1.2; }
  .info-row { display:flex; gap:2mm; margin-bottom:1mm; }
  .lbl { color:#9ca3af; min-width:12mm; }
  .adm span:last-child { font-weight:700; color:${color}; }
  .blood span:last-child { font-weight:700; color:#dc2626; }
  .card-footer { background:${color}11; border-top:0.5pt solid ${color}33; padding:1.5mm 4mm; display:flex; justify-content:space-between; font-size:6pt; }
  .website { color:#9ca3af; }
  .id-label { font-weight:700; color:${color}; letter-spacing:.5pt; }

  /* BACK */
  .card-back { background:#fff; }
  .back-header { background:linear-gradient(135deg,${color}cc,${color}); color:#fff; padding:2mm 4mm; font-size:6.5pt; font-weight:700; letter-spacing:.3pt; }
  .rules, .contact { padding:2mm 4mm; font-size:6pt; line-height:1.8; color:#374151; }
  .section-title { font-weight:700; font-size:6.5pt; color:${color}; margin-bottom:1mm; }
  .rule { display:flex; gap:2mm; }
  .rule span:first-child { color:${color}; font-weight:700; min-width:4mm; }
  .divider { margin:0 4mm; border-top:0.5pt dashed ${color}44; }
  .sig-row { display:flex; justify-content:space-between; padding:2mm 4mm 2.5mm; }
  .sig-box { text-align:center; font-size:5.5pt; color:#6b7280; }
  .sig-line { border-top:0.5pt solid #374151; width:22mm; margin:0 auto 1mm; }

  @media print {
    .no-print { display:none; }
    body { -webkit-print-color-adjust:exact; print-color-adjust:exact; color-adjust:exact; }
  }
</style>
</head><body>
<div class="no-print" style="padding:10px;background:#1a56db;color:#fff;text-align:center;font-size:13px">
  🖨️ ID Cards ready — ${students.length} cards · Use Ctrl+P or the print dialog below
  <button onclick="window.print()" style="margin-left:16px;background:#fff;color:#1a56db;border:none;padding:5px 16px;border-radius:4px;font-weight:700;cursor:pointer">Print Now</button>
</div>
<div class="page">
${students.map(s => cardHTML(s)).join('\n')}
</div>
</body></html>`;
}
