// components/Topbar.jsx
import React from 'react';
import { useApp } from '../context/AppContext.jsx';
import { SessionTimer } from './SessionTimer.jsx';
import { daysUntilExpiry, expiryLabel } from '../utils/license.js';

// Label map shared with Sidebar
var MODULE_LABELS = {
  dashboard: 'Dashboard', students: 'Students', teachers: 'Teachers',
  attendance: 'Attendance', fees: 'Fee Collection', collect: 'Collect Fee',
  pending: 'Pending Fees', ledger: 'Fee Ledger', feereports: 'Fee Reports',
  classfee: 'Class Fee Setup', notices: 'Notices & Circulars',
  accounts: 'Account Center', studentpromotion: 'Student Promotion',
  exammarks: 'Enter Marks', exams: 'Exams', reportcard: 'Report Cards',
  timetable: 'Timetable', homework: 'Homework', transport: 'Transport',
  analytics: 'Analytics & Reports', idcards: 'ID Cards', admitcards: 'Admit Cards',
  feediscounts: 'Fee Discounts', paymentcorrection: 'Payment Correction',
  examconfig: 'Exam Configuration', accesscontrol: 'Access Control',
  leavemgmt: 'Leave Management', studentdocs: 'Student Documents',
  principal_dashboard: 'Principal Dashboard', principal_approvals: 'Approvals',
  parentcomm: 'Parent Communication', devconfig: 'Dev Config',
  gassetup: 'GAS Setup Guide',
};

function LicensePill({ license }) {
  if (!license) return null;

  // Grace period warning
  if (license.gracePeriod) {
    return React.createElement('div', {
      title: 'License server unreachable. Using cached license.',
      style: { display:'flex', alignItems:'center', gap:5, background:'#fef3c7', border:'1px solid #f59e0b', color:'#92400e', borderRadius:20, padding:'3px 10px', fontSize:11, fontWeight:700, cursor:'default' }
    }, '⚠️ Grace · ' + license.graceDaysLeft + 'd left');
  }

  if (!license.valid) {
    if (license.noKey) {
      return React.createElement('div', {
        title: 'No license key configured. Go to Dev Config to activate.',
        style: { display:'flex', alignItems:'center', gap:5, background:'#fef2f2', border:'1px solid #fca5a5', color:'#dc2626', borderRadius:20, padding:'3px 10px', fontSize:11, fontWeight:700, cursor:'default' }
      }, '🔑 Not Activated');
    }
    return null;
  }

  var days  = daysUntilExpiry(license);
  var label = expiryLabel(license);
  var soon  = days !== null && days <= 30;

  return React.createElement('div', {
    title: 'Subscription valid till ' + label,
    style: {
      display:'flex', alignItems:'center', gap:5,
      background: soon ? '#fef3c7' : '#ecfdf5',
      border:     soon ? '1px solid #f59e0b' : '1px solid #6ee7b7',
      color:      soon ? '#92400e'           : '#065f46',
      borderRadius:20, padding:'3px 10px', fontSize:11, fontWeight:700, cursor:'default'
    }
  }, (soon ? '⚠️' : '✅') + ' ' + (license.plan || 'Active') + ' · ' + label);
}

export function Topbar({ role, userId, active, onMenuClick, sessionData, onExpire }) {
  var { branding, license } = useApp();
  var initial = (userId && userId.length > 0) ? userId.charAt(0).toUpperCase() : '?';
  var label = MODULE_LABELS[active] || 'ERP';

  return React.createElement(React.Fragment, null,
    branding && !branding.gasUrl && React.createElement('div', {
      style: { background: '#d97706', color: '#fff', textAlign: 'center', padding: '4px 12px', fontSize: 12, fontWeight: 700, position: 'sticky', top: 0, zIndex: 51 }
    }, '⚠️ DEMO MODE — No GAS backend connected. Data will not be saved. Go Admin → Dev Config to connect.'),
    license && license.gracePeriod && React.createElement('div', {
      style: { background: '#f59e0b', color: '#fff', textAlign: 'center', padding: '4px 12px', fontSize: 12, fontWeight: 700, position: 'sticky', top: 0, zIndex: 51 }
    }, '⚠️ License server unreachable — running on grace period (' + license.graceDaysLeft + ' day' + (license.graceDaysLeft !== 1 ? 's' : '') + ' remaining). Contact your ERP provider.'),
    React.createElement('header', { className: 'topbar' },
      React.createElement('div', { style: { display: 'flex', alignItems: 'center', gap: 12 } },
        React.createElement('button', { className: 'btn-icon', onClick: onMenuClick, style: { fontSize: 20, lineHeight: 1 } }, '\u2630'),
        React.createElement('div', null,
          React.createElement('div', { style: { fontWeight: 700, fontSize: 15 } }, label),
          React.createElement('div', { style: { fontSize: 11, color: '#9ca3af' } }, branding ? branding.name : 'VMPS ERP')
        )
      ),
      React.createElement('div', { style: { display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' } },
        React.createElement(LicensePill, { license: license }),
        sessionData && React.createElement(SessionTimer, {
          role: role,
          expiresAt: sessionData.expiresAt,
          persistent: sessionData.persistent,
          onExpire: onExpire,
        }),
        React.createElement('div', { style: { textAlign: 'right' } },
          React.createElement('div', { style: { fontSize: 13, fontWeight: 700, textTransform: 'capitalize' } }, role),
          React.createElement('div', { style: { fontSize: 11, color: '#9ca3af' } }, userId)
        ),
        React.createElement('div', {
          style: { width: 36, height: 36, borderRadius: '50%', background: 'var(--primary)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 16 }
        }, initial)
      )
    )
  );
}
