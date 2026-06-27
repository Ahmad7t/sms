// components/DataStaleBanner.jsx — Improvement #1
// Shows "Data updated in the background — click to refresh" banner.

import React, { useState, useEffect } from 'react';

export function DataStaleBanner({ changedKeys, onRefresh }) {
  const [visible, setVisible] = useState(false);
  const [keys, setKeys] = useState([]);

  useEffect(() => {
    if (changedKeys && changedKeys.length > 0) {
      setKeys(changedKeys);
      setVisible(true);
    }
  }, [changedKeys]);

  if (!visible) return null;

  const label = keys.join(', ');
  return React.createElement('div', {
    style: {
      position: 'fixed', bottom: 20, left: '50%', transform: 'translateX(-50%)',
      background: '#1a56db', color: '#fff', padding: '10px 20px', borderRadius: 10,
      fontSize: 13, fontWeight: 600, boxShadow: '0 4px 16px rgba(0,0,0,0.2)',
      zIndex: 9998, display: 'flex', alignItems: 'center', gap: 10,
      cursor: 'pointer', userSelect: 'none'
    },
    onClick: () => { setVisible(false); onRefresh && onRefresh(keys); }
  },
    React.createElement('span', null, '🔄 New data available (' + label + ')'),
    React.createElement('span', { style: { background: 'rgba(255,255,255,0.2)', padding: '2px 10px', borderRadius: 6 } }, 'Refresh')
  );
}
