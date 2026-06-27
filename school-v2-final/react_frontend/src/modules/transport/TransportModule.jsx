// modules/transport/TransportModule.jsx
// M-10 fixed: was 100% hardcoded routes. Now API-driven with labeled fallback.

import React from 'react';
import { useApp } from '../../context/AppContext.jsx';
import { Spinner } from '../../components/Spinner.jsx';

var FALLBACK_ROUTES = [
  { id:'RT001', n:'Route A — Gomti Nagar',   driver:'Ramesh Kumar',  phone:'9876500001', vehicle:'UP-32 AB 1234', students:38, cap:45, time:'7:15 AM', status:'Active' },
  { id:'RT002', n:'Route B — Hazratganj',    driver:'Suresh Yadav',  phone:'9876500002', vehicle:'UP-32 CD 5678', students:35, cap:40, time:'7:30 AM', status:'Active' },
  { id:'RT003', n:'Route C — Alambagh',      driver:'Manoj Singh',   phone:'9876500003', vehicle:'UP-32 EF 9012', students:47, cap:50, time:'7:00 AM', status:'Active' },
  { id:'RT004', n:'Route D — Charbagh',      driver:'Vijay Mishra',  phone:'9876500004', vehicle:'UP-32 GH 3456', students:29, cap:40, time:'7:45 AM', status:'Maintenance' },
];

