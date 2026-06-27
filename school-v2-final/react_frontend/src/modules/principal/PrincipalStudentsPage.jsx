// modules/principal/PrincipalStudentsPage.jsx
// School ERP — Auto-split from VMPS_ERP_v3_2_Production.html
// FIX: esc()-wrapped-HTML bug (search results + student detail panel rendered
// as raw text) + unguarded destructure of r.data that threw on any response
// missing ledger/approvals, white-screening the page on student view.

import React from 'react';
import { U, api } from '../../utils/globals.js';

function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}

export const PrincipalStudentsPage = {
  async load() {
    const pc = document.getElementById('pageContent');
    if (!pc) return;
    pc.innerHTML = `
      <div class="card" style="margin-bottom:16px">
        <div class="card-hdr">🔍 Student Search</div>
        <div style="padding:16px">
          <div style="display:flex;gap:10px">
            <input class="fi" id="pStuQ" placeholder="Name, Admission No, or Mobile..." style="flex:1"/>
            <button class="btn btn-primary" onclick="PrincipalStudentsPage.search()">Search</button>
          </div>
        </div>
      </div>
      <div id="pStuResults"></div>
      <div id="pStuDetail"></div>`;
  },

  async search() {
    const q = U.el('pStuQ')?.value?.trim() || '';
    const box = U.el('pStuResults');
    if (!box) return;
    box.innerHTML = U.spinner();
    const r = await api.call('principalStudentSearch', { query: q }).catch(e=>({success:false,error:e?.message||'Network error'}));
    if (!r?.success) { box.innerHTML = `<div class="alert alert-error">${esc(r?.error)}</div>`; return; }
    const rows = r.data || [];
    if (!rows.length) { box.innerHTML = '<div class="alert alert-info">No students found.</div>'; return; }
    box.innerHTML = `<div class="card"><table class="tbl">
      <thead><tr><th>Adm No</th><th>Name</th><th>Class</th><th>Father</th><th>Mobile</th><th>Status</th><th>Action</th></tr></thead>
      <tbody>${rows.map(s=>`<tr>
        <td>${esc(s.AdmissionNo||'')}</td>
        <td><strong>${esc(s.Name||'')}</strong></td>
        <td>${esc(s.Class||'')}-${esc(s.Section||'')}</td>
        <td>${esc(s.FatherName||'')}</td>
        <td>${esc(s.FatherMobile||'')}</td>
        <td>${U.badge(s.Status||'Active', (s.Status||'').toLowerCase()==='active'?'green':'red')}</td>
        <td><button class="btn btn-xs" onclick="PrincipalStudentsPage.view('${esc(s.AdmissionNo)}')">📋 View</button></td>
      </tr>`).join('')}</tbody>
    </table></div>`;
  },

  async view(admNo) {
    const box = U.el('pStuDetail');
    if (!box) return;
    box.innerHTML = U.spinner();
    box.scrollIntoView({ behavior: 'smooth' });
    const r = await api.call('getPrincipalStudentDetail', { admissionNo: admNo }).catch(e=>({success:false,error:e?.message||'Network error'}));
    if (!r?.success) { box.innerHTML = `<div class="alert alert-error">${esc(r?.error)}</div>`; return; }
    // FIX: data fields may be missing from a partial backend response — default every one
    const data = r.data || {};
    const profile      = data.profile || {};
    const ledger        = Array.isArray(data.ledger)       ? data.ledger       : [];
    const approvals     = Array.isArray(data.approvals)    ? data.approvals    : [];
    const totalDue  = ledger.reduce((s,l)=>s+(parseFloat(l.DueAmount)  || 0), 0);
    const totalPaid = ledger.reduce((s,l)=>s+(parseFloat(l.PaidAmount) || 0), 0);

    const infoFields = [
      { l:'Admission No',  v:profile.AdmissionNo },
      { l:'Class',         v:(profile.Class||'') + '-' + (profile.Section||'') },
      { l:'Father',        v:profile.FatherName },
      { l:'Mobile',        v:profile.FatherMobile },
      { l:'Total Charged', v:U.fmt(totalDue) },
      { l:'Total Paid',    v:U.fmt(totalPaid) },
      { l:'Balance',       v:U.fmt(totalDue-totalPaid) },
    ];

    const approvalsHtml = approvals.length ? `
      <h4 style="margin:16px 0 10px;font-size:13px;font-weight:700">Approval History</h4>
      <table class="tbl"><thead><tr><th>Type</th><th>Date</th><th>Status</th><th>Comment</th></tr></thead>
      <tbody>${approvals.map(a=>`<tr>
        <td>${esc(a.RequestType||'')}</td><td>${esc(U.date(a.RequestDate))}</td>
        <td>${U.badge(a.Status||'Pending', a.Status==='Approved'?'green':a.Status==='Rejected'?'red':'gold')}</td>
        <td>${esc(a.PrincipalComment||'')}</td>
      </tr>`).join('')}</tbody></table>` : '';

    box.innerHTML = `
      <div class="card" style="margin-top:16px">
        <div class="card-hdr">👤 ${esc(profile.Name || admNo)} — ${esc(profile.Class||'')} ${esc(profile.Section||'')}</div>
        <div style="padding:16px">
          <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:10px;margin-bottom:16px">
            ${infoFields.map(f=>`<div style="background:#f9fafb;border-radius:8px;padding:10px">
              <div style="font-size:11px;color:#6b7280">${esc(f.l)}</div>
              <div style="font-size:13px;font-weight:700;margin-top:2px">${esc(f.v||'-')}</div>
            </div>`).join('')}
          </div>
          <h4 style="margin:0 0 10px;font-size:13px;font-weight:700">Fee Ledger</h4>
          ${ledger.length ? `<table class="tbl" style="margin-bottom:16px">
            <thead><tr><th>Term</th><th>Fee Type</th><th>Due</th><th>Paid</th><th>Balance</th></tr></thead>
            <tbody>${ledger.map(l=>{
              const bal = (parseFloat(l.DueAmount)||0) - (parseFloat(l.PaidAmount)||0);
              return `<tr>
                <td>${esc(l.Term||'')}</td><td>${esc(l.FeeType||'')}</td>
                <td>${esc(U.fmt(l.DueAmount))}</td><td>${esc(U.fmt(l.PaidAmount))}</td>
                <td style="color:${bal>0?'#dc2626':'#16a34a'}">${esc(U.fmt(bal))}</td>
              </tr>`;
            }).join('')}</tbody>
          </table>` : '<div style="color:#9ca3af;font-size:13px;padding:12px 0">No ledger entries found.</div>'}
          ${approvalsHtml}
        </div>
      </div>`;
  }
};
