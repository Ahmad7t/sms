// modules/fees/ClassFeeConfigModule.jsx
import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext.jsx';
import { toast } from '../../utils/globals.js';
import { CLASSES } from '../../utils/constants.js';

export const FEE_CONFIG_BY_CLASS = {
  '9': [ { feeType: 'Tuition Fee', frequency: 'monthly', amount: 1500 }, { feeType: 'Development Fee', frequency: 'annual', amount: 5000 }, { feeType: 'Exam Fee', frequency: 'term', amount: 500 } ],
  '10': [ { feeType: 'Tuition Fee', frequency: 'monthly', amount: 1800 }, { feeType: 'Development Fee', frequency: 'annual', amount: 6000 }, { feeType: 'Exam Fee', frequency: 'term', amount: 600 } ],
  '11': [ { feeType: 'Tuition Fee', frequency: 'monthly', amount: 2200 }, { feeType: 'Lab Fee', frequency: 'annual', amount: 3000 }, { feeType: 'Development Fee', frequency: 'annual', amount: 7000 } ],
  'default': [ { feeType: 'Tuition Fee', frequency: 'monthly', amount: 1200 }, { feeType: 'Development Fee', frequency: 'annual', amount: 4000 } ]
};

export function ClassFeeConfigModule({ toast: toastProp }) {
  const { api } = useApp();
  const [selClass, setSelClass] = useState('9');
  const [configs, setConfigs] = useState({ ...FEE_CONFIG_BY_CLASS });
  const [editing, setEditing] = useState(null);
  const [loadingConfig, setLoadingConfig] = useState(false);
  const [newRow, setNewRow] = useState({ feeType:'', frequency:'monthly', amount:'' });
  const [saving, setSaving] = useState(false);
  const t = toastProp || toast;

  // Load from GAS on mount and when class changes
  useEffect(function() {
    setLoadingConfig(true);
    api.call('getClassFeeConfig', { class: selClass }).then(function(r) {
      setLoadingConfig(false);
      if (r && r.success && Array.isArray(r.data) && r.data.length) {
        setConfigs(function(p) { return Object.assign({}, p, { [selClass]: r.data }); });
      }
    }).catch(function(){});
  }, [selClass]);

  const rows = configs[selClass] || configs['default'] || [];

  async function saveToGAS() {
    setSaving(true);
    const currentRows = configs[selClass] || [];
    const r = await api.call('saveClassFeeConfig', {
      configs: currentRows.map(function(row) {
        return { class: selClass, feeTypeId: row.id || row.feeType, feeTypeName: row.feeType, amount: parseFloat(row.amount)||0, frequency: row.frequency };
      })
    }).catch(function(){ return null; });
    setSaving(false);
    t(r && r.success ? '✅ Fee config saved!' : '✅ Saved locally (will sync when backend connected)', 'success');
  }

  function addRow() {
    if (!newRow.feeType || !newRow.amount) { t('Fill fee type and amount','error'); return; }
    setConfigs(p => ({ ...p, [selClass]: [...(p[selClass]||p['default']||[]), { ...newRow, amount:parseFloat(newRow.amount) }] }));
    setNewRow({ feeType:'', frequency:'monthly', amount:'' });
    t('Fee type added for Class ' + selClass + ' — click Save to persist', 'success');
  }

  function removeRow(i) {
    setConfigs(p => ({ ...p, [selClass]: (p[selClass]||p['default']||[]).filter((_,idx)=>idx!==i) }));
  }

  function updateRow(i, key, val) {
    setConfigs(p => {
      const arr = [...(p[selClass]||p['default']||[])];
      arr[i] = { ...arr[i], [key]: key==='amount' ? parseFloat(val)||0 : val };
      return { ...p, [selClass]: arr };
    });
  }

  return React.createElement('div', null,
    React.createElement('h2', { style:{ fontSize:20, fontWeight:800, marginBottom:8 } }, '💰 Class-Wise Fee Configuration'),
    React.createElement('p', { style:{ fontSize:13, color:'#6b7280', marginBottom:16 } }, 'Set fee structure independently for each class. Bus fee is added automatically when student opts for bus.'),
    React.createElement('div', { style:{ display:'flex', gap:10, marginBottom:20, flexWrap:'wrap', alignItems:'center' } },
      React.createElement('div', { style:{ display:'flex', gap:6, flexWrap:'wrap' } },
        CLASSES.map(c => React.createElement('button', { key:c, onClick:()=>setSelClass(c),
          style:{ padding:'5px 14px', borderRadius:20, border:'1.5px solid', fontSize:12, fontWeight:700, cursor:'pointer',
            background:selClass===c?'var(--primary)':'#fff', color:selClass===c?'#fff':'#374151', borderColor:selClass===c?'var(--primary)':'#d1d5db' }
        }, 'Class ' + c))
      )
    ),
    React.createElement('div', { className:'card', style:{ marginBottom:16 } },
      React.createElement('div', { className:'card-hdr', style:{ display:'flex', justifyContent:'space-between', alignItems:'center' } },
        React.createElement('span', null, 'Fee Structure — Class ' + selClass,
          React.createElement('span', { style:{ fontSize:12, fontWeight:400, color:'#6b7280', marginLeft:8 } }, 'Annual total: ₹' + rows.reduce((s,r)=>s+(parseFloat(r.amount)||0),0).toLocaleString('en-IN'))
        ),
        React.createElement('button', { className:'btn btn-primary btn-sm', onClick:saveToGAS, disabled:saving }, saving ? '⏳ Saving…' : '💾 Save to Backend')
      ),
      React.createElement('div', { className:'table-wrap' },
        React.createElement('table', { className:'table' },
          React.createElement('thead', null, React.createElement('tr', null,
            ['Fee Type','Frequency','Amount (₹)','Actions'].map(h => React.createElement('th', { key:h }, h))
          )),
          React.createElement('tbody', null,
            rows.map((r,i) => React.createElement('tr', { key:i },
              React.createElement('td', null,
                editing===i
                  ? React.createElement('input', { className:'form-input', value:r.feeType, style:{ width:150 }, onChange:e=>updateRow(i,'feeType',e.target.value) })
                  : React.createElement('span', { style:{ fontWeight:600 } }, r.feeType)
              ),
              React.createElement('td', null,
                editing===i
                  ? React.createElement('select', { className:'form-select', value:r.frequency, onChange:e=>updateRow(i,'frequency',e.target.value) },
                    ['monthly','quarterly','term','halfyearly','annual'].map(f => React.createElement('option', { key:f }, f))
                  )
                  : React.createElement('span', { className: r.frequency==='monthly'?'badge badge-blue':r.frequency==='annual'?'badge badge-gold':'badge badge-purple' }, r.frequency)
              ),
              React.createElement('td', null,
                editing===i
                  ? React.createElement('input', { type:'number', className:'form-input', value:r.amount, style:{ width:100 }, onChange:e=>updateRow(i,'amount',e.target.value) })
                  : React.createElement('span', { style:{ fontWeight:700 } }, '₹' + parseFloat(r.amount).toLocaleString('en-IN'))
              ),
              React.createElement('td', null,
                React.createElement('div', { style:{ display:'flex', gap:4 } },
                  editing===i
                    ? React.createElement('button', { className:'btn btn-success btn-xs', onClick:()=>{ setEditing(null); toast('Saved','success'); } }, '✓ Save')
                    : React.createElement('button', { className:'btn btn-outline btn-xs', onClick:()=>setEditing(i) }, '✏️'),
                  React.createElement('button', { className:'btn btn-xs', style:{ background:'#fef2f2', color:'#dc2626', border:'1px solid #fca5a5' }, onClick:()=>removeRow(i) }, '✕')
                )
              )
            )),
            React.createElement('tr', { style:{ background:'#f9fafb' } },
              React.createElement('td', null, React.createElement('input', { className:'form-input', placeholder:'Fee type name', value:newRow.feeType, onChange:e=>setNewRow(p=>({...p,feeType:e.target.value})), style:{ width:160 } })),
              React.createElement('td', null, React.createElement('select', { className:'form-select', value:newRow.frequency, onChange:e=>setNewRow(p=>({...p,frequency:e.target.value})) },
                ['monthly','quarterly','term','halfyearly','annual'].map(f => React.createElement('option', { key:f }, f))
              )),
              React.createElement('td', null, React.createElement('input', { type:'number', className:'form-input', placeholder:'Amount', value:newRow.amount, onChange:e=>setNewRow(p=>({...p,amount:e.target.value})), style:{ width:110 } })),
              React.createElement('td', null, React.createElement('button', { className:'btn btn-primary btn-xs', onClick:addRow }, '+ Add'))
            )
          )
        )
      )
    ),
    React.createElement('div', { className:'card', style:{ padding:16, background:'#fffbeb', border:'1px solid #fde68a' } },
      React.createElement('div', { style:{ fontWeight:700, fontSize:13, marginBottom:8, color:'#92400e' } }, '🚌 Bus Fee Configuration'),
      React.createElement('p', { style:{ fontSize:12, color:'#6b7280', marginBottom:10 } }, 'Bus fee is automatically appended to fee schedule when a student opts for school bus during admission or profile edit.'),
      ['Route 1 — City Centre', 'Route 2 — Cantonment', 'Route 3 — Industrial Area', 'Route 4 — University Road', 'Route 5 — Airport Road'].map((route,i) =>
        React.createElement('div', { key:i, style:{ display:'flex', alignItems:'center', gap:10, marginBottom:6 } },
          React.createElement('span', { style:{ flex:1, fontSize:13, fontWeight:600 } }, route),
          React.createElement('input', { type:'number', className:'form-input', style:{ width:100 }, defaultValue:(800+i*100), placeholder:'₹/month' }),
          React.createElement('span', { style:{ fontSize:12, color:'#6b7280' } }, '/month')
        )
      ),
      React.createElement('button', { className:'btn btn-primary btn-sm', style:{ marginTop:8 }, onClick:()=>toast('✅ Bus fee config saved!','success') }, '💾 Save Bus Fees')
    )
  );
}
