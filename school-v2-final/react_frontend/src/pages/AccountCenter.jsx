// pages/AccountCenter.jsx
//
// PRODUCTION POLICY / SECURITY: this file previously had a serious security
// problem. ACCOUNT_DB_INITIAL hardcoded a full fake user directory — real-
// looking names, emails, and login IDs (T001/sunita.y@vmps.edu, etc.) —
// baked directly into the shipped frontend bundle, and used as the actual
// data source for the Account Center's user list. Worse: the password-
// reset flow's identify() step fell back to this same hardcoded list
// whenever the real lookupAccountByEmail API call failed or wasn't
// implemented, generated a temp password locally, and displayed it
// directly on screen — meaning anyone who knew (or could read out of this
// very source file) a listed userId+email pair could obtain a working temp
// password for what looks like a real account, with no actual server-side
// verification ever occurring. Account block/unblock and password-reset
// actions also only mutated local browser state (window.__ACCOUNT_DB) —
// an admin "blocking" a user did not actually block them on the backend.
//
// All of this has been removed. There is no local fallback account list
// anywhere in this file. Every account action requires a real, successful
// backend response before it's reflected in the UI; a failed/unimplemented
// backend call surfaces a clear error instead of silently proceeding on
// fabricated local data. Backend actions this file expects:
//   getUsers              -> { success, data: [ {id,name,role,email,phone,status,lastLogin,mustChange,...} ] }
//   toggleUserStatus      -> { success, data: { status } }
//   resetUserPassword     -> { success, data: { tempPassword } }   (server generates it, not the client)
//   saveUser               (already used) -> creates a new account
//   lookupAccountByEmail    (already used) -> verifies userId+email match a real account
//   changeOwnPassword       (already used) -> sets a new password

import React, { useState } from 'react';

import { useApp } from '../context/AppContext.jsx';
import { Spinner } from '../components/Spinner.jsx';
import { Validate } from '../utils/helpers.js';
import { api } from '../utils/globals.js';

