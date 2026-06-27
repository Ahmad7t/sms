import { InstallmentPlanModal } from './InstallmentPlanModal.jsx';
// modules/fees/FeeCollectionModule.jsx
// School ERP — Auto-split from VMPS_ERP_v3_2_Production.html

import { Pagination } from '../../components/Pagination.jsx';
import React, { useState, useRef } from 'react';
import { useApp } from '../../context/AppContext.jsx';
import { api, Session } from '../../utils/globals.js';
import { Spinner } from '../../components/Spinner.jsx';
// FIX FE-01: removed duplicate import of printReceipt
import { printCombinedReceipt } from '../../utils/printUtils.js';

export const MOCK_FEE_PROFILES = {
  'STU001': {
    student: { id:'STU001', name:'Aryan Sharma', admissionNo:'ADM001', class:'X', section:'A', roll:1, fatherName:'Rajesh Sharma', mobile:'9876543210', dob:'2009-03-15', bloodGroup:'B+', address:'14 Gomti Nagar' },
    transport: { routeName:'Gomti Nagar', routeFee:1200 },
    summary: { totalCharged:85000, totalPaid:72500, totalDue:12500, totalAdvance:0 },
    ledger: [
      { id:'L01', month:'April',     monthYear:'Apr 2025', feeTypeName:'Tuition Fee',    charged:7500, paid:7500, due:0,    status:'paid' },
      { id:'L02', month:'April',     monthYear:'Apr 2025', feeTypeName:'Smart Class Fee', charged:500,  paid:500,  due:0,    status:'paid' },
      { id:'L03', month:'May',       monthYear:'May 2025', feeTypeName:'Tuition Fee',    charged:7500, paid:7500, due:0,    status:'paid' },
      { id:'L04', month:'June',      monthYear:'Jun 2025', feeTypeName:'Tuition Fee',    charged:7500, paid:7500, due:0,    status:'paid' },
      { id:'L05', month:'July',      monthYear:'Jul 2025', feeTypeName:'Tuition Fee',    charged:7500, paid:7500, due:0,    status:'paid' },
      { id:'L06', month:'August',    monthYear:'Aug 2025', feeTypeName:'Tuition Fee',    charged:7500, paid:7500, due:0,    status:'paid' },
      { id:'L07', month:'September', monthYear:'Sep 2025', feeTypeName:'Tuition Fee',    charged:7500, paid:7500, due:0,    status:'paid' },
      { id:'L08', month:'October',   monthYear:'Oct 2025', feeTypeName:'Tuition Fee',    charged:7500, paid:3500, due:4000, status:'partial' },
      { id:'L09', month:'October',   monthYear:'Oct 2025', feeTypeName:'Computer Fee',  charged:800,  paid:0,    due:800,  status:'unpaid' },
      { id:'L10', month:'November',  monthYear:'Nov 2025', feeTypeName:'Tuition Fee',    charged:7500, paid:0,    due:7500, status:'unpaid' },
      { id:'L11', month:'November',  monthYear:'Nov 2025', feeTypeName:'Bus Fee',        charged:1200, paid:0,    due:1200, status:'unpaid' },
    ],
    transactions: [
      { id:'T01', receiptNo:'RCP2501', amount:35000, paymentMode:'Cash',       collectedBy:'accountant', collectedAt:'2025-04-01 10:23:00', note:'April-June fee' },
      { id:'T02', receiptNo:'RCP2538', amount:22500, paymentMode:'Online/UPI', collectedBy:'accountant', collectedAt:'2025-07-05 11:10:00', note:'Jul-Aug fee' },
      { id:'T03', receiptNo:'RCP2589', amount:11000, paymentMode:'Cheque',     collectedBy:'accountant', collectedAt:'2025-09-03 09:45:00', note:'Sep + partial Oct' },
    ]
  },
  'STU002': {
    student: { id:'STU002', name:'Priya Singh', admissionNo:'ADM002', class:'X', section:'A', roll:2, fatherName:'Amit Singh', mobile:'9876543211', dob:'2009-07-22', bloodGroup:'O+', address:'22 Hazratganj' },
    transport: null,
    summary: { totalCharged:72000, totalPaid:72000, totalDue:0, totalAdvance:500 },
    ledger: [
      { id:'L20', month:'April',    monthYear:'Apr 2025', feeTypeName:'Tuition Fee',  charged:7500, paid:7500, due:0, status:'paid' },
      { id:'L21', month:'May',      monthYear:'May 2025', feeTypeName:'Tuition Fee',  charged:7500, paid:7500, due:0, status:'paid' },
      { id:'L22', month:'June',     monthYear:'Jun 2025', feeTypeName:'Tuition Fee',  charged:7500, paid:7500, due:0, status:'paid' },
      { id:'L23', month:'July',     monthYear:'Jul 2025', feeTypeName:'Tuition Fee',  charged:7500, paid:7500, due:0, status:'paid' },
      { id:'L24', month:'August',   monthYear:'Aug 2025', feeTypeName:'Tuition Fee',  charged:7500, paid:7500, due:0, status:'paid' },
      { id:'L25', month:'September',monthYear:'Sep 2025', feeTypeName:'Tuition Fee',  charged:7500, paid:7500, due:0, status:'paid' },
      { id:'L26', month:'October',  monthYear:'Oct 2025', feeTypeName:'Tuition Fee',  charged:7500, paid:7500, due:0, status:'paid' },
      { id:'L27', month:'November', monthYear:'Nov 2025', feeTypeName:'Tuition Fee',  charged:7500, paid:8000, due:0, status:'paid', advance:500 },
    ],
    transactions: [
      { id:'T10', receiptNo:'RCP2502', amount:30000, paymentMode:'Online/UPI', collectedBy:'accountant', collectedAt:'2025-04-02 09:15:00', note:'Apr-May-Jun' },
      { id:'T11', receiptNo:'RCP2540', amount:42000, paymentMode:'Online/UPI', collectedBy:'accountant', collectedAt:'2025-07-01 10:00:00', note:'Jul-Nov + advance' },
    ]
  },
  'STU003': {
    student: { id:'STU003', name:'Rahul Verma', admissionNo:'ADM003', class:'X', section:'B', roll:1, fatherName:'Suresh Verma', mobile:'9876543212', dob:'2009-01-10', bloodGroup:'A+', address:'5 Alambagh' },
    transport: { routeName:'Alambagh Route', routeFee:1000 },
    summary: { totalCharged:90000, totalPaid:45000, totalDue:45000, totalAdvance:0 },
    ledger: [
      { id:'L30', month:'April',   monthYear:'Apr 2025', feeTypeName:'Tuition Fee', charged:7500, paid:7500, due:0,    status:'paid' },
      { id:'L31', month:'May',     monthYear:'May 2025', feeTypeName:'Tuition Fee', charged:7500, paid:7500, due:0,    status:'paid' },
      { id:'L32', month:'June',    monthYear:'Jun 2025', feeTypeName:'Tuition Fee', charged:7500, paid:7500, due:0,    status:'paid' },
      { id:'L33', month:'July',    monthYear:'Jul 2025', feeTypeName:'Tuition Fee', charged:7500, paid:7500, due:0,    status:'paid' },
      { id:'L34', month:'August',  monthYear:'Aug 2025', feeTypeName:'Tuition Fee', charged:7500, paid:7500, due:0,    status:'paid' },
      { id:'L35', month:'September',monthYear:'Sep 2025',feeTypeName:'Tuition Fee', charged:7500, paid:7500, due:0,    status:'paid' },
      { id:'L36', month:'October', monthYear:'Oct 2025', feeTypeName:'Tuition Fee', charged:7500, paid:0,    due:7500, status:'unpaid' },
      { id:'L37', month:'November',monthYear:'Nov 2025', feeTypeName:'Tuition Fee', charged:7500, paid:0,    due:7500, status:'unpaid' },
      { id:'L38', month:'October', monthYear:'Oct 2025', feeTypeName:'Bus Fee',     charged:1000, paid:0,    due:1000, status:'unpaid' },
      { id:'L39', month:'November',monthYear:'Nov 2025', feeTypeName:'Bus Fee',     charged:1000, paid:0,    due:1000, status:'unpaid' },
    ],
    transactions: [
      { id:'T20', receiptNo:'RCP2503', amount:45000, paymentMode:'Cheque', collectedBy:'accountant', collectedAt:'2025-04-03 11:30:00', note:'Apr-Sep 2025' },
    ]
  },
  'STU004': {
    student: { id:'STU004', name:'Neha Gupta', admissionNo:'ADM004', class:'IX', section:'A', roll:1, fatherName:'Anil Gupta', mobile:'9876543213', dob:'2009-11-30', bloodGroup:'AB+', address:'9 Charbagh' },
    transport: null,
    summary: { totalCharged:60000, totalPaid:52500, totalDue:7500, totalAdvance:0 },
    ledger: [
      { id:'L40', month:'April',   monthYear:'Apr 2025', feeTypeName:'Tuition Fee', charged:6500, paid:6500, due:0,    status:'paid' },
      { id:'L41', month:'May',     monthYear:'May 2025', feeTypeName:'Tuition Fee', charged:6500, paid:6500, due:0,    status:'paid' },
      { id:'L42', month:'June',    monthYear:'Jun 2025', feeTypeName:'Tuition Fee', charged:6500, paid:6500, due:0,    status:'paid' },
      { id:'L43', month:'July',    monthYear:'Jul 2025', feeTypeName:'Tuition Fee', charged:6500, paid:6500, due:0,    status:'paid' },
      { id:'L44', month:'August',  monthYear:'Aug 2025', feeTypeName:'Tuition Fee', charged:6500, paid:6500, due:0,    status:'paid' },
      { id:'L45', month:'September',monthYear:'Sep 2025',feeTypeName:'Tuition Fee', charged:6500, paid:6500, due:0,    status:'paid' },
      { id:'L46', month:'October', monthYear:'Oct 2025', feeTypeName:'Tuition Fee', charged:6500, paid:6500, due:0,    status:'paid' },
      { id:'L47', month:'November',monthYear:'Nov 2025', feeTypeName:'Tuition Fee', charged:6500, paid:0,    due:6500, status:'unpaid' },
    ],
    transactions: [
      { id:'T30', receiptNo:'RCP2510', amount:52500, paymentMode:'Online/UPI', collectedBy:'accountant', collectedAt:'2025-04-05 10:00:00', note:'Apr-Oct fee' },
    ]
  },
};

