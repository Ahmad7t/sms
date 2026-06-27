// components/SessionTimer.jsx
// Shows session countdown for time-limited roles (admin/principal/accountant/teacher)
// Parent/student see nothing (persistent session)

import React from 'react';

export function SessionTimer({ role, expiresAt, persistent, onExpire }) {
  var [remaining, setRemaining] = React.useState(null);
  var [warning, setWarning]     = React.useState(false);

  React.useEffect(function() {
    // Persistent sessions (parent/student) — no timer needed
    if (persistent || !expiresAt) return;

    function tick() {
      var ms  = new Date(expiresAt).getTime() - Date.now();
      var sec = Math.max(0, Math.floor(ms / 1000));
      setRemaining(sec);
      setWarning(sec > 0 && sec <= 300); // warn when ≤ 5 min left
      if (sec <= 0 && onExpire) onExpire();
    }

    tick();
    var id = setInterval(tick, 10000); // update every 10s
    return function() { clearInterval(id); };
  }, [expiresAt, persistent]);

  // Don't render for parent/student or when no data
  if (persistent || remaining === null) return null;

  var h = Math.floor(remaining / 3600);
  var m = Math.floor((remaining % 3600) / 60);
  var s = remaining % 60;
  var display = h > 0 ? h + 'h ' + m + 'm' : m + 'm ' + s + 's';

  if (remaining <= 0) {
    return React.createElement('div', {
      style:{ fontSize:11, padding:'3px 10px', background:'#fee2e2', color:'#dc2626', borderRadius:8, fontWeight:700 }
    }, '⏰ Session expired — please login again');
  }

  return React.createElement('div', {
    style:{
      fontSize:11, padding:'3px 10px', borderRadius:8, fontWeight:600,
      background: warning ? '#fef3c7' : '#f0fdf4',
      color:      warning ? '#b45309' : '#16a34a',
      border:     '1px solid ' + (warning ? '#fcd34d' : '#86efac'),
      display:'flex', alignItems:'center', gap:5, cursor:'default',
      animation: warning ? 'pulse 2s infinite' : 'none',
    },
    title: 'Session expires at ' + new Date(expiresAt).toLocaleTimeString()
  },
    React.createElement('span', null, warning ? '⚠️' : '🔐'),
    React.createElement('span', null, display + ' left')
  );
}
