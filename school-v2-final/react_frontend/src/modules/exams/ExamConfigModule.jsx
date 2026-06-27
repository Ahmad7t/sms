// modules/exams/ExamConfigModule.jsx
import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext.jsx';
import { CLASSES, SECTIONS } from '../../utils/constants.js';
import { ExamMarksModule } from './ExamMarksModule.jsx';

// Used ONLY as a sample-data placeholder for the admit-card layout preview
// (so the admin can see what the printed admit card looks like before
// picking a real student) — never used as a substitute for real student data.
const ADMIT_CARD_PREVIEW_STUDENT = {
  name: 'Sample Student', admissionNo: 'ADM0001', section: 'A', rollNo: '01',
};

export const EXAM_CONFIG_DEFAULT = {
  exams: [
    { id: 'E001', name: 'Unit Test 1', type: 'unit', classes: ['9','10'], startDate: '2025-07-20', endDate: '2025-07-22', maxMarks: 25, passMark: 9, published: false },
    { id: 'E002', name: 'Half Yearly Exam', type: 'halfyearly', classes: ['1','2','3','4','5','6','7','8','9','10'], startDate: '2025-09-15', endDate: '2025-09-25', maxMarks: 100, passMark: 33, published: false },
    { id: 'E003', name: 'Annual Exam 2025-26', type: 'annual', classes: ['1','2','3','4','5','6','7','8','9','10','11','12'], startDate: '2026-02-10', endDate: '2026-02-28', maxMarks: 100, passMark: 33, published: true }
  ]
};

export const RESULT_PUBLISH_DEFAULT = {};

