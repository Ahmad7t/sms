// modules/exams/BulkReportCardModule.jsx — Improvement #7
// One-click bulk PDF generation for entire class report cards.

import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext.jsx';
import { Spinner } from '../../components/Spinner.jsx';

const CLASSES = ['1','2','3','4','5','6','7','8','9','10','11','12'];
const SECTIONS = ['A','B','C','D','E'];

export function BulkReportCardModule({ toast }) {
  const { api, branding } = useApp();
  const [exams, setExams] = useState([]);
  const [selExam, setSelExam] = useState('');
  const [selClass, setSelClass] = useState('10');
  const [selSection, setSelSection] = useState('A');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    api.call('getExams', {}).then(r => { if (r && r.success) setExams(r.data || []); }).catch(() => {});
  }, [api]);

  async function loadData() {
    if (!selExam) { toast && toast('Select an exam first', 'error'); return; }
    setLoading(true);
    const r = await api.call('getBulkReportCardData', { class: selClass, section: selSection, examId: selExam }).catch(() => null);
    setLoading(false);
    if (r && r.success && r.data) {
      setData(r.data);
      toast && toast('Loaded ' + (r.data.students || []).length + ' students', 'success');
    } else {
      toast && toast((r && r.message) || 'Failed to load data', 'error');
    }
  }

  function generateBulkPDF() {
    if (!data || !data.students || data.students.length === 0) return;
    setGenerating(true);
    const school = branding || {};
    const examName = (data.exam && data.exam.name) || 'Examination';

    const cardsHtml = data.students.map(item => {
      const s = item.student;
      const subjects = Object.entries(item.marks || {});
      const subjectRows = subjects.map(([subj, m]) =>
        `<tr><td style="padding:4px 8px;border:1px solid #e5e7eb">${subj}</td>
         <td style="padding:4px 8px;border:1px solid #e5e7eb;text-align:center">${m.maxMarks||100}</td>
         <td style="padding:4px 8px;border:1px solid #e5e7eb;text-align:center;font-weight:700">${m.absent?'AB':m.obtained}</td>
         <td style="padding:4px 8px;border:1px solid #e5e7eb;text-align:center">${m.grade||'—'}</td></tr>`
      ).join('');

      const attPct = item.attendance && item.attendance.percentage != null ? item.attendance.percentage + '%' : '—';
      const grade = item.percentage >= 91 ? 'A1' : item.percentage >= 81 ? 'A2' : item.percentage >= 71 ? 'B1' :
                    item.percentage >= 61 ? 'B2' : item.percentage >= 51 ? 'C1' : item.percentage >= 41 ? 'C2' :
                    item.percentage >= 33 ? 'D'  : 'E';

      return `<div style="page-break-after:always;padding:20px;font-family:Arial,sans-serif;max-width:700px;margin:0 auto">
        <div style="text-align:center;margin-bottom:12px;border-bottom:2px solid #1a56db;padding-bottom:10px">
          <h2 style="margin:0;color:#1a56db;font-size:18px">${school.name||'School'}</h2>
          <p style="margin:2px 0;font-size:12px;color:#6b7280">${school.board||''} · ${school.city||''}</p>
          <h3 style="margin:8px 0 0;font-size:15px">REPORT CARD — ${examName}</h3>
          <p style="margin:2px 0;font-size:12px">Session: ${data.session||''}</p>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:12px;font-size:13px">
          <div><strong>Name:</strong> ${s.name||''}</div>
          <div><strong>Admission No:</strong> ${s.admissionNo||''}</div>
          <div><strong>Class:</strong> ${s.class||selClass}${s.section||selSection?'-'+(s.section||selSection):''}</div>
          <div><strong>Roll No:</strong> ${s.rollNo||'—'}</div>
          <div><strong>Father's Name:</strong> ${s.fatherName||'—'}</div>
          <div><strong>DOB:</strong> ${s.dob||'—'}</div>
        </div>
        <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:12px">
          <thead><tr style="background:#1a56db;color:#fff">
            <th style="padding:6px 8px;text-align:left">Subject</th>
            <th style="padding:6px 8px">Max Marks</th>
            <th style="padding:6px 8px">Obtained</th>
            <th style="padding:6px 8px">Grade</th>
          </tr></thead>
          <tbody>${subjectRows}</tbody>
        </table>
        <div style="display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:8px;text-align:center;margin-bottom:12px">
          ${[['Total',''+item.totalObtained+'/'+item.totalMax],['Percentage',item.percentage+'%'],['Grade',grade],['Attendance',attPct]].map(([l,v])=>
            `<div style="background:#f9fafb;border-radius:6px;padding:8px"><div style="font-size:18px;font-weight:800;color:#1a56db">${v}</div><div style="font-size:10px;color:#6b7280">${l}</div></div>`
          ).join('')}
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;margin-top:20px;padding-top:12px;border-top:1px solid #e5e7eb">
          <div style="font-size:11px;text-align:center"><div style="height:30px;border-bottom:1px solid #374151;margin-bottom:4px"></div>Class Teacher</div>
          <div style="font-size:11px;text-align:center"><div style="height:30px;border-bottom:1px solid #374151;margin-bottom:4px"></div>Principal</div>
        </div>
      </div>`;
    }).join('');

    const win = window.open('', '_blank');
    win.document.write(`<!DOCTYPE html><html><head><title>Bulk Report Cards — ${selClass}-${selSection}</title>
      <style>@media print{body{margin:0}}</style></head><body>${cardsHtml}
      <script>window.onload=function(){window.print();}<\/script></body></html>`);
    win.document.close();
    setGenerating(false);
  }

  const exam = exams.find(e => e.id === selExam);

  return React.createElement('div', null,
    React.createElement('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap', gap: 10 } },
      React.createElement('div', null,
        React.createElement('h2', { style: { fontSize: 20, fontWeight: 800, margin: 0 } }, '📄 Bulk Report Cards'),
        React.createElement('p', { style: { fontSize: 12, color: '#6b7280', marginTop: 4 } }, 'Generate report cards for an entire class in one click')
      )
    ),

    React.createElement('div', { className: 'filter-bar', style: { display: 'flex', gap: 10, marginBottom: 16, flexWrap: 'wrap', alignItems: 'flex-end' } },
      React.createElement('div', null,
        React.createElement('label', { className: 'form-label' }, 'Exam'),
        React.createElement('select', { className: 'form-select', style: { width: 200 }, value: selExam, onChange: e => { setSelExam(e.target.value); setData(null); } },
          React.createElement('option', { value: '' }, '— Select Exam —'),
          exams.map(ex => React.createElement('option', { key: ex.id, value: ex.id }, ex.name))
        )
      ),
      React.createElement('div', null,
        React.createElement('label', { className: 'form-label' }, 'Class'),
        React.createElement('select', { className: 'form-select', style: { width: 80 }, value: selClass, onChange: e => { setSelClass(e.target.value); setData(null); } },
          CLASSES.map(c => React.createElement('option', { key: c }, c))
        )
      ),
      React.createElement('div', null,
        React.createElement('label', { className: 'form-label' }, 'Section'),
        React.createElement('select', { className: 'form-select', style: { width: 80 }, value: selSection, onChange: e => { setSelSection(e.target.value); setData(null); } },
          SECTIONS.map(s => React.createElement('option', { key: s }, s))
        )
      ),
      React.createElement('button', { className: 'btn btn-outline btn-sm', onClick: loadData, disabled: loading || !selExam },
        loading ? React.createElement(Spinner, null) : '📋 Load Class Data'
      )
    ),

    !data && !loading && React.createElement('div', { style: { textAlign: 'center', padding: 60, color: '#9ca3af' } },
      React.createElement('div', { style: { fontSize: 48, marginBottom: 12 } }, '📄'),
      React.createElement('div', { style: { fontSize: 14 } }, 'Select exam and class, then click "Load Class Data"')
    ),

    loading && React.createElement('div', { style: { textAlign: 'center', padding: 60 } }, React.createElement(Spinner, null)),

    data && React.createElement('div', null,
      React.createElement('div', { style: { display: 'flex', gap: 16, alignItems: 'center', marginBottom: 16, padding: '12px 16px', background: '#eff6ff', borderRadius: 10, flexWrap: 'wrap' } },
        React.createElement('span', null, '🏫 ', React.createElement('b', null, 'Class ' + selClass + '-' + selSection)),
        React.createElement('span', null, '📝 ', React.createElement('b', null, exam?.name || selExam)),
        React.createElement('span', null, '👨‍🎓 ', React.createElement('b', null, data.students.length + ' students')),
        React.createElement('div', { style: { marginLeft: 'auto', display: 'flex', gap: 8 } },
          React.createElement('button', { className: 'btn btn-primary', onClick: generateBulkPDF, disabled: generating || data.students.length === 0 },
            generating ? '⏳ Generating…' : '🖨️ Print All ' + data.students.length + ' Report Cards'
          )
        )
      ),

      React.createElement('table', { style: { width: '100%', borderCollapse: 'collapse', fontSize: 13 } },
        React.createElement('thead', null,
          React.createElement('tr', { style: { background: '#f9fafb', borderBottom: '2px solid #e5e7eb' } },
            ['Adm No', 'Name', 'Subjects', 'Total', '%', 'Grade', 'Att%'].map(h =>
              React.createElement('th', { key: h, style: { padding: '10px 12px', textAlign: 'left', fontWeight: 700 } }, h)
            )
          )
        ),
        React.createElement('tbody', null,
          data.students.map((item, i) => {
            const pct = item.percentage;
            const grade = pct >= 91 ? 'A1' : pct >= 81 ? 'A2' : pct >= 71 ? 'B1' : pct >= 61 ? 'B2' : pct >= 51 ? 'C1' : pct >= 41 ? 'C2' : pct >= 33 ? 'D' : 'E';
            return React.createElement('tr', { key: i, style: { borderBottom: '1px solid #f3f4f6' } },
              React.createElement('td', { style: { padding: '8px 12px', fontFamily: 'monospace' } }, item.student.admissionNo),
              React.createElement('td', { style: { padding: '8px 12px', fontWeight: 600 } }, item.student.name),
              React.createElement('td', { style: { padding: '8px 12px', color: '#6b7280' } }, Object.keys(item.marks || {}).length),
              React.createElement('td', { style: { padding: '8px 12px' } }, item.totalObtained + '/' + item.totalMax),
              React.createElement('td', { style: { padding: '8px 12px', fontWeight: 700, color: pct >= 33 ? '#16a34a' : '#dc2626' } }, pct + '%'),
              React.createElement('td', { style: { padding: '8px 12px' } },
                React.createElement('span', { style: { background: pct >= 60 ? '#dcfce7' : pct >= 33 ? '#fef3c7' : '#fee2e2', color: pct >= 60 ? '#16a34a' : pct >= 33 ? '#d97706' : '#dc2626', padding: '2px 8px', borderRadius: 6, fontWeight: 700, fontSize: 12 } }, grade)
              ),
              React.createElement('td', { style: { padding: '8px 12px', color: item.attendance?.percentage < 75 ? '#dc2626' : '#16a34a', fontWeight: 600 } },
                item.attendance?.percentage != null ? item.attendance.percentage + '%' : '—'
              )
            );
          })
        )
      )
    )
  );
}
