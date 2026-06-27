// modules/admitCards/AdmitCardModuleEnhanced.jsx
// FIX: Added PrintPreview import, real schedule from API, save/load admit card configs, row button fix

import React, { useState, useEffect, useCallback } from 'react';
import { useApp } from '../../context/AppContext.jsx';
import { PrintPreview } from '../../components/PrintPreview.jsx';

export function AdmitCardModuleEnhanced({ toast }) {
  const { api, branding } = useApp();
  const [students, setStudents] = useState([]);
  const [studentsLoading, setStudentsLoading] = useState(true);
  const [exams, setExams] = useState([]);
  const [examsLoading, setExamsLoading] = useState(true);
  const [examId, setExamId] = useState('');
  const [classF, setClassF] = useState('All');
  const [sel, setSel] = useState(new Set());
  const [preview, setPreview] = useState(false);
  const [schedule, setSchedule] = useState([]);
  const [scheduleLoading, setScheduleLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedConfigs, setSavedConfigs] = useState([]);
  const [instructions, setInstructions] = useState(
    '1. Carry this admit card to the examination hall.\n2. No electronic devices allowed.\n3. Report 30 minutes before exam.\n4. Keep this card safe throughout the examination.'
  );

  // Load students
  useEffect(function() {
    api.call('getStudents', {}).then(function(r) {
      if (r && r.success && Array.isArray(r.data) && r.data.length) {
        setStudents(r.data.map(function(s) { return Object.assign({}, s, { admissionNo: s.admissionNo || s.id }); }));
      } else {
        setStudents([]);
        if (!r || !r.success) toast && toast((r && r.message) || 'Failed to load students', 'error');
      }
      setStudentsLoading(false);
    }).catch(function() {
      setStudents([]);
      setStudentsLoading(false);
      toast && toast('Network error loading students', 'error');
    });
  }, [api]);

  // Load exams
  useEffect(function() {
    api.call('getExams', {}).then(function(r) {
      if (r && r.success && Array.isArray(r.data) && r.data.length) {
        setExams(r.data);
        setExamId(r.data[0].id || '');
      } else {
        setExams([]);
      }
      setExamsLoading(false);
    }).catch(function() {
      setExams([]);
      setExamsLoading(false);
    });
  }, [api]);

  // Load saved admit card configs
  useEffect(function() {
    api.call('getAdmitCards', {}).then(function(r) {
      if (r && r.success && Array.isArray(r.data)) {
        setSavedConfigs(r.data);
      }
    }).catch(function() {});
  }, [api]);

  // Load schedule when examId changes
  useEffect(function() {
    if (!examId) return;
    setScheduleLoading(true);
    api.call('getSchedule', { examId: examId }).then(function(r) {
      if (r && r.success && Array.isArray(r.data)) {
        setSchedule(r.data);
      } else {
        setSchedule([]);
      }
      setScheduleLoading(false);
    }).catch(function() {
      setSchedule([]);
      setScheduleLoading(false);
    });
  }, [api, examId]);

  const selExam = exams.find(function(e) { return e.id === examId; });
  const examClasses = selExam ? (Array.isArray(selExam.classes) ? selExam.classes : (selExam.classes ? String(selExam.classes).split(',').map(function(s){return s.trim();}) : [])) : [];
  const allClasses = ['All', ...examClasses];
  // FIX: match student class to exam classes flexibly (exam may store "10" or "10-A"; student has s.class="10")
  function studentInExam(s) {
    if (examClasses.length === 0) return true; // no exam class restriction
    var sc = String(s.class || '').trim();
    return examClasses.some(function(ec) {
      var e = String(ec || '').trim();
      return e === sc || e.startsWith(sc + '-') || sc.startsWith(e + '-') || e.startsWith(sc + ' ') || sc.startsWith(e + ' ');
    });
  }
  const filtered = students.filter(function(s) { return (classF === 'All' || s.class === classF) && studentInExam(s); });
  const sorted = [...filtered].filter(function(s) { return sel.has(s.admissionNo || s.id); }).sort(function(a, b) { return (parseInt(a.roll) || 0) - (parseInt(b.roll) || 0); });
  const toggleAll = function() { sel.size === filtered.length ? setSel(new Set()) : setSel(new Set(filtered.map(function(s) { return s.admissionNo || s.id; }))); };
  const toggle = function(id) { setSel(function(p) { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; }); };

  // Save admit card config to backend
  async function saveAdmitCardConfig() {
    if (!examId) { toast && toast('Select an exam first', 'error'); return; }
    setSaving(true);
    const payload = {
      examId: examId,
      examName: selExam ? selExam.name : examId,
      instructions: instructions,
      classFilter: classF,
      savedAt: new Date().toISOString(),
    };
    const r = await api.call('saveAdmitCard', payload).catch(function() { return null; });
    setSaving(false);
    if (r && r.success) {
      toast && toast('Admit card config saved', 'success');
      // Refresh saved configs
      const r2 = await api.call('getAdmitCards', {}).catch(function() { return null; });
      if (r2 && r2.success && Array.isArray(r2.data)) setSavedConfigs(r2.data);
    } else {
      toast && toast((r && r.message) || 'Failed to save config', 'error');
    }
  }

  function buildAdmitHTML(students2) {
    const scheduleRows = schedule.length > 0 ? schedule : [];
    return students2.map(function(s, idx) {
      const filteredSched = scheduleRows.filter(function(r) { return !r.class || r.class === s.class || r.class === 'All'; });
      const instLines = instructions.split('\n').map(function(l) { return '<div>' + l + '</div>'; }).join('');
      const schedHtml = filteredSched.length > 0
        ? filteredSched.map(function(r, i) {
            return '<tr style="background:' + (i % 2 === 0 ? '#fff' : '#f9fafb') + '">'
              + [r.subject, r.date, r.time, r.duration || '3 hrs', r.maxMarks || '—', r.room || '—'].map(function(v) {
                return '<td style="padding:5px 7px;border-bottom:1px solid #f3f4f6">' + (v || '—') + '</td>';
              }).join('') + '</tr>';
          }).join('')
        : '<tr><td colspan="6" style="padding:10px;text-align:center;color:#9ca3af;font-size:11px">No schedule entries for this exam. Add via Exam Config → Schedule.</td></tr>';

      return '<div style="width:100%;max-width:700px;border:2px solid #1a1a2e;border-radius:8px;overflow:hidden;font-family:Arial,sans-serif;background:#fff;page-break-inside:avoid;margin-bottom:' + (students2.length === 1 || idx === students2.length - 1 ? '0' : '16px') + '">'
        + '<div style="background:#1a1a2e;padding:12px 18px;display:flex;align-items:center;gap:12px">'
        + '<span style="font-size:36px">' + (branding.logo || '🏛️') + '</span>'
        + '<div style="flex:1"><div style="color:#fff;font-weight:800;font-size:15px">' + branding.name + '</div><div style="color:rgba(255,255,255,.6);font-size:10px">' + branding.board + ' · Aff No: ' + branding.affNo + ' · ' + branding.city + '</div></div>'
        + '<div style="text-align:right"><div style="color:#fbbf24;font-weight:800;font-size:12px;letter-spacing:.08em">ADMIT CARD</div><div style="color:rgba(255,255,255,.5);font-size:10px">' + branding.academicYear + '</div></div>'
        + '</div>'
        + '<div style="background:#f0f0f8;border-bottom:2px solid #1a1a2e;padding:6px 18px;text-align:center">'
        + '<div style="font-weight:800;font-size:12px;color:#1a1a2e;letter-spacing:.05em">' + ((selExam && selExam.name) ? selExam.name.toUpperCase() : 'EXAMINATION') + '</div>'
        + '<div style="font-size:10px;color:#6b7280">' + (selExam ? ((selExam.startDate || '') + ' to ' + (selExam.endDate || '')) : '') + '</div>'
        + '</div>'
        + '<div style="display:flex;gap:14px;padding:12px 18px;border-bottom:1px solid #e2e8f0">'
        + '<div style="width:72px;height:82px;border:1.5px solid #1a1a2e;border-radius:4px;overflow:hidden;background:#f3f4f6;display:flex;align-items:center;justify-content:center;flex-shrink:0;font-size:28px">' + (s.photo ? '<img src="' + s.photo + '" style="width:100%;height:100%;object-fit:cover"/>' : '👤') + '</div>'
        + '<div style="flex:1;display:grid;grid-template-columns:1fr 1fr;gap:3px;font-size:11px;align-content:start">'
        + [['Name', s.name], ['Admission No', s.admissionNo || s.id], ['Class', s.class + (s.section ? '-' + s.section : '')], ['Roll No.', s.roll || '—'], ["Father's Name", s.father || '—'], ['DOB', s.dob || '—'], ['Blood Group', s.bloodGroup || '—'], ['Phone', s.phone || '—']]
          .map(function(kv) { return '<div style="display:flex;gap:4px"><span style="color:#6b7280;min-width:76px">' + kv[0] + ':</span><span style="font-weight:700">' + (kv[1] || '—') + '</span></div>'; }).join('')
        + '</div></div>'
        + '<div style="padding:10px 18px">'
        + '<div style="font-weight:800;font-size:10px;margin-bottom:6px;color:#1a1a2e;letter-spacing:.06em">EXAMINATION SCHEDULE</div>'
        + '<table style="width:100%;border-collapse:collapse;font-size:10px">'
        + '<thead><tr style="background:#f3f4f6">' + ['Subject', 'Date', 'Time', 'Duration', 'Max Marks', 'Room'].map(function(h) { return '<th style="padding:5px 7px;text-align:left;font-size:9px;font-weight:700;color:#6b7280;text-transform:uppercase;border-bottom:1px solid #e5e7eb">' + h + '</th>'; }).join('') + '</tr></thead>'
        + '<tbody>' + schedHtml + '</tbody>'
        + '</table></div>'
        + '<div style="background:#f8fafc;border-top:1px solid #e2e8f0;padding:10px 18px;display:flex;justify-content:space-between;align-items:flex-end">'
        + '<div style="font-size:9.5px;color:#374151;max-width:380px"><b>Instructions:</b><br/>' + instLines + '</div>'
        + '<div style="text-align:center"><div style="font-size:9px;color:#9ca3af">Principal Signature</div><div style="border-top:1px solid #9ca3af;width:100px;margin-top:20px"></div></div>'
        + '</div></div>';
    }).join('');
  }

  function doPrint(students2) {
    const pairs = [];
    for (let i = 0; i < students2.length; i += 2) pairs.push(students2.slice(i, i + 2));
    const pages = pairs.map(function(pair) {
      return '<div style="page-break-after:always;padding:8mm">' + buildAdmitHTML(pair) + '</div>';
    }).join('');
    const w = window.open('', '_blank', 'width=900,height=700');
    w.document.write('<html><head><title>Admit Cards</title><style>*{box-sizing:border-box;margin:0;padding:0}body{font-family:Arial,sans-serif;background:#fff}@page{size:A4;margin:6mm}@media print{body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}</style></head><body>' + pages + '<scr' + 'ipt>window.onload=()=>{window.print();window.onafterprint=()=>window.close();}<\/scr' + 'ipt></body></html>');
    w.document.close();
  }

  if (preview && sorted.length) {
    return React.createElement(PrintPreview, { title: 'Admit Cards', onClose: function() { setPreview(false); } },
      React.createElement('div', { dangerouslySetInnerHTML: { __html: buildAdmitHTML(sorted) } })
    );
  }

  if (studentsLoading || examsLoading) {
    return React.createElement('div', { style: { padding: 40, textAlign: 'center', color: '#6b7280' } }, 'Loading…');
  }

  return React.createElement('div', null,
    React.createElement('div', { className: 'page-hdr', style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap', gap: 10 } },
      React.createElement('div', null,
        React.createElement('h2', { style: { fontSize: 20, fontWeight: 800 } }, '📋 Admit Card'),
        React.createElement('div', { style: { fontSize: 12, color: '#6b7280', marginTop: 2 } }, 'Bulk printing: 2 cards per A4 page, serial order')
      ),
      React.createElement('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap' } },
        React.createElement('button', {
          className: 'btn btn-outline btn-sm',
          onClick: function() { if (!sel.size) { toast && toast('Select at least 1', 'warning'); return; } setPreview(true); }
        }, '👁 Preview (' + sel.size + ')'),
        React.createElement('button', {
          className: 'btn btn-outline btn-sm',
          onClick: saveAdmitCardConfig,
          disabled: saving
        }, saving ? '⏳ Saving…' : '💾 Save Config'),
        React.createElement('button', {
          className: 'btn btn-primary btn-sm',
          onClick: function() { if (!sel.size) { toast && toast('Select at least 1', 'warning'); return; } doPrint(sorted); }
        }, '🖨️ Print PDF (' + sel.size + ') — 2/A4')
      )
    ),

    // Filter bar
    React.createElement('div', { className: 'filter-bar', style: { display: 'flex', gap: 10, marginBottom: 16, flexWrap: 'wrap', alignItems: 'center' } },
      exams.length === 0
        ? React.createElement('div', { style: { color: '#ef4444', fontSize: 13 } }, '⚠️ No exams found. Create exams first via Exams module.')
        : React.createElement('select', { className: 'form-input', value: examId, onChange: function(e) { setExamId(e.target.value); setSel(new Set()); }, style: { width: 220 } },
            exams.map(function(e) { return React.createElement('option', { key: e.id, value: e.id }, e.name); })
          ),
      React.createElement('select', { className: 'form-input', value: classF, onChange: function(e) { setClassF(e.target.value); setSel(new Set()); }, style: { width: 130 } },
        allClasses.map(function(c) { return React.createElement('option', { key: c }, c); })
      ),
      React.createElement('button', { className: 'btn btn-outline btn-sm', onClick: toggleAll },
        sel.size === filtered.length && filtered.length > 0 ? 'Deselect All' : 'Select All'
      ),
      React.createElement('span', { style: { fontSize: 12, color: '#6b7280' } }, sel.size + ' selected · ' + Math.ceil(sel.size / 2) + ' A4 pages'),
      scheduleLoading && React.createElement('span', { style: { fontSize: 12, color: '#6b7280' } }, '⏳ Loading schedule…'),
      !scheduleLoading && schedule.length === 0 && examId && React.createElement('span', { style: { fontSize: 12, color: '#f59e0b' } }, '⚠️ No schedule for this exam')
    ),

    // Instructions textarea
    React.createElement('div', { style: { marginBottom: 14 } },
      React.createElement('label', { className: 'form-label' }, '📝 Exam Instructions (editable)'),
      React.createElement('textarea', { className: 'form-input form-textarea', value: instructions, rows: 4, onChange: function(e) { setInstructions(e.target.value); }, style: { fontSize: 12 } })
    ),

    // Saved configs
    savedConfigs.length > 0 && React.createElement('div', { style: { marginBottom: 14, padding: '10px 14px', background: '#f0fdf4', borderRadius: 8, border: '1px solid #86efac', fontSize: 12 } },
      React.createElement('b', null, '✅ Saved configs: '),
      savedConfigs.map(function(c) {
        return React.createElement('span', { key: c.id, style: { marginLeft: 8, padding: '2px 8px', background: '#fff', borderRadius: 6, border: '1px solid #d1fae5', cursor: 'pointer' }, onClick: function() { setExamId(c.examId || c.id); setInstructions(c.instructions || instructions); } },
          c.examName || c.examId
        );
      })
    ),

    // Student grid
    filtered.length === 0
      ? React.createElement('div', { style: { textAlign: 'center', padding: 40, color: '#9ca3af', fontSize: 14 } },
          examClasses.length === 0 && examId
            ? '⚠️ The selected exam has no classes assigned. Edit the exam to add classes.'
            : '📭 No students match the selected filters.'
        )
      : React.createElement('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(200px,1fr))', gap: 12 } },
          filtered.map(function(s) {
            const sid = s.admissionNo || s.id;
            return React.createElement('div', {
              key: sid,
              className: 'card',
              style: { padding: 14, cursor: 'pointer', border: sel.has(sid) ? '2px solid var(--primary)' : '2px solid transparent', transition: 'border .1s' },
              onClick: function() { toggle(sid); }
            },
              React.createElement('div', { style: { display: 'flex', gap: 10, alignItems: 'center' } },
                React.createElement('div', { style: { position: 'relative' } },
                  React.createElement('div', { style: { width: 44, height: 44, borderRadius: '50%', background: 'var(--primary)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 18, overflow: 'hidden' } },
                    s.photo
                      ? React.createElement('img', { src: s.photo, style: { width: '100%', height: '100%', objectFit: 'cover' } })
                      : (s.name ? s.name.charAt(0) : '?')
                  ),
                  sel.has(sid) && React.createElement('div', { style: { position: 'absolute', bottom: -2, right: -2, width: 18, height: 18, background: 'var(--primary)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 10, fontWeight: 800 } }, '✓')
                ),
                React.createElement('div', null,
                  React.createElement('div', { style: { fontWeight: 700, fontSize: 13 } }, s.name),
                  React.createElement('div', { style: { fontSize: 11, color: '#6b7280' } }, 'Class ' + s.class + (s.section ? '-' + s.section : '') + ' · Roll ' + (s.roll || '—'))
                )
              )
            );
          })
        )
  );
}
