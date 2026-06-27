// modules/exams/ResultLookup.jsx
// School ERP — Auto-split from VMPS_ERP_v3_2_Production.html

import React, { useState } from 'react';
import { CLASSES } from '../../utils/constants.js';
import { api } from '../../utils/globals.js';

export function ResultLookup({ onClose }) {
  const [dob, setDob] = useState('');
  const [roll, setRoll] = useState('');
  const [cls, setCls] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function search() {
    if (!dob || !roll || !cls) { setError('Please fill all fields'); return; }
    setError(''); setLoading(true);
    const r = await api.call('lookupResult', { dob, roll, class: cls }).catch(function(){ return null; });
    setLoading(false);
    if (!r || !r.success || !r.data) {
      // A fabricated/demo result must never be shown to a real parent
      // looking up their child's marks — that would display fake grades as
      // if they were genuine. Always surface a clear "not found" message.
      setError((r && r.message) || 'No record found. Please check your class, roll number and date of birth.');
      setResult(null);
    } else {
      setResult(r.data);
    }
  }

  return React.createElement('div', { style:{ background:'rgba(0,0,0,.55)', position:'fixed', inset:0, zIndex:500, display:'flex', alignItems:'center', justifyContent:'center', padding:16 } },
    React.createElement('div', { style:{ background:'#fff', borderRadius:16, padding:30, maxWidth:440, width:'100%', boxShadow:'0 24px 64px rgba(0,0,0,.25)' } },
      React.createElement('div', { style:{ display:'flex', justifyContent:'space-between', marginBottom:20 } },
        React.createElement('h3', { style:{ fontWeight:800, fontSize:18 } }, '📊 View Your Result'),
        React.createElement('button', { onClick:onClose, style:{ background:'none', border:'none', fontSize:24, cursor:'pointer', color:'#6b7280' } }, '×')
      ),
      !result && React.createElement('div', null,
        React.createElement('div', { className:'form-group' },
          React.createElement('label', { className:'form-label' }, 'Class'),
          React.createElement('select', { className:'form-select', value:cls, onChange:e=>setCls(e.target.value) },
            React.createElement('option', { value:'' }, 'Select Class'),
            CLASSES.map(c => React.createElement('option', { key:c }, c))
          )
        ),
        React.createElement('div', { className:'form-group' },
          React.createElement('label', { className:'form-label' }, 'Roll Number'),
          React.createElement('input', { className:'form-input', type:'number', placeholder:'Your roll number', value:roll, onChange:e=>setRoll(e.target.value) })
        ),
        React.createElement('div', { className:'form-group' },
          React.createElement('label', { className:'form-label' }, 'Date of Birth'),
          React.createElement('input', { className:'form-input', type:'date', value:dob, onChange:e=>setDob(e.target.value) })
        ),
        error && React.createElement('div', { style:{ background:'#fef2f2', border:'1px solid #fca5a5', color:'#dc2626', padding:'8px 12px', borderRadius:8, fontSize:13, marginBottom:12 } }, error),
        React.createElement('button', { className:'btn btn-primary w-full', onClick:search, disabled:loading }, loading ? 'Searching…' : '🔍 View Result')
      ),
      result && React.createElement('div', null,
        React.createElement('div', { style:{ background:'linear-gradient(135deg,#1a56db,#0891b2)', borderRadius:10, padding:16, marginBottom:16, color:'#fff', textAlign:'center' } },
          React.createElement('div', { style:{ fontSize:22, fontWeight:800 } }, result.name),
          React.createElement('div', { style:{ fontSize:13, opacity:.8 } }, 'Class ' + result.class + (result.section?'-'+result.section:'') + ' · Roll ' + result.roll),
          React.createElement('div', { style:{ display:'flex', justifyContent:'center', gap:20, marginTop:12 } },
            [['%', result.percentage + '%'], ['Grade', result.grade], ['Rank', '#' + result.rank]].map(([k,v]) =>
              React.createElement('div', { key:k, style:{ textAlign:'center' } },
                React.createElement('div', { style:{ fontSize:20, fontWeight:800 } }, v),
                React.createElement('div', { style:{ fontSize:10, opacity:.7 } }, k)
              )
            )
          )
        ),
        React.createElement('table', { style:{ width:'100%', borderCollapse:'collapse', fontSize:13 } },
          React.createElement('thead', null, React.createElement('tr', null,
            ['Subject','Max','Obtained','Grade','%'].map(h => React.createElement('th', { key:h, style:{ padding:'6px 10px', background:'#f9fafb', textAlign:'left', fontSize:11, fontWeight:700, color:'#6b7280', textTransform:'uppercase' } }, h))
          )),
          React.createElement('tbody', null, result.subjects.map(r =>
            React.createElement('tr', { key:r.s, style:{ borderBottom:'1px solid #f3f4f6' } },
              React.createElement('td', { style:{ padding:'8px 10px', fontWeight:600 } }, r.s),
              React.createElement('td', { style:{ padding:'8px 10px' } }, r.max),
              React.createElement('td', { style:{ padding:'8px 10px', fontWeight:700 } }, r.obtained),
              React.createElement('td', { style:{ padding:'8px 10px' } }, React.createElement('span', { style:{ background:'#dcfce7', color:'#15803d', padding:'1px 7px', borderRadius:10, fontSize:11, fontWeight:700 } }, r.grade)),
              React.createElement('td', { style:{ padding:'8px 10px' } }, Math.round(r.obtained/r.max*100) + '%')
            )
          ))
        ),
        React.createElement('button', { className:'btn btn-outline w-full', style:{ marginTop:14 }, onClick:()=>setResult(null) }, '← Search Again')
      )
    )
  );
}
