// modules/principal/PrincipalReportPage.jsx
// School ERP — Auto-split from VMPS_ERP_v3_2_Production.html

import React from 'react';
import { Session, U, api } from '../../utils/globals.js';

function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}

export const PrincipalReportPage = {
  _type: 'defaulter',
  async load(type) {
    PrincipalReportPage._type = type || 'defaulter';
    const pc = document.getElementById('pageContent');
    if (!pc) return;
    const titles = {
      defaulter: '⚠️ Defaulter Report',
      feediscounts: '🎫 Fee Discount Report',
      refund: '↩️ Refund Report',
      transport: '🚌 Transport Report'
    };
    pc.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
        <h2 style="margin:0;font-size:16px;font-weight:800">${esc(titles[type]||type)}</h2>
        <button class="btn btn-sm" onclick="PrincipalReportPage.exportData()">📥 Export CSV</button>
      </div>
      <div id="rptContent">${U.spinner()}</div>`;
    const r = await api.call('getPrincipalReport', { type, requestedBy: Session.userId||'principal' }).catch(function(e){ return {success:false,error:e?.message||'Network error'}; });
    const box = U.el('rptContent');
    if (!r?.success || !box) { if(box) box.innerHTML=`<div class="alert alert-error">${esc(r?.error||'Failed')}</div>`; return; }
    const { rows, summary } = r.data || {};
    const safeRows = Array.isArray(rows) ? rows : [];
    const safeSummary = summary || {};
    PrincipalReportPage._rows = safeRows;

    let summaryHtml = '';
    if (type === 'defaulter') {
      summaryHtml = `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-bottom:16px">
        ${[{l:'Total Defaulters',v:safeSummary.totalDefaulters||0,c:'#dc2626'},
           {l:'Total Outstanding',v:U.fmt(safeSummary.totalOutstanding||0),c:'#dc2626'},
           {l:'High Risk (>₹10k)',v:safeSummary.highRisk||0,c:'#7c3aed'}
        ].map(s=>`<div class="stat-card"><div style="font-size:18px;font-weight:800;color:${esc(s.c)}">${esc(s.v)}</div><div style="font-size:11px;color:#6b7280">${esc(s.l)}</div></div>`).join('')}
      </div>`;
    } else {
      summaryHtml = `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:10px;margin-bottom:16px">
        ${Object.entries(safeSummary).map(([k,v])=>`<div class="stat-card"><div style="font-size:17px;font-weight:800;color:#1d4ed8">${typeof v==='number'&&k.toLowerCase().includes('amount')?esc(U.fmt(v)):esc(String(v))}</div><div style="font-size:11px;color:#6b7280">${esc(k)}</div></div>`).join('')}
      </div>`;
    }

    if (!safeRows.length) { box.innerHTML = summaryHtml + '<div class="alert alert-info">No records found.</div>'; return; }

    const keys = Object.keys(safeRows[0]);
    box.innerHTML = summaryHtml + `<div class="card"><table class="tbl">
      <thead><tr>${keys.map(k=>`<th>${esc(k)}</th>`).join('')}</tr></thead>
      <tbody>${safeRows.map(row=>`<tr>${keys.map(k=>{
        const v = row[k];
        if (k.toLowerCase().includes('amount')||k.toLowerCase().includes('balance')||k.toLowerCase().includes('fee'))
          return `<td><strong>${esc(U.fmt(v))}</strong></td>`;
        if (k.toLowerCase().includes('date')) return `<td>${esc(U.date(v))}</td>`;
        const s=String(v||'');
        const badge = s==='Approved'?'green':s==='Rejected'?'red':s==='Pending'?'gold':'gray';
        if (['Approved','Rejected','Pending'].includes(s)) return `<td>${U.badge(s,badge)}</td>`;
        return `<td>${esc(s||'-')}</td>`;
      }).join('')}</tr>`).join('')}</tbody>
    </table></div>`;
  },
  exportData() {
    if (!PrincipalReportPage._rows?.length) { toast('No data to export','error'); return; }
    U.exportCSV(PrincipalReportPage._rows, 'principal_' + PrincipalReportPage._type + '_report.csv');
    toast('Exported CSV','success');
  }
};