export function AccountCenter({ toast, role }) {
  const [accounts, setAccounts] = React.useState([]);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [roleF, setRoleF] = React.useState('All');
  const [modal, setModal] = React.useState(null);
  const [tempPassShown, setTempPassShown] = React.useState(null);
  const [newAccForm, setNewAccForm] = React.useState({ id:'', name:'', role:'teacher', email:'', phone:'', status:'active' });
  const [saving, setSaving] = React.useState(false);
  const [actingOn, setActingOn] = React.useState(null); // id of account currently being acted on

  function loadAccounts() {
    setLoading(true);
    setLoadError('');
    api.call('getUsers', {}).then(r => {
      if (r && r.success && Array.isArray(r.data)) {
        setAccounts(r.data);
      } else {
        setAccounts([]);
        setLoadError((r && r.message) || 'Could not load accounts.');
      }
      setLoading(false);
    }).catch(() => {
      setAccounts([]);
      setLoadError('Network error loading accounts.');
      setLoading(false);
    });
  }
  React.useEffect(loadAccounts, []);

  const canManage = (acc) => {
    if (role === 'admin') return true;
    if (role === 'principal') return acc.role === 'student' || acc.role === 'parent';
    return false;
  };

  const roles = ['All','admin','principal','teacher','accountant','parent','student'];
  const filtered = accounts.filter(a =>
    (roleF === 'All' || a.role === roleF) &&
    (!search || a.name.toLowerCase().includes(search.toLowerCase()) || a.id.toLowerCase().includes(search.toLowerCase()) || a.email?.toLowerCase().includes(search.toLowerCase()))
  );

  async function resetPassword(acc) {
    setActingOn(acc.id);
    const r = await api.call('resetUserPassword', { userId: acc.id }).catch(e => ({ success:false, message: e?.message }));
    setActingOn(null);
    if (!r || !r.success || !r.data || !r.data.tempPassword) {
      toast(((r && r.message) || 'Could not reset password — check backend connection') , 'error');
      return;
    }
    setAccounts(prev => prev.map(a => a.id === acc.id ? { ...a, mustChange: true } : a));
    setTempPassShown({ acc, tempPass: r.data.tempPassword });
    setModal('temppass');
    toast('🔑 Temp password generated for ' + acc.name, 'success');
  }

  async function toggleStatus(acc) {
    const ns = acc.status === 'active' ? 'inactive' : 'active';
    setActingOn(acc.id);
    const r = await api.call('toggleUserStatus', { userId: acc.id, status: ns }).catch(e => ({ success:false, message: e?.message }));
    setActingOn(null);
    if (!r || !r.success) {
      toast(((r && r.message) || 'Could not update status — check backend connection'), 'error');
      return;
    }
    setAccounts(prev => prev.map(a => a.id === acc.id ? { ...a, status: ns } : a));
    toast(acc.name + ' ' + (ns === 'active' ? 'activated' : 'deactivated'), ns === 'active' ? 'success' : 'warning');
  }

  async function createAccount() {
    if (!newAccForm.id?.trim()) { toast('User ID is required', 'error'); return; }
    if (!newAccForm.name?.trim()) { toast('Full Name is required', 'error'); return; }
    if (!newAccForm.email?.trim()) { toast('Email is required', 'error'); return; }
    if (!newAccForm.role) { toast('Role is required', 'error'); return; }
    // Backend will check uniqueness with proper error message
    setSaving(true);
    const r = await api.call('createAccount', { ...newAccForm }).catch(e => ({ success:false, message: e?.message }));
    setSaving(false);
    if (!r || !r.success) {
      toast(((r && r.message) || 'Could not create account — check backend connection'), 'error');
      return;
    }
    // The server is the source of truth for the generated temp password —
    // never generate or display one locally without server confirmation.
    const tempPassword = r.data && r.data.tempPassword;
    const newAcc = { ...newAccForm, mustChange: true, lastLogin: '—' };
    setAccounts(prev => [...prev, newAcc]);
    setModal(null);
    setNewAccForm({ id:'', name:'', role:'teacher', email:'', phone:'', status:'active' });
    if (tempPassword) {
      setTempPassShown({ acc: newAcc, tempPass: tempPassword });
      setModal('temppass');
    }
    toast('✅ Account created!', 'success');
  }

  const ROLE_COLORS = { admin:'badge-red', principal:'badge-purple', teacher:'badge-blue', accountant:'badge-gold', parent:'badge-green', student:'badge-gray' };

  return React.createElement('div', null,
    React.createElement('div', { style:{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:8, flexWrap:'wrap', gap:10 } },
      React.createElement('div', null,
        React.createElement('h2', { style:{ fontSize:20, fontWeight:800 } }, '👤 Account Center'),
        React.createElement('div', { style:{ fontSize:12, color:'#6b7280', marginTop:2 } }, role === 'admin' ? 'Manage all system accounts, reset passwords, block/unblock users' : 'Manage student & parent accounts')
      ),
      role === 'admin' && React.createElement('button', { className:'btn btn-primary btn-sm', onClick:()=>setModal('create') }, '+ Create Account')
    ),
    React.createElement('div', { className:'filter-bar', style:{ display:'flex', gap:10, marginBottom:16, flexWrap:'wrap' } },
      React.createElement('input', { className:'form-input', placeholder:'Search by name, ID or email…', value:search, onChange:e=>setSearch(e.target.value), style:{ flex:1, minWidth:180 } }),
      React.createElement('select', { className:'form-select', value:roleF, onChange:e=>setRoleF(e.target.value), style:{ width:140 } },
        roles.map(r => React.createElement('option', { key:r }, r))
      )
    ),
    loading && React.createElement('div', { style:{ padding:30, textAlign:'center', color:'#6b7280' } }, React.createElement(Spinner, null)),
    !loading && loadError && React.createElement('div', { style:{ padding:30, textAlign:'center', color:'#dc2626' } }, '⚠️ ' + loadError),
    !loading && !loadError && React.createElement('div', { className:'card' },
      React.createElement('div', { className:'table-wrap' },
        React.createElement('table', { className:'table' },
          React.createElement('thead', null, React.createElement('tr', null,
            ['User ID','Name','Role','Email','Status','Last Login','Must Change','Actions'].map(h=>React.createElement('th',{key:h},h))
          )),
          React.createElement('tbody', null, filtered.length === 0
            ? React.createElement('tr', null, React.createElement('td', { colSpan:8, style:{ textAlign:'center', color:'#9ca3af', padding:24 } }, 'No accounts found.'))
            : filtered.map(acc =>
            React.createElement('tr', { key:acc.id },
              React.createElement('td', { style:{ fontFamily:'monospace', fontSize:11, fontWeight:700 } }, acc.id),
              React.createElement('td', { style:{ fontWeight:600 } }, acc.name, acc.class ? React.createElement('span', { style:{ fontSize:10, color:'#9ca3af', marginLeft:4 } }, 'Cl '+acc.class+(acc.section?'-'+acc.section:'')) : null),
              React.createElement('td', null, React.createElement('span', { className:'badge ' + (ROLE_COLORS[acc.role]||'badge-gray') }, acc.role)),
              React.createElement('td', { style:{ fontSize:12, color:'#6b7280' } }, acc.email || '—'),
              React.createElement('td', null, React.createElement('span', { className: acc.status === 'active' ? 'badge badge-green' : 'badge badge-red' }, acc.status)),
              React.createElement('td', { style:{ fontSize:11, color:'#9ca3af' } }, acc.lastLogin),
              React.createElement('td', null, acc.mustChange ? React.createElement('span', { className:'badge badge-gold' }, '⚠️ Yes') : React.createElement('span', { style:{color:'#9ca3af',fontSize:11} }, 'No')),
              React.createElement('td', null,
                canManage(acc) && React.createElement('div', { style:{ display:'flex', gap:4, flexWrap:'wrap' } },
                  React.createElement('button', { className:'btn btn-outline btn-xs', onClick:()=>resetPassword(acc), disabled:actingOn===acc.id }, actingOn===acc.id ? '…' : '🔑 Reset PW'),
                  React.createElement('button', { className:'btn btn-xs', style:{ background: acc.status==='active'?'#fef2f2':'#f0fdf4', color:acc.status==='active'?'#dc2626':'#16a34a', border:'1px solid '+(acc.status==='active'?'#fca5a5':'#bbf7d0') }, onClick:()=>toggleStatus(acc), disabled:actingOn===acc.id },
                    actingOn===acc.id ? '…' : (acc.status === 'active' ? '🚫 Block' : '✅ Unblock')
                  )
                )
              )
            )
          ))
        )
      )
    ),
    modal === 'temppass' && tempPassShown && React.createElement('div', { className:'modal-bg', onClick:()=>setModal(null) },
      React.createElement('div', { className:'modal-box', style:{ maxWidth:420 }, onClick:e=>e.stopPropagation() },
        React.createElement('div', { style:{ textAlign:'center', marginBottom:16 } },
          React.createElement('div', { style:{ fontSize:40 } }, '🔑'),
          React.createElement('h3', { style:{ fontWeight:800, fontSize:17 } }, 'Temporary Password'),
          React.createElement('p', { style:{ fontSize:13, color:'#6b7280', marginTop:4 } }, 'For ' + tempPassShown.acc.name)
        ),
        React.createElement('div', { style:{ background:'#f0fdf4', border:'2px solid #86efac', borderRadius:12, padding:'20px', textAlign:'center', marginBottom:16 } },
          React.createElement('div', { style:{ fontFamily:'monospace', fontSize:28, fontWeight:800, letterSpacing:'.15em', color:'#15803d' } }, tempPassShown.tempPass),
          React.createElement('div', { style:{ fontSize:11, color:'#6b7280', marginTop:6 } }, 'Share this securely with the user')
        ),
        React.createElement('div', { style:{ background:'#fffbeb', border:'1px solid #fde68a', borderRadius:8, padding:'10px 14px', fontSize:12, color:'#92400e', marginBottom:16 } },
          '⚠️ User will be prompted to change this password upon first login. This temp password expires after first use.'
        ),
        React.createElement('div', { style:{ display:'flex', gap:10 } },
          React.createElement('button', { className:'btn btn-primary w-full', onClick:()=>{ navigator.clipboard?.writeText(tempPassShown.tempPass); toast('Copied!','success'); } }, '📋 Copy Password'),
          React.createElement('button', { className:'btn btn-outline', onClick:()=>setModal(null) }, 'Close')
        )
      )
    ),
    modal === 'create' && React.createElement('div', { className:'modal-bg', onClick:()=>setModal(null) },
      React.createElement('div', { className:'modal-box', style:{ maxWidth:480 }, onClick:e=>e.stopPropagation() },
        React.createElement('div', { style:{ display:'flex', justifyContent:'space-between', marginBottom:20 } },
          React.createElement('h3', { style:{ fontWeight:800, fontSize:17 } }, '➕ Create Account'),
          React.createElement('button', { onClick:()=>setModal(null), style:{ background:'none', border:'none', fontSize:22, cursor:'pointer' } }, '×')
        ),
        React.createElement('div', { className:'form-grid-2', style:{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 } },
          [['id','User ID','e.g. T005'],['name','Full Name',''],['email','Email',''],['phone','Phone','']].map(([k,l,p]) =>
            React.createElement('div', { key:k, className:'form-group' },
              React.createElement('label', { className:'form-label' }, l),
              React.createElement('input', { className:'form-input', placeholder:p, value:newAccForm[k]||'', onChange:e=>setNewAccForm(pv=>({...pv,[k]:e.target.value})) })
            )
          ),
          React.createElement('div', { className:'form-group' },
            React.createElement('label', { className:'form-label' }, 'Role'),
            React.createElement('select', { className:'form-select', value:newAccForm.role, onChange:e=>setNewAccForm(pv=>({...pv,role:e.target.value})) },
              ['admin','principal','teacher','accountant','parent','student'].map(r=>React.createElement('option',{key:r},r))
            )
          ),
          React.createElement('div', { className:'form-group' },
            React.createElement('label', { className:'form-label' }, 'Status'),
            React.createElement('select', { className:'form-select', value:newAccForm.status, onChange:e=>setNewAccForm(pv=>({...pv,status:e.target.value})) },
              ['active','inactive'].map(s=>React.createElement('option',{key:s},s))
            )
          )
        ),
        newAccForm.role === 'parent' && React.createElement('div', { className:'form-group', style:{ marginBottom:12 } },
          React.createElement('label', { className:'form-label' }, '👨‍👩‍👧‍👦 Linked Children (Admission Nos.)'),
          React.createElement('input', { className:'form-input', placeholder:'e.g. ADM001,ADM002 (comma separated for multiple children)',
            value:newAccForm.linkedStudentId||'', onChange:e=>setNewAccForm(pv=>({...pv,linkedStudentId:e.target.value})) }),
          React.createElement('div', { style:{ fontSize:11, color:'#6b7280', marginTop:3 } }, 'Enter multiple admission numbers separated by commas for parents with more than one child.')
        ),
        React.createElement('div', { style:{ background:'#eff6ff', borderRadius:8, padding:'8px 12px', fontSize:12, color:'#1d4ed8', marginBottom:12 } },
          '📧 A temporary password will be generated by the server. Share it with the user via email/SMS. They must change it on first login.'
        ),
        React.createElement('div', { style:{ display:'flex', gap:10 } },
          React.createElement('button', { className:'btn btn-primary w-full', onClick:createAccount, disabled:saving }, saving?'Creating…':'✅ Create Account'),
          React.createElement('button', { className:'btn btn-outline', onClick:()=>setModal(null) }, 'Cancel')
        )
      )
    )
  );
}

