// modules/timetable/TimetableModule.jsx
// Rewritten from stub: full interactive timetable with API load, edit (admin/principal), view (teacher/parent/student)

import React from 'react';
import { useApp } from '../../context/AppContext.jsx';
import { CLASSES } from '../../utils/constants.js';
import { Spinner } from '../../components/Spinner.jsx';

const DAYS    = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const PERIODS = ['8:00–8:45','8:45–9:30','9:30–10:15','10:15–10:30','10:30–11:15','11:15–12:00','12:00–12:45','12:45–1:30'];
const BREAK_PERIOD = '10:15–10:30';

const SUBJECT_COLORS = {
  'Mathematics':'#eff6ff','Science':'#f0fdf4','English':'#fdf4ff','Hindi':'#fff7ed',
  'Social Science':'#fef2f2','Computer':'#f0fdfa','P.E.':'#fffbeb','Physics':'#eff6ff',
  'Chemistry':'#f0fdf4','Biology':'#fdf4ff','Accountancy':'#fef9c3','Economics':'#f0fdf4',
  'Break':'#f3f4f6','—':'#ffffff',
};

function seedTimetable(cls) {
  const subs = ['Mathematics','Science','English','Hindi','Social Science','Computer','P.E.'];
  const t = {};
  DAYS.forEach(function(d, di) {
    t[d] = {};
    PERIODS.forEach(function(p, pi) {
      t[d][p] = p === BREAK_PERIOD ? 'Break' : subs[(di * 3 + pi) % subs.length];
    });
  });
  return t;
}

