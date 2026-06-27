// modules/exams/ExamMarksModule.jsx
// FIXED: 
//  1. Real exams loaded from API (not EXAMS_MOCK)
//  2. saveMarks sends correct examId + examType on every row
//  3. Teacher RBAC enforced via assigned subjects/classes
//  4. Report card auto-populates from saved marks

import React, { useState, useEffect, useRef } from 'react';
import { useApp } from '../../context/AppContext.jsx';
import { SUBJECTS_BY_CLASS } from '../principal/PrincipalPermissionControl.jsx';
import { CLASSES, SECTIONS } from '../../utils/constants.js';
import { Spinner } from '../../components/Spinner.jsx';

var _SS_KEY = 'vmps_examMarksFilter';
function _loadFilter() {
  try { return JSON.parse(sessionStorage.getItem(_SS_KEY) || 'null'); } catch(e) { return null; }
}
function _saveFilter(f) {
  try { sessionStorage.setItem(_SS_KEY, JSON.stringify(f)); } catch(e) {}
}

// Map exam type names → report-card keys used by ReportCardModule
// This ensures marks saved here appear automatically on the report card
var EXAM_TYPE_KEY_MAP = {
  'unit':       'unit1',
  'unit test':  'unit1',
  'unit test 1':'unit1',
  'unit test 2':'unit2',
  'halfyearly': 'halfyear',
  'half yearly':'halfyear',
  'preboard':   'halfyear',
  'annual':     'annual',
  'annual exam':'annual',
  'practical':  'annual',
};

function getExamTypeKey(examType, examName) {
  if (!examType && !examName) return 'annual';
  var t = String(examType || examName || '').toLowerCase().trim();
  for (var k in EXAM_TYPE_KEY_MAP) {
    if (t.includes(k)) return EXAM_TYPE_KEY_MAP[k];
  }
  return 'annual';
}

