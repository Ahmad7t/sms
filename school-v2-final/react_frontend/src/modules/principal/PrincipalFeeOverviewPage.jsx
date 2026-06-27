// modules/principal/PrincipalFeeOverviewPage.jsx
// School ERP — Auto-split from VMPS_ERP_v3_2_Production.html
// FIX: esc() was wrapping entire HTML blocks (tab buttons, table rows, stat
// cards) throughout this file, causing raw HTML/CSS text to render instead
// of working UI. esc() now only wraps individual data values.

import React from 'react';
import { U, api, toast } from '../../utils/globals.js';

function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}

const TAB_LABELS = { overview:'💰 Overview', pending:'⏳ Pending', ledger:'📋 Ledger', receipts:'🧾 Receipts', feetypes:'🏷️ Fee Types', classfee:'🏫 Class Config' };
const TABS = ['overview','pending','ledger','receipts','feetypes','classfee'];

export const PrincipalFeeOverviewPage = {
  async load() {
    const pc = document.getElementById('pageContent');
    if (!pc) return;
    pc.innerHTML = `
      <div style="margin-bottom:16px">
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          ${TABS.map(t =>
            `<button class="btn btn-sm" id="fov_tab_${esc(t)}" onclick="PrincipalFeeOverviewPage.switchTab('${esc(t)}')"
              style="${t==='overview' ? 'background:#1a56db;color:#fff;' : ''}">
              ${esc(TAB_LABELS[t])}
            </button>`).join('')}
        </div>
      </div>
      <div id="fov_content">${U.spinner()}</div>`;
    await PrincipalFeeOverviewPage.switchTab('overview');
  },

  async switchTab(tab) {
    TABS.forEach(t => {
      const btn = U.el('fov_tab_' + t);
      if (btn) btn.style.cssText = t === tab ? 'background:#1a56db;color:#fff;' : '';
    });
    const box = U.el('fov_content');
    if (!box) return;
    box.innerHTML = U.spinner();

    if (tab === 'overview') {
      const [daily, monthly, pending] = await Promise.all([
        api.call('getDailyCollection', { date: new Date().toISOString().split('T')[0] }).catch(e=>({success:false,error:e?.message})),
        api.call('getMonthlyCollection', { year: new Date().getFullYear(), month: new Date().getMonth()+1 }).catch(e=>({success:false,error:e?.message})),
        api.call('getPendingFees', {}).catch(e=>({success:false,error:e?.message}))
      ]);
      const dc = daily?.success ? (daily.data || {}) : {};
      const mc = monthly?.success ? (monthly.data || {}) : {};
      const stats = [
        { l:"Today's Collection", v:U.fmt(dc.total||0), c:'#16a34a', i:'💰' },
        { l:'Month Collection',   v:U.fmt(mc.total||0), c:'#1d4ed8', i:'📅' },
        { l:'Total Receipts Today', v:String(dc.count||0), c:'#7c3aed', i:'🧾' },
        { l:'Pending (Overall)',  v:U.fmt(pending?.data?.grandTotal||0), c:'#dc2626', i:'⚠️' },
      ];
      box.innerHTML = `
        <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:14px;margin-bottom:20px">
          ${stats.map(s=>`<div class="stat-card">
            <div style="font-size:22px">${esc(s.i)}</div>
            <div style="font-size:20px;font-weight:800;color:${esc(s.c)};margin-top:4px">${esc(s.v)}</div>
            <div style="font-size:11px;color:#6b7280;margin-top:2px">${esc(s.l)}</div>
          </div>`).join('')}
        </div>
        <div class="alert alert-info" style="font-size:13px">
          ℹ️ As Principal, you have <strong>view-only</strong> access to fee data. To collect fees or make changes, the accountant must do so.
          You can approve Fee Discount requests, payment corrections, and refunds from the <strong>Approval Center</strong>.
        </div>`;

    } else if (tab === 'pending') {
      const r = await api.call('getPendingFees', {}).catch(e=>({success:false,error:e?.message||'Network error'}));
      if (!r?.success) { box.innerHTML = `<div class="alert alert-error">${esc(r?.error)}</div>`; return; }
      const rows = r.data?.rows || r.data?.students || [];
      if (!rows.length) { box.innerHTML = '<div class="alert alert-success">No pending fees! 🎉</div>'; return; }
      box.innerHTML = `
        <div style="margin-bottom:10px;display:flex;justify-content:space-between;align-items:center">
          <span style="font-size:13px;color:#6b7280">${esc(rows.length)} students with pending fees</span>
          <button class="btn btn-sm" onclick='U.exportCSV(${JSON.stringify(JSON.stringify(rows))},"pending_fees.csv")'>📥 Export</button>
        </div>
        <div class="card"><table class="tbl">
          <thead><tr><th>Adm No</th><th>Name</th><th>Class</th><th>Fee Type</th><th>Due</th><th>Paid</th><th>Balance</th></tr></thead>
          <tbody>${rows.map(row=>`<tr>
            <td>${esc(row.admissionNo||'')}</td><td><strong>${esc(row.studentName||row.name||'')}</strong></td>
            <td>${esc(row.class||'')}</td><td>${esc(row.feeType||'')}</td>
            <td>${esc(U.fmt(row.charged))}</td><td>${esc(U.fmt(row.paid))}</td>
            <td style="color:#dc2626;font-weight:700">${esc(U.fmt(row.balance ?? row.due))}</td>
          </tr>`).join('')}</tbody>
        </table></div>`;

    } else if (tab === 'ledger') {
      box.innerHTML = `
        <div class="card">
          <div class="card-hdr">📋 Fee Ledger — Student Search</div>
          <div style="padding:16px">
            <div style="display:flex;gap:8px;margin-bottom:16px">
              <input class="fi" id="fov_led_q" placeholder="Enter Admission No…" style="flex:1"/>
              <button class="btn btn-primary btn-sm" onclick="PrincipalFeeOverviewPage.loadLedger()">Search</button>
            </div>
            <div id="fov_led_result"></div>
          </div>
        </div>`;

    } else if (tab === 'receipts') {
      const today = new Date().toISOString().split('T')[0];
      box.innerHTML = `
        <div class="card">
          <div class="card-hdr">🧾 Receipts — View Only</div>
          <div style="padding:16px">
            <div style="display:flex;gap:8px;margin-bottom:16px">
              <input class="fi" id="fov_rdate" type="date" value="${esc(today)}" style="width:160px"/>
              <button class="btn btn-primary btn-sm" onclick="PrincipalFeeOverviewPage.loadReceipts()">Load</button>
            </div>
            <div id="fov_rresult"></div>
          </div>
        </div>`;

    } else if (tab === 'feetypes') {
      const r = await api.call('getFeeTypes', {}).catch(e=>({success:false,error:e?.message||'Network error'}));
      if (!r?.success) { box.innerHTML = `<div class="alert alert-error">${esc(r?.error)}</div>`; return; }
      const rows = r.data || [];
      box.innerHTML = `
        <div class="alert alert-info" style="margin-bottom:12px;font-size:13px">ℹ️ View only. Fee types can only be modified by the Admin/Accountant.</div>
        <div class="card"><table class="tbl">
          <thead><tr><th>ID</th><th>Name</th><th>Category</th><th>Frequency</th><th>Amount</th><th>Active</th></tr></thead>
          <tbody>${rows.map(f=>`<tr>
            <td style="font-family:monospace;font-size:11px">${esc(f.id||'')}</td>
            <td><strong>${esc(f.name||'')}</strong></td><td>${esc(f.category||'')}</td>
            <td>${U.badge(f.frequency||'', f.frequency==='monthly'?'blue':'gold')}</td>
            <td><strong>${esc(U.fmt(f.amount))}</strong></td>
            <td>${U.badge(f.active!==false?'Active':'Inactive', f.active!==false?'green':'red')}</td>
          </tr>`).join('')}</tbody>
        </table></div>`;

    } else if (tab === 'classfee') {
      const classOptions = ['LKG','UKG','1','2','3','4','5','6','7','8','9','10','11','12'];
      box.innerHTML = `
        <div class="alert alert-info" style="margin-bottom:12px;font-size:13px">ℹ️ View only. Class fee configuration can only be modified by Admin/Accountant.</div>
        <div class="card">
          <div style="padding:16px">
            <div style="display:flex;gap:8px;margin-bottom:16px">
              <select class="fi" id="fov_cf_cls" style="width:100px">
                ${classOptions.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('')}
              </select>
              <button class="btn btn-primary btn-sm" onclick="PrincipalFeeOverviewPage.loadClassFee()">Load</button>
            </div>
            <div id="fov_cf_result"></div>
          </div>
        </div>`;
    }
  },

  async loadLedger() {
    const q = U.el('fov_led_q')?.value?.trim();
    if (!q) { toast('Enter admission number', 'error'); return; }
    const box = U.el('fov_led_result');
    if (!box) return;
    box.innerHTML = U.spinner();
    const r = await api.call('getStudentLedger', { admissionNo: q }).catch(e=>({success:false,error:e?.message||'Network error'}));
    if (!r?.success) { box.innerHTML = `<div class="alert alert-error">${esc(r?.error)}</div>`; return; }
    const rows = r.data?.ledger || r.data || [];
    if (!rows.length) { box.innerHTML = '<div class="alert alert-info">No ledger entries found.</div>'; return; }
    const totalDue  = rows.reduce((s,l)=>s+(parseFloat(l.DueAmount  ?? l.dueAmount)  || 0), 0);
    const totalPaid = rows.reduce((s,l)=>s+(parseFloat(l.PaidAmount ?? l.paidAmount) || 0), 0);
    box.innerHTML = `
      <div style="display:flex;gap:12px;margin-bottom:12px">
        <div class="stat-card" style="flex:1"><div style="font-size:15px;font-weight:700;color:#1d4ed8">${esc(U.fmt(totalDue))}</div><div style="font-size:11px;color:#6b7280">Total Charged</div></div>
        <div class="stat-card" style="flex:1"><div style="font-size:15px;font-weight:700;color:#16a34a">${esc(U.fmt(totalPaid))}</div><div style="font-size:11px;color:#6b7280">Total Paid</div></div>
        <div class="stat-card" style="flex:1"><div style="font-size:15px;font-weight:700;color:#dc2626">${esc(U.fmt(totalDue-totalPaid))}</div><div style="font-size:11px;color:#6b7280">Balance Due</div></div>
      </div>
      <table class="tbl"><thead><tr><th>Term</th><th>Fee Type</th><th>Due</th><th>Paid</th><th>Balance</th></tr></thead>
      <tbody>${rows.map(l=>{
        const due = parseFloat(l.DueAmount ?? l.dueAmount) || 0;
        const paid = parseFloat(l.PaidAmount ?? l.paidAmount) || 0;
        const bal = due - paid;
        return `<tr>
          <td>${esc(l.Term||'')}</td><td>${esc(l.FeeType||l.feeType||'')}</td>
          <td>${esc(U.fmt(due))}</td><td>${esc(U.fmt(paid))}</td>
          <td style="color:${bal>0?'#dc2626':'#16a34a'};font-weight:700">${esc(U.fmt(bal))}</td>
        </tr>`;
      }).join('')}</tbody></table>`;
  },

  async loadReceipts() {
    const date = U.el('fov_rdate')?.value;
    if (!date) return;
    const box = U.el('fov_rresult');
    if (!box) return;
    box.innerHTML = U.spinner();
    const r = await api.call('getTransactions', { date }).catch(e=>({success:false,error:e?.message||'Network error'}));
    if (!r?.success) { box.innerHTML = `<div class="alert alert-error">${esc(r?.error)}</div>`; return; }
    const rows = r.data || [];
    if (!rows.length) { box.innerHTML = '<div class="alert alert-info">No receipts for this date.</div>'; return; }
    const total = rows.reduce((s,row)=>s+(parseFloat(row.Amount||row.amount)||0), 0);
    box.innerHTML = `<div style="margin-bottom:8px;font-size:13px;color:#6b7280">${esc(rows.length)} receipts · Total: <strong>${esc(U.fmt(total))}</strong></div>
      <table class="tbl"><thead><tr><th>Receipt No</th><th>Student</th><th>Amount</th><th>Mode</th><th>Time</th><th>By</th></tr></thead>
      <tbody>${rows.map(row=>`<tr>
        <td style="font-family:monospace;font-size:11px">${esc(row.ReceiptNo||row.receiptNo||'')}</td>
        <td>${esc(row.StudentName||row.studentName||'')}</td>
        <td><strong>${esc(U.fmt(row.Amount||row.amount))}</strong></td>
        <td>${esc(row.PaymentMode||row.paymentMode||'')}</td>
        <td style="font-size:11px;color:#6b7280">${esc(U.date(row.Date||row.date))}</td>
        <td>${esc(row.CollectedBy||row.collectedBy||'')}</td>
      </tr>`).join('')}</tbody></table>`;
  },

  async loadClassFee() {
    const cls = U.el('fov_cf_cls')?.value;
    if (!cls) return;
    const box = U.el('fov_cf_result');
    if (!box) return;
    box.innerHTML = U.spinner();
    const r = await api.call('getClassFeeConfig', { class: cls }).catch(e=>({success:false,error:e?.message||'Network error'}));
    if (!r?.success) { box.innerHTML = `<div class="alert alert-error">${esc(r?.error)}</div>`; return; }
    const rows = r.data || [];
    if (!rows.length) { box.innerHTML = `<div class="alert alert-info">No fee config found for Class ${esc(cls)}.</div>`; return; }
    box.innerHTML = `<table class="tbl"><thead><tr><th>Fee Type</th><th>Frequency</th><th>Amount</th></tr></thead>
      <tbody>${rows.map(c=>`<tr>
        <td><strong>${esc(c.feeType||c.FeeType||'')}</strong></td>
        <td>${U.badge(c.frequency||c.Frequency||'', (c.frequency||c.Frequency)==='monthly'?'blue':'gold')}</td>
        <td><strong>${esc(U.fmt(c.amount||c.Amount))}</strong></td>
      </tr>`).join('')}</tbody></table>`;
  }
};
