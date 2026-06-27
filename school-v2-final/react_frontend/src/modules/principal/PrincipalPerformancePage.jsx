// modules/principal/PrincipalPerformancePage.jsx
// School ERP — Auto-split from VMPS_ERP_v3_2_Production.html

import React from 'react';
import { U, api } from '../../utils/globals.js';

function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');}

export const PrincipalPerformancePage = {
  async load() {
    const pc = document.getElementById('pageContent');
    if (!pc) return;
    pc.innerHTML = `<div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
      <div class="card"><div class="card-hdr">📈 Collection Trend</div>
        <div id="perfChart" style="padding:16px">${U.spinner()}</div></div>
      <div class="card"><div class="card-hdr">📊 Approval Summary</div>
        <div id="apprChart" style="padding:16px">${U.spinner()}</div></div>
    </div>`;

    const [trend, approvals] = await Promise.all([
      api.call('getPrincipalReport', { type: 'collection_trend' }).catch(e=>({success:false,error:e?.message})),
      api.call('getPrincipalApprovals', { status: 'all' }).catch(e=>({success:false,error:e?.message}))
    ]);

    // Collection trend table
    const tBox = U.el('perfChart');
    if (tBox) {
      const months  = trend?.success ? (trend.data?.months  || []) : [];
      const amounts = trend?.success ? (trend.data?.amounts || []) : [];
      if (!trend?.success) { tBox.innerHTML = `<div class="alert alert-error">${esc(trend?.error || 'Failed to load trend data')}</div>`; }
      else if (!months.length) { tBox.innerHTML = '<div style="color:#6b7280;text-align:center;padding:20px">No data yet</div>'; }
      else {
        const max = Math.max(...amounts) || 1;
        tBox.innerHTML = `<div style="display:flex;flex-direction:column;gap:8px">
          ${months.map((m,i)=>`<div style="display:flex;align-items:center;gap:10px">
            <span style="font-size:11px;width:60px;color:#6b7280">${esc(m)}</span>
            <div style="flex:1;background:#f3f4f6;border-radius:4px;height:22px;overflow:hidden">
              <div style="width:${Math.round((amounts[i]/max)*100)}%;background:linear-gradient(90deg,#1d4ed8,#3b82f6);height:100%;border-radius:4px;display:flex;align-items:center;padding-left:6px">
                <span style="font-size:10px;color:#fff;white-space:nowrap">${esc(U.fmt(amounts[i]))}</span>
              </div>
            </div>
          </div>`).join('')}
        </div>`;
      }
    }

    // Approval type distribution
    const aBox = U.el('apprChart');
    if (aBox) {
      if (!approvals?.success) { aBox.innerHTML = `<div class="alert alert-error">${esc(approvals?.error || 'Failed to load approvals')}</div>`; }
      else {
        const rows = approvals.data || [];
        const typeCounts = {};
        rows.forEach(r => { typeCounts[r.RequestType||'Other'] = (typeCounts[r.RequestType||'Other']||0)+1; });
        const colors = ['#3b82f6','#10b981','#f59e0b','#ef4444','#8b5cf6','#06b6d4'];
        const total = Object.values(typeCounts).reduce((s,v)=>s+v,0)||1;
        aBox.innerHTML = Object.entries(typeCounts).map(([t,c],i)=>`
          <div style="display:flex;justify-content:space-between;align-items:center;padding:7px 0;border-bottom:1px solid #f3f4f6">
            <div style="display:flex;align-items:center;gap:8px">
              <div style="width:10px;height:10px;border-radius:50%;background:${esc(colors[i%colors.length])}"></div>
              <span style="font-size:12px">${esc(t)}</span>
            </div>
            <div style="display:flex;align-items:center;gap:8px">
              <div style="width:60px;background:#f3f4f6;border-radius:4px;height:8px;overflow:hidden">
                <div style="width:${Math.round((c/total)*100)}%;background:${esc(colors[i%colors.length])};height:100%;border-radius:4px"></div>
              </div>
              <span style="font-size:12px;font-weight:700;width:24px;text-align:right">${esc(c)}</span>
            </div>
          </div>`).join('') || '<div style="color:#6b7280;text-align:center;padding:20px">No data yet</div>';
      }
    }
  }
};
