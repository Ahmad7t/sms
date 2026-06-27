// components/DashboardAlerts.jsx — Improvement #5
// Live alert strip: fee defaulters, pending approvals, upcoming exams, low attendance.

import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext.jsx';

export function DashboardAlerts({ onNavigate }) {
  const { api } = useApp();
  const [alerts, setAlerts] = useState([]);
  const [dismissed, setDismissed] = useState(new Set());

  useEffect(() => {
    api.call('getDashboardAlerts', {}).then(r => {
      if (r && r.success && Array.isArray(r.data)) setAlerts(r.data);
    }).catch(() => {});
  }, [api]);

  const visible = alerts.filter(a => !dismissed.has(a.title));
  if (visible.length === 0) return null;

  const BG = { warning: '#fffbeb', info: '#eff6ff', error: '#fef2f2' };
  const BORDER = { warning: '#fcd34d', info: '#93c5fd', error: '#fca5a5' };
  const ICON_BG = { warning: '#fef3c7', info: '#dbeafe', error: '#fee2e2' };

  return React.createElement('div', { style: { marginBottom: 20 } },
    React.createElement('div', { style: { display: 'flex', gap: 10, flexWrap: 'wrap' } },
      visible.map((alert, i) =>
        React.createElement('div', {
          key: alert.title + i,
          style: {
            flex: '1 1 220px', minWidth: 200,
            background: BG[alert.type] || BG.info,
            border: '1px solid ' + (BORDER[alert.type] || BORDER.info),
            borderRadius: 10, padding: '10px 14px',
            display: 'flex', alignItems: 'center', gap: 10,
            cursor: alert.action ? 'pointer' : 'default',
          },
          onClick: () => { if (alert.action && onNavigate) onNavigate(alert.action); }
        },
          React.createElement('div', {
            style: { width: 36, height: 36, borderRadius: '50%', background: ICON_BG[alert.type] || ICON_BG.info,
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, flexShrink: 0 }
          }, alert.icon),
          React.createElement('div', { style: { flex: 1, minWidth: 0 } },
            React.createElement('div', { style: { fontWeight: 700, fontSize: 13 } }, alert.title),
            React.createElement('div', { style: { fontSize: 12, color: '#6b7280', marginTop: 1 } }, alert.message)
          ),
          React.createElement('button', {
            style: { background: 'none', border: 'none', cursor: 'pointer', color: '#9ca3af', fontSize: 16, lineHeight: 1, padding: 2, flexShrink: 0 },
            onClick: e => { e.stopPropagation(); setDismissed(prev => new Set([...prev, alert.title])); }
          }, '×')
        )
      )
    )
  );
}