export const MOCK_STUDENTS_SEARCH = [
  { id:'STU001', admissionNo:'ADM001', name:'Aryan Sharma',  class:'X',  section:'A', roll:1, fatherName:'Rajesh Sharma', mobile:'9876543210', totalDue:13500, totalPaid:72500 },
  { id:'STU002', admissionNo:'ADM002', name:'Priya Singh',   class:'X',  section:'A', roll:2, fatherName:'Amit Singh',    mobile:'9876543211', totalDue:0,     totalPaid:72000 },
  { id:'STU003', admissionNo:'ADM003', name:'Rahul Verma',   class:'X',  section:'B', roll:1, fatherName:'Suresh Verma',  mobile:'9876543212', totalDue:17000, totalPaid:45000 },
  { id:'STU004', admissionNo:'ADM004', name:'Neha Gupta',    class:'IX', section:'A', roll:1, fatherName:'Anil Gupta',    mobile:'9876543213', totalDue:6500,  totalPaid:52500 },
  { id:'STU005', admissionNo:'ADM005', name:'Vikram Mishra', class:'IX', section:'B', roll:1, fatherName:'Dinesh Mishra', mobile:'9876543214', totalDue:19500, totalPaid:26000 },
  { id:'STU006', admissionNo:'ADM006', name:'Anjali Yadav',  class:'IX', section:'A', roll:2, fatherName:'Ramesh Yadav',  mobile:'9876543215', totalDue:0,     totalPaid:45500 },
  { id:'STU007', admissionNo:'ADM007', name:'Amit Tiwari',   class:'IX', section:'B', roll:2, fatherName:'Mahesh Tiwari', mobile:'9876543216', totalDue:13000, totalPaid:32500 },
  { id:'STU008', admissionNo:'ADM008', name:'Riya Srivastava',class:'VIII',section:'A',roll:1,fatherName:'Vivek Srivastava',mobile:'9876543217',totalDue:9000, totalPaid:18000 },
];

