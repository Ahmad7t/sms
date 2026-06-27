// modules/principal/PrincipalAddStudentPage.jsx
// Replaced vanilla-JS page with proper React page — fixes "page not found" JSX error
// and auto-opens. This is a page-object that satisfies makePageWrapper interface.

import React from 'react';
import { _apiProxy, _globalToast } from '../../utils/globals.js';
import { CLASSES, SECTIONS } from '../../utils/constants.js';

const BLOOD_GROUPS = ['A+','A-','B+','B-','O+','O-','AB+','AB-'];
const MONTHS_LIST  = ['April','May','June','July','August','September','October','November','December','January','February','March'];

// State held outside React so load() can trigger re-render via DOM
let _render = null;
let _state  = {
  form: {
    name:'', class:'1', section:'A', rollNo:'', dob:'', gender:'Male',
    fatherName:'', motherName:'', mobile:'', email:'', address:'',
    bloodGroup:'B+', category:'General', aadharNo:'',
    hasBus:false, routeName:'', routeFee:0,
    sendWelcome:true, applyFeeFrom:'', applyAdmissionFee:true,
  },
  saving: false, error: '', success: '',
  feeConfig: [],
};

export const PrincipalAddStudentPage = {
  async load() {
    const pc = document.getElementById('pageContent');
    if (!pc) return;
    // Mount a React root into the pageContent div
    const { createRoot } = await import('react-dom/client');
    if (!PrincipalAddStudentPage._root) {
      PrincipalAddStudentPage._root = createRoot(pc);
    }
    // Load fee config to show what fees will be applied
    try {
      const api = _apiProxy;
      const r = await api.call('getClassFeeConfig', {});
      if (r?.success) _state.feeConfig = r.data || [];
    } catch(_) {}
    PrincipalAddStudentPage._render();
  },
  _render() {
    if (!PrincipalAddStudentPage._root) return;
    PrincipalAddStudentPage._root.render(
      React.createElement(AddStudentForm, {
        state: _state,
        onChange: (key, val) => {
          _state.form = { ..._state.form, [key]: val };
          PrincipalAddStudentPage._render();
        },
        onSave: PrincipalAddStudentPage.save,
        onReset: PrincipalAddStudentPage.reset,
      })
    );
  },
  async save() {
    const api   = _apiProxy;
    const toast = _globalToast;
    const form  = _state.form;

    if (!form.name?.trim())       { _state.error = 'Student name is required';    PrincipalAddStudentPage._render(); return; }
    if (!form.class?.trim())      { _state.error = 'Class is required';           PrincipalAddStudentPage._render(); return; }
    if (!form.fatherName?.trim()) { _state.error = "Father's name is required";   PrincipalAddStudentPage._render(); return; }
    if (!form.mobile?.trim())     { _state.error = 'Mobile number is required';   PrincipalAddStudentPage._render(); return; }
    if (!/^\d{10}$/.test(form.mobile)) { _state.error = 'Mobile must be 10 digits'; PrincipalAddStudentPage._render(); return; }

    _state.saving = true; _state.error = ''; _state.success = '';
    PrincipalAddStudentPage._render();

    const payload = {
      name: form.name.trim(), class: form.class, section: form.section,
      rollNo: form.rollNo, dob: form.dob, gender: form.gender,
      fatherName: form.fatherName.trim(), motherName: form.motherName || '',
      mobile: form.mobile, email: form.email || '', address: form.address || '',
      bloodGroup: form.bloodGroup, category: form.category || 'General',
      aadharNo: form.aadharNo || '', hasBus: form.hasBus,
      routeName: form.routeName || '', routeFee: parseFloat(form.routeFee) || 0,
      sendWelcome: form.sendWelcome,
      applyFeeFrom: form.applyFeeFrom || '',
      applyAdmissionFee: form.applyAdmissionFee !== false,
      websiteUrl: window.location.origin,
    };

    const r = await api.call('saveStudent', payload).catch(e => ({ success:false, message: e?.message || 'Network error' }));
    _state.saving = false;

    if (r?.success) {
      _state.success = '✅ Student added! Admission No: ' + r.data?.admissionNo;
      _state.error   = '';
      toast && toast(_state.success, 'success');
      PrincipalAddStudentPage.reset(true);
    } else {
      _state.error   = '❌ ' + (r?.message || 'Save failed');
      _state.success = '';
    }
    PrincipalAddStudentPage._render();
  },
  reset(keepMsg) {
    _state.form = {
      name:'', class:'1', section:'A', rollNo:'', dob:'', gender:'Male',
      fatherName:'', motherName:'', mobile:'', email:'', address:'',
      bloodGroup:'B+', category:'General', aadharNo:'',
      hasBus:false, routeName:'', routeFee:0,
      sendWelcome:true, applyFeeFrom:'', applyAdmissionFee:true,
    };
    if (!keepMsg) { _state.error = ''; _state.success = ''; }
    PrincipalAddStudentPage._render();
  },
};