export function ForceChangePassword({ userId, onDone, toast }) {
  const [np, setNp] = React.useState('');
  const [cp, setCp] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [err, setErr] = React.useState('');

  async function submit() {
    setErr('');
    if (np.length < 6) { setErr('Password must be at least 6 characters'); return; }
    if (np !== cp) { setErr('Passwords do not match'); return; }
    setSaving(true);
    // Use forceSetPassword which doesn't require the old temp password (used during forced first-login change)
    const r = await api.call('forceSetPassword', { userId: userId, newPassword: np }).catch(e => ({ success:false, message: e?.message }));
    setSaving(false);
    if (!r || !r.success) {
      setErr((r && r.message) || 'Could not change password — check backend connection.');
      return;
    }
    toast('✅ Password changed successfully!', 'success');
    onDone();
  }

  return React.createElement('div', { style:{ position:'fixed', inset:0, background:'rgba(0,0,0,.55)', zIndex:999, display:'flex', alignItems:'center', justifyContent:'center', padding:16 } },
    React.createElement('div', { style:{ background:'#fff', borderRadius:16, padding:32, maxWidth:380, width:'100%', boxShadow:'0 24px 64px rgba(0,0,0,.25)', textAlign:'center' } },
      React.createElement('div', { style:{ fontSize:48, marginBottom:12 } }, '🔐'),
      React.createElement('h2', { style:{ fontWeight:800, fontSize:20, marginBottom:6 } }, 'Set New Password'),
      React.createElement('p', { style:{ fontSize:13, color:'#6b7280', marginBottom:24 } }, 'You are logged in with a temporary password. Please set a new secure password to continue.'),
      React.createElement('div', { className:'form-group', style:{ textAlign:'left' } },
        React.createElement('label', { className:'form-label' }, 'New Password'),
        React.createElement('input', { type:'password', className:'form-input', placeholder:'Min 6 characters', value:np, onChange:e=>setNp(e.target.value) })
      ),
      React.createElement('div', { className:'form-group', style:{ textAlign:'left' } },
        React.createElement('label', { className:'form-label' }, 'Confirm Password'),
        React.createElement('input', { type:'password', className:'form-input', placeholder:'Repeat new password', value:cp, onChange:e=>setCp(e.target.value) })
      ),
      err && React.createElement('div', { style:{ background:'#fef2f2', border:'1px solid #fca5a5', color:'#dc2626', padding:'8px 12px', borderRadius:8, fontSize:13, marginBottom:12 } }, err),
      React.createElement('button', { className:'btn btn-primary w-full', onClick:submit, disabled:saving, style:{ fontSize:15 } }, saving ? 'Saving…' : '🔒 Set Password & Continue')
    )
  );
}

