// components/Pagination.jsx — reusable pagination bar
// Usage: React.createElement(Pagination, { page, totalPages, total, pageSize, onPageChange, itemLabel })

import React from 'react';

export function Pagination({ page, totalPages, total, pageSize, onPageChange, itemLabel = 'items' }) {
  if (!totalPages || totalPages <= 1) return null;

  const start = (page - 1) * pageSize + 1;
  const end   = Math.min(page * pageSize, total);

  // Build page number buttons — show at most 7: «‹ [1]...[p-1][p][p+1]...[n] ›»
  function pageButtons() {
    const btns = [];
    const delta = 2; // pages around current
    const range = [];
    for (let i = Math.max(1, page - delta); i <= Math.min(totalPages, page + delta); i++) range.push(i);

    // Always show page 1
    if (range[0] > 1) {
      btns.push(1);
      if (range[0] > 2) btns.push('…');
    }
    range.forEach(p => btns.push(p));
    // Always show last page
    if (range[range.length - 1] < totalPages) {
      if (range[range.length - 1] < totalPages - 1) btns.push('…');
      btns.push(totalPages);
    }
    return btns;
  }

  const BTN = { padding: '5px 10px', borderRadius: 6, border: '1.5px solid #e5e7eb', cursor: 'pointer', fontSize: 13, fontWeight: 600, background: '#fff', color: '#374151', lineHeight: 1 };
  const BTN_ACTIVE = { ...BTN, background: '#1a56db', color: '#fff', borderColor: '#1a56db' };
  const BTN_DISABLED = { ...BTN, opacity: 0.4, cursor: 'default' };

  return React.createElement('div', {
    style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', borderTop: '1px solid #e5e7eb', flexWrap: 'wrap', gap: 8 }
  },
    React.createElement('span', { style: { fontSize: 13, color: '#6b7280' } },
      `Showing ${start}–${end} of ${total} ${itemLabel}`
    ),
    React.createElement('div', { style: { display: 'flex', gap: 4, alignItems: 'center', flexWrap: 'wrap' } },
      // « First
      React.createElement('button', { style: page === 1 ? BTN_DISABLED : BTN, disabled: page === 1, onClick: () => onPageChange(1) }, '«'),
      // ‹ Prev
      React.createElement('button', { style: page === 1 ? BTN_DISABLED : BTN, disabled: page === 1, onClick: () => onPageChange(page - 1) }, '‹'),
      // Page numbers
      ...pageButtons().map((p, i) =>
        p === '…'
          ? React.createElement('span', { key: `dots${i}`, style: { padding: '5px 4px', color: '#9ca3af', fontSize: 13 } }, '…')
          : React.createElement('button', {
              key: p,
              style: p === page ? BTN_ACTIVE : BTN,
              onClick: () => onPageChange(p)
            }, p)
      ),
      // › Next
      React.createElement('button', { style: page === totalPages ? BTN_DISABLED : BTN, disabled: page === totalPages, onClick: () => onPageChange(page + 1) }, '›'),
      // » Last
      React.createElement('button', { style: page === totalPages ? BTN_DISABLED : BTN, disabled: page === totalPages, onClick: () => onPageChange(totalPages) }, '»')
    ),
    React.createElement('div', { style: { display: 'flex', alignItems: 'center', gap: 6 } },
      React.createElement('span', { style: { fontSize: 12, color: '#9ca3af' } }, 'Go to:'),
      React.createElement('input', {
        type: 'number', min: 1, max: totalPages,
        style: { width: 52, padding: '4px 8px', borderRadius: 6, border: '1.5px solid #e5e7eb', fontSize: 13, textAlign: 'center' },
        defaultValue: page,
        key: page, // reset input when page changes
        onKeyDown: e => {
          if (e.key === 'Enter') {
            const v = parseInt(e.target.value);
            if (v >= 1 && v <= totalPages) onPageChange(v);
          }
        }
      })
    )
  );
}