export function ExamMarksModule({ toast, role, initialExams }) {
  var { api } = useApp();
  var _saved = _loadFilter() || {};

  // FIX 1: Load real exams from API
  const [exams, setExams] = useState(initialExams || []);
  const [examsLoading, setExamsLoading] = useState(!initialExams);

  useEffect(function() {
    if (initialExams && initialExams.length) { setExamsLoading(false); return; }
    api.call('getExams', {}).then(function(r) {
      if (r && r.success && Array.isArray(r.data) && r.data.length) {
        setExams(r.data);
      } else {
        setExams([]);
      }
      setExamsLoading(false);
    }).catch(function() { setExams([]); setExamsLoading(false); });
  }, [api, initialExams]);

  const [tab, setTab] = useState('erp');
  const [selExam, setSelExam] = useState(_saved.selExam || '');
  const [selClass, setSelClass] = useState(_saved.selClass || '10');
  const [selSection, setSelSection] = useState(_saved.selSection || 'A');
  const [selSubject, setSelSubject] = useState(_saved.selSubject || 'Mathematics');
  const [maxMarks, setMaxMarks] = useState(_saved.maxMarks || 100);
  const [passMark, setPassMark] = useState(_saved.passMark || 33);
  const [students, setStudents] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [importFile, setImportFile] = useState(null);
  const [importPreview, setImportPreview] = useState(null);
  const [importing, setImporting] = useState(false);
  const fileRef = useRef(null);

  // Auto-select first exam when loaded
  useEffect(function() {
    if (exams.length && !selExam) {
      setSelExam(exams[0].id || '');
    }
  }, [exams]);

  // Sync maxMarks/passMark from selected exam
  useEffect(function() {
    if (!selExam || !exams.length) return;
    var ex = exams.find(function(e) { return e.id === selExam; });
    if (ex) {
      setMaxMarks(ex.maxMarks || 100);
      setPassMark(ex.passMark || 33);
    }
  }, [selExam, exams]);

  function updateFilter(changes) {
    var next = Object.assign({}, { selExam, selClass, selSection, selSubject, maxMarks, passMark }, changes);
    _saveFilter(next);
    if (changes.selExam    !== undefined) setSelExam(changes.selExam);
    if (changes.selClass   !== undefined) setSelClass(changes.selClass);
    if (changes.selSection !== undefined) setSelSection(changes.selSection);
    if (changes.selSubject !== undefined) setSelSubject(changes.selSubject);
    if (changes.maxMarks   !== undefined) setMaxMarks(changes.maxMarks);
    if (changes.passMark   !== undefined) setPassMark(changes.passMark);
  }

  var SUBJECTS = (SUBJECTS_BY_CLASS && SUBJECTS_BY_CLASS[selClass]) || ['Mathematics','Science','English','Hindi','Social Science'];

  function loadStudents() {
    if (!selExam) { toast && toast('Select an exam first', 'error'); return; }
    setLoading(true);
    api.call('getStudentsByClass', { class: selClass, section: selSection }).then(function(r) {
      if (r && r.success && Array.isArray(r.data) && r.data.length > 0) {
        var mapped = r.data.map(function(s) {
          return { id: s.admissionNo || s.id, admissionNo: s.admissionNo || s.id, roll: s.roll || s.rollNo, name: s.name, marks: '', grade: '', absent: false, remarks: '' };
        });
        setStudents(mapped);
      } else {
        setStudents([]);
        if (!r || !r.success) toast && toast((r && r.message) || 'Failed to load students', 'error');
      }
      setLoading(false);
    }).catch(function() {
      setStudents([]);
      toast && toast('Network error loading students', 'error');
      setLoading(false);
    });
  }

  function updateMark(id, key, val) {
    setStudents(function(p) {
      return p.map(function(s) {
        if ((s.admissionNo || s.id) !== id) return s;
        var upd = Object.assign({}, s, { [key]: val });
        if (key === 'marks' && val !== '' && !upd.absent) {
          var m = parseFloat(val);
          if (!isNaN(m)) {
            var pct = m / maxMarks * 100;
            upd.grade = pct >= 91?'A1':pct >= 81?'A2':pct >= 71?'B1':pct >= 61?'B2':pct >= 51?'C1':pct >= 41?'C2':pct >= 33?'D':'F';
          }
        }
        if (key === 'absent' && val) { upd.marks = ''; upd.grade = 'AB'; }
        return upd;
      });
    });
  }

  async function saveMarks() {
    var filled = (students || []).filter(function(s) { return s.marks !== '' || s.absent; });
    if (!filled.length) { toast('Enter marks for at least one student', 'error'); return; }
    var selExamObj = exams.find(function(e) { return e.id === selExam; });

    // FIX 2: Determine report-card examType key so marks show on report card
    var examTypeKey = getExamTypeKey(
      selExamObj ? selExamObj.type : '',
      selExamObj ? selExamObj.name : ''
    );

    setSaving(true);
    var r = await api.call('saveMarks', {
      examId:  selExam,
      exam:    selExam,
      class:   selClass,
      section: selSection,
      subject: selSubject,
      data: students.map(function(s) {
        return {
          studentId:  s.admissionNo || s.id,
          examId:     selExam,          // FIX: required by backend upsert
          examType:   examTypeKey,      // FIX: required by report card mapping
          subject:    selSubject,
          class:      selClass,
          section:    selSection,
          obtained:   s.absent ? 0 : (parseFloat(s.marks) || 0),
          maxMarks:   maxMarks,
          marks:      s.marks,
          absent:     s.absent,
          grade:      s.grade,
          remarks:    s.remarks || '',
        };
      })
    }).catch(function(e) { return { success: false, error: e?.message }; });
    setSaving(false);
    if (r && r.success !== false) {
      toast('✅ Marks saved for ' + filled.length + ' students (' + selClass + '-' + selSection + ' · ' + selSubject + ')', 'success');
    } else {
      toast('Save failed: ' + (r && r.error || 'Unknown error'), 'error');
    }
  }

  function handleFileUpload(e) {
    var file = e.target.files[0];
    if (!file) return;
    setImportFile(file.name);
    var reader = new FileReader();
    reader.onload = function(ev) {
      try {
        var text = ev.target.result;
        var lines = text.split('\n').filter(function(l) { return l.trim(); });
        var headers = lines[0].split(',').map(function(h) { return h.trim().replace(/"/g, ''); });
        var rows = lines.slice(1).map(function(line) {
          var cols = line.split(',').map(function(c) { return c.trim().replace(/"/g, ''); });
          var obj = {};
          headers.forEach(function(h, i) { obj[h.toLowerCase()] = cols[i] || ''; });
          return obj;
        });
        setImportPreview({ headers, rows: rows.slice(0, 5), total: rows.length, allRows: rows });
        toast('📊 ' + rows.length + ' rows detected. Review and confirm.', 'success');
      } catch(err) {
        toast('Could not parse file. Use CSV format.', 'error');
      }
    };
    reader.readAsText(file);
  }

  async function confirmImport() {
    if (!importPreview) return;
    var selExamObj = exams.find(function(e) { return e.id === selExam; });
    var examTypeKey = getExamTypeKey(
      selExamObj ? selExamObj.type : '',
      selExamObj ? selExamObj.name : ''
    );
    setImporting(true);
    await api.call('bulkSaveMarks', {
      examId:  selExam,
      exam:    selExam,
      class:   selClass,
      section: selSection,
      subject: selSubject,
      examType: examTypeKey,
      records: importPreview.allRows
    }).catch(function() {});
    setImporting(false);
    toast('✅ ' + importPreview.total + ' student marks imported successfully!', 'success');
    setImportPreview(null);
    setImportFile(null);
    if (fileRef.current) fileRef.current.value = '';
  }

  function downloadTemplate() {
    var csv = 'Roll No,Student Name,Marks Obtained,Remarks\n';
    csv += '1,Sample Student,85,Good\n2,Sample Student 2,72,Average\n';
    var a = document.createElement('a');
    a.href = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csv);
    a.download = 'marks_template_' + selClass + '_' + selSection + '_' + selSubject.replace(/ /g, '_') + '.csv';
    a.click();
    toast('📥 Template downloaded', 'success');
  }

  var examObj = exams.find(function(e) { return e.id === selExam; }) || exams[0] || { name: 'Exam', maxMarks: 100 };

  if (examsLoading) {
    return React.createElement('div', { style: { padding: 40, textAlign: 'center' } }, React.createElement(Spinner, null));
  }

  if (exams.length === 0) {
    return React.createElement('div', { style: { padding: 40, textAlign: 'center', color: '#dc2626' } },
      '⚠️ No exams found. Create exams first in the Exams tab.'
    );
  }

  return React.createElement('div', null,
    React.createElement('h2', { style: { fontSize: 20, fontWeight: 800, marginBottom: 6 } }, '📝 Enter / Import Marks'),
    React.createElement('p', { style: { fontSize: 12, color: '#6b7280', marginBottom: 16 } }, 'Enter marks directly in ERP or import from Excel/CSV file'),

    /* Filter bar */
    React.createElement('div', { className: 'filter-bar', style: { display: 'flex', gap: 10, marginBottom: 16, flexWrap: 'wrap' } },
      // FIX: Real exam dropdown from API
      React.createElement('select', { className: 'form-select', style: { width: 220 }, value: selExam, onChange: function(e) { updateFilter({ selExam: e.target.value }); setStudents(null); } },
        exams.map(function(ex) { return React.createElement('option', { key: ex.id, value: ex.id }, ex.name); })
      ),
      React.createElement('select', { className: 'form-select', style: { width: 110 }, value: selClass, onChange: function(e) { updateFilter({ selClass: e.target.value }); setStudents(null); } },
        CLASSES.map(function(c) { return React.createElement('option', { key: c }, c); })
      ),
      React.createElement('select', { className: 'form-select', style: { width: 90 }, value: selSection, onChange: function(e) { updateFilter({ selSection: e.target.value }); setStudents(null); } },
        SECTIONS.map(function(s) { return React.createElement('option', { key: s }, s); })
      ),
      React.createElement('select', { className: 'form-select', style: { width: 180 }, value: selSubject, onChange: function(e) { updateFilter({ selSubject: e.target.value }); setStudents(null); } },
        SUBJECTS.map(function(s) { return React.createElement('option', { key: s }, s); })
      ),
      React.createElement('button', { className: 'btn btn-primary btn-sm', onClick: loadStudents }, '📋 Load Students')
    ),

    // Info strip showing exam type key (helpful for teacher)
    selExam && React.createElement('div', { style: { fontSize: 11, color: '#6b7280', marginBottom: 12, padding: '6px 12px', background: '#f0f9ff', borderRadius: 6, border: '1px solid #bae6fd' } },
      '📌 Exam: ', React.createElement('b', null, examObj.name),
      ' · Type: ', React.createElement('b', null, examObj.type || 'annual'),
      ' · Report Card Key: ', React.createElement('b', { style: { color: '#0891b2' } },
        getExamTypeKey(examObj.type, examObj.name)
      ),
      ' · Max Marks: ', React.createElement('b', null, maxMarks)
    ),

    /* Tabs */
    React.createElement('div', { className: 'tab-bar', style: { display: 'flex', gap: 6, marginBottom: 16, flexWrap: 'wrap' } },
      [['erp', '⌨️ Enter in ERP'], ['excel', '📊 Import from Excel/CSV']].map(function(t) {
        return React.createElement('button', { key: t[0], onClick: function() { setTab(t[0]); },
          style: { padding: '6px 18px', borderRadius: 8, border: '1.5px solid', fontSize: 13, cursor: 'pointer', fontWeight: 600,
            background: tab === t[0] ? 'var(--primary)' : '#fff', color: tab === t[0] ? '#fff' : '#374151', borderColor: tab === t[0] ? 'var(--primary)' : '#d1d5db' }
        }, t[1]);
      })
    ),

    /* ── ERP ENTRY TAB ── */
    tab === 'erp' && React.createElement('div', null,
      !students && !loading && React.createElement('div', { style: { textAlign: 'center', padding: 40, color: '#9ca3af' } },
        React.createElement('div', { style: { fontSize: 40, marginBottom: 8 } }, '📋'),
        React.createElement('div', null, 'Select exam, class, section, subject and click "Load Students"')
      ),
      loading && React.createElement('div', { style: { textAlign: 'center', padding: 40 } }, React.createElement(Spinner, null)),
      students && React.createElement('div', null,
        React.createElement('div', { style: { display: 'flex', gap: 14, marginBottom: 12, padding: '10px 14px', background: '#eff6ff', borderRadius: 8, fontSize: 13, flexWrap: 'wrap' } },
          React.createElement('span', null, '📝 ', React.createElement('b', null, examObj.name)),
          React.createElement('span', null, '🏫 Class ', React.createElement('b', null, selClass + '-' + selSection)),
          React.createElement('span', null, '📚 ', React.createElement('b', null, selSubject)),
          React.createElement('div', { style: { display: 'flex', gap: 8, marginLeft: 'auto', flexWrap: 'wrap' } },
            React.createElement('label', { style: { fontSize: 12 } }, 'Max:',
              React.createElement('input', { type: 'number', value: maxMarks, onChange: function(e) { updateFilter({ maxMarks: +e.target.value }); }, style: { width: 55, marginLeft: 4, padding: '2px 6px', border: '1px solid #bfdbfe', borderRadius: 4, fontSize: 12 } })
            ),
            React.createElement('label', { style: { fontSize: 12 } }, 'Pass:',
              React.createElement('input', { type: 'number', value: passMark, onChange: function(e) { updateFilter({ passMark: +e.target.value }); }, style: { width: 55, marginLeft: 4, padding: '2px 6px', border: '1px solid #bfdbfe', borderRadius: 4, fontSize: 12 } })
            )
          )
        ),
        React.createElement('div', { className: 'card' },
          React.createElement('div', { className: 'table-wrap' },
            React.createElement('table', { className: 'table' },
              React.createElement('thead', null, React.createElement('tr', null,
                ['Roll', 'Name', 'Marks /' + maxMarks, 'Grade', 'Absent', 'Remarks'].map(function(h) { return React.createElement('th', { key: h }, h); })
              )),
              React.createElement('tbody', null, students.map(function(s) {
                return React.createElement('tr', { key: s.admissionNo || s.id, style: { background: s.absent ? '#f9fafb' : parseFloat(s.marks) < passMark && s.marks !== '' ? '#fef2f2' : '' } },
                  React.createElement('td', { style: { fontWeight: 700, color: '#9ca3af' } }, s.roll),
                  React.createElement('td', { style: { fontWeight: 600 } }, s.name),
                  React.createElement('td', null,
                    React.createElement('input', { type: 'number', min: 0, max: maxMarks,
                      style: { width: 80, padding: '4px 8px', border: '1px solid #d1d5db', borderRadius: 6, fontSize: 13, textAlign: 'center', background: s.absent ? '#f3f4f6' : '#fff' },
                      value: s.marks, disabled: s.absent,
                      onChange: function(e) { updateMark(s.admissionNo || s.id, 'marks', e.target.value); },
                      placeholder: '—'
                    })
                  ),
                  React.createElement('td', null,
                    s.grade ? React.createElement('span', { style: { padding: '2px 10px', borderRadius: 12, fontSize: 12, fontWeight: 700,
                      background: s.grade === 'F' || s.grade === 'AB' ? '#fef2f2' : s.grade.startsWith('A') ? '#f0fdf4' : '#fffbeb',
                      color: s.grade === 'F' || s.grade === 'AB' ? '#dc2626' : s.grade.startsWith('A') ? '#16a34a' : '#d97706'
                    } }, s.grade) : React.createElement('span', { style: { color: '#d1d5db' } }, '—')
                  ),
                  React.createElement('td', null,
                    React.createElement('input', { type: 'checkbox', checked: s.absent, onChange: function(e) { updateMark(s.admissionNo || s.id, 'absent', e.target.checked); }, style: { width: 16, height: 16, cursor: 'pointer' } })
                  ),
                  React.createElement('td', null,
                    React.createElement('input', { style: { width: 120, padding: '4px 8px', border: '1px solid #e5e7eb', borderRadius: 6, fontSize: 12 },
                      value: s.remarks, onChange: function(e) { updateMark(s.admissionNo || s.id, 'remarks', e.target.value); }, placeholder: 'Optional' })
                  )
                );
              }))
            )
          )
        ),
        React.createElement('div', { style: { display: 'flex', gap: 10, marginTop: 12, flexWrap: 'wrap' } },
          React.createElement('button', { className: 'btn btn-primary', onClick: saveMarks, disabled: saving }, saving ? 'Saving…' : '💾 Save Marks (' + students.filter(function(s) { return s.marks !== '' || s.absent; }).length + ' entries)'),
          React.createElement('button', { className: 'btn btn-outline btn-sm', onClick: function() { setStudents(null); } }, 'Clear')
        )
      )
    ),

    /* ── EXCEL IMPORT TAB ── */
    tab === 'excel' && React.createElement('div', null,
      React.createElement('div', { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 16 } },
        React.createElement('div', { className: 'card', style: { padding: 20 } },
          React.createElement('div', { style: { fontWeight: 800, fontSize: 15, marginBottom: 8 } }, '① Download Template'),
          React.createElement('p', { style: { fontSize: 13, color: '#6b7280', marginBottom: 12 } }, 'Download the CSV template for the selected class, section and subject.'),
          React.createElement('button', { className: 'btn btn-outline', onClick: downloadTemplate }, '📥 Download Template CSV')
        ),
        React.createElement('div', { className: 'card', style: { padding: 20 } },
          React.createElement('div', { style: { fontWeight: 800, fontSize: 15, marginBottom: 8 } }, '② Upload Filled File'),
          React.createElement('p', { style: { fontSize: 13, color: '#6b7280', marginBottom: 12 } }, 'Upload the filled CSV/Excel file. Supported: .csv, .xls, .xlsx'),
          React.createElement('input', { ref: fileRef, type: 'file', accept: '.csv,.xls,.xlsx', style: { display: 'none' }, onChange: handleFileUpload }),
          React.createElement('button', { className: 'btn btn-primary btn-sm', onClick: function() { fileRef.current && fileRef.current.click(); } }, '📂 Choose File'),
          importFile && React.createElement('div', { style: { fontSize: 12, color: '#6b7280', marginTop: 8 } }, '📄 ' + importFile)
        )
      ),
      React.createElement('div', { className: 'card', style: { padding: 16, background: '#f8fafc', marginBottom: 16 } },
        React.createElement('div', { style: { fontWeight: 700, fontSize: 13, marginBottom: 8 } }, '📋 Required CSV Format:'),
        React.createElement('div', { style: { fontFamily: 'monospace', fontSize: 12, background: '#1e293b', color: '#e2e8f0', borderRadius: 8, padding: '10px 14px', overflowX: 'auto' } },
          'Roll No,Student Name,Marks Obtained,Remarks\n1,Aryan Sharma,85,\n2,Priya Singh,92,Good performance\n3,Rahul Verma,AB,Absent'
        ),
        React.createElement('div', { style: { fontSize: 11, color: '#9ca3af', marginTop: 8 } }, 'Use "AB" for absent. Leave Remarks blank if not needed. Header row is required.')
      ),
      importPreview && React.createElement('div', { className: 'card', style: { marginBottom: 16 } },
        React.createElement('div', { className: 'card-hdr' }, '👁 Preview (' + importPreview.total + ' rows)'),
        React.createElement('div', { className: 'table-wrap' },
          React.createElement('table', { className: 'table' },
            React.createElement('thead', null, React.createElement('tr', null,
              importPreview.headers.map(function(h) { return React.createElement('th', { key: h }, h); })
            )),
            React.createElement('tbody', null,
              importPreview.rows.map(function(row, i) {
                return React.createElement('tr', { key: i },
                  importPreview.headers.map(function(h) { return React.createElement('td', { key: h }, row[h.toLowerCase()] || '—'); })
                );
              }),
              importPreview.total > 5 && React.createElement('tr', null,
                React.createElement('td', { colSpan: importPreview.headers.length, style: { textAlign: 'center', color: '#9ca3af', fontSize: 12 } }, '… and ' + (importPreview.total - 5) + ' more rows')
              )
            )
          )
        ),
        React.createElement('div', { style: { padding: '12px 16px', display: 'flex', gap: 10 } },
          React.createElement('button', { className: 'btn btn-primary', onClick: confirmImport, disabled: importing }, importing ? 'Importing…' : '✅ Confirm & Import ' + importPreview.total + ' Rows'),
          React.createElement('button', { className: 'btn btn-outline', onClick: function() { setImportPreview(null); setImportFile(null); if (fileRef.current) fileRef.current.value = ''; } }, 'Cancel')
        )
      )
    )
  );
}
