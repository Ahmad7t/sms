// modules/parentPortal/ParentPortalModule.jsx — Improvement #8
import React, { useState, useEffect } from 'react';
import { useApp } from '../../context/AppContext.jsx';
import { Spinner } from '../../components/Spinner.jsx';

const TABS = [
  { id: 'overview',   label: '🏠 Overview'   },
  { id: 'attendance', label: '📅 Attendance' },
  { id: 'fees',       label: '💰 Fees'       },
  { id: 'results',    label: '📝 Results'    },
  { id: 'homework',   label: '📚 Homework'   },
  { id: 'notices',    label: '🔔 Notices'    },
  { id: 'timetable',  label: '🕐 Timetable'  },
];

export function ParentPortalModule({ toast }) {
  const { api } = useApp();
  const [tab, setTab]     = useState('overview');
  const [child, setChild] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attendance, setAttendance] = useState(null);
  const [fees, setFees]             = useState(null);
  const [marks, setMarks]           = useState(null);
  const [homework, setHomework]     = useState([]);
  const [notices, setNotices]       = useState([]);
  const [timetable, setTimetable]   = useState(null);
  const [installPlan, setInstallPlan] = useState(null);
  const [loaded, setLoaded] = useState({});

  useEffect(() => {
    api.call('getMyChildren', {}).then(r => {
      if (r && r.success && r.data && r.data.length > 0) setChild(r.data[0]);
      else setError('No child linked to this account. Contact your school administrator.');
      setLoading(false);
    }).catch(() => { setError('Failed to load profile.'); setLoading(false); });
  }, [api]);

  useEffect(() => {
    if (!child || loaded[tab]) return;
    setLoaded(prev => ({ ...prev, [tab]: true }));
    const adm = child.admissionNo;
    const cls = child.class;

    if (tab === 'overview' || tab === 'attendance') {
      api.call('getStudentAttendance', { studentId: adm }).then(r => { if (r?.success) setAttendance(r.data); }).catch(() => {});
    }
    if (tab === 'overview' || tab === 'fees') {
      api.call('getStudentFeeProfile', { studentId: adm }).then(r => { if (r?.success) setFees(r.data); }).catch(() => {});
      api.call('getInstallmentPlanForStudent', { admissionNo: adm }).then(r => { if (r?.success) setInstallPlan(r.data); }).catch(() => {});
    }
    if (tab === 'results') api.call('getStudentMarks', { studentId: adm }).then(r => { if (r?.success) setMarks(r.data); }).catch(() => {});
    if (tab === 'homework') api.call('getHomework', { class: cls }).then(r => { if (r?.success) setHomework(r.data || []); }).catch(() => {});
    if (tab === 'notices')  api.call('getNotices', {}).then(r => { if (r?.success) setNotices(r.data || []); }).catch(() => {});
    if (tab === 'timetable') api.call('getTimetable', { class: cls }).then(r => { if (r?.success) setTimetable(r.data); }).catch(() => {});
  }, [tab, child, api, loaded]);

  if (loading) return React.createElement('div', { style: { padding: 40, textAlign: 'center' } }, React.createElement(Spinner, null));
  if (error)   return React.createElement('div', { style: { padding: 40, textAlign: 'center', color: '#dc2626', fontSize: 15 } }, '⚠️ ', error);
  if (!child)  return null;

  const attPct   = attendance?.percentage;
  const totalDue = fees?.summary?.totalDue || 0;
  const totalPaid= fees?.summary?.totalPaid || 0;

  return React.createElement('div', null,
    // Header
    React.createElement('div', { style: { background: 'linear-gradient(135deg,#1e3a8a,#1a56db)', borderRadius: 14, padding: '20px 24px', marginBottom: 20, color: '#fff' } },
      React.createElement('div', { style: { display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' } },
        React.createElement('div', { style: { width: 60, height: 60, borderRadius: '50%', background: 'rgba(255,255,255,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 900, fontSize: 24, flexShrink: 0 } },
          child.name?.charAt(0) || '?'),
        React.createElement('div', null,
          React.createElement('div', { style: { fontWeight: 800, fontSize: 20 } }, child.name),
          React.createElement('div', { style: { opacity: 0.8, fontSize: 13, marginTop: 2 } },
            'Class ' + child.class + (child.section ? '-' + child.section : '') +
            (child.rollNo ? ' · Roll ' + child.rollNo : '') + ' · ' + child.admissionNo
          ),
          React.createElement('div', { style: { display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' } },
            attPct != null && React.createElement('span', { style: { background: attPct >= 75 ? '#16a34a' : '#dc2626', padding: '2px 10px', borderRadius: 12, fontSize: 12, fontWeight: 700 } }, '📅 ' + attPct + '% Att.'),
            totalDue > 0 && React.createElement('span', { style: { background: '#dc2626', padding: '2px 10px', borderRadius: 12, fontSize: 12, fontWeight: 700 } }, '💸 ₹' + totalDue.toLocaleString('en-IN') + ' Due')
          )
        )
      )
    ),

    // Tab bar
    React.createElement('div', { style: { display: 'flex', gap: 4, marginBottom: 20, overflowX: 'auto', paddingBottom: 4, flexWrap: 'wrap' } },
      TABS.map(t => React.createElement('button', { key: t.id, onClick: () => setTab(t.id), style: { padding: '8px 14px', borderRadius: 8, fontSize: 13, fontWeight: 600, border: tab === t.id ? '2px solid #1a56db' : '2px solid #e5e7eb', background: tab === t.id ? '#eff6ff' : '#fff', color: tab === t.id ? '#1a56db' : '#374151', cursor: 'pointer', whiteSpace: 'nowrap' } }, t.label))
    ),

    // Tab content
    tab === 'overview'   && renderOverview(child, attendance, fees, installPlan, totalPaid, totalDue),
    tab === 'attendance' && renderAttendance(attendance),
    tab === 'fees'       && renderFees(fees, installPlan),
    tab === 'results'    && renderResults(marks),
    tab === 'homework'   && renderList(homework, hw => ({ title: hw.subject || 'Homework', body: hw.task || hw.description || '', footer: hw.dueDate ? '📅 Due: ' + hw.dueDate : '' }), 'No homework assigned yet.'),
    tab === 'notices'    && renderList(notices,  n  => ({ title: n.title || 'Notice', body: n.body || n.content || '', footer: 'Posted: ' + (n.createdAt || '').slice(0, 10) }), 'No notices available.'),
    tab === 'timetable'  && renderTimetable(timetable, child.class),
  );
}

function renderOverview(child, attendance, fees, installPlan, totalPaid, totalDue) {
  const attPct = attendance?.percentage;
  const subjects = fees ? (fees.ledger || []).length : 0;
  const cards = [
    { icon: '📅', label: 'Attendance', value: attPct != null ? attPct + '%' : '—', color: attPct != null && attPct < 75 ? '#dc2626' : '#16a34a', sub: attendance ? attendance.present + '/' + attendance.total + ' days' : '' },
    { icon: '💰', label: 'Fee Paid',   value: '₹' + totalPaid.toLocaleString('en-IN'), color: '#16a34a', sub: totalDue > 0 ? '₹' + totalDue.toLocaleString('en-IN') + ' due' : '✅ No dues' },
    { icon: '🏫', label: 'Class',      value: child.class + (child.section ? '-' + child.section : ''), color: '#1a56db', sub: child.rollNo ? 'Roll No: ' + child.rollNo : '' },
    { icon: '🎂', label: 'DOB',        value: child.dob || '—', color: '#7c3aed', sub: child.gender || '' },
  ];
  return React.createElement('div', null,
    React.createElement('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(150px,1fr))', gap: 12, marginBottom: 16 } },
      cards.map((c, i) => React.createElement('div', { key: i, className: 'card', style: { padding: 16, textAlign: 'center' } },
        React.createElement('div', { style: { fontSize: 28, marginBottom: 6 } }, c.icon),
        React.createElement('div', { style: { fontSize: 18, fontWeight: 800, color: c.color } }, c.value),
        React.createElement('div', { style: { fontSize: 12, fontWeight: 700, color: '#374151', marginTop: 2 } }, c.label),
        React.createElement('div', { style: { fontSize: 11, color: '#6b7280' } }, c.sub)
      ))
    ),
    installPlan?.installments?.length > 0 && React.createElement('div', { className: 'card', style: { padding: 16, background: '#fffbeb', border: '1px solid #fcd34d' } },
      React.createElement('div', { style: { fontWeight: 700, marginBottom: 10 } }, '📅 Your Installment Plan'),
      React.createElement('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap' } },
        installPlan.installments.map((inst, i) =>
          React.createElement('div', { key: i, style: { flex: '1 1 130px', background: '#fff', border: '1px solid #e5e7eb', borderRadius: 8, padding: '8px 10px', textAlign: 'center', fontSize: 13 } },
            React.createElement('div', { style: { fontWeight: 800, color: '#1a56db' } }, '₹' + inst.amount.toLocaleString('en-IN')),
            React.createElement('div', { style: { color: '#6b7280', fontSize: 11, marginTop: 2 } }, inst.dueDate)
          )
        )
      )
    )
  );
}

function renderAttendance(att) {
  if (!att) return React.createElement('div', { style: { textAlign: 'center', padding: 40 } }, React.createElement(Spinner, null));
  const pct = att.percentage;
  const color = pct == null ? '#6b7280' : pct >= 75 ? '#16a34a' : '#dc2626';
  return React.createElement('div', { className: 'card', style: { padding: 24 } },
    React.createElement('h3', { style: { fontWeight: 800, marginBottom: 16 } }, '📅 Attendance Details'),
    React.createElement('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 12, marginBottom: 20 } },
      [['✅ Present',att.present,'#16a34a'],['❌ Absent',att.absent,'#dc2626'],['⏰ Late',att.late||0,'#d97706'],['📊 Total',att.total,'#6b7280']].map(([l,v,c]) =>
        React.createElement('div', { key: l, style: { textAlign: 'center', background: '#f9fafb', borderRadius: 10, padding: 14 } },
          React.createElement('div', { style: { fontSize: 22, fontWeight: 900, color: c } }, v),
          React.createElement('div', { style: { fontSize: 11, color: '#6b7280', marginTop: 4 } }, l)
        )
      )
    ),
    pct != null && React.createElement('div', { style: { textAlign: 'center', padding: 20, background: pct >= 75 ? '#f0fdf4' : '#fef2f2', borderRadius: 10, border: '2px solid ' + color } },
      React.createElement('div', { style: { fontSize: 48, fontWeight: 900, color } }, pct + '%'),
      React.createElement('div', { style: { fontWeight: 700, color, marginTop: 4 } }, pct >= 75 ? '✅ Good attendance' : '⚠️ Below 75% minimum required'),
      pct < 75 && React.createElement('div', { style: { fontSize: 12, color: '#6b7280', marginTop: 6 } },
        'Need approximately ' + Math.max(0, Math.ceil((0.75 * att.total - att.present) / 0.25)) + ' more present days to reach 75%'
      )
    )
  );
}

function renderFees(fees, installPlan) {
  if (!fees) return React.createElement('div', { style: { textAlign: 'center', padding: 40 } }, React.createElement(Spinner, null));
  const { ledger = [], transactions = [], summary = {} } = fees;
  const STATUS = { paid: { bg: '#f0fdf4', c: '#16a34a', l: '✅ Paid' }, partial: { bg: '#fffbeb', c: '#d97706', l: '⚡ Partial' }, unpaid: { bg: '#fef2f2', c: '#dc2626', l: '❌ Unpaid' } };
  return React.createElement('div', null,
    React.createElement('div', { style: { display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 12, marginBottom: 16 } },
      [['Charged','₹'+(summary.totalCharged||0).toLocaleString('en-IN'),'#374151'],['Paid','₹'+(summary.totalPaid||0).toLocaleString('en-IN'),'#16a34a'],['Due','₹'+(summary.totalDue||0).toLocaleString('en-IN'),(summary.totalDue||0)>0?'#dc2626':'#16a34a']].map(([l,v,c]) =>
        React.createElement('div', { key: l, className: 'card', style: { padding: 14, textAlign: 'center' } },
          React.createElement('div', { style: { fontSize: 18, fontWeight: 800, color: c } }, v),
          React.createElement('div', { style: { fontSize: 12, color: '#6b7280' } }, l)
        )
      )
    ),
    React.createElement('div', { className: 'card', style: { padding: 0, overflow: 'hidden' } },
      React.createElement('table', { style: { width: '100%', borderCollapse: 'collapse', fontSize: 13 } },
        React.createElement('thead', null,
          React.createElement('tr', { style: { background: '#f9fafb' } },
            ['Month','Fee','Charged','Paid','Due','Status'].map(h => React.createElement('th', { key: h, style: { padding: '10px 12px', textAlign: 'left', fontWeight: 700 } }, h))
          )
        ),
        React.createElement('tbody', null,
          ledger.length === 0 ? React.createElement('tr', null, React.createElement('td', { colSpan: 6, style: { padding: 24, textAlign: 'center', color: '#6b7280' } }, 'No fee records')) :
          ledger.map((row, i) => {
            const st = STATUS[row.status] || STATUS.unpaid;
            return React.createElement('tr', { key: i, style: { borderTop: '1px solid #f3f4f6' } },
              React.createElement('td', { style: { padding: '8px 12px' } }, row.month || '—'),
              React.createElement('td', { style: { padding: '8px 12px' } }, row.feeHead || row.feeTypeName || '—'),
              React.createElement('td', { style: { padding: '8px 12px' } }, '₹'+parseFloat(row.charged||0).toLocaleString('en-IN')),
              React.createElement('td', { style: { padding: '8px 12px', color: '#16a34a', fontWeight: 600 } }, '₹'+parseFloat(row.paid||0).toLocaleString('en-IN')),
              React.createElement('td', { style: { padding: '8px 12px', color: parseFloat(row.due||0)>0?'#dc2626':'#16a34a', fontWeight: 600 } }, '₹'+parseFloat(row.due||0).toLocaleString('en-IN')),
              React.createElement('td', { style: { padding: '8px 12px' } }, React.createElement('span', { style: { background: st.bg, color: st.c, padding: '2px 8px', borderRadius: 6, fontSize: 11, fontWeight: 700 } }, st.l))
            );
          })
        )
      )
    )
  );
}

function renderResults(marks) {
  if (!marks) return React.createElement('div', { style: { textAlign: 'center', padding: 40 } }, React.createElement(Spinner, null));
  const subjects = Object.entries(marks);
  if (!subjects.length) return React.createElement('div', { style: { textAlign: 'center', padding: 40, color: '#6b7280' } }, 'No results available yet.');
  return React.createElement('div', { className: 'card', style: { padding: 0, overflow: 'hidden' } },
    React.createElement('table', { style: { width: '100%', borderCollapse: 'collapse', fontSize: 13 } },
      React.createElement('thead', null,
        React.createElement('tr', { style: { background: '#f9fafb' } },
          ['Subject','Exam Type','Marks','Grade'].map(h => React.createElement('th', { key: h, style: { padding: '10px 12px', textAlign: 'left', fontWeight: 700 } }, h))
        )
      ),
      React.createElement('tbody', null,
        subjects.flatMap(([subj, exams], i) =>
          Object.entries(exams).map(([examKey, m], j) => {
            const obtained = typeof m === 'number' ? m : parseFloat(m?.obtained || 0);
            const max = m?.maxMarks || 100;
            const pct = Math.round(obtained / max * 100);
            const grade = pct >= 91?'A1':pct >= 81?'A2':pct >= 71?'B1':pct >= 61?'B2':pct >= 51?'C1':pct >= 41?'C2':pct >= 33?'D':'E';
            return React.createElement('tr', { key: subj + examKey, style: { borderTop: '1px solid #f3f4f6' } },
              React.createElement('td', { style: { padding: '8px 12px', fontWeight: j === 0 ? 700 : 400 } }, j === 0 ? subj : ''),
              React.createElement('td', { style: { padding: '8px 12px', color: '#6b7280' } }, examKey),
              React.createElement('td', { style: { padding: '8px 12px', fontWeight: 700, color: '#1a56db' } }, obtained + (max !== 100 ? '/' + max : '')),
              React.createElement('td', { style: { padding: '8px 12px' } },
                React.createElement('span', { style: { background: pct >= 33 ? '#dcfce7' : '#fee2e2', color: pct >= 33 ? '#16a34a' : '#dc2626', padding: '2px 8px', borderRadius: 6, fontWeight: 700, fontSize: 12 } }, grade)
              )
            );
          })
        )
      )
    )
  );
}

function renderList(items, mapper, emptyMsg) {
  if (!items.length) return React.createElement('div', { style: { textAlign: 'center', padding: 40, color: '#6b7280' } }, emptyMsg);
  return React.createElement('div', { style: { display: 'flex', flexDirection: 'column', gap: 10 } },
    items.slice(0, 20).map((item, i) => {
      const { title, body, footer } = mapper(item);
      return React.createElement('div', { key: i, className: 'card', style: { padding: '14px 16px', borderLeft: '4px solid #1a56db' } },
        React.createElement('div', { style: { fontWeight: 700, fontSize: 14, marginBottom: 4 } }, title),
        body && React.createElement('div', { style: { fontSize: 13, color: '#374151', marginBottom: 4 } }, body),
        footer && React.createElement('div', { style: { fontSize: 11, color: '#6b7280' } }, footer)
      );
    })
  );
}

function renderTimetable(tt, cls) {
  const DAYS = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  const PERIODS = ['P1','P2','P3','P4','P5','P6','P7','P8'];
  if (!tt) return React.createElement('div', { style: { textAlign: 'center', padding: 40, color: '#6b7280' } }, 'Timetable not set yet for Class ' + (cls || ''));
  return React.createElement('div', { style: { overflowX: 'auto' } },
    React.createElement('table', { style: { width: '100%', borderCollapse: 'collapse', fontSize: 12, minWidth: 480 } },
      React.createElement('thead', null,
        React.createElement('tr', { style: { background: '#1a56db', color: '#fff' } },
          [React.createElement('th', { key: 'day', style: { padding: '8px 10px', textAlign: 'left' } }, 'Day'),
           ...PERIODS.map(p => React.createElement('th', { key: p, style: { padding: '8px 8px', textAlign: 'center' } }, p))]
        )
      ),
      React.createElement('tbody', null,
        DAYS.map((day, di) => React.createElement('tr', { key: day, style: { background: di % 2 === 0 ? '#fff' : '#f9fafb', borderBottom: '1px solid #f3f4f6' } },
          React.createElement('td', { style: { padding: '8px 10px', fontWeight: 700, color: '#374151' } }, day.slice(0,3)),
          ...PERIODS.map(p => {
            const s = tt[day]?.[p];
            return React.createElement('td', { key: p, style: { padding: '6px 8px', textAlign: 'center', color: s ? '#1a56db' : '#d1d5db', fontWeight: s ? 600 : 400, fontSize: s ? 12 : 11 } }, s || '–');
          })
        ))
      )
    )
  );
}
