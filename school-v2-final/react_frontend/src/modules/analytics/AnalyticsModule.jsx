// modules/analytics/AnalyticsModule.jsx
// M-9 fixed: was 100% hardcoded charts. Now API-driven with offline/demo fallback.

import React from 'react';
import { useApp } from '../../context/AppContext.jsx';
import { Spinner } from '../../components/Spinner.jsx';

export function AnalyticsModule({ role }) {
  var { api } = useApp();
  var [data, setData] = React.useState(null);
  var [loading, setLoading] = React.useState(true);

  // Offline/demo fallback — used only when API returns nothing
  var FALLBACK = {
    months: ['Jul','Aug','Sep','Oct','Nov','Dec'],
    feeD:   [78, 82, 71, 89, 85, 91],
    attD:   [93, 91, 88, 94, 96, 94],
    stats:  [
      { l:'Avg Attendance', v:'93.4%', c:'#16a34a' },
      { l:'Fee Collection', v:'88.2%', c:'#1a56db' },
      { l:'Pass %',         v:'97.8%', c:'#7c3aed' },
      { l:'Dropout',        v:'0.3%',  c:'#d97706' },
    ],
  };

  React.useEffect(function() {
    setLoading(true);
    api.call('getAnalytics', { range: 'current_session', role: role }).then(function(r) {
      if (r && r.success && r.data) {
        setData(r.data);
      }
      setLoading(false);
    }).catch(function() {
      setLoading(false);
    });
  }, [role]);

  var d = data || FALLBACK;
  var months = d.months || FALLBACK.months;
  var feeD   = d.feeD   || FALLBACK.feeD;
  var attD   = d.attD   || FALLBACK.attD;
  var stats  = d.stats  || FALLBACK.stats;

  function BarChart({ chartData, color, label, months: m }) {
    var max = Math.max(...chartData);
    return React.createElement('div', { className:'card', style:{ padding:24 } },
      React.createElement('div', { style:{ fontWeight:700, marginBottom:16 } }, label),
      !data && React.createElement('div', { style:{ fontSize:10, color:'#f59e0b', marginBottom:8, background:'#fffbeb', padding:'4px 8px', borderRadius:4, display:'inline-block' } }, '⚠️ Demo data — connect GAS backend for live figures'),
      React.createElement('div', { style:{ display:'flex', alignItems:'flex-end', gap:8, height:110 } },
        chartData.map(function(v, i) {
          return React.createElement('div', { key:i, style:{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', gap:4, height:'100%' } },
            React.createElement('div', { style:{ fontSize:10, fontWeight:700, color } }, v + '%'),
            React.createElement('div', { style:{ flex:1, width:'100%', display:'flex', alignItems:'flex-end' } },
              React.createElement('div', { style:{ width:'100%', height:(v/max*100)+'%', background:color, borderRadius:'3px 3px 0 0', minHeight:4 } })
            ),
            React.createElement('div', { style:{ fontSize:10, color:'#9ca3af' } }, (m||months)[i])
          );
        })
      )
    );
  }

  return React.createElement('div', null,
    React.createElement('div', { style:{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:20, flexWrap:'wrap', gap:10 } },
      React.createElement('h2', { style:{ fontSize:20, fontWeight:800 } }, '📊 Analytics'),
      loading && React.createElement(Spinner, null),
      data && React.createElement('span', { style:{ fontSize:11, color:'#16a34a', background:'#f0fdf4', padding:'3px 10px', borderRadius:20, border:'1px solid #86efac' } }, '✅ Live data')
    ),
    React.createElement('div', { style:{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(160px,1fr))', gap:16, marginBottom:24 } },
      stats.map(function(s) {
        return React.createElement('div', { key:s.l, className:'stat-card' },
          React.createElement('div', { style:{ fontSize:22, fontWeight:800, color:s.c } }, s.v),
          React.createElement('div', { style:{ fontSize:12, color:'#6b7280', marginTop:4 } }, s.l)
        );
      })
    ),
    React.createElement('div', { style:{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(280px,1fr))', gap:20 } },
      React.createElement(BarChart, { chartData:feeD, color:'#1a56db', label:'Fee Collection % (Monthly)', months:months }),
      React.createElement(BarChart, { chartData:attD, color:'#16a34a', label:'Attendance % (Monthly)',    months:months })
    )
  );
}
