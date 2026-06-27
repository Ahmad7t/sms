// modules/fees/InstallmentPlanModal.jsx — Improvement #6
// Partial payment / installment plan for fee defaulters.

import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext.jsx';
import { Spinner } from '../../components/Spinner.jsx';

export function InstallmentPlanModal({ student, onClose, toast }) {
  const { api } = useApp();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [plan, setPlan] = useState(null);
  const [months, setMonths] = useState(3);
  const [savedPlan, setSavedPlan] = useState(null);

  useEffect(() => {
    if (!student?.admissionNo) return;
    Promise.all([
      api.call('getInstallmentPlan', { admissionNo: student.admissionNo, months }),
      api.call('getInstallmentPlanForStudent', { admissionNo: student.admissionNo }),
    ]).then(([r1, r2]) => {
      if (r1 && r1.success) setPlan(r1.data);
      if (r2 && r2.success && r2.data) setSavedPlan(r2.data);
      setLoading(false);
    }).catch(() => setLoading(false));
  }, [api, student?.admissionNo, months]);

  async function save() {
    if (!plan) return;
    setSaving(true);
    const r = await api.call('saveInstallmentPlan', { admissionNo: student.admissionNo, installments: plan.installments });
    setSaving(false);
    if (r && r.success) {
      toast && toast('Installment plan saved', 'success');
      setSavedPlan({ admissionNo: student.admissionNo, installments: plan.installments });
    } else {
      toast && toast((r && r.message) || 'Failed to save plan', 'error');
    }
  }

  return React.createElement('div', { className: 'modal-bg', onClick: onClose },
    React.createElement('div', { className: 'modal-box', style: { maxWidth: 520 }, onClick: e => e.stopPropagation() },
      React.createElement('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 } },
        React.createElement('h3', { style: { fontWeight: 800, fontSize: 16, margin: 0 } }, '📅 Installment Plan — ' + (student?.name || '')),
        React.createElement('button', { onClick: onClose, style: { background: 'none', border: 'none', fontSize: 22, cursor: 'pointer', color: '#6b7280' } }, '×')
      ),

      loading ? React.createElement(Spinner, null) : !plan ? React.createElement('div', { style: { color: '#6b7280', textAlign: 'center', padding: 20 } }, 'No pending dues found.') :
        React.createElement('div', null,
          React.createElement('div', { style: { background: '#eff6ff', borderRadius: 8, padding: 12, marginBottom: 16, display: 'flex', gap: 20 } },
            React.createElement('div', null, React.createElement('div', { style: { fontSize: 11, color: '#6b7280' } }, 'TOTAL DUE'), React.createElement('div', { style: { fontWeight: 800, fontSize: 18, color: '#dc2626' } }, '₹' + plan.totalDue.toLocaleString('en-IN'))),
            React.createElement('div', null, React.createElement('div', { style: { fontSize: 11, color: '#6b7280' } }, 'PER INSTALLMENT'), React.createElement('div', { style: { fontWeight: 800, fontSize: 18, color: '#1a56db' } }, '₹' + plan.perMonth.toLocaleString('en-IN'))),
          ),

          React.createElement('div', { style: { marginBottom: 16, display: 'flex', alignItems: 'center', gap: 10 } },
            React.createElement('label', { style: { fontSize: 13, fontWeight: 600 } }, 'No. of installments:'),
            React.createElement('select', { className: 'form-select', style: { width: 80 }, value: months, onChange: e => setMonths(parseInt(e.target.value)) },
              [1,2,3,4,6,12].map(n => React.createElement('option', { key: n, value: n }, n))
            )
          ),

          React.createElement('table', { style: { width: '100%', borderCollapse: 'collapse', fontSize: 13, marginBottom: 16 } },
            React.createElement('thead', null,
              React.createElement('tr', { style: { background: '#f9fafb' } },
                ['#', 'Amount', 'Due Date', 'Status'].map(h => React.createElement('th', { key: h, style: { padding: '8px 10px', textAlign: 'left', fontWeight: 700 } }, h))
              )
            ),
            React.createElement('tbody', null,
              plan.installments.map((inst, i) => React.createElement('tr', { key: i, style: { borderTop: '1px solid #f3f4f6' } },
                React.createElement('td', { style: { padding: '8px 10px' } }, inst.installment),
                React.createElement('td', { style: { padding: '8px 10px', fontWeight: 700, color: '#1a56db' } }, '₹' + inst.amount.toLocaleString('en-IN')),
                React.createElement('td', { style: { padding: '8px 10px' } }, inst.dueDate),
                React.createElement('td', { style: { padding: '8px 10px' } },
                  React.createElement('span', { style: { background: '#fef3c7', color: '#d97706', padding: '2px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700 } }, 'Pending')
                )
              ))
            )
          ),

          savedPlan && React.createElement('div', { style: { background: '#f0fdf4', border: '1px solid #86efac', borderRadius: 8, padding: 10, marginBottom: 12, fontSize: 12 } },
            '✅ A plan with ' + savedPlan.installments.length + ' installments is already saved. Saving will overwrite it.'
          ),

          React.createElement('div', { style: { display: 'flex', gap: 8, justifyContent: 'flex-end' } },
            React.createElement('button', { className: 'btn btn-outline btn-sm', onClick: onClose }, 'Cancel'),
            React.createElement('button', { className: 'btn btn-primary btn-sm', onClick: save, disabled: saving }, saving ? 'Saving…' : '💾 Save Plan')
          )
        )
    )
  );
}