export function FeeCollectionModule({ toast, role }) {
  const { api, branding } = useApp();
  var [view, setView] = React.useState('search');
  var [query, setQuery] = React.useState('');
  var [results, setResults] = React.useState([]);
  var [searching, setSearching] = React.useState(false);
  var [profile, setProfile] = React.useState(null);
  var [profileLoading, setProfileLoading] = React.useState(false);
  var [collectModal, setCollectModal] = React.useState(false);
  var [receiptModal, setReceiptModal] = React.useState(null);
  var [collectForm, setCollectForm] = React.useState({ amount: '', paymentMode: 'Cash', chequeNo: '', bankName: '', note: '' });
  var [collecting, setCollecting] = React.useState(false);
  var [activeTab, setActiveTab] = React.useState('ledger');
  var [quickList, setQuickList] = React.useState([]);
  var [allStudents, setAllStudents] = React.useState([]);
  var [allStudentsLoading, setAllStudentsLoading] = React.useState(false);
  var [feePage, setFeePage]       = React.useState(1);
  var [pendingPage, setPendingPage] = React.useState(1);
  var FEE_PAGE_SIZE = 30;
  var [browseClass, setBrowseClass] = React.useState('');
  var [browseTab, setBrowseTab] = React.useState('pending');

  // Load real pending students for quick access on mount
  // FIX FE-06: add api to dependency array to avoid stale closure
  React.useEffect(function() {
    api.call('getPendingFees', {}).then(function(r) {
      if (r && r.success && r.data && r.data.students && r.data.students.length) {
        setQuickList(r.data.students.map(function(s) {
          return { id: s.admissionNo, admissionNo: s.admissionNo, name: s.studentName||s.name, class: s.class, section: s.section||'', totalDue: s.totalDue||0, totalPaid: s.totalPaid||0, fatherName: s.fatherName||'' };
        }));
      } else {
        // No data, or the call failed — show a genuine empty state, never demo data
        setQuickList([]);
      }
    }).catch(function(){ setQuickList([]); });
  }, [api]);

  // Load all students for browse-all tab
  React.useEffect(function() {
    setAllStudentsLoading(true);
    api.call('getStudents', {}).then(function(r) {
      if (r && r.success && Array.isArray(r.data)) {
        setAllStudents(r.data.map(function(s) {
          return { id:s.admissionNo||s.id, admissionNo:s.admissionNo||s.id,
            name:s.name||'', class:s.class||s.className||'',
            section:s.section||'', roll:s.rollNo||s.roll||'',
            fatherName:s.fatherName||'',
            totalDue:parseFloat(s.totalDue||0), totalPaid:parseFloat(s.totalPaid||0) };
        }));
      }
      setAllStudentsLoading(false);
    }).catch(function(){ setAllStudentsLoading(false); });
  }, [api]);

  // ── Search ──
  async function doSearch(q) {
    if (!q || q.length < 2) { setResults([]); return; }
    setSearching(true);
    var r = await api.call('searchStudents', { q: q }).catch(function(e){ return {success:false,error:e?.message||'Network error'}; });
    if (r.success && r.data && r.data.length) {
      setResults(r.data);
    } else {
      // No results, or the backend call failed — never substitute demo students.
      setResults([]);
      if (!r.success) toast && toast(r.error || 'Search failed — check backend connection', 'error');
    }
    setSearching(false);
  }

  var searchTimeout = React.useRef(null);
  function onQueryChange(val) {
    setQuery(val);
    clearTimeout(searchTimeout.current);
    searchTimeout.current = setTimeout(function(){ doSearch(val); }, 300);
  }

  // ── Load profile ──
  async function openProfile(stu) {
    setView('profile');
    setProfileLoading(true);
    setProfile(null);
    var r = await api.call('getStudentProfile', { admissionNo: stu.admissionNo || stu.id }).catch(function(e){ return {success:false,error:e?.message||'Network error'}; });
    if (r.success && r.data && r.data.student) {
      setProfile(r.data);
    } else {
      // Never paper over a backend failure with mock profile data —
      // surface the error instead so misconfigurations get noticed.
      setProfile(null);
      toast && toast(r.error || 'Could not load student profile', 'error');
    }
    setProfileLoading(false);
    setActiveTab('ledger');
  }

  function backToSearch() { setView('search'); setProfile(null); }

  // ── Collect fee ──
  async function submitCollect() {
    if (!collectForm.amount || parseFloat(collectForm.amount) <= 0) { toast('Enter valid amount', 'error'); return; }
    if (collectForm.paymentMode === 'Cheque' && !collectForm.chequeNo) { toast('Enter cheque number', 'error'); return; }
    setCollecting(true);
    // M-4 fix: idempotency key prevents duplicate API calls on rapid double-click
    var idempotencyKey = (typeof crypto !== 'undefined' && crypto.randomUUID)
      ? crypto.randomUUID()
      : ('idem-' + Date.now() + '-' + Math.random().toString(36).slice(2));
    var payload = {
      admissionNo: profile.student.admissionNo || profile.student.id,
      amount: parseFloat(collectForm.amount),
      paymentMode: collectForm.paymentMode,
      chequeNo: collectForm.chequeNo,
      bankName: collectForm.bankName,
      note: collectForm.note,
      // FIX FE-12: use dynamic academic year from branding context
      session: branding?.academicYear || '2025-26',
      idempotencyKey: idempotencyKey
    };
    var r = await api.call('collectFee', payload).catch(function(e){ return {success:false,error:e?.message||'Network error'}; });

    // FIX FE-08: return early on failure — never show a fake receipt for a failed payment
    if (!r.success) {
      toast('Fee collection failed: ' + (r.message || r.error || 'Unknown error'), 'error');
      setCollecting(false);
      return;
    }

    var receiptNo = r.data && r.data.receiptNo ? r.data.receiptNo : ('RCP' + Date.now().toString().slice(-6));
    var collectedByName = (Session && Session.userId) ? Session.userId : (role || 'accountant');
    var newReceipt = {
      receiptNo: receiptNo,
      admissionNo: profile.student.admissionNo || profile.student.id,
      studentName: profile.student.name,
      fatherName: profile.student.fatherName,
      class: profile.student.class,
      section: profile.student.section,
      amount: parseFloat(collectForm.amount),
      paymentMode: collectForm.paymentMode,
      chequeNo: collectForm.chequeNo || '',
      bankName: collectForm.bankName || '',
      collectedBy: collectedByName,
      collectedAt: new Date().toLocaleString('en-IN'),
      monthsCovered: r.data && r.data.monthsCovered ? r.data.monthsCovered.join(', ') : 'Latest dues',
      notes: collectForm.note
    };

    // Capture the pre-payment running balance — this becomes "Previous Due"
    // on the School Copy. Must be read BEFORE the ledger is updated below.
    var previousDueBeforePayment = profile.summary.totalDue || 0;

    // Update profile locally — and, as we allocate this payment across due
    // ledger rows, record exactly which fee heads were paid and how much,
    // so the receipt shows a real itemized breakdown rather than a single
    // generic line. This mirrors how the backend should be allocating funds
    // (oldest/highest-priority dues first) and keeps the receipt accurate
    // even before the GAS backend returns its own itemization.
    var paid = parseFloat(collectForm.amount);
    var newLedger = profile.ledger ? [...profile.ledger] : [];
    var remaining = paid;
    var paidFeeHeads = [];
    for (var i = 0; i < newLedger.length; i++) {
      if (remaining <= 0) break;
      var due = parseFloat(newLedger[i].due || 0);
      if (due > 0) {
        var payThis = Math.min(remaining, due);
        newLedger[i] = { ...newLedger[i], paid: parseFloat(newLedger[i].paid||0) + payThis, due: due - payThis, status: due - payThis <= 0 ? 'paid' : 'partial' };
        paidFeeHeads.push({
          name: newLedger[i].feeTypeName || newLedger[i].feeType || newLedger[i].name || 'Fee',
          period: newLedger[i].monthYear || newLedger[i].month || newLedger[i].period || '—',
          amount: payThis
        });
        remaining -= payThis;
      }
    }
    // Any amount left over after clearing all known dues is recorded as an
    // advance line, so the receipt total still reconciles to amount paid.
    if (remaining > 0.01) {
      paidFeeHeads.push({ name: 'Advance Payment', period: branding?.academicYear || '—', amount: remaining });
    }
    newReceipt.feeHeads = paidFeeHeads;
    newReceipt.previousDue = previousDueBeforePayment;

    var newTxns = [{ id: 'T_NEW_' + Date.now(), receiptNo: receiptNo, amount: parseFloat(collectForm.amount), paymentMode: collectForm.paymentMode, collectedBy: collectedByName, collectedAt: new Date().toLocaleString('en-IN'), note: collectForm.note }, ...(profile.transactions || [])];
    var newDue = Math.max(0, previousDueBeforePayment - parseFloat(collectForm.amount));
    setProfile({ ...profile, ledger: newLedger, transactions: newTxns, summary: { ...profile.summary, totalPaid: (profile.summary.totalPaid||0) + parseFloat(collectForm.amount), totalDue: newDue } });

    setCollectModal(false);
    setReceiptModal(newReceipt);
    setCollectForm({ amount: '', paymentMode: 'Cash', chequeNo: '', bankName: '', note: '' });
    // M-4 fix: setCollecting(false) now after all state updates — prevents double-click gap where
    // the button re-enables before the receipt modal has appeared (old code set it false too early).
    setCollecting(false);
    toast('✅ ₹' + parseFloat(collectForm.amount).toLocaleString('en-IN') + ' collected! Receipt: ' + receiptNo, 'success');
  }

  // ── Render: Search view ──
  if (view === 'search') {
    return React.createElement('div', null,
      React.createElement('div', { className:'page-hdr', style:{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:20, flexWrap:'wrap', gap:10 } },
        React.createElement('div', null,
          React.createElement('h2', { style:{ fontSize:20, fontWeight:800 } }, '💰 Fee Collection'),
          React.createElement('div', { style:{ fontSize:12, color:'#6b7280', marginTop:2 } }, 'Search a student by name, admission no, class, roll or phone')
        )
      ),
      // Search bar
      React.createElement('div', { style:{ position:'relative', marginBottom:20 } },
        React.createElement('input', {
          className:'form-input',
          style:{ fontSize:15, padding:'12px 44px 12px 16px', borderRadius:10 },
          placeholder:'🔍  Search student — name, ADM no, class-section, roll no, phone…',
          value: query,
          autoFocus: true,
          onChange: function(e){ onQueryChange(e.target.value); }
        }),
        searching && React.createElement('div', { style:{ position:'absolute', right:14, top:'50%', transform:'translateY(-50%)', fontSize:13, color:'#6b7280' } }, '⏳')
      ),
      // Results
      query.length >= 2 && React.createElement('div', null,
        results.length === 0 && !searching && React.createElement('div', { className:'card', style:{ padding:40, textAlign:'center', color:'#9ca3af' } },
          React.createElement('div', { style:{ fontSize:32, marginBottom:8 } }, '🔍'),
          React.createElement('div', { style:{ fontSize:14, fontWeight:600 } }, 'No students found'),
          React.createElement('div', { style:{ fontSize:12, marginTop:4 } }, 'Try searching by name, admission no, or class')
        ),
        results.length > 0 && React.createElement('div', { style:{ display:'flex', flexDirection:'column', gap:10 } },
          React.createElement('div', { style:{ fontSize:12, color:'#6b7280', marginBottom:4 } }, results.length + ' student(s) found'),
          results.map(function(stu) {
            var hasDue = stu.totalDue > 0;
            return React.createElement('div', { key: stu.id, className:'card', style:{ padding:'14px 18px', cursor:'pointer', transition:'all .15s', borderLeft: '4px solid ' + (hasDue ? '#dc2626' : '#16a34a') }, onClick: function(){ openProfile(stu); } },
              React.createElement('div', { style:{ display:'flex', justifyContent:'space-between', alignItems:'center', flexWrap:'wrap', gap:10 } },
                React.createElement('div', { style:{ display:'flex', gap:14, alignItems:'center' } },
                  React.createElement('div', { style:{ width:42, height:42, borderRadius:'50%', background:'var(--primary)', color:'#fff', display:'flex', alignItems:'center', justifyContent:'center', fontWeight:800, fontSize:18, flexShrink:0 } }, stu.name.charAt(0)),
                  React.createElement('div', null,
                    React.createElement('div', { style:{ fontWeight:800, fontSize:14 } }, stu.name),
                    React.createElement('div', { style:{ fontSize:12, color:'#6b7280', marginTop:2 } },
                      React.createElement('span', { className:'badge badge-blue' }, 'Class ' + stu.class + (stu.section?'-'+stu.section:'')),
                      React.createElement('span', { style:{ margin:'0 6px' } }, '·'),
                      'Roll ' + stu.roll,
                      React.createElement('span', { style:{ margin:'0 6px' } }, '·'),
                      stu.admissionNo,
                      React.createElement('span', { style:{ margin:'0 6px' } }, '·'),
                      stu.fatherName
                    )
                  )
                ),
                React.createElement('div', { style:{ textAlign:'right', flexShrink:0 } },
                  hasDue
                    ? React.createElement('div', null,
                        React.createElement('div', { style:{ fontSize:18, fontWeight:800, color:'#dc2626' } }, '₹' + (stu.totalDue||0).toLocaleString('en-IN')),
                        React.createElement('div', { style:{ fontSize:10, color:'#9ca3af' } }, 'DUE')
                      )
                    : React.createElement('div', null,
                        React.createElement('span', { className:'badge badge-green' }, '✅ Clear'),
                        stu.totalAdvance > 0 && React.createElement('div', { style:{ fontSize:11, color:'#16a34a', marginTop:2 } }, 'Advance: ₹' + stu.totalAdvance)
                      ),
                  React.createElement('div', { style:{ fontSize:11, color:'#9ca3af', marginTop:4 } }, 'Paid: ₹' + (stu.totalPaid||0).toLocaleString('en-IN'))
                )
              )
            );
          })
        )
      ),
      // Browse tabs: pending dues | all students
      !query && React.createElement('div', null,
        React.createElement('div', { style:{ display:'flex', gap:8, marginBottom:14 } },
          React.createElement('button', {
            onClick: function(){ setBrowseTab('pending'); },
            style:{ padding:'6px 16px', borderRadius:8, border:'none', cursor:'pointer',
              background: browseTab==='pending' ? 'var(--primary)' : '#f3f4f6',
              color: browseTab==='pending' ? '#fff' : '#374151', fontWeight:700, fontSize:13 }
          }, '⚠️ Dues (' + quickList.length + ')'),
          React.createElement('button', {
            onClick: function(){ setBrowseTab('all'); },
            style:{ padding:'6px 16px', borderRadius:8, border:'none', cursor:'pointer',
              background: browseTab==='all' ? 'var(--primary)' : '#f3f4f6',
              color: browseTab==='all' ? '#fff' : '#374151', fontWeight:700, fontSize:13 }
          }, 'All Students (' + allStudents.length + ')')
        ),
        browseTab === 'pending' && React.createElement('div', { style:{ display:'flex', flexDirection:'column', gap:8 } },
          quickList.length === 0 && React.createElement('div', { style:{ textAlign:'center', padding:32, color:'#16a34a', fontWeight:600 } },
            React.createElement('div', { style:{ fontSize:32, marginBottom:8 } }, '✅'),
            React.createElement('div', null, 'No pending dues'),
            React.createElement('div', { style:{ fontSize:12, color:'#9ca3af', marginTop:4 } }, 'Switch to All Students to collect fee for any student')
          ),
          quickList.slice((pendingPage-1)*FEE_PAGE_SIZE, pendingPage*FEE_PAGE_SIZE).map(function(stu) {
            return React.createElement('div', { key: stu.admissionNo||stu.id, className:'card', style:{ padding:'12px 16px', cursor:'pointer', borderLeft:'4px solid #dc2626' }, onClick:function(){ openProfile(stu); } },
              React.createElement('div', { style:{ display:'flex', justifyContent:'space-between', alignItems:'center', flexWrap:'wrap', gap:8 } },
                React.createElement('div', { style:{ display:'flex', gap:10, alignItems:'center' } },
                  React.createElement('div', { style:{ width:36, height:36, borderRadius:'50%', background:'#fef2f2', border:'2px solid #fca5a5', color:'#dc2626', display:'flex', alignItems:'center', justifyContent:'center', fontWeight:800, fontSize:15 } }, (stu.name||'?').charAt(0)),
                  React.createElement('div', null,
                    React.createElement('div', { style:{ fontWeight:700, fontSize:13 } }, stu.name),
                    React.createElement('div', { style:{ fontSize:11, color:'#6b7280' } }, 'Class ' + stu.class + (stu.section?'-'+stu.section:'') + ' · ' + (stu.admissionNo||stu.id))
                  )
                ),
                React.createElement('div', { style:{ textAlign:'right' } },
                  React.createElement('div', { style:{ fontWeight:800, color:'#dc2626', fontSize:15 } }, '₹' + (stu.totalDue||0).toLocaleString('en-IN') + ' due'),
                  React.createElement('div', { style:{ fontSize:10, color:'#9ca3af' } }, 'tap to open')
                )
              )
            );
          }),
          React.createElement(Pagination, {
            page: pendingPage,
            totalPages: Math.max(1, Math.ceil(quickList.length / FEE_PAGE_SIZE)),
            total: quickList.length,
            pageSize: FEE_PAGE_SIZE,
            onPageChange: setPendingPage,
            itemLabel: 'defaulters'
          })
        ),
        browseTab === 'all' && React.createElement('div', null,
          React.createElement('div', { style:{ marginBottom:12, display:'flex', gap:10, alignItems:'center' } },
            React.createElement('select', {
              className:'form-input', style:{ maxWidth:200, fontSize:13 },
              value: browseClass, onChange: function(e){ setBrowseClass(e.target.value); }
            },
              React.createElement('option', { value:'' }, 'All Classes'),
              ['LKG','UKG','1','2','3','4','5','6','7','8','9','10','11','12'].map(function(c){
                return React.createElement('option', { key:c, value:c }, 'Class ' + c);
              })
            ),
            allStudentsLoading && React.createElement('span', { style:{ fontSize:12, color:'#9ca3af' } }, 'Loading...')
          ),
          React.createElement('div', { style:{ display:'flex', flexDirection:'column', gap:8 } },
            (function(){
              var filtered = browseClass ? allStudents.filter(function(s){ return String(s.class) === browseClass; }) : allStudents;
              if (allStudentsLoading) return React.createElement('div', { style:{ padding:32, textAlign:'center' } }, 'Loading...');
              if (!filtered.length) return React.createElement('div', { style:{ textAlign:'center', padding:32, color:'#9ca3af' } },
                React.createElement('div', { style:{ fontWeight:600 } }, browseClass ? 'No students in Class '+browseClass : 'No students in system'),
                React.createElement('div', { style:{ fontSize:12, marginTop:4 } }, 'Add students in the Students module first')
              );
              var fTotal = filtered.length;
              var fPages = Math.max(1, Math.ceil(fTotal / FEE_PAGE_SIZE));
              var fPaged = filtered.slice((feePage-1)*FEE_PAGE_SIZE, feePage*FEE_PAGE_SIZE);
              return React.createElement('div', null,
                fPaged.map(function(stu) {
                var hasDue = stu.totalDue > 0;
                return React.createElement('div', { key: stu.admissionNo||stu.id, className:'card', style:{ padding:'12px 16px', cursor:'pointer', borderLeft:'4px solid '+(hasDue?'#dc2626':'#16a34a') }, onClick:function(){ openProfile(stu); } },
                  React.createElement('div', { style:{ display:'flex', justifyContent:'space-between', alignItems:'center', flexWrap:'wrap', gap:8 } },
                    React.createElement('div', { style:{ display:'flex', gap:10, alignItems:'center' } },
                      React.createElement('div', { style:{ width:36, height:36, borderRadius:'50%', background:hasDue?'#fef2f2':'#f0fdf4', border:'2px solid '+(hasDue?'#fca5a5':'#86efac'), color:hasDue?'#dc2626':'#16a34a', display:'flex', alignItems:'center', justifyContent:'center', fontWeight:800, fontSize:15 } }, (stu.name||'?').charAt(0)),
                      React.createElement('div', null,
                        React.createElement('div', { style:{ fontWeight:700, fontSize:13 } }, stu.name),
                        React.createElement('div', { style:{ fontSize:11, color:'#6b7280' } }, 'Class ' + stu.class + (stu.section?'-'+stu.section:'') + ' · Roll ' + stu.roll + ' · ' + (stu.admissionNo||stu.id))
                      )
                    ),
                    React.createElement('div', { style:{ textAlign:'right' } },
                      hasDue
                        ? React.createElement('div', { style:{ fontWeight:800, color:'#dc2626', fontSize:14 } }, '₹' + (stu.totalDue||0).toLocaleString('en-IN') + ' due')
                        : React.createElement('span', { className:'badge badge-green' }, '✅ Clear'),
                      React.createElement('div', { style:{ fontSize:10, color:'#9ca3af', marginTop:2 } }, 'tap to collect fee')
                    )
                  )
                );
              }),
              React.createElement(Pagination, {
                page: feePage, totalPages: fPages, total: fTotal,
                pageSize: FEE_PAGE_SIZE, onPageChange: function(p){ setFeePage(p); }, itemLabel: 'students'
              })
              ); // wrapper div close
            })()
          )
        )
      )
    );
  }

  // ── Render: Profile view ──
  if (profileLoading) {
    return React.createElement('div', null,
      React.createElement('button', { className:'btn btn-outline btn-sm', onClick:backToSearch, style:{ marginBottom:16 } }, '← Back to Search'),
      React.createElement('div', { style:{ textAlign:'center', padding:60 } }, React.createElement(Spinner, null))
    );
  }

  if (!profile) return React.createElement('div', null, React.createElement('button', { className:'btn btn-outline', onClick:backToSearch }, '← Back'));

  var stu = profile.student;
  var summary = profile.summary || {};
  var ledger = profile.ledger || [];
  var transactions = profile.transactions || [];
  var hasDue = (summary.totalDue || 0) > 0;

  return React.createElement('div', null,
    // Header row
    React.createElement('div', { style:{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:16, flexWrap:'wrap', gap:10 } },
      React.createElement('button', { className:'btn btn-outline btn-sm', onClick:backToSearch }, '← Back to Search'),
      (role === 'accountant' || role === 'admin') && React.createElement('button', {
        className:'btn btn-primary',
        onClick:function(){ setCollectForm({ amount: String(summary.totalDue || ''), paymentMode:'Cash', chequeNo:'', bankName:'', note:'' }); setCollectModal(true); },
        style:{ fontSize:15, fontWeight:800, padding:'10px 24px' }
      }, '💰 Collect Fee' + (hasDue ? ' — ₹' + (summary.totalDue||0).toLocaleString('en-IN') + ' Due' : ''))
    ),

    // Student card
    React.createElement('div', { className:'card', style:{ padding:'16px 18px', marginBottom:16, background:'linear-gradient(135deg,#eff6ff,#f0fdf4)' } },
      React.createElement('div', { style:{ display:'flex', gap:16, flexWrap:'wrap' } },
        React.createElement('div', { style:{ width:56, height:56, borderRadius:'50%', background:'var(--primary)', color:'#fff', display:'flex', alignItems:'center', justifyContent:'center', fontWeight:800, fontSize:24, flexShrink:0 } }, stu.name.charAt(0)),
        React.createElement('div', { style:{ flex:1 } },
          React.createElement('div', { style:{ fontWeight:800, fontSize:17 } }, stu.name),
          React.createElement('div', { style:{ fontSize:12, color:'#6b7280', marginTop:3, display:'flex', gap:10, flexWrap:'wrap' } },
            React.createElement('span', null, '🎓 Class ' + stu.class + (stu.section?'-'+stu.section:'') + ' · Roll ' + (stu.roll||'—')),
            React.createElement('span', null, '📋 ' + (stu.admissionNo||stu.id)),
            React.createElement('span', null, '👤 ' + (stu.fatherName||'—')),
            React.createElement('span', null, '📱 ' + (stu.mobile||'—')),
            profile.transport && React.createElement('span', { style:{ color:'#1d4ed8', fontWeight:600 } }, '🚌 ' + profile.transport.routeName)
          )
        ),
        React.createElement('div', { style:{ display:'flex', gap:12, flexWrap:'wrap' } },
          [
            { l:'Total Charged', v:'₹'+(summary.totalCharged||0).toLocaleString('en-IN'), c:'#374151' },
            { l:'Total Paid',    v:'₹'+(summary.totalPaid||0).toLocaleString('en-IN'),    c:'#16a34a' },
            { l:'Balance Due',  v:'₹'+(summary.totalDue||0).toLocaleString('en-IN'),     c: hasDue?'#dc2626':'#16a34a' },
            (summary.totalAdvance||0)>0 && { l:'Advance',    v:'₹'+(summary.totalAdvance||0).toLocaleString('en-IN'), c:'#7c3aed' },
          ].filter(Boolean).map(function(st) {
            return React.createElement('div', { key:st.l, style:{ textAlign:'center', minWidth:90 } },
              React.createElement('div', { style:{ fontSize:16, fontWeight:800, color:st.c } }, st.v),
              React.createElement('div', { style:{ fontSize:10, color:'#9ca3af', marginTop:2 } }, st.l)
            );
          })
        )
      )
    ),

    // Tabs
    React.createElement('div', { className:'tab-bar', style:{ display:'flex', gap:6, marginBottom:16, flexWrap:'wrap' } },
      [['ledger','📊 Fee Ledger'],['transactions','🧾 Transactions'],['discounts','🎫 Discounts']].map(function(t) {
        return React.createElement('button', { key:t[0], onClick:function(){ setActiveTab(t[0]); },
          style:{ padding:'6px 16px', borderRadius:8, border:'1.5px solid', fontSize:13, cursor:'pointer', fontWeight:600,
            background: activeTab===t[0]?'var(--primary)':'#fff', color:activeTab===t[0]?'#fff':'#374151', borderColor:activeTab===t[0]?'var(--primary)':'#d1d5db' }
        }, t[1]);
      })
    ),

    // ── LEDGER TAB ──
    activeTab === 'ledger' && React.createElement('div', { className:'card' },
      React.createElement('div', { style:{ overflowX:'auto' } },
        React.createElement('table', { className:'table' },
          React.createElement('thead', null, React.createElement('tr', null,
            ['Month','Fee Type','Charged','Paid','Due','Status','Action'].map(function(h){ return React.createElement('th',{key:h},h); })
          )),
          React.createElement('tbody', null,
            ledger.length === 0 && React.createElement('tr', null, React.createElement('td', { colSpan:7, style:{ textAlign:'center', padding:30, color:'#9ca3af' } }, 'No ledger entries')),
            ledger.map(function(row) {
              var due = parseFloat(row.due||0);
              var STATUS = { paid:{cls:'badge-green',label:'✅ Paid'}, partial:{cls:'badge-gold',label:'⚡ Partial'}, unpaid:{cls:'badge-red',label:'❌ Unpaid'} };
              var sm = STATUS[row.status] || STATUS.unpaid;
              return React.createElement('tr', { key:row.id, style:{ background: due>0?'#fff8f8':'#fff' } },
                React.createElement('td', { style:{ whiteSpace:'nowrap' } }, row.monthYear || row.month),
                React.createElement('td', { style:{ fontWeight:600 } }, row.feeTypeName),
                React.createElement('td', null, '₹' + parseFloat(row.charged||0).toLocaleString('en-IN')),
                React.createElement('td', { style:{ color:'#16a34a', fontWeight:600 } }, '₹' + parseFloat(row.paid||0).toLocaleString('en-IN')),
                React.createElement('td', { style:{ color: due>0?'#dc2626':'#9ca3af', fontWeight: due>0?700:400 } }, due>0?'₹'+due.toLocaleString('en-IN'):'—'),
                React.createElement('td', null, React.createElement('span', { className:'badge '+sm.cls }, sm.label)),
                React.createElement('td', null,
                  due > 0 && (role==='accountant'||role==='admin') && React.createElement('button', {
                    className:'btn btn-xs',
                    style:{ background:'#16a34a', color:'#fff', border:'none', padding:'3px 10px', borderRadius:6, cursor:'pointer', fontWeight:700 },
                    onClick:function(){ setCollectForm({ amount:String(due), paymentMode:'Cash', chequeNo:'', bankName:'', note:row.feeTypeName + ' — ' + row.monthYear }); setCollectModal(true); }
                  }, 'Collect ₹' + due.toLocaleString('en-IN'))
                )
              );
            }),
            // Total row
            ledger.length > 0 && React.createElement('tr', { style:{ background:'#f8fafc', fontWeight:700 } },
              React.createElement('td', { colSpan:2 }, 'TOTAL'),
              React.createElement('td', null, '₹' + ledger.reduce(function(s,r){ return s+parseFloat(r.charged||0); },0).toLocaleString('en-IN')),
              React.createElement('td', { style:{ color:'#16a34a' } }, '₹' + ledger.reduce(function(s,r){ return s+parseFloat(r.paid||0); },0).toLocaleString('en-IN')),
              React.createElement('td', { style:{ color:'#dc2626' } }, '₹' + ledger.reduce(function(s,r){ return s+parseFloat(r.due||0); },0).toLocaleString('en-IN')),
              React.createElement('td', null), React.createElement('td', null)
            )
          )
        )
      )
    ),

    // ── TRANSACTIONS TAB ──
    activeTab === 'transactions' && React.createElement('div', null,
      React.createElement('div', { className:'card' },
        React.createElement('div', { style:{ overflowX:'auto' } },
          React.createElement('table', { className:'table' },
            React.createElement('thead', null, React.createElement('tr', null,
              ['Receipt No','Amount','Mode','Collected By','Date & Time','Note','Print'].map(function(h){ return React.createElement('th',{key:h},h); })
            )),
            React.createElement('tbody', null,
              transactions.length === 0 && React.createElement('tr', null, React.createElement('td', { colSpan:7, style:{ textAlign:'center', padding:30, color:'#9ca3af' } }, 'No transactions yet')),
              transactions.map(function(txn) {
                return React.createElement('tr', { key:txn.id },
                  React.createElement('td', { style:{ fontFamily:'monospace', fontSize:11, fontWeight:700 } }, txn.receiptNo),
                  React.createElement('td', { style:{ fontWeight:800, color:'#16a34a', fontSize:15 } }, '₹' + parseFloat(txn.amount||0).toLocaleString('en-IN')),
                  React.createElement('td', null, React.createElement('span', { className:'badge badge-blue' }, txn.paymentMode)),
                  React.createElement('td', { style:{ fontSize:12 } }, txn.collectedBy),
                  React.createElement('td', { style:{ fontSize:11, color:'#6b7280', whiteSpace:'nowrap' } }, txn.collectedAt),
                  React.createElement('td', { style:{ fontSize:12, color:'#9ca3af' } }, txn.note || '—'),
                  React.createElement('td', null,
                    React.createElement('button', {
                      className:'btn btn-xs',
                      style:{ background:'#eff6ff', color:'#1d4ed8', border:'1px solid #bfdbfe', cursor:'pointer' },
                      onClick:function(){
                        printCombinedReceipt({
                          receipt: {
                            receiptNo: txn.receiptNo,
                            admissionNo: stu.admissionNo || stu.id,
                            amount: txn.amount,
                            paymentMode: txn.paymentMode,
                            collectedBy: txn.collectedBy,
                            collectedAt: txn.collectedAt,
                            monthsCovered: txn.monthsCovered || txn.note || '—',
                            note: txn.note || '',
                            isReprinted: true
                          },
                          student: stu,
                          summary: summary,
                          feeHeads: txn.feeHeads || [],
                          branding: branding,
                          generatedBy: (Session && Session.userId) || role
                        }, api);
                      }
                    }, '🖨️ Print')
                  )
                );
              })
            )
          )
        )
      )
    ),

    // ── DISCOUNTS TAB ──
    activeTab === 'discounts' && React.createElement('div', null,
      React.createElement('div', { style:{ background:'#eff6ff', borderRadius:8, padding:'10px 14px', fontSize:13, color:'#1d4ed8', marginBottom:12 } },
        '🎫 Discounts applied to this student\'s fee account. Manage all discounts from the Fee Discounts module.'
      ),
      React.createElement('div', { className:'card' },
        React.createElement('table', { className:'table' },
          React.createElement('thead', null, React.createElement('tr', null,
            ['Discount Type','Value','Effective','Expiry','Remarks','Status'].map(function(h){ return React.createElement('th',{key:h},h); })
          )),
          React.createElement('tbody', null,
            React.createElement('tr', null, React.createElement('td', { colSpan:6, style:{ textAlign:'center', padding:30, color:'#9ca3af' } }, 'No discounts applied. Use Fee Discounts module to add.'))
          )
        )
      )
    ),

    // ── COLLECT FEE MODAL ──
    collectModal && React.createElement('div', { className:'modal-bg', onClick:function(){ setCollectModal(false); } },
      React.createElement('div', { className:'modal-box', style:{ maxWidth:480 }, onClick:function(e){ e.stopPropagation(); } },
        React.createElement('div', { style:{ display:'flex', justifyContent:'space-between', marginBottom:20 } },
          React.createElement('h3', { style:{ fontWeight:800, fontSize:17 } }, '💰 Collect Fee'),
          React.createElement('button', { onClick:function(){ setCollectModal(false); }, style:{ background:'none', border:'none', fontSize:22, cursor:'pointer', color:'#6b7280' } }, '×')
        ),
        // Student info banner
        React.createElement('div', { style:{ background:'linear-gradient(135deg,var(--primary),#0891b2)', borderRadius:10, padding:'12px 16px', marginBottom:16, color:'#fff' } },
          React.createElement('div', { style:{ fontWeight:800, fontSize:15 } }, stu.name),
          React.createElement('div', { style:{ fontSize:12, opacity:.8, marginTop:2 } }, 'Class ' + stu.class + (stu.section?'-'+stu.section:'') + ' · ' + (stu.admissionNo||stu.id)),
          React.createElement('div', { style:{ display:'flex', gap:16, marginTop:10 } },
            React.createElement('div', null,
              React.createElement('div', { style:{ fontSize:18, fontWeight:800 } }, '₹' + (summary.totalDue||0).toLocaleString('en-IN')),
              React.createElement('div', { style:{ fontSize:10, opacity:.7 } }, 'Total Due')
            ),
            React.createElement('div', null,
              React.createElement('div', { style:{ fontSize:18, fontWeight:800 } }, '₹' + (summary.totalPaid||0).toLocaleString('en-IN')),
              React.createElement('div', { style:{ fontSize:10, opacity:.7 } }, 'Paid So Far')
            )
          )
        ),
        // Form
        React.createElement('div', { className:'form-group' },
          React.createElement('label', { className:'form-label' }, 'Amount to Collect (₹) *'),
          React.createElement('input', { type:'number', className:'form-input', style:{ fontSize:20, fontWeight:700 }, value:collectForm.amount, onChange:function(e){ setCollectForm(function(p){ return {...p, amount:e.target.value}; }) }, min:'1' })
        ),
        React.createElement('div', { className:'form-group' },
          React.createElement('label', { className:'form-label' }, 'Payment Mode *'),
          React.createElement('select', { className:'form-select', value:collectForm.paymentMode, onChange:function(e){ setCollectForm(function(p){ return {...p, paymentMode:e.target.value}; }); } },
            ['Cash','Online/UPI','Cheque','DD','Bank Transfer','NEFT/RTGS'].map(function(m){ return React.createElement('option',{key:m},m); })
          )
        ),
        collectForm.paymentMode === 'Cheque' || collectForm.paymentMode === 'DD' ? React.createElement('div', { className:'form-grid-2', style:{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10 } },
          React.createElement('div', { className:'form-group' },
            React.createElement('label', { className:'form-label' }, 'Cheque/DD No *'),
            React.createElement('input', { className:'form-input', value:collectForm.chequeNo, onChange:function(e){ setCollectForm(function(p){ return {...p, chequeNo:e.target.value}; }); }, placeholder:'Instrument number' })
          ),
          React.createElement('div', { className:'form-group' },
            React.createElement('label', { className:'form-label' }, 'Bank Name'),
            React.createElement('input', { className:'form-input', value:collectForm.bankName, onChange:function(e){ setCollectForm(function(p){ return {...p, bankName:e.target.value}; }); }, placeholder:'Issuing bank' })
          )
        ) : null,
        React.createElement('div', { className:'form-group' },
          React.createElement('label', { className:'form-label' }, 'Note / Remark'),
          React.createElement('input', { className:'form-input', value:collectForm.note, onChange:function(e){ setCollectForm(function(p){ return {...p, note:e.target.value}; }); }, placeholder:'Optional: months, purpose…' })
        ),
        React.createElement('div', { style:{ display:'flex', gap:10, marginTop:20 } },
          React.createElement('button', { className:'btn btn-primary w-full', style:{ fontSize:15, padding:12, fontWeight:800 }, onClick:submitCollect, disabled:collecting }, collecting ? '⏳ Processing…' : '✅ Collect ₹' + (parseFloat(collectForm.amount||0)).toLocaleString('en-IN')),
          React.createElement('button', { className:'btn btn-outline', onClick:function(){ setCollectModal(false); } }, 'Cancel')
        )
      )
    ),

    // ── RECEIPT MODAL ──
    receiptModal && React.createElement('div', { className:'modal-bg', onClick:function(){ setReceiptModal(null); } },
      React.createElement('div', { className:'modal-box', style:{ maxWidth:420 }, onClick:function(e){ e.stopPropagation(); } },
        React.createElement('div', { style:{ textAlign:'center', marginBottom:20 } },
          React.createElement('div', { style:{ fontSize:48 } }, '🧾'),
          React.createElement('h3', { style:{ fontWeight:800, fontSize:18 } }, 'Payment Collected!'),
          React.createElement('div', { style:{ fontSize:13, color:'#6b7280', marginTop:4 } }, 'Receipt: ' + receiptModal.receiptNo)
        ),
        React.createElement('div', { style:{ background:'#f0fdf4', border:'2px solid #86efac', borderRadius:12, padding:16, marginBottom:16, textAlign:'center' } },
          React.createElement('div', { style:{ fontSize:32, fontWeight:800, color:'#16a34a' } }, '₹' + parseFloat(receiptModal.amount).toLocaleString('en-IN')),
          React.createElement('div', { style:{ fontSize:12, color:'#6b7280', marginTop:4 } }, receiptModal.paymentMode + ' · ' + receiptModal.collectedAt)
        ),
        [['Student', receiptModal.studentName], ['Class', receiptModal.class + (receiptModal.section?'-'+receiptModal.section:'')], ['Mode', receiptModal.paymentMode], ['Note', receiptModal.notes||'—']].map(function(row) {
          return React.createElement('div', { key:row[0], style:{ display:'flex', justifyContent:'space-between', padding:'6px 0', borderBottom:'1px solid #f3f4f6', fontSize:13 } },
            React.createElement('span', { style:{ color:'#6b7280' } }, row[0]),
            React.createElement('span', { style:{ fontWeight:600 } }, row[1])
          );
        }),
        React.createElement('div', { style:{ display:'flex', gap:10, marginTop:20 } },
          React.createElement('button', { className:'btn btn-primary w-full', onClick:function(){
            printCombinedReceipt({
              receipt: receiptModal,
              student: profile.student,
              summary: { totalDue: receiptModal.previousDue != null ? receiptModal.previousDue : summary.totalDue, totalAdvance: summary.totalAdvance },
              feeHeads: receiptModal.feeHeads || [],
              branding: branding,
              generatedBy: (Session && Session.userId) || role
            }, api);
          } }, '🖨️ Print Receipt (Student + School Copy)'),
          React.createElement('button', { className:'btn btn-outline w-full', onClick:function(){ setReceiptModal(null); } }, '✓ Done')
        )
      )
    )
  ,
    installStudent && React.createElement(InstallmentPlanModal, {
      student: installStudent,
      onClose: () => setInstallStudent(null),
      toast: toast,
    }));
}