function AddStudentForm({ state, onChange, onSave, onReset }) {
  const { form, saving, error, success, feeConfig } = state;
  const sf = key => e => onChange(key, e.target.type === 'checkbox' ? e.target.checked : e.target.value);

  // Calculate fees that will be applied for form.class
  const currentMonth = MONTHS_LIST[Math.max(0, new Date().getMonth() - 3)]; // April = index 0
  const applicableFees = feeConfig.filter(fc => fc.class === form.class || !fc.class);

  return React.createElement('div', { style: { maxWidth: 800, margin: '0 auto' } },
    React.createElement('div', { className: 'card', style: { marginBottom: 16 } },
      React.createElement('div', { style: { padding: '16px 20px', borderBottom: '1px solid #e5e7eb', fontWeight: 800, fontSize: 16 } }, '➕ Add New Student'),
      React.createElement('div', { style: { padding: 20 } },

        error && React.createElement('div', { style: { background:'#fef2f2', border:'1px solid #fca5a5', borderRadius:8, padding:'10px 14px', marginBottom:14, color:'#dc2626', fontSize:13 } }, error),
        success && React.createElement('div', { style: { background:'#f0fdf4', border:'1px solid #86efac', borderRadius:8, padding:'10px 14px', marginBottom:14, color:'#16a34a', fontSize:13 } }, success),

        React.createElement('div', { style: { display:'grid', gridTemplateColumns:'1fr 1fr', gap:12, marginBottom:16 } },
          fg('Student Name *', React.createElement('input', { className:'form-input', value:form.name, onChange:sf('name'), placeholder:'Full name' })),
          fg('Class *',        React.createElement('select', { className:'form-select', value:form.class, onChange:sf('class') }, CLASSES.map(c=>React.createElement('option',{key:c},c)))),
          fg('Section',        React.createElement('select', { className:'form-select', value:form.section, onChange:sf('section') }, SECTIONS.map(s=>React.createElement('option',{key:s},s)))),
          fg('Roll No',        React.createElement('input', { className:'form-input', type:'number', value:form.rollNo, onChange:sf('rollNo'), placeholder:'Roll number' })),
          fg('Date of Birth',  React.createElement('input', { className:'form-input', type:'date', value:form.dob, onChange:sf('dob') })),
          fg('Gender',         React.createElement('select', { className:'form-select', value:form.gender, onChange:sf('gender') }, ['Male','Female','Other'].map(g=>React.createElement('option',{key:g},g)))),
          fg("Father's Name *",React.createElement('input', { className:'form-input', value:form.fatherName, onChange:sf('fatherName'), placeholder:"Father's full name" })),
          fg("Mother's Name",  React.createElement('input', { className:'form-input', value:form.motherName, onChange:sf('motherName'), placeholder:"Mother's full name" })),
          fg('Mobile No *',    React.createElement('input', { className:'form-input', type:'tel', value:form.mobile, onChange:sf('mobile'), placeholder:'10-digit mobile', maxLength:10 })),
          fg('Email',          React.createElement('input', { className:'form-input', type:'email', value:form.email, onChange:sf('email'), placeholder:'parent@email.com' })),
          fg('Blood Group',    React.createElement('select', { className:'form-select', value:form.bloodGroup, onChange:sf('bloodGroup') }, BLOOD_GROUPS.map(b=>React.createElement('option',{key:b},b)))),
          fg('Category',       React.createElement('select', { className:'form-select', value:form.category||'General', onChange:sf('category') }, ['General','OBC','SC','ST','EWS'].map(c=>React.createElement('option',{key:c},c)))),
          fg('Aadhar No',      React.createElement('input', { className:'form-input', value:form.aadharNo, onChange:sf('aadharNo'), placeholder:'12-digit Aadhar (optional)', maxLength:12 })),
          fg('Address', React.createElement('input', { className:'form-input', value:form.address, onChange:sf('address'), placeholder:'Full address' }), true),
        ),

        // ── Fee Application Section ────────────────────────────────
        React.createElement('div', { style: { background:'#eff6ff', border:'1px solid #bfdbfe', borderRadius:10, padding:'14px 16px', marginBottom:16 } },
          React.createElement('div', { style: { fontWeight:700, fontSize:14, marginBottom:10, color:'#1e40af' } }, '💰 Fee Configuration'),
          React.createElement('div', { style: { display:'grid', gridTemplateColumns:'1fr 1fr', gap:12, marginBottom:10 } },
            fg('Apply Fees From Month',
              React.createElement('select', { className:'form-select', value:form.applyFeeFrom, onChange:sf('applyFeeFrom') },
                React.createElement('option', { value:'' }, '— Current Month —'),
                MONTHS_LIST.map(m => React.createElement('option', { key:m, value:m }, m))
              )
            ),
            fg('Apply Admission Fee?',
              React.createElement('div', { style:{ display:'flex', alignItems:'center', gap:8, marginTop:4 } },
                React.createElement('input', { type:'checkbox', id:'adm_fee_chk', checked:!!form.applyAdmissionFee, onChange:sf('applyAdmissionFee'), style:{ width:16, height:16 } }),
                React.createElement('label', { htmlFor:'adm_fee_chk', style:{ fontSize:13, cursor:'pointer' } }, 'Auto-apply admission fee on joining')
              )
            )
          ),
          applicableFees.length > 0
            ? React.createElement('div', null,
                React.createElement('div', { style:{ fontSize:12, color:'#1e40af', fontWeight:600, marginBottom:6 } }, 'Fees that will be applied for Class ' + form.class + ':'),
                React.createElement('div', { style:{ display:'flex', flexWrap:'wrap', gap:8 } },
                  applicableFees.map((fc, i) =>
                    React.createElement('div', { key:i, style:{ background:'#fff', border:'1px solid #bfdbfe', borderRadius:6, padding:'4px 10px', fontSize:12 } },
                      React.createElement('span', { style:{ fontWeight:700, color:'#1a56db' } }, fc.feeTypeName || 'Fee'),
                      React.createElement('span', { style:{ color:'#6b7280', marginLeft:4 } }, '₹' + parseFloat(fc.amount||0).toLocaleString('en-IN') + '/' + (fc.frequency||'month'))
                    )
                  )
                )
              )
            : React.createElement('div', { style:{ fontSize:12, color:'#6b7280', fontStyle:'italic' } }, 'No fee config found for this class. Set it up in Fee Config first.')
        ),

        // ── Welcome Email ─────────────────────────────────────────
        React.createElement('div', { style:{ background:form.sendWelcome?'#f0fdf4':'#f9fafb', border:'1px solid '+(form.sendWelcome?'#86efac':'#e5e7eb'), borderRadius:8, padding:'10px 14px', marginBottom:16 } },
          React.createElement('label', { style:{ display:'flex', alignItems:'center', gap:8, cursor:'pointer', fontWeight:600, fontSize:13 } },
            React.createElement('input', { type:'checkbox', checked:!!form.sendWelcome, onChange:sf('sendWelcome') }),
            '📧 Send welcome email with parent portal login credentials'
          ),
          form.sendWelcome && !form.email && React.createElement('div', { style:{ fontSize:11, color:'#dc2626', marginTop:4 } }, '⚠️ Enter email above to send welcome')
        ),

        React.createElement('div', { style:{ display:'flex', gap:10 } },
          React.createElement('button', { className:'btn btn-primary', onClick:onSave, disabled:saving, style:{ flex:1 } },
            saving ? '⏳ Saving…' : '✅ Add Student'
          ),
          React.createElement('button', { className:'btn btn-outline', onClick:()=>onReset(false) }, '🔄 Reset')
        )
      )
    )
  );
}

function fg(label, child, fullWidth) {
  return React.createElement('div', { style: fullWidth ? { gridColumn:'1/-1' } : {} },
    React.createElement('label', { className:'form-label' }, label),
    child
  );
}