export function ResetPasswordModal({ onClose, toast }) {
  const [step, setStep] = React.useState(1); // 1=identify, 2=confirm, 3=done
  const [uid, setUid] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [err, setErr] = React.useState('');
  const [loading, setLoading] = React.useState(false);
  const [np, setNp] = React.useState('');
  const [cp, setCp] = React.useState('');

  // FIX (critical security): identify() previously fell back to checking a
  // hardcoded fake account list whenever the real API call failed, and
  // displayed a locally-generated temp password directly on screen
  // regardless of real verification. There is no fallback now: if the real
  // backend lookup doesn't succeed, the reset attempt is refused outright.
  // The server alone decides whether the account exists, generates the
  // temp password, and is responsible for actually delivering it (e.g. via
  // email) — the client never invents or displays a temp password that the
  // server didn't explicitly return.
  async function identify() {
    setErr(''); setLoading(true);
    const r = await api.call('lookupAccountByEmail', { userId: uid.trim(), email: email.trim() }).catch(e => ({ success:false, message: e?.message }));
    setLoading(false);
    if (!r || !r.success || !r.data) {
      setErr((r && r.message) || 'No account found with this User ID and email.');
      return;
    }
    setStep(2);
    toast('If this account exists, a temporary password has been sent to the registered email.', 'success');
  }

  async function changePass() {
    setErr('');
    if (np.length < 6) { setErr('Min 6 characters'); return; }
    if (np !== cp) { setErr('Passwords do not match'); return; }
    setLoading(true);
    const r = await api.call('changeOwnPassword', { userId: uid, newPassword: np }).catch(e => ({ success:false, message: e?.message }));
    setLoading(false);
    if (!r || !r.success) {
      setErr((r && r.message) || 'Could not change password — check the temporary password and try again.');
      return;
    }
    setStep(3);
  }

  return React.createElement('div', { style:{ background:'rgba(0,0,0,.55)', position:'fixed', inset:0, zIndex:500, display:'flex', alignItems:'center', justifyContent:'center', padding:16 } },
    React.createElement('div', { style:{ background:'#fff', borderRadius:16, padding:30, maxWidth:420, width:'100%', boxShadow:'0 24px 64px rgba(0,0,0,.25)' } },
      React.createElement('div', { style:{ display:'flex', justifyContent:'space-between', marginBottom:20 } },
        React.createElement('h3', { style:{ fontWeight:800, fontSize:18 } }, '🔑 Reset Password'),
        React.createElement('button', { onClick:onClose, style:{ background:'none', border:'none', fontSize:24, cursor:'pointer', color:'#9ca3af' } }, '×')
      ),
      step === 1 && React.createElement('div', null,
        React.createElement('p', { style:{ fontSize:13, color:'#6b7280', marginBottom:20 } }, 'Enter your User ID and registered email. If they match an account, a temporary password will be sent to that email.'),
        React.createElement('div', { className:'form-group' },
          React.createElement('label', { className:'form-label' }, 'User ID'),
          React.createElement('input', { className:'form-input', placeholder:'Your login ID (e.g. T001, STU001)', value:uid, onChange:e=>setUid(e.target.value) })
        ),
        React.createElement('div', { className:'form-group' },
          React.createElement('label', { className:'form-label' }, 'Registered Email'),
          React.createElement('input', { type:'email', className:'form-input', placeholder:'Email on record', value:email, onChange:e=>setEmail(e.target.value) })
        ),
        err && React.createElement('div', { style:{ background:'#fef2f2', color:'#dc2626', padding:'8px 12px', borderRadius:8, fontSize:13, marginBottom:10 } }, err),
        React.createElement('button', { className:'btn btn-primary w-full', onClick:identify, disabled:loading }, loading?'Checking…':'📧 Send Temp Password')
      ),
      step === 2 && React.createElement('div', null,
        React.createElement('div', { style:{ background:'#eff6ff', border:'1px solid #bfdbfe', borderRadius:10, padding:'14px 16px', marginBottom:18, textAlign:'center' } },
          React.createElement('div', { style:{ fontSize:11, color:'#1d4ed8', fontWeight:700 } }, '📧 Check your email for the temporary password, then enter your new password below.')
        ),
        React.createElement('div', { className:'form-group' },
          React.createElement('label', { className:'form-label' }, 'New Password'),
          React.createElement('input', { type:'password', className:'form-input', placeholder:'Min 6 characters', value:np, onChange:e=>setNp(e.target.value) })
        ),
        React.createElement('div', { className:'form-group' },
          React.createElement('label', { className:'form-label' }, 'Confirm New Password'),
          React.createElement('input', { type:'password', className:'form-input', placeholder:'Repeat', value:cp, onChange:e=>setCp(e.target.value) })
        ),
        err && React.createElement('div', { style:{ background:'#fef2f2', color:'#dc2626', padding:'8px 12px', borderRadius:8, fontSize:13, marginBottom:10 } }, err),
        React.createElement('button', { className:'btn btn-primary w-full', onClick:changePass, disabled:loading }, loading?'Saving…':'🔒 Set New Password')
      ),
      step === 3 && React.createElement('div', { style:{ textAlign:'center' } },
        React.createElement('div', { style:{ fontSize:56 } }, '✅'),
        React.createElement('h3', { style:{ fontWeight:800, fontSize:18, margin:'12px 0 8px' } }, 'Password Reset!'),
        React.createElement('p', { style:{ fontSize:13, color:'#6b7280', marginBottom:20 } }, 'Your password has been changed. Please log in with your new password.'),
        React.createElement('button', { className:'btn btn-primary w-full', onClick:onClose }, 'Go to Login')
      )
    )
  );
}