export function TimetableModule({ role, userId }) {
  const { api } = useApp();
  const [cls, setCls]         = React.useState('1');
  const [timetable, setTT]    = React.useState(null);
  const [loading, setLoading] = React.useState(false);
  const [editing, setEditing] = React.useState(null); // { day, period }
  const [editVal, setEditVal] = React.useState('');
  const [saving, setSaving]   = React.useState(false);
  const [isLive, setIsLive]   = React.useState(false);
  const canEdit = role === 'admin' || role === 'principal';
  const isTeacher = role === 'teacher';
  const [teacherInfo, setTeacherInfo] = React.useState(null); // { assignedClass, subjects }

  // For teachers: load their assignment info to show assigned class/subjects
  React.useEffect(function() {
    if (isTeacher && userId) {
      api.call('getTeacherProfile', { userId }).then(function(r) {
        if (r && r.success && r.data) {
          var info = {
            assignedClass: r.data.assignedClass || r.data.classTeacherOf || null,
            subjects: r.data.subjects || r.data.assignedSubjects || [],
          };
          setTeacherInfo(info);
          // Auto-select teacher's assigned class
          if (info.assignedClass) setCls(info.assignedClass);
        }
      }).catch(function() {});
    }
  }, [isTeacher, userId]);

  React.useEffect(function() {
    setLoading(true);
    api.call('getTimetable', { class: cls }).then(function(r) {
      if (r && r.success && r.data) {
        setTT(r.data);
        setIsLive(true);
      } else {
        setTT(seedTimetable(cls));
        setIsLive(false);
      }
      setLoading(false);
    }).catch(function() {
      setTT(seedTimetable(cls));
      setIsLive(false);
      setLoading(false);
    });
  }, [cls]);

  function startEdit(day, period) {
    if (!canEdit || period === BREAK_PERIOD) return;
    setEditing({ day, period });
    setEditVal((timetable[day] && timetable[day][period]) || '');
  }

  async function saveCell() {
    if (!editing) return;
    setSaving(true);
    const next = JSON.parse(JSON.stringify(timetable));
    next[editing.day][editing.period] = editVal.trim() || '—';
    await api.call('saveTimetableCell', { class: cls, day: editing.day, period: editing.period, subject: editVal.trim() || '—' })
      .catch(function() {});
    setTT(next);
    setEditing(null);
    setSaving(false);
  }

  const DISPLAY_CLASSES = CLASSES;

  return React.createElement('div', null,
    // Header
    React.createElement('div', { style:{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:20, flexWrap:'wrap', gap:12 } },
      React.createElement('div', null,
        React.createElement('h2', { style:{ fontSize:20, fontWeight:800, margin:0 } }, '🕐 Timetable'),
        !isLive && React.createElement('div', { style:{ fontSize:11, color:'#b45309', background:'#fffbeb', padding:'2px 8px', borderRadius:10, border:'1px solid #fcd34d', marginTop:4, display:'inline-block' } }, '⚠️ Demo schedule — connect backend to save')
      ),
      React.createElement('div', { style:{ display:'flex', gap:10, alignItems:'center', flexWrap:'wrap' } },
        React.createElement('label', { style:{ fontSize:13, fontWeight:600 } }, 'Class:'),
        isTeacher && teacherInfo?.assignedClass
          ? React.createElement('div', { style:{ display:'flex', alignItems:'center', gap:8 } },
              React.createElement('span', { style:{ fontWeight:800, fontSize:14, color:'var(--primary)' } }, teacherInfo.assignedClass),
              React.createElement('span', { style:{ fontSize:11, color:'#6b7280', background:'#f3f4f6', padding:'2px 8px', borderRadius:8 } }, 'Your assigned class')
            )
          : React.createElement('select', { className:'form-select', style:{ width:120 }, value:cls, onChange:function(e){ setCls(e.target.value); setEditing(null); } },
              DISPLAY_CLASSES.map(function(c){ return React.createElement('option', { key:c }, c); })
            ),
        loading && React.createElement(Spinner, null),
        canEdit && React.createElement('span', { style:{ fontSize:12, color:'#6b7280' } }, '✏️ Click cell to edit')
      )
    ),

    // Teacher info banner — shows assigned class + subjects
    isTeacher && React.createElement('div', { style:{ background:'#eff6ff', border:'1px solid #bfdbfe', borderRadius:10, padding:'12px 16px', marginBottom:16, display:'flex', gap:16, flexWrap:'wrap', alignItems:'flex-start' } },
      React.createElement('div', null,
        React.createElement('div', { style:{ fontSize:12, fontWeight:700, color:'#1d4ed8', marginBottom:4 } }, '👩‍🏫 Your Teaching Assignment'),
        teacherInfo?.assignedClass
          ? React.createElement('div', { style:{ fontSize:13, fontWeight:800 } }, '🏫 Class Teacher of: ' + teacherInfo.assignedClass)
          : React.createElement('div', { style:{ fontSize:12, color:'#9ca3af' } }, 'No class assignment yet — contact admin'),
        teacherInfo?.subjects?.length > 0 && React.createElement('div', { style:{ fontSize:12, color:'#374151', marginTop:6 } },
          '📚 Subjects: ',
          React.createElement('span', { style:{ fontWeight:700 } }, teacherInfo.subjects.join(', '))
        )
      ),
      React.createElement('div', { style:{ fontSize:11, color:'#6b7280', marginLeft:'auto', alignSelf:'center' } }, '💡 Timetable is set by Admin/Principal')
    ),

    // Edit modal
    editing && React.createElement('div', { style:{ position:'fixed', inset:0, background:'rgba(0,0,0,.5)', zIndex:200, display:'flex', alignItems:'center', justifyContent:'center' } },
      React.createElement('div', { className:'card', style:{ padding:24, width:340, maxWidth:'95vw' } },
        React.createElement('h4', { style:{ fontWeight:800, marginBottom:12 } }, '✏️ Edit Cell — ' + editing.day + ' ' + editing.period),
        React.createElement('input', { className:'form-input', value:editVal, autoFocus:true, onChange:function(e){ setEditVal(e.target.value); }, placeholder:'Subject name (leave blank for —)', onKeyDown:function(e){ if(e.key==='Enter') saveCell(); if(e.key==='Escape') setEditing(null); } }),
        React.createElement('div', { style:{ display:'flex', gap:10, marginTop:14 } },
          React.createElement('button', { className:'btn btn-primary', onClick:saveCell, disabled:saving }, saving ? '⏳' : '💾 Save'),
          React.createElement('button', { className:'btn btn-outline', onClick:function(){ setEditing(null); } }, 'Cancel')
        )
      )
    ),

    // Timetable grid
    timetable && React.createElement('div', { className:'card', style:{ overflowX:'auto', padding:0 } },
      React.createElement('table', { style:{ width:'100%', borderCollapse:'collapse', fontSize:12, minWidth:640 } },
        React.createElement('thead', null,
          React.createElement('tr', null,
            React.createElement('th', { style:{ padding:'10px 12px', background:'#f8fafc', borderBottom:'2px solid #e2e8f0', textAlign:'left', fontWeight:800, fontSize:11, color:'#64748b', whiteSpace:'nowrap' } }, 'Period'),
            DAYS.map(function(d) {
              return React.createElement('th', { key:d, style:{ padding:'10px 12px', background:'#f8fafc', borderBottom:'2px solid #e2e8f0', textAlign:'center', fontWeight:800, fontSize:11, color:'#1a56db' } }, d.slice(0,3).toUpperCase());
            })
          )
        ),
        React.createElement('tbody', null,
          PERIODS.map(function(p, pi) {
            var isBreak = p === BREAK_PERIOD;
            return React.createElement('tr', { key:p, style:{ background: pi % 2 === 0 ? '#fff' : '#f8fafc' } },
              React.createElement('td', { style:{ padding:'8px 12px', fontWeight:700, color:'#374151', whiteSpace:'nowrap', borderRight:'2px solid #e2e8f0', fontSize:11 } }, p),
              DAYS.map(function(d) {
                var sub = (timetable[d] && timetable[d][p]) || '—';
                var bg = isBreak ? '#f3f4f6' : (SUBJECT_COLORS[sub] || '#fff');
                return React.createElement('td', {
                  key:d,
                  onClick: function(){ startEdit(d, p); },
                  style:{
                    padding:'8px 6px', textAlign:'center', background:bg,
                    border:'1px solid #e5e7eb', fontWeight: isBreak ? 400 : 600,
                    color: isBreak ? '#9ca3af' : '#1e293b',
                    cursor: canEdit && !isBreak ? 'pointer' : 'default',
                    transition:'background .15s',
                    fontSize:11
                  }
                }, isBreak ? '☕ Break' : sub);
              })
            );
          })
        )
      )
    ),

    // Legend
    React.createElement('div', { style:{ marginTop:14, display:'flex', flexWrap:'wrap', gap:8 } },
      Object.entries(SUBJECT_COLORS).filter(function(e){ return e[0] !== '—' && e[0] !== 'Break'; }).map(function(e) {
        return React.createElement('span', { key:e[0], style:{ fontSize:11, padding:'2px 10px', borderRadius:20, background:e[1], border:'1px solid #e5e7eb', fontWeight:600 } }, e[0]);
      })
    )
  );
}
