// modules/students/StudentPromotionModule.jsx
// School ERP — Auto-split from VMPS_ERP_v3_2_Production.html
// L-2 fixed: Added typed confirmation phrase + real API call for promotion

import React, { useState } from 'react';
import { useApp } from '../../context/AppContext.jsx';

// FIX: FG was previously defined INSIDE StudentPromotionModule's function
// body — same systemic focus-loss bug found across this codebase. A
// function reference recreated on every render forces React to unmount and
// remount the wrapped <div> (label + input) on every keystroke into the
// session-year text fields above the irreversible promotion form. Hoisted
// to module scope to stay stable across renders.
function FG(props) {
  return React.createElement('div', { className:'form-group' },
    React.createElement('label', { className:'form-label' }, props.label),
    props.children
  );
}

export function StudentPromotionModule({ toast }) {
  const { api, branding } = useApp();
  // FIX MED-1: use dynamic academic year from branding instead of hardcoded '2025-26'
  const [session, setSession] = React.useState(branding?.academicYear || '2025-26');
  const [nextSession, setNextSession] = React.useState(() => {
    const yr = (branding?.academicYear || '2025-26').split('-');
    const next = parseInt(yr[0]) + 1;
    return next + '-' + String(next + 1).slice(-2);
  });
  const [preview, setPreview] = React.useState(false);
  const [running, setRunning] = React.useState(false);
  const [done, setDone] = React.useState(false);
  // FIX: this preview previously showed Math.floor(20 + Math.random()*30)
  // as the "Students" count for every class — a fake, ever-changing number
  // shown right before an admin confirms an IRREVERSIBLE bulk promotion
  // (including marking Class 12 students as "Pass Out" and removing them
  // from active rolls). An admin could be reviewing a count that has no
  // relationship to how many real students are actually affected. Counts
  // are now loaded from the real student roster per class and cached.
  const [classCounts, setClassCounts] = React.useState({}); // class -> count | null (loading) | undefined (not requested)
  const [countsError, setCountsError] = React.useState('');

  const classFlow = [
    { from:'Nursery', to:'KG' },{ from:'KG', to:'1' },
    { from:'1', to:'2' },{ from:'2', to:'3' },{ from:'3', to:'4' },
    { from:'4', to:'5' },{ from:'5', to:'6' },{ from:'6', to:'7' },
    { from:'7', to:'8' },{ from:'8', to:'9' },{ from:'9', to:'10' },
    { from:'10', to:'11' },{ from:'11', to:'12' },
    { from:'12', to:'PASS OUT' },
  ];
  const [selected, setSelected] = React.useState(
    classFlow.filter(function(c){ return c.to !== 'PASS OUT'; }).map(function(c){ return c.from; })
  );
  const [passOut, setPassOut] = React.useState(true);

  function toggleClass(cls) {
    setSelected(function(p){ return p.includes(cls) ? p.filter(function(c){ return c !== cls; }) : [...p, cls]; });
  }

  function getClassCount(cls) {
    if (classCounts[cls] === undefined) {
      setClassCounts(prev => Object.assign({}, prev, { [cls]: null }));
      api.call('getStudentsByClass', { class: cls }).then(r => {
        if (r && r.success && Array.isArray(r.data)) {
          setClassCounts(prev => Object.assign({}, prev, { [cls]: r.data.length }));
        } else {
          setClassCounts(prev => Object.assign({}, prev, { [cls]: null }));
          setCountsError('Could not load student counts for one or more classes — check backend connection before confirming.');
        }
      }).catch(() => {
        setClassCounts(prev => Object.assign({}, prev, { [cls]: null }));
        setCountsError('Network error loading student counts — check backend connection before confirming.');
      });
    }
    return classCounts[cls];
  }

  const [confirmText, setConfirmText] = React.useState('');
  const CONFIRM_PHRASE = 'PROMOTE ' + nextSession;

  async function runPromotion() {
    if (confirmText.trim().toUpperCase() !== CONFIRM_PHRASE) {
      toast('Type the confirmation phrase exactly to proceed.', 'error');
      return;
    }
    setRunning(true);
    // FIX (critical): the previous .catch(() => ({success:true})) meant
    // that if this irreversible bulk operation's API call genuinely failed
    // (network error, backend down), the admin would still see "Promotion
    // Complete!" — believing real students were promoted when nothing
    // actually happened on the backend. A failure must surface as a
    // failure, always, for an action this consequential.
    const r = await api.call('promoteStudents', {
      session: session, nextSession: nextSession, classes: selected, passOut: passOut
    }).catch(function(e) { return { success: false, message: e?.message || 'Network error' }; });
    setRunning(false);
    if (!r || !r.success) {
      toast('❌ Promotion failed: ' + ((r && r.message) || 'Unknown error') + '. No students were promoted — please verify backend connection and try again.', 'error');
      return;
    }
    setDone(true);
    toast('✅ Students promoted to ' + nextSession + ' successfully!', 'success');
  }

  if (done) return React.createElement('div', { style:{ textAlign:'center', padding:60 } },
    React.createElement('div', { style:{ fontSize:64 } }, '🎓'),
    React.createElement('h2', { style:{ fontWeight:800, fontSize:22, margin:'16px 0 8px' } }, 'Promotion Complete!'),
    React.createElement('p', { style:{ color:'#6b7280', fontSize:14 } }, 'All selected students have been promoted to ' + nextSession + '.'),
    React.createElement('p', { style:{ color:'#9ca3af', fontSize:12, marginTop:8 } }, 'Class 12 students are marked as Pass Out. Data archived.'),
    React.createElement('button', { className:'btn btn-primary', style:{ marginTop:24 }, onClick:function(){ setDone(false); setPreview(false); } }, 'Done')
  );

  return React.createElement('div', null,
    React.createElement('div', { style:{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:20, flexWrap:'wrap', gap:10 } },
      React.createElement('div', null,
        React.createElement('h2', { style:{ fontSize:20, fontWeight:800 } }, '🎓 Student Promotion'),
        React.createElement('p', { style:{ fontSize:12, color:'#6b7280', marginTop:2 } }, 'Promote all students to next class at year-end. This cannot be undone.')
      )
    ),
    React.createElement('div', { style:{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12, marginBottom:20 } },
      React.createElement(FG, { label:'Current Session' },
        React.createElement('input', { className:'form-input', value:session, onChange:function(e){ setSession(e.target.value); } })
      ),
      React.createElement(FG, { label:'New Session' },
        React.createElement('input', { className:'form-input', value:nextSession, onChange:function(e){ setNextSession(e.target.value); } })
      )
    ),
    React.createElement('div', { className:'card', style:{ marginBottom:20 } },
      React.createElement('div', { className:'card-hdr' }, 'Select Classes to Promote'),
      React.createElement('div', { style:{ padding:'14px 18px' } },
        React.createElement('div', { style:{ display:'flex', flexWrap:'wrap', gap:8, marginBottom:12 } },
          classFlow.map(function(cls) {
            var checked = selected.includes(cls.from);
            var isPassOut = cls.to === 'PASS OUT';
            return React.createElement('label', { key:cls.from, style:{ display:'flex', alignItems:'center', gap:6, padding:'6px 14px', borderRadius:20, border:'1.5px solid', borderColor: checked?(isPassOut?'#dc2626':'var(--primary)'):'#e5e7eb', background: checked?(isPassOut?'#fef2f2':'#eff6ff'):'#fff', cursor:'pointer', fontSize:13, fontWeight:600 } },
              React.createElement('input', { type:'checkbox', checked: isPassOut ? passOut : checked, style:{ display:'none' }, onChange:function(){ isPassOut ? setPassOut(function(p){ return !p; }) : toggleClass(cls.from); } }),
              React.createElement('span', null, 'Class ' + cls.from),
              React.createElement('span', { style:{ fontSize:10, color: checked?(isPassOut?'#dc2626':'#1d4ed8'):'#9ca3af', marginLeft:2 } }, '→ ' + cls.to)
            );
          })
        ),
        React.createElement('div', { style:{ background:'#fffbeb', borderRadius:8, padding:'8px 12px', fontSize:12, color:'#92400e' } },
          '⚠️ Class 12 students will be marked as "Pass Out" and removed from active rolls. All data is preserved in archives.'
        )
      )
    ),
    !preview
      ? React.createElement('button', { className:'btn btn-primary', onClick:function(){
          setPreview(true);
          setCountsError('');
          classFlow.filter(function(c){ return selected.includes(c.from) || (c.to==='PASS OUT'&&passOut); }).forEach(function(c){ getClassCount(c.from); });
        } }, '👁 Preview Changes')
      : React.createElement('div', null,
          countsError && React.createElement('div', { style:{ background:'#fef2f2', border:'1px solid #fca5a5', color:'#dc2626', borderRadius:8, padding:'10px 14px', marginBottom:14, fontSize:13 } }, '⚠️ ' + countsError),
          React.createElement('div', { className:'card', style:{ marginBottom:16 } },
            React.createElement('div', { className:'card-hdr' }, '📋 Promotion Preview — ' + session + ' → ' + nextSession),
            React.createElement('div', { style:{ overflowX:'auto' } },
              React.createElement('table', { className:'table' },
                React.createElement('thead', null, React.createElement('tr', null,
                  ['From Class','To Class','Students','Status'].map(function(h){ return React.createElement('th', { key:h }, h); })
                )),
                React.createElement('tbody', null, classFlow.filter(function(c){ return selected.includes(c.from) || (c.to==='PASS OUT'&&passOut); }).map(function(cls) {
                  var count = getClassCount(cls.from);
                  var ready = count != null && count > 0;
                  return React.createElement('tr', { key:cls.from },
                    React.createElement('td', { style:{ fontWeight:700 } }, 'Class ' + cls.from),
                    React.createElement('td', null, cls.to === 'PASS OUT' ? React.createElement('span', { className:'badge badge-red' }, 'PASS OUT') : React.createElement('span', { className:'badge badge-blue' }, 'Class ' + cls.to)),
                    React.createElement('td', null, count === null ? '⏳ loading…' : count === undefined ? '—' : (count === 0 ? 'No students' : count + ' students')),
                    React.createElement('td', null, ready
                      ? React.createElement('span', { className:'badge badge-green' }, '✅ Ready')
                      : React.createElement('span', { className:'badge', style:{ background:'#f3f4f6', color:'#9ca3af' } }, count === 0 ? 'Empty class' : '⏳ Checking…'))
                  );
                }))
              )
            )
          ),
          React.createElement('div', { className:'card', style:{ border:'2px solid #fca5a5', background:'#fef2f2', marginBottom:16, padding:20 } },
            React.createElement('div', { style:{ fontWeight:800, color:'#b91c1c', marginBottom:6, fontSize:14 } }, '⚠️ Irreversible Action — Confirmation Required'),
            React.createElement('p', { style:{ fontSize:13, color:'#6b7280', marginBottom:12 } },
              'This will promote all selected students. Type ', React.createElement('strong', null, 'PROMOTE ' + nextSession), ' below to confirm.'
            ),
            React.createElement('input', {
              className:'form-input',
              placeholder:'Type: PROMOTE ' + nextSession,
              value: confirmText,
              onChange: function(e){ setConfirmText(e.target.value); },
              style:{ fontFamily:'monospace', fontWeight:700, letterSpacing:1 }
            })
          ),
          React.createElement('div', { style:{ display:'flex', gap:10 } },
            React.createElement('button', {
              className:'btn btn-primary',
              style:{ background:'#dc2626', borderColor:'#dc2626', opacity: confirmText.trim().toUpperCase() === 'PROMOTE ' + nextSession ? 1 : 0.4 },
              onClick:runPromotion,
              disabled: running || confirmText.trim().toUpperCase() !== 'PROMOTE ' + nextSession || classFlow.filter(function(c){ return selected.includes(c.from) || (c.to==='PASS OUT'&&passOut); }).some(function(c){ return classCounts[c.from] === null || classCounts[c.from] === undefined; })
            }, running ? '⏳ Promoting…' : '🎓 Run Promotion Now'),
            React.createElement('button', { className:'btn btn-outline', onClick:function(){ setPreview(false); setConfirmText(''); } }, 'Cancel')
          )
        )
  );
}
