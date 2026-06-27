// modules/principal/PrincipalAuditPage.jsx
// School ERP — Auto-split from VMPS_ERP_v3_2_Production.html

import React from 'react';
import { U, api } from '../../utils/globals.js';

function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}

export const PrincipalAuditPage = {
  async load() {
    const pc = document.getElementById('pageContent');
    if (!pc) return;
    pc.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px">
        <h3 style="margin:0;font-size:15px;font-weight:800">🔐 Principal Audit Log</h3>
        <select class="fi" id="auditLimit" onchange="PrincipalAuditPage.reload()" style="width:120px">
          <option value="50">Last 50</option><option value="100">Last 100</option><option value="200">Last 200</option>
        </select>
      </div>
      <div id="auditContent">${U.spinner()}</div>`;
    await PrincipalAuditPage.reload();
  },
  async reload() {
    const limit = U.el('auditLimit')?.value || 50;
    const box = U.el('auditContent');
    if (!box) return;
    box.innerHTML = U.spinner();
    const r = await api.call('getPrincipalAuditLog', { limit }).catch(function(e){ return {success:false,error:e?.message||'Network error'}; });
    if (!r?.success) { box.innerHTML = `<div class="alert alert-error">${esc(r?.error)}</div>`; return; }
    const rows = r.data||[];
    if (!rows.length) { box.innerHTML = '<div class="alert alert-info">No audit logs found.</div>'; return; }
    box.innerHTML = `<div class="card"><table class="tbl">
      <thead><tr><th>ID</th><th>Action</th><th>Record</th><th>Actor</th><th>Timestamp</th><th>Reason</th></tr></thead>
      <tbody>${rows.map(l=>`<tr>
        <td style="font-family:monospace;font-size:11px">${esc(l.LogID||'')}</td>
        <td>${U.badge(l.Action||'',l.Action?.includes('APPROV')?'green':l.Action?.includes('REJECT')?'red':'blue')}</td>
        <td style="font-size:12px">${esc(l.RecordID||'')}</td>
        <td>${esc(l.Actor||'')}</td>
        <td style="font-size:11px;color:#6b7280">${esc(U.date(l.Timestamp))}</td>
        <td style="font-size:12px;max-width:200px;overflow:hidden;text-overflow:ellipsis">${esc(l.Reason||'')}</td>
      </tr>`).join('')}</tbody>
    </table></div>`;
  }
};