export function ExamConfigModule({ toast, role }) {
  const { api } = useApp();
  const [exams, setExams] = useState(EXAM_CONFIG_DEFAULT.exams);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('list');
  const [modal, setModal] = useState(null);
  const [form, setForm] = useState({});
  const [timetable, setTimetable] = useState([]);
  const [selExam, setSelExam] = useState('');
  const [selClass, setSelClass] = useState('');
  const [resultPublish, setResultPublish] = useState({});
  const [marksEntry, setMarksEntry] = useState({});
  // FIX: this tab previously showed Math.floor(20 + Math.random()*20) as
  // the "Students" count for every exam/class/section row — a fake number
  // that changed on every render, sitting right next to a real Publish
  // button controlling actual result visibility for real students. Now
  // loaded from the real student roster per class/section and cached.
  const [classCounts, setClassCounts] = useState({}); // "class-section" -> count | null (loading) | undefined (not yet requested)

  function getClassCount(cls, sec) {
    const key = cls + '-' + sec;
    if (classCounts[key] === undefined) {
      setClassCounts(prev => ({ ...prev, [key]: null }));
      api.call('getStudentsByClass', { class: cls, section: sec }).then(r => {
        setClassCounts(prev => ({ ...prev, [key]: (r && r.success && Array.isArray(r.data)) ? r.data.length : null }));
      }).catch(() => {
        setClassCounts(prev => ({ ...prev, [key]: null }));
      });
    }
    return classCounts[key];
  }

  // Load exams from GAS on mount
  useEffect(function() {
    setLoading(true);
    api.call('getExams', {}).then(function(r) {
      if (r && r.success && Array.isArray(r.data) && r.data.length) {
        setExams(r.data);
      }
      setLoading(false);
    }).catch(function() { setLoading(false); });
  }, []);

  async function saveExamToGAS(examData) {
    const r = await api.call('saveExam', examData).catch(function(){ return null; });
    if (!r || !r.success) {
      // Offline — save locally
      return false;
    }
    return true;
  }

  function openAdd() {
    setForm({ id:'', name:'', type:'unit', classes:[], startDate:'', endDate:'', maxMarks:100, passMark:33, published:false });
    setModal('exam');
  }

  function openTimetable(exam) {
    setSelExam(exam.id);
    // Auto-select first class so "+ Add Row" works immediately without needing to pick a class
    setSelClass(exam.classes[0] || CLASSES[0] || '');
    setTab('timetable');
    // Load existing schedule from backend
    api.call('getSchedule', { examId: exam.id }).then(r => {
      if (r && r.success && Array.isArray(r.data) && r.data.length) {
        // Merge: keep local rows for this exam and add backend rows not already present
        setTimetable(prev => {
          const localOther = prev.filter(t => t.examId !== exam.id);
          return [...localOther, ...r.data];
        });
      }
    }).catch(()=>{});
  }

  const SUBJECTS_BY_CLASS_LOCAL = {
    '1':['English','Hindi','Mathematics','EVS'], '2':['English','Hindi','Mathematics','EVS'],
    '3':['English','Hindi','Mathematics','EVS'], '4':['English','Hindi','Mathematics','EVS'],
    '5':['English','Hindi','Mathematics','EVS'], '6':['English','Hindi','Mathematics','Science','Social Science'],
    '7':['English','Hindi','Mathematics','Science','Social Science'], '8':['English','Hindi','Mathematics','Science','Social Science'],
    '9':['English','Hindi','Mathematics','Science','Social Science'], '10':['English','Hindi','Mathematics','Science','Social Science'],
    '11':['English','Physics','Chemistry','Mathematics','Biology','Accountancy','Economics'],
    '12':['English','Physics','Chemistry','Mathematics','Biology','Accountancy','Economics'],
  };

  function addTTRow() {
    if (!selExam) return;
    const exam = exams.find(e => e.id === selExam);
    // Auto-pick class if none selected — use first class of exam or first in CLASSES list
    const cls = selClass || (exam?.classes?.[0]) || CLASSES[0] || '';
    if (!cls) return;
    if (!selClass) setSelClass(cls); // auto-set so filter matches new row
    // Get subjects already used for this class/exam
    const usedSubjects = timetable.filter(t => t.examId === selExam && t.class === cls).map(t => t.subject);
    const allSubjects = SUBJECTS_BY_CLASS_LOCAL[cls] || SUBJECTS_BY_CLASS_LOCAL['10'];
    const nextSubject = allSubjects.find(s => !usedSubjects.includes(s)) || '';
    // Default date: one day after last entry
    const lastDate = timetable.filter(t => t.examId === selExam && t.class === cls).map(t => t.date).sort().pop();
    let nextDate = '';
    if (lastDate) {
      const d = new Date(lastDate); d.setDate(d.getDate()+1);
      nextDate = d.toISOString().split('T')[0];
    } else if (exam?.startDate) nextDate = exam.startDate;
    // Period duration based on exam type
    const duration = exam?.type === 'unit' ? '1 hr 30 mins' : '3 hrs';
    const maxMarks = exam?.maxMarks || 100;
    setTimetable(p => [...p, { id: '', examId:selExam, class:cls, subject:nextSubject, date:nextDate, time:'10:00', duration, maxMarks, room:'Room 1', venue:'' }]);
  }

  function updateTT(i, key, val) {
    setTimetable(p => { const a=[...p]; a[i]={...a[i],[key]:val}; return a; });
  }

  function toggleResultPublish(classKey) {
    setResultPublish(p => ({ ...p, [classKey]: !p[classKey] }));
    toast(resultPublish[classKey] ? 'Result hidden' : '✅ Result published for ' + classKey, resultPublish[classKey] ? 'warning' : 'success');
  }

  // Load schedule from backend whenever selExam changes in timetable tab
  React.useEffect(() => {
    if (!selExam || tab !== 'timetable') return;
    api.call('getSchedule', { examId: selExam }).then(r => {
      if (r && r.success && Array.isArray(r.data) && r.data.length) {
        setTimetable(prev => {
          const localOther = prev.filter(t => t.examId !== selExam);
          // Only replace if backend has data (don't clear local unsaved rows)
          return [...localOther, ...r.data];
        });
      }
    }).catch(()=>{});
  }, [selExam, tab]);

  const examRows = timetable.filter(t => t.examId === selExam && (!selClass || t.class === selClass));

  return React.createElement('div', null,
    React.createElement('h2', { style:{ fontSize:20, fontWeight:800, marginBottom:16 } }, '📝 Exam Configuration'),
    React.createElement('div', { className:'tab-bar', style:{ display:'flex', gap:8, marginBottom:20, flexWrap:'wrap' } },
      ['list','timetable','marks','results'].map(t =>
        React.createElement('button', { key:t, onClick:()=>setTab(t),
          style:{ padding:'6px 16px', borderRadius:8, border:'1px solid', fontSize:13, cursor:'pointer', fontWeight:600,
            background:tab===t?'var(--primary)':'#fff', color:tab===t?'#fff':'#374151', borderColor:tab===t?'var(--primary)':'#d1d5db', textTransform:'capitalize' }
        }, t==='list'?'Exams':t==='timetable'?'Time Table':t==='marks'?'Marks Entry':'Result Publish')
      )
    ),

    tab === 'list' && React.createElement('div', null,
      React.createElement('div', { style:{ display:'flex', justifyContent:'flex-end', marginBottom:12 } },
        React.createElement('button', { className:'btn btn-primary btn-sm', onClick:openAdd }, '+ Create Exam')
      ),
      React.createElement('div', { className:'card' },
        React.createElement('table', { className:'table' },
          React.createElement('thead', null, React.createElement('tr', null,
            ['Exam Name','Type','Classes','Dates','Max Marks','Pass Mark','Status','Actions'].map(h=>React.createElement('th',{key:h},h))
          )),
          React.createElement('tbody', null, exams.map(e =>
            React.createElement('tr', { key:e.id },
              React.createElement('td', { style:{ fontWeight:700 } }, e.name),
              React.createElement('td', null, React.createElement('span', { className:'badge badge-blue' }, e.type)),
              React.createElement('td', { style:{ fontSize:11 } }, e.classes.join(', ')),
              React.createElement('td', { style:{ fontSize:12 } }, e.startDate + ' → ' + e.endDate),
              React.createElement('td', null, e.maxMarks),
              React.createElement('td', null, e.passMark),
              React.createElement('td', null, React.createElement('span', { className: e.published?'badge badge-green':'badge badge-gold' }, e.published?'Published':'Draft')),
              React.createElement('td', null,
                React.createElement('div', { style:{ display:'flex', gap:4 } },
                  React.createElement('button', { className:'btn btn-outline btn-xs', onClick:()=>{ setForm({...e,classes:[...e.classes]}); setModal('exam'); } }, '✏️'),
                  React.createElement('button', { className:'btn btn-xs', style:{ background:'#eff6ff', color:'#1d4ed8', border:'1px solid #bfdbfe' }, onClick:()=>openTimetable(e) }, '🗓 TT'),
                  React.createElement('button', { className:'btn btn-xs', style:{ background: e.published?'#fef2f2':'#f0fdf4', color:e.published?'#dc2626':'#16a34a', border:'1px solid ' + (e.published?'#fca5a5':'#bbf7d0') },
                    onClick:()=>{ setExams(p=>p.map(x=>x.id===e.id?{...x,published:!x.published}:x)); toast(e.published?'Exam unpublished':'✅ Exam published', 'success'); }
                  }, e.published ? '🔒 Unpublish' : '✅ Publish')
                )
              )
            )
          ))
        )
      )
    ),

    tab === 'timetable' && React.createElement('div', null,
      React.createElement('div', { className:'filter-bar', style:{ display:'flex', gap:10, marginBottom:16, flexWrap:'wrap', alignItems:'center' } },
        React.createElement('select', { className:'form-select', style:{ width:220 }, value:selExam, onChange:e=>setSelExam(e.target.value) },
          React.createElement('option', { value:'' }, 'Select Exam'),
          exams.map(e => React.createElement('option', { key:e.id, value:e.id }, e.name))
        ),
        React.createElement('select', { className:'form-select', style:{ width:120 }, value:selClass, onChange:e=>setSelClass(e.target.value) },
          React.createElement('option', { value:'' }, 'All Classes'),
          CLASSES.map(c => React.createElement('option', { key:c }, c))
        ),
        React.createElement('button', { className:'btn btn-primary btn-sm', onClick:addTTRow }, '+ Add Row'),
        React.createElement('button', { className:'btn btn-success btn-sm', onClick: async ()=>{
          if (!selExam) { toast('Select an exam first','error'); return; }
          const rows = timetable.filter(t => t.examId === selExam && (!selClass || t.class === selClass));
          if (!rows.length) { toast('No rows to save','error'); return; }
          // Save each row as an exam schedule entry
          let saved = 0, failed = 0;
          for (const row of rows) {
            const r = await api.call('saveSchedule', {
              id: row.id || undefined,
              examId: row.examId,
              class:  row.class,
              subject: row.subject,
              date:   row.date,
              time:   row.time,
              duration: row.duration,
              maxMarks: row.maxMarks,
              room:   row.room,
              venue:  row.venue || '',
            }).catch(()=>null);
            if (r && r.success) { saved++; if (r.data && r.data.id) { row.id = r.data.id; } }
            else failed++;
          }
          if (saved > 0) toast('✅ ' + saved + ' schedule entries saved' + (failed>0?' ('+failed+' failed)':''), saved>0&&failed===0?'success':'warning');
          else toast('Save failed — check connection','error');
        } }, '💾 Save'),
        examRows.length > 0 && React.createElement('button', { className:'btn btn-outline btn-sm', onClick:()=>{
          // Show admit card preview modal
          const exam = exams.find(e=>e.id===selExam);
          const s = ADMIT_CARD_PREVIEW_STUDENT;
          const win=window.open('','_blank','width=700,height=600');
          if(!win){toast('Allow popups to preview admit card','error');return;}
          const rows=examRows.map(r=>`<tr><td>${r.date||'—'}</td><td>${r.time||'—'}</td><td style="font-weight:700">${r.subject||'—'}</td><td>${r.duration||'—'}</td><td>${r.maxMarks||100}</td><td>${r.room||'—'}</td></tr>`).join('');
          win.document.write(`<html><head><title>Admit Card Preview</title><style>body{font-family:Arial;padding:24px;max-width:600px;margin:auto}table{width:100%;border-collapse:collapse}th,td{border:1px solid #ccc;padding:8px;font-size:13px}th{background:#f3f4f6;font-weight:700}.btn{padding:10px 24px;background:#1a56db;color:#fff;border:none;border-radius:8px;cursor:pointer;font-weight:700;margin-bottom:16px;font-size:14px}</style></head><body>
          <button class="btn" onclick="window.print()">🖨️ Print Admit Card</button>
          <div style="border:2px solid #1a1a2e;padding:20px;border-radius:8px">
            <h2 style="text-align:center;margin:0 0 4px">ADMIT CARD</h2>
            <h3 style="text-align:center;margin:0 0 16px;color:#1a56db">${exam?.name||'Examination'}</h3>
            <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:16px;font-size:13px">
              <div><b>Student:</b> ${s.name}</div><div><b>Adm No:</b> ${s.admissionNo}</div>
              <div><b>Class:</b> ${selClass}</div><div><b>Section:</b> ${s.section||'A'}</div>
              <div><b>Roll No:</b> ${s.rollNo||'01'}</div><div><b>Session:</b> 2025-26</div>
            </div>
            <table><thead><tr><th>Date</th><th>Time</th><th>Subject</th><th>Duration</th><th>Max Marks</th><th>Room</th></tr></thead>
            <tbody>${rows}</tbody></table>
            <div style="margin-top:20px;display:flex;justify-content:space-between;font-size:12px">
              <div style="text-align:center"><div style="border-top:1px solid #333;width:100px;margin:32px auto 4px">Class Teacher</div></div>
              <div style="text-align:center"><div style="border-top:1px solid #333;width:100px;margin:32px auto 4px">Principal</div></div>
            </div>
          </div></body></html>`);
          win.document.close();
        } }, '👁 Preview Admit Card')
      ),
      React.createElement('div', { className:'card' },
        React.createElement('div', { className:'table-wrap' },
          React.createElement('table', { className:'table' },
            React.createElement('thead', null, React.createElement('tr', null,
              ['Class','Subject','Date','Time','Duration','Max Marks','Room','Venue',''].map(h=>React.createElement('th',{key:h},h))
            )),
            React.createElement('tbody', null, examRows.length === 0
              ? React.createElement('tr', null, React.createElement('td', { colSpan:9, style:{ textAlign:'center', color:'#9ca3af', padding:30 } }, 'No timetable rows. Select exam & class, then click "+ Add Row"'))
              : examRows.map((row, i) => {
                  const gi = timetable.indexOf(row);
                  return React.createElement('tr', { key:i },
                    ['class','subject','date','time','duration','maxMarks','room','venue'].map(k =>
                      React.createElement('td', { key:k },
                        React.createElement('input', { className:'form-input', value:row[k]||'', style:{ width: k==='class'?60:k==='time'?80:k==='duration'?80:k==='maxMarks'?60:k==='room'||k==='venue'?100:120 },
                          onChange:e=>updateTT(gi,k,e.target.value) })
                      )
                    ),
                    React.createElement('td', null,
                      React.createElement('button', { onClick:()=>setTimetable(p=>p.filter((_,idx)=>idx!==gi)), style:{ background:'none', border:'none', cursor:'pointer', color:'#dc2626', fontSize:16 } }, '✕')
                    )
                  );
                })
            )
          )
        )
      )
    ),

    // FIX: this tab previously rendered a non-functional stub — a "Load
    // Students" button with no onClick handler, a table unconditionally
    // showing 4 hardcoded mock students regardless of any selection, and a
    // "Save Marks" button that only showed a success toast without saving
    // anything. ExamMarksModule.jsx already implements a complete, working
    // marks-entry flow (real class/section/subject selection, a working
    // "Load Students" that calls the actual API, and a working save) — so
    // rather than maintain two divergent copies of the same feature, this
    // tab now delegates to that real component directly.
    tab === 'marks' && React.createElement(ExamMarksModule, { toast: toast, role: role || 'admin', initialExams: exams.length ? exams : undefined }),

    tab === 'results' && React.createElement('div', null,
      React.createElement('div', { style:{ background:'#fffbeb', border:'1px solid #fde68a', borderRadius:8, padding:'12px 16px', marginBottom:16, fontSize:13, color:'#92400e' } },
        '⚠️ Published results are visible to students and parents on the portal and website.'
      ),
      React.createElement('div', { className:'card' },
        React.createElement('table', { className:'table' },
          React.createElement('thead', null, React.createElement('tr', null,
            ['Exam','Class','Section','Students','Status','Action'].map(h=>React.createElement('th',{key:h},h))
          )),
          React.createElement('tbody', null,
            exams.flatMap(e => e.classes.flatMap(cls =>
              SECTIONS.slice(0,2).map(sec => {
                const key = e.id + '-' + cls + '-' + sec;
                const pub = resultPublish[key] || false;
                return React.createElement('tr', { key:key },
                  React.createElement('td', { style:{ fontWeight:600 } }, e.name),
                  React.createElement('td', null, React.createElement('span', { className:'badge badge-blue' }, 'Class ' + cls)),
                  React.createElement('td', null, sec),
                  React.createElement('td', null, (() => {
                    const count = getClassCount(cls, sec);
                    return count == null ? React.createElement('span', { style:{ color:'#9ca3af', fontSize:11 } }, count === null ? '⏳' : '—') : count;
                  })()),
                  React.createElement('td', null, React.createElement('span', { className: pub?'badge badge-green':'badge badge-gold' }, pub?'✅ Published':'📝 Draft')),
                  React.createElement('td', null,
                    React.createElement('button', { className: 'btn btn-sm', style:{ background:pub?'#fef2f2':'#16a34a', color:pub?'#dc2626':'#fff', border:'none', padding:'4px 12px', borderRadius:6, cursor:'pointer', fontWeight:700 },
                      onClick:()=>toggleResultPublish(key)
                    }, pub ? '🔒 Unpublish' : '✅ Publish')
                  )
                );
              })
            ))
          )
        )
      )
    ),

    modal === 'exam' && React.createElement('div', { className:'modal-bg', onClick:()=>setModal(null) },
      React.createElement('div', { className:'modal-box', style:{ maxWidth:540 }, onClick:e=>e.stopPropagation() },
        React.createElement('div', { style:{ display:'flex', justifyContent:'space-between', marginBottom:20 } },
          React.createElement('h3', { style:{ fontWeight:800 } }, form.id ? '✏️ Edit Exam' : '➕ Create Exam'),
          React.createElement('button', { onClick:()=>setModal(null), style:{ background:'none', border:'none', fontSize:22, cursor:'pointer' } }, '×')
        ),
        React.createElement('div', { className:'form-grid-2', style:{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 } },
          React.createElement('div', { style:{ gridColumn:'1/-1' } },
            React.createElement('label', { className:'form-label' }, 'Exam Name *'),
            React.createElement('input', { className:'form-input', value:form.name||'', onChange:e=>setForm(p=>({...p,name:e.target.value})), placeholder:'e.g. Annual Exam 2025-26' })
          ),
          React.createElement('div', null,
            React.createElement('label', { className:'form-label' }, 'Type'),
            React.createElement('select', { className:'form-select', value:form.type||'unit', onChange:e=>setForm(p=>({...p,type:e.target.value})) },
              [['unit','Unit Test'],['halfyearly','Half Yearly'],['annual','Annual Exam'],['preboard','Pre-Board'],['practical','Practical']].map(([v,l]) =>
                React.createElement('option', { key:v, value:v }, l)
              )
            )
          ),
          React.createElement('div', null,
            React.createElement('label', { className:'form-label' }, 'Max Marks'),
            React.createElement('input', { className:'form-input', type:'number', value:form.maxMarks||100, onChange:e=>setForm(p=>({...p,maxMarks:+e.target.value})) })
          ),
          React.createElement('div', null,
            React.createElement('label', { className:'form-label' }, 'Start Date'),
            React.createElement('input', { className:'form-input', type:'date', value:form.startDate||'', onChange:e=>setForm(p=>({...p,startDate:e.target.value})) })
          ),
          React.createElement('div', null,
            React.createElement('label', { className:'form-label' }, 'End Date'),
            React.createElement('input', { className:'form-input', type:'date', value:form.endDate||'', onChange:e=>setForm(p=>({...p,endDate:e.target.value})) })
          ),
          React.createElement('div', null,
            React.createElement('label', { className:'form-label' }, 'Pass Mark'),
            React.createElement('input', { className:'form-input', type:'number', value:form.passMark||33, onChange:e=>setForm(p=>({...p,passMark:+e.target.value})) })
          ),
          React.createElement('div', { style:{ gridColumn:'1/-1' } },
            React.createElement('label', { className:'form-label' }, 'Applicable Classes (multi-select)'),
            React.createElement('div', { style:{ display:'flex', flexWrap:'wrap', gap:6, marginTop:4 } },
              CLASSES.map(c => {
                const checked = (form.classes||[]).includes(c);
                return React.createElement('label', { key:c, style:{ display:'flex', alignItems:'center', gap:4, padding:'3px 10px', borderRadius:20, border:'1px solid', borderColor:checked?'var(--primary)':'#d1d5db', background:checked?'var(--primary)':'#fff', color:checked?'#fff':'#374151', cursor:'pointer', fontSize:12, fontWeight:600 } },
                  React.createElement('input', { type:'checkbox', checked, style:{ display:'none' }, onChange:()=>setForm(p=>({ ...p, classes: checked ? p.classes.filter(x=>x!==c) : [...(p.classes||[]),c] })) }),
                  c
                );
              })
            )
          )
        ),
        React.createElement('div', { style:{ display:'flex', gap:10, marginTop:20 } },
          React.createElement('button', { className:'btn btn-primary w-full', onClick: async ()=>{
            if(!form.name){ toast('Enter exam name','error'); return; }
            var updated;
            if(form.id) { updated = exams.map(e=>e.id===form.id?{...form}:e); }
            else { updated = [...exams, {...form, id:'E'+Date.now()}]; }
            setExams(updated);
            const saved = await saveExamToGAS({...form, id: form.id||('E'+Date.now())});
            toast(saved ? '✅ Exam saved to backend' : '✅ Exam saved (offline — will sync when connected)', 'success');
            setModal(null);
          } }, '💾 Save Exam'),
          React.createElement('button', { className:'btn btn-outline', onClick:()=>setModal(null) }, 'Cancel')
        )
      )
    )
  );
}
