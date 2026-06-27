// modules/students/AuditLogModule.jsx — Improvement #12
// Searchable audit log viewer for admin.

import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext.jsx';
import { Spinner } from '../../components/Spinner.jsx';

const ACTIONS = ['All','LOGIN','LOGOUT','CREATE_STUDENT','UPDATE_STUDENT','DELETE_STUDENT','SAVE_MARKS','SAVE_ATTENDANCE','COLLECT_FEE','MANUAL_BACKUP','CREATE_TEACHER','UPDATE_TEACHER','GENERATE_TC','SESSION_REFRESH'];

export function AuditLogModule({ toast }) {
  const { api } = useApp();
  const [logs, setLogs]   = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch]   = useState('');
  const [action, setAction]   = useState('All');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo]     = useState('');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 50;

  useEffect(() => { load(); }, []);

  async function load() {
    setLoading(true);
    const r = await api.call('getAuditLogs', {}).catch(() => null);
    setLoading(false);
    if (r && r.success) setLogs(Array.isArray(r.data) ? r.data.reverse() : []);
  }

  const filtered = logs.filter(l => {
    if (action !== 'All' && l.action !== action) return false;
    if (dateFrom && l.timestamp < dateFrom) return false;
    if (dateTo   && l.timestamp > dateTo + 'Z') return false;
    if (search) {
      const q = search.toLowerCase();
      return (l.action||'').toLowerCase().includes(q) ||
             (l.userId||'').toLowerCase().includes(q) ||
             (l.username||'').toLowerCase().includes(q) ||
             JSON.stringify(l.details||{}).toLowerCase().includes(q);
    }
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paged = filtered.slice((page-1)*PAGE_SIZE, page*PAGE_SIZE);

  const ACTION_COLOR = {
    LOGIN: '#16a34a', LOGOUT: '#6b7280', CREATE_STUDENT: '#1a56db', UPDATE_STUDENT: '#0891b2',
    DELETE_STUDENT: '#dc2626', SAVE_MARKS: '#7c3aed', COLLECT_FEE: '#d97706',
    MANUAL_BACKUP: '#0891b2', GENERATE_TC: '#d97706',
  };

  return React.createElement('div', null,
    React.createElement('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap', gap: 10 } },
      React.createElement('div', null,
        React.createElement('h2', { style: { fontSize: 20, fontWeight: 800, margin: 0 } }, '📋 Audit Log'),
        React.createElement('p', { style: { fontSize: 12, color: '#6b7280', marginTop: 4 } }, filtered.length + ' entries' + (filtered.length !== logs.length ? ' (filtered from ' + logs.length + ')' : ''))
      ),
      React.createElement('button', { className: 'btn btn-outline btn-sm', onClick: load, disabled: loading }, loading ? React.createElement(Spinner, null) : '↺ Refresh')
    ),

    React.createElement('div', { style: { display: 'flex', gap: 10, marginBottom: 16, flexWrap: 'wrap', alignItems: 'flex-end' } },
      React.createElement('input', { className: 'form-input', placeholder: 'Search action, user, details…', value: search, onChange: e => { setSearch(e.target.value); setPage(1); }, style: { flex: '1 1 200px', minWidth: 180 } }),
      React.createElement('select', { className: 'form-select', value: action, onChange: e => { setAction(e.target.value); setPage(1); }, style: { width: 180 } },
        ACTIONS.map(a => React.createElement('option', { key: a }, a))
      ),
      React.createElement('input', { type: 'date', className: 'form-input', style: { width: 140 }, value: dateFrom, onChange: e => { setDateFrom(e.target.value); setPage(1); }, placeholder: 'From' }),
      React.createElement('input', { type: 'date', className: 'form-input', style: { width: 140 }, value: dateTo, onChange: e => { setDateTo(e.target.value); setPage(1); }, placeholder: 'To' }),
      (search || action !== 'All' || dateFrom || dateTo) && React.createElement('button', { className: 'btn btn-outline btn-sm', onClick: () => { setSearch(''); setAction('All'); setDateFrom(''); setDateTo(''); setPage(1); } }, '× Clear')
    ),

    loading ? React.createElement('div', { style: { textAlign: 'center', padding: 60 } }, React.createElement(Spinner, null)) :
    React.createElement('div', { className: 'card', style: { padding: 0, overflow: 'hidden' } },
      React.createElement('table', { style: { width: '100%', borderCollapse: 'collapse', fontSize: 12 } },
        React.createElement('thead', null,
          React.createElement('tr', { style: { background: '#f9fafb', borderBottom: '2px solid #e5e7eb' } },
            ['Timestamp','Action','User','Role','Details'].map(h => React.createElement('th', { key: h, style: { padding: '10px 12px', textAlign: 'left', fontWeight: 700 } }, h))
          )
        ),
        React.createElement('tbody', null,
          paged.length === 0 ? React.createElement('tr', null, React.createElement('td', { colSpan: 5, style: { padding: 32, textAlign: 'center', color: '#9ca3af' } }, 'No logs match your filters.')) :
          paged.map((log, i) =>
            React.createElement('tr', { key: i, style: { borderBottom: '1px solid #f3f4f6' } },
              React.createElement('td', { style: { padding: '8px 12px', color: '#6b7280', whiteSpace: 'nowrap', fontFamily: 'monospace', fontSize: 11 } }, (log.timestamp||log.createdAt||'').slice(0,19).replace('T',' ')),
              React.createElement('td', { style: { padding: '8px 12px' } },
                React.createElement('span', { style: { background: (ACTION_COLOR[log.action] || '#6b7280') + '18', color: ACTION_COLOR[log.action] || '#6b7280', padding: '2px 8px', borderRadius: 6, fontWeight: 700, fontSize: 11 } }, log.action || '—')
              ),
              React.createElement('td', { style: { padding: '8px 12px', fontWeight: 600 } }, log.userId || log.username || '—'),
              React.createElement('td', { style: { padding: '8px 12px', color: '#6b7280' } }, log.role || '—'),
              React.createElement('td', { style: { padding: '8px 12px', color: '#6b7280', maxWidth: 300, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } },
                typeof log.details === 'object' ? JSON.stringify(log.details).slice(0, 120) : String(log.details || '—').slice(0, 120)
              )
            )
          )
        )
      ),
      totalPages > 1 && React.createElement('div', { style: { display: 'flex', justifyContent: 'center', gap: 6, padding: 12, borderTop: '1px solid #f3f4f6' } },
        React.createElement('button', { className: 'btn btn-outline btn-xs', disabled: page === 1, onClick: () => setPage(1) }, '«'),
        React.createElement('button', { className: 'btn btn-outline btn-xs', disabled: page === 1, onClick: () => setPage(p => p-1) }, '‹'),
        React.createElement('span', { style: { padding: '4px 12px', fontSize: 13, color: '#6b7280' } }, 'Page ' + page + ' of ' + totalPages),
        React.createElement('button', { className: 'btn btn-outline btn-xs', disabled: page === totalPages, onClick: () => setPage(p => p+1) }, '›'),
        React.createElement('button', { className: 'btn btn-outline btn-xs', disabled: page === totalPages, onClick: () => setPage(totalPages) }, '»')
      )
    )
  );
}