export function TransportModule({ role }) {
  var { api } = useApp();
  var [routes, setRoutes] = React.useState([]);
  var [loading, setLoading] = React.useState(true);
  var [isLive, setIsLive] = React.useState(false);
  var [editModal, setEditModal] = React.useState(null); // route being edited
  var [editForm, setEditForm] = React.useState({});
  var [saving, setSaving] = React.useState(false);
  var canEdit = role === 'admin' || role === 'principal';

  React.useEffect(function() {
    setLoading(true);
    api.call('getRoutes').then(function(r) {
      if (r && r.success && Array.isArray(r.data) && r.data.length > 0) {
        setRoutes(r.data);
        setIsLive(true);
      } else {
        setRoutes(FALLBACK_ROUTES);
      }
      setLoading(false);
    }).catch(function() {
      setRoutes(FALLBACK_ROUTES);
      setLoading(false);
    });
  }, []);

  function openEdit(r) {
    setEditForm({ id: r.id, n: r.n, driver: r.driver, phone: r.phone, vehicle: r.vehicle, cap: r.cap, time: r.time, status: r.status });
    setEditModal(true);
  }
  async function saveRoute() {
    setSaving(true);
    var r2 = await api.call('saveRoute', { id: editForm.id, routeName: editForm.n, driver: editForm.driver, phone: editForm.phone, vehicle: editForm.vehicle, cap: editForm.cap, time: editForm.time, status: editForm.status }).catch(function(){return{};});
    setRoutes(function(prev) {
      return prev.map(function(r) { return (r.id === editForm.id) ? Object.assign({}, r, editForm) : r; });
    });
    setSaving(false);
    setEditModal(null);
  }

  var total = routes.reduce(function(s, r) { return s + (r.students || 0); }, 0);
  var active = routes.filter(function(r) { return r.status === 'Active'; }).length;

  return React.createElement('div', null,
    React.createElement('div', { style:{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:20, flexWrap:'wrap', gap:10 } },
      React.createElement('h2', { style:{ fontSize:20, fontWeight:800 } }, '🚌 Transport Management'),
      React.createElement('div', { style:{ display:'flex', gap:8, alignItems:'center' } },
        loading && React.createElement(Spinner, null),
        !loading && React.createElement('span', {
          style:{ fontSize:11, padding:'3px 10px', borderRadius:20, border:'1px solid', fontWeight:600,
            background: isLive ? '#f0fdf4' : '#fffbeb',
            color:      isLive ? '#16a34a' : '#b45309',
            borderColor:isLive ? '#86efac' : '#fcd34d' }
        }, isLive ? '✅ Live data' : '⚠️ Demo data')
      )
    ),

    // Summary stats
    React.createElement('div', { style:{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(140px,1fr))', gap:14, marginBottom:22 } },
      [
        { l:'Total Buses',   v: routes.length, i:'🚌' },
        { l:'Active',        v: active,         i:'✅' },
        { l:'Students Covered', v: total,       i:'👨‍🎓' },
        { l:'In Maintenance', v: routes.length - active, i:'🔧' },
      ].map(function(s) {
        return React.createElement('div', { key:s.l, className:'stat-card' },
          React.createElement('div', { style:{ fontSize:24, marginBottom:4 } }, s.i),
          React.createElement('div', { style:{ fontSize:22, fontWeight:800, color:'#1a56db' } }, s.v),
          React.createElement('div', { style:{ fontSize:12, color:'#6b7280', marginTop:2 } }, s.l)
        );
      })
    ),

    // Routes table
    React.createElement('div', { className:'card' },
      React.createElement('div', { className:'table-wrap' },
        React.createElement('table', { className:'table' },
          React.createElement('thead', null, React.createElement('tr', null,
            (canEdit ? ['Route', 'Driver', 'Contact', 'Vehicle', 'Students', 'Departure', 'Status', 'Actions'] : ['Route', 'Driver', 'Contact', 'Vehicle', 'Students', 'Departure', 'Status']).map(function(h) {
              return React.createElement('th', { key:h }, h);
            })
          )),
          React.createElement('tbody', null,
            routes.map(function(r) {
              var occupied = Math.round((r.students / r.cap) * 100);
              return React.createElement('tr', { key:r.id || r.n },
                React.createElement('td', { style:{ fontWeight:700 } }, r.n),
                React.createElement('td', null, r.driver),
                React.createElement('td', null,
                  r.phone
                    ? React.createElement('a', { href:'tel:' + r.phone, style:{ color:'#1a56db', textDecoration:'none', fontWeight:600 } }, '📞 ' + r.phone)
                    : '—'
                ),
                React.createElement('td', null, React.createElement('span', { className:'badge badge-blue' }, r.vehicle)),
                React.createElement('td', null,
                  React.createElement('div', null, r.students + ' / ' + r.cap),
                  React.createElement('div', { style:{ width:'100%', height:4, background:'#e5e7eb', borderRadius:2, marginTop:4, overflow:'hidden' } },
                    React.createElement('div', { style:{ width: Math.min(occupied, 100) + '%', height:'100%', background: occupied > 90 ? '#dc2626' : '#16a34a', borderRadius:2 } })
                  )
                ),
                React.createElement('td', null, r.time),
                React.createElement('td', null,
                  React.createElement('span', {
                    className: 'badge ' + (r.status === 'Active' ? 'badge-green' : 'badge-red')
                  }, r.status)
                ),
                canEdit && React.createElement('td', null,
                  React.createElement('button', { className:'btn btn-outline btn-xs', onClick:function(){ openEdit(r); } }, '✏️ Edit')
                )
              );
            })
          )
        )
      )
    ),

    editModal && React.createElement('div', { className:'modal-bg', onClick:function(){setEditModal(null);} },
      React.createElement('div', { className:'modal-box', style:{maxWidth:480}, onClick:function(e){e.stopPropagation();} },
        React.createElement('div', { style:{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:16} },
          React.createElement('h3', { style:{fontWeight:800,fontSize:16} }, '✏️ Edit Route'),
          React.createElement('button', { onClick:function(){setEditModal(null);}, style:{background:'none',border:'none',fontSize:22,cursor:'pointer'} }, '×')
        ),
        React.createElement('div', { style:{display:'flex',flexDirection:'column',gap:10} },
          [['Route Name','n','text'],['Driver Name','driver','text'],['Phone','phone','tel'],['Vehicle No','vehicle','text'],['Capacity','cap','number'],['Departure Time','time','text']].map(function(f) {
            return React.createElement('div', { key:f[1] },
              React.createElement('label', { style:{fontSize:12,color:'#6b7280',display:'block',marginBottom:4} }, f[0]),
              React.createElement('input', { className:'form-input', type:f[2], value:editForm[f[1]]||'', onChange:function(e){var v=e.target.value; setEditForm(function(p){var n=Object.assign({},p); n[f[1]]=v; return n;});} })
            );
          }),
          React.createElement('div', null,
            React.createElement('label', { style:{fontSize:12,color:'#6b7280',display:'block',marginBottom:4} }, 'Status'),
            React.createElement('select', { className:'form-input', value:editForm.status||'Active', onChange:function(e){var v=e.target.value; setEditForm(function(p){return Object.assign({},p,{status:v});});} },
              React.createElement('option', { value:'Active' }, 'Active'),
              React.createElement('option', { value:'Maintenance' }, 'Maintenance'),
              React.createElement('option', { value:'Inactive' }, 'Inactive')
            )
          )
        ),
        React.createElement('div', { style:{display:'flex',gap:10,marginTop:16} },
          React.createElement('button', { className:'btn btn-primary', style:{flex:1}, onClick:saveRoute, disabled:saving }, saving?'Saving…':'💾 Save Changes'),
          React.createElement('button', { className:'btn btn-outline', onClick:function(){setEditModal(null);} }, 'Cancel')
        )
      )
    )
  );
}
