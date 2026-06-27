// pages/LoadBalancePanel.jsx
// Admin-only: temporarily block student/parent portals for GAS load balancing

import React from 'react';
import { useApp } from '../context/AppContext.jsx';
import { Spinner } from '../components/Spinner.jsx';

var PRESETS = [
  { label:'5 min',   minutes:5   },
  { label:'15 min',  minutes:15  },
  { label:'30 min',  minutes:30  },
  { label:'1 hour',  minutes:60  },
  { label:'2 hours', minutes:120 },
  { label:'Manual',  minutes:0   },
];

var REASONS = [
  'System maintenance in progress. Please try again shortly.',
  'Server load balancing — portal temporarily paused.',
  'Database backup in progress. Please wait 15 minutes.',
  'Scheduled maintenance window. Back shortly.',
  'High traffic detected — access temporarily paused for stability.',
];

export function LoadBalancePanel({ toast }) {
  var { api } = useApp();
  var [status, setStatus]       = React.useState(null);
  var [loading, setLoading]     = React.useState(true);
  var [acting, setActing]       = React.useState(false);
  var [form, setForm]           = React.useState({
    roles: ['student','parent'],
    reason: REASONS[0],
    customReason: '',
    durationMinutes: 30,
  });

  function loadStatus() {
    setLoading(true);
    api.call('getLoadBlockStatus').then(function(r) {
      if (r && r.success) setStatus(r.data);
      setLoading(false);
    }).catch(function(){ setLoading(false); });
  }

  React.useEffect(loadStatus, []);

  async function blockAll() {
    if (!form.roles.length) { toast('Select at least one role to block', 'error'); return; }
    var reason = form.customReason.trim() || form.reason;
    setActing(true);
    var r = await api.call('setSystemLoadBlock', {
      lock: true,
      roles: form.roles.join(','),
      reason: reason,
      durationMinutes: form.durationMinutes,
    }).catch(function(){ return {success:false}; });
    setActing(false);
    if (r && r.success) {
      toast('🔒 Portal blocked for: ' + form.roles.join(', '), 'success');
      loadStatus();
    } else {
      toast('Block failed: ' + (r && r.error || 'unknown error'), 'error');
    }
  }

  async function unblockRole(role) {
    setActing(true);
    var r = await api.call('setSystemLoadBlock', { lock: false, roles: role }).catch(function(){ return {success:false}; });
    setActing(false);
    if (r && r.success) {
      toast('🔓 ' + role + ' portal unlocked', 'success');
      loadStatus();
    } else {
      toast('Unlock failed', 'error');
    }
  }

  async function unblockAll() {
    setActing(true);
    await api.call('setSystemLoadBlock', { lock: false, roles: 'student,parent,teacher,accountant' }).catch(function(){});
    setActing(false);
    toast('🔓 All portals unlocked', 'success');
    loadStatus();
  }

  function toggleRole(role) {
    setForm(function(f) {
      var roles = f.roles.includes(role) ? f.roles.filter(function(r){ return r !== role; }) : [...f.roles, role];
      return Object.assign({}, f, { roles: roles });
    });
  }

  var anyLocked = status && Object.values(status).some(function(s){ return s.locked; });

  var ROLE_INFO = {
    student:    { icon:'👨‍🎓', label:'Students',    color:'#1a56db', bg:'#eff6ff' },
    parent:     { icon:'👨‍👩‍👧', label:'Parents',     color:'#7c3aed', bg:'#fdf4ff' },
    teacher:    { icon:'👩‍🏫', label:'Teachers',    color:'#0891b2', bg:'#ecfeff' },
    accountant: { icon:'💼', label:'Accountants', color:'#d97706', bg:'#fffbeb' },
  };

  return React.createElement('div', null,
    // Header
    React.createElement('div', { style:{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:20, flexWrap:'wrap', gap:12 } },
      React.createElement('div', null,
        React.createElement('h2', { style:{ fontSize:20, fontWeight:800, margin:0 } }, '⚖️ Portal Load Balancer'),
        React.createElement('p', { style:{ fontSize:13, color:'#6b7280', margin:'4px 0 0' } }, 'Temporarily block role portals to manage GAS quota and server load')
      ),
      React.createElement('div', { style:{ display:'flex', gap:8 } },
        loading && React.createElement(Spinner, null),
        anyLocked && React.createElement('button', { className:'btn btn-outline', style:{ borderColor:'#16a34a', color:'#16a34a' }, onClick:unblockAll, disabled:acting }, '🔓 Unlock All'),
        React.createElement('button', { className:'btn btn-outline btn-sm', onClick:loadStatus }, '🔄 Refresh')
      )
    ),

    // Current Status cards
    React.createElement('div', { style:{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(200px,1fr))', gap:14, marginBottom:24 } },
      Object.entries(ROLE_INFO).map(function(entry) {
        var role = entry[0], info = entry[1];
        var s = status && status[role];
        var locked = s && s.locked;
        return React.createElement('div', { key:role, className:'card', style:{ border:'2px solid ' + (locked ? '#fca5a5' : '#d1fae5'), padding:16 } },
          React.createElement('div', { style:{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:8 } },
            React.createElement('div', { style:{ display:'flex', alignItems:'center', gap:8 } },
              React.createElement('span', { style:{ fontSize:22 } }, info.icon),
              React.createElement('span', { style:{ fontWeight:800, fontSize:14 } }, info.label)
            ),
            React.createElement('span', { style:{
              fontSize:11, padding:'2px 8px', borderRadius:12, fontWeight:700,
              background: locked ? '#fee2e2' : '#d1fae5',
              color:      locked ? '#dc2626' : '#16a34a',
            }}, locked ? '🔒 BLOCKED' : '✅ OPEN')
          ),
          locked && React.createElement('div', null,
            React.createElement('div', { style:{ fontSize:11, color:'#6b7280', marginBottom:4 } }, s.reason),
            s.remainingMinutes !== null && React.createElement('div', { style:{ fontSize:12, fontWeight:700, color:'#dc2626' } },
              '⏱ Unlocks in ' + s.remainingMinutes + ' min'
            ),
            !s.unlocksAt && React.createElement('div', { style:{ fontSize:12, color:'#9ca3af' } }, 'Manual unlock required'),
            React.createElement('button', { className:'btn btn-sm', style:{ marginTop:8, fontSize:11, padding:'3px 10px' }, onClick:function(){ unblockRole(role); }, disabled:acting }, '🔓 Unlock')
          )
        );
      })
    ),

    // Block controls
    React.createElement('div', { className:'card', style:{ padding:24, border:'2px solid #fca5a5' } },
      React.createElement('h3', { style:{ fontWeight:800, fontSize:15, marginBottom:16, color:'#dc2626' } }, '🔒 Block Portal Access'),
      React.createElement('div', { style:{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(220px,1fr))', gap:20 } },
        // Role checkboxes
        React.createElement('div', null,
          React.createElement('label', { style:{ fontWeight:700, fontSize:13, display:'block', marginBottom:10 } }, '1. Select roles to block'),
          Object.entries(ROLE_INFO).map(function(entry) {
            var role = entry[0], info = entry[1];
            return React.createElement('label', { key:role, style:{ display:'flex', alignItems:'center', gap:8, marginBottom:8, cursor:'pointer' } },
              React.createElement('input', { type:'checkbox', checked:form.roles.includes(role), onChange:function(){ toggleRole(role); } }),
              React.createElement('span', { style:{ fontSize:22 } }, info.icon),
              React.createElement('span', { style:{ fontWeight:600, fontSize:13 } }, info.label)
            );
          })
        ),
        // Duration
        React.createElement('div', null,
          React.createElement('label', { style:{ fontWeight:700, fontSize:13, display:'block', marginBottom:10 } }, '2. Duration'),
          React.createElement('div', { style:{ display:'flex', flexWrap:'wrap', gap:6 } },
            PRESETS.map(function(p) {
              return React.createElement('button', { key:p.label,
                className:'btn btn-sm' + (form.durationMinutes === p.minutes ? ' btn-primary' : ' btn-outline'),
                style:{ fontSize:12 },
                onClick:function(){ setForm(function(f){ return Object.assign({},f,{durationMinutes:p.minutes}); }); }
              }, p.label);
            })
          ),
          form.durationMinutes === 0 && React.createElement('p', { style:{ fontSize:11, color:'#9ca3af', marginTop:6 } }, 'Manual unlock required after blocking')
        ),
        // Reason
        React.createElement('div', null,
          React.createElement('label', { style:{ fontWeight:700, fontSize:13, display:'block', marginBottom:8 } }, '3. Reason shown to users'),
          React.createElement('select', { className:'form-select', style:{ fontSize:12, marginBottom:8 },
            value:form.reason, onChange:function(e){ setForm(function(f){ return Object.assign({},f,{reason:e.target.value,customReason:''}); }); } },
            REASONS.map(function(r){ return React.createElement('option', { key:r, value:r }, r.slice(0,50) + (r.length>50?'…':'')); }),
            React.createElement('option', { value:'custom' }, 'Custom message…')
          ),
          (form.reason === 'custom' || form.customReason) && React.createElement('textarea', {
            className:'form-input', rows:2, style:{ fontSize:12, resize:'vertical' },
            placeholder:'Enter custom message…',
            value:form.customReason,
            onChange:function(e){ setForm(function(f){ return Object.assign({},f,{customReason:e.target.value}); }); }
          })
        )
      ),
      React.createElement('div', { style:{ marginTop:20, display:'flex', gap:10, alignItems:'center' } },
        React.createElement('button', {
          className:'btn btn-primary',
          style:{ background:'#dc2626', borderColor:'#dc2626', fontWeight:800 },
          onClick:blockAll,
          disabled:acting || !form.roles.length
        }, acting ? React.createElement(Spinner, null) : '🔒 Block Selected Portals'),
        form.roles.length > 0 && React.createElement('span', { style:{ fontSize:12, color:'#6b7280' } },
          'Will block: ' + form.roles.map(function(r){ return ROLE_INFO[r]?.label||r; }).join(' + ') +
          (form.durationMinutes > 0 ? ' for ' + form.durationMinutes + ' min' : ' until manually unlocked')
        )
      )
    )
  );
}